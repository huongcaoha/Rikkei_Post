package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.payos.PayOS;
import vn.payos.model.v2.paymentRequests.CreatePaymentLinkRequest;
import vn.payos.model.v2.paymentRequests.CreatePaymentLinkResponse;
import vn.payos.model.v2.paymentRequests.PaymentLink;
import vn.payos.model.v2.paymentRequests.PaymentLinkStatus;
import vn.payos.model.webhooks.Webhook;
import vn.payos.model.webhooks.WebhookData;
import vn.rikkei.post.dto.billing.*;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.exception.ResourceNotFoundException;
import vn.rikkei.post.exception.ServiceOperationException;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.service.BillingService;
import vn.rikkei.post.service.EmailService;
import vn.rikkei.post.service.WebSocketNotificationService;
import vn.rikkei.post.util.RandomCodeUtil;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class BillingServiceImpl implements BillingService {

    private static final String STATUS_PENDING = "PENDING";
    private static final String STATUS_COMPLETED = "COMPLETED";
    private static final String STATUS_REJECTED = "REJECTED";
    private static final String STATUS_FAILED = "FAILED";
    private static final String TX_TYPE_WITHDRAWAL = "WITHDRAWAL";

    private final MerchantWalletRepository walletRepository;
    private final ReconciliationSheetRepository sheetRepository;
    private final ReconciliationItemRepository itemRepository;
    private final WalletTransactionRepository transactionRepository;
    private final OrderRepository orderRepository;
    private final UserRepository userRepository;
    private final EmailService emailService;
    private final WebSocketNotificationService webSocketNotificationService;

    @Autowired(required = false)
    private PayOS payOS;

    @Autowired(required = false)
    private DriverWalletTopupRepository driverWalletTopupRepository;

    @Autowired(required = false)
    private ShipperCashSubmissionRepository cashSubmissionRepository;

    @Value("${app.public-base-url:https://rikkei-avatar.online}")
    private String publicBaseUrl = "https://rikkei-avatar.online";

    @Override
    @Transactional
    public WalletResponse getMerchantWallet(Long merchantId) {
        MerchantWallet wallet = getOrCreateWallet(merchantId);
        User merchant = userRepository.findById(merchantId).orElse(null);
        return mapToWalletResponse(wallet, merchant != null ? merchant.getFullName() : "");
    }

    @Override
    @Transactional
    public WalletResponse updateWalletBank(Long merchantId, String bankName, String bankAccountNumber, String bankAccountHolder) {
        MerchantWallet wallet = getOrCreateWallet(merchantId);
        wallet.setBankName(bankName);
        wallet.setBankAccountNumber(bankAccountNumber);
        wallet.setBankAccountHolder(bankAccountHolder);
        MerchantWallet saved = walletRepository.save(wallet);

        User merchant = userRepository.findById(merchantId).orElse(null);
        return mapToWalletResponse(saved, merchant != null ? merchant.getFullName() : "");
    }

    @Override
    @Transactional
    public ReconciliationSheetResponse createReconciliationSheet(CreateReconciliationRequest request, Long currentUserId) {
        Long targetMerchantId = request.getMerchantId() != null ? request.getMerchantId() : currentUserId;
        if (targetMerchantId == null) {
            throw new IllegalArgumentException("Không xác định được Shop / Merchant cần đối soát!");
        }

        User merchant = userRepository.findById(targetMerchantId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy Shop ID: " + targetMerchantId));

        // Lấy các đơn hàng DELIVERED chưa đối soát
        List<Order> eligibleOrders = resolveEligibleOrders(request, targetMerchantId);
        if (eligibleOrders.isEmpty()) {
            throw new IllegalStateException("Không có đơn hàng 'Giao thành công' nào chưa đối soát để tạo bảng kê!");
        }

        LocalDate startDate = request.getStartDate() != null ? request.getStartDate() : LocalDate.now().minusDays(7);
        LocalDate endDate = request.getEndDate() != null ? request.getEndDate() : LocalDate.now();

        String datePart = LocalDate.now().format(DateTimeFormatter.ofPattern("yyyyMMdd"));
        String sheetCode = "REC-" + datePart + "-" + RandomCodeUtil.nextFourDigits();

        BigDecimal totalCod = sumOrderField(eligibleOrders, Order::getCodAmount);
        BigDecimal totalShippingFee = sumOrderField(eligibleOrders, this::computeSenderShippingFeeDeduction);
        BigDecimal totalInsuranceFee = sumOrderField(eligibleOrders, o ->
                isSenderPayUncollected(o) && (o.getTotalFee() == null || o.getTotalFee().compareTo(BigDecimal.ZERO) <= 0)
                        ? safeAmount(o.getInsuranceFee())
                        : BigDecimal.ZERO);
        BigDecimal netPayout = totalCod.subtract(totalShippingFee).subtract(totalInsuranceFee);

        ReconciliationSheet savedSheet = sheetRepository.save(ReconciliationSheet.builder()
                .sheetCode(sheetCode)
                .merchantId(targetMerchantId)
                .startDate(startDate)
                .endDate(endDate)
                .totalOrders(eligibleOrders.size())
                .totalCod(totalCod)
                .totalShippingFee(totalShippingFee)
                .totalInsuranceFee(totalInsuranceFee)
                .netPayout(netPayout)
                .status(STATUS_PENDING)
                .build());

        persistReconciliationItems(eligibleOrders, savedSheet.getId(), sheetCode);

        MerchantWallet wallet = getOrCreateWallet(targetMerchantId);
        wallet.setHoldingCodBalance(wallet.getHoldingCodBalance().add(netPayout));
        walletRepository.save(wallet);

        log.info("Đã tạo Bảng kê Đối soát COD #{}: {} đơn hàng, Net Payout: {} đ", sheetCode, eligibleOrders.size(), netPayout);
        return mapToSheetResponse(savedSheet, merchant);
    }

    private List<Order> resolveEligibleOrders(CreateReconciliationRequest request, Long targetMerchantId) {
        if (request.getTrackingCodes() != null && !request.getTrackingCodes().isEmpty()) {
            return orderRepository.findByTrackingCodeIn(request.getTrackingCodes()).stream()
                    .filter(o -> targetMerchantId.equals(o.getMerchantId()))
                    .filter(o -> !"INSTANT".equalsIgnoreCase(o.getServiceType()))
                    .filter(o -> "DELIVERED".equalsIgnoreCase(o.getCurrentStatus()))
                    .filter(o -> !Boolean.TRUE.equals(o.getIsReconciled()))
                    .toList();
        }
        return orderRepository.findByMerchantIdAndCurrentStatusAndIsReconciledFalse(targetMerchantId, "DELIVERED")
                .stream()
                .filter(o -> !"INSTANT".equalsIgnoreCase(o.getServiceType()))
                .toList();
    }

    private BigDecimal sumOrderField(List<Order> orders, java.util.function.Function<Order, BigDecimal> extractor) {
        return orders.stream()
                .map(extractor)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private boolean isSenderPayUncollected(Order o) {
        return "SENDER".equalsIgnoreCase(o.getPaymentParty()) && !Boolean.TRUE.equals(o.getIsPickupFeeCollected());
    }

    private BigDecimal computeSenderShippingFeeDeduction(Order o) {
        if (!isSenderPayUncollected(o)) {
            return BigDecimal.ZERO;
        }
        if (o.getTotalFee() != null && o.getTotalFee().compareTo(BigDecimal.ZERO) > 0) {
            return o.getTotalFee();
        }
        return safeAmount(o.getShippingFee());
    }

    private BigDecimal safeAmount(BigDecimal val) {
        return val != null ? val : BigDecimal.ZERO;
    }

    private void persistReconciliationItems(List<Order> eligibleOrders, Long sheetId, String sheetCode) {
        List<ReconciliationItem> items = new ArrayList<>();
        for (Order o : eligibleOrders) {
            BigDecimal cod = safeAmount(o.getCodAmount());
            BigDecimal ship = computeSenderShippingFeeDeduction(o);
            BigDecimal ins = isSenderPayUncollected(o) && (o.getTotalFee() == null || o.getTotalFee().compareTo(BigDecimal.ZERO) <= 0)
                    ? safeAmount(o.getInsuranceFee())
                    : BigDecimal.ZERO;
            items.add(ReconciliationItem.builder()
                    .sheetId(sheetId)
                    .orderId(o.getId())
                    .trackingCode(o.getTrackingCode())
                    .receiverName(o.getReceiverName())
                    .codAmount(cod)
                    .shippingFee(ship)
                    .insuranceFee(ins)
                    .netAmount(cod.subtract(ship).subtract(ins))
                    .deliveredAt(o.getDeliveredAt())
                    .build());

            o.setIsReconciled(true);
            o.setReconciliationSheetCode(sheetCode);
            orderRepository.save(o);
        }
        itemRepository.saveAll(items);
    }

    @Override
    @Transactional(readOnly = true)
    public ReconciliationDetailResponse getSheetDetail(Long sheetId) {
        ReconciliationSheet sheet = sheetRepository.findById(sheetId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bảng kê với ID: " + sheetId));
        return buildSheetDetail(sheet);
    }

    @Override
    @Transactional(readOnly = true)
    public ReconciliationDetailResponse getSheetDetailByCode(String sheetCode) {
        ReconciliationSheet sheet = sheetRepository.findBySheetCode(sheetCode)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bảng kê với mã: " + sheetCode));
        return buildSheetDetail(sheet);
    }

    private ReconciliationDetailResponse buildSheetDetail(ReconciliationSheet sheet) {
        User merchant = userRepository.findById(sheet.getMerchantId()).orElse(null);
        ReconciliationSheetResponse sheetRes = mapToSheetResponse(sheet, merchant);

        List<ReconciliationItemDto> items = itemRepository.findBySheetIdOrderByIdAsc(sheet.getId()).stream()
                .map(i -> ReconciliationItemDto.builder()
                        .id(i.getId())
                        .orderId(i.getOrderId())
                        .trackingCode(i.getTrackingCode())
                        .receiverName(i.getReceiverName())
                        .codAmount(i.getCodAmount())
                        .shippingFee(i.getShippingFee())
                        .insuranceFee(i.getInsuranceFee())
                        .netAmount(i.getNetAmount())
                        .deliveredAt(i.getDeliveredAt())
                        .build())
                .toList();

        return ReconciliationDetailResponse.builder()
                .sheet(sheetRes)
                .items(items)
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public Page<ReconciliationSheetResponse> getReconciliationSheets(Long merchantId, String status, Pageable pageable) {
        Page<ReconciliationSheet> sheets;
        boolean hasStatus = status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status);

        if (merchantId != null) {
            if (hasStatus) {
                sheets = sheetRepository.findByMerchantIdAndStatusOrderByCreatedAtDesc(merchantId, status, pageable);
            } else {
                sheets = sheetRepository.findByMerchantIdOrderByCreatedAtDesc(merchantId, pageable);
            }
        } else {
            if (hasStatus) {
                sheets = sheetRepository.findByStatusOrderByCreatedAtDesc(status, pageable);
            } else {
                sheets = sheetRepository.findAll(pageable);
            }
        }

        Map<Long, User> userCache = new HashMap<>();
        List<ReconciliationSheetResponse> dtoList = sheets.getContent().stream().map(s -> {
            User m = userCache.computeIfAbsent(s.getMerchantId(), id -> userRepository.findById(id).orElse(null));
            return mapToSheetResponse(s, m);
        }).toList();

        return new PageImpl<>(dtoList, pageable, sheets.getTotalElements());
    }

    @Override
    @Transactional
    public ReconciliationSheetResponse approveAndPayout(Long sheetId, ApprovePayoutRequest request, Long currentUserId) {
        ReconciliationSheet sheet = sheetRepository.findById(sheetId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bảng kê với ID: " + sheetId));

        if (!STATUS_PENDING.equalsIgnoreCase(sheet.getStatus())) {
            throw new IllegalStateException("Bảng kê này đã được duyệt hoặc hoàn tất thanh toán trước đó (trạng thái: " + sheet.getStatus() + ")!");
        }

        sheet.setStatus("TRANSFERRED");
        sheet.setPaidAt(LocalDateTime.now());
        sheet.setBankTransactionCode(request != null && request.getBankTransactionCode() != null ? request.getBankTransactionCode() : "TX-" + System.currentTimeMillis());
        ReconciliationSheet savedSheet = sheetRepository.save(sheet);

        // Cập nhật số dư Ví Shop: chuyển từ holdingCod sang availableBalance
        MerchantWallet wallet = getOrCreateWalletForUpdate(sheet.getMerchantId());
        BigDecimal net = sheet.getNetPayout();

        wallet.setHoldingCodBalance(wallet.getHoldingCodBalance().subtract(net).max(BigDecimal.ZERO));
        wallet.setAvailableBalance(wallet.getAvailableBalance().add(net));
        walletRepository.save(wallet);

        // Tạo WalletTransaction
        String txCode = generateTxCode("PAY");
        WalletTransaction tx = WalletTransaction.builder()
                .merchantId(sheet.getMerchantId())
                .walletId(wallet.getId())
                .transactionCode(txCode)
                .transactionType("COD_PAYOUT")
                .amount(net)
                .balanceAfter(wallet.getAvailableBalance())
                .status(STATUS_COMPLETED)
                .referenceCode(sheet.getSheetCode())
                .description("Quyết toán tiền COD & Doanh thu theo bảng kê: " + sheet.getSheetCode())
                .build();
        transactionRepository.save(tx);

        User merchant = userRepository.findById(sheet.getMerchantId()).orElse(null);

        // Gửi email thông báo quyết toán thành công
        if (merchant != null && merchant.getEmail() != null && !merchant.getEmail().isBlank()) {
            try {
                emailService.sendCodReconciliationEmail(merchant.getEmail(), sheet.getSheetCode(), net.doubleValue(), null);
            } catch (Exception e) {
                log.warn("Lỗi khi gửi email quyết toán COD: {}", e.getMessage());
            }
        }

        log.info("Duyệt chi trả COD thành công cho Bảng kê #{}, cộng ví: {} đ", sheet.getSheetCode(), net);
        return mapToSheetResponse(savedSheet, merchant);
    }

    @Override
    @Transactional
    public WalletTransactionResponse requestWithdrawal(WithdrawalRequest request, Long merchantId) {
        if (request == null || request.getAmount() == null || request.getAmount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Số tiền rút phải lớn hơn 0");
        }

        MerchantWallet wallet = getOrCreateWalletForUpdate(merchantId);

        if (wallet.getAvailableBalance().compareTo(request.getAmount()) < 0) {
            throw new IllegalArgumentException("Số dư khả dụng không đủ để rút tiền! Số dư hiện tại: " + wallet.getAvailableBalance() + " đ");
        }

        wallet.setAvailableBalance(wallet.getAvailableBalance().subtract(request.getAmount()));
        wallet.setTotalWithdrawn(wallet.getTotalWithdrawn().add(request.getAmount()));
        walletRepository.save(wallet);

        User owner = userRepository.findById(merchantId).orElse(null);
        boolean isInstantDriver = owner != null && owner.getRoles() != null && owner.getRoles().stream()
                .anyMatch(r -> "ROLE_INSTANT_DRIVER".equalsIgnoreCase(r.getRoleName()));

        String txCode = generateTxCode("WTD");
        WalletTransaction.WalletTransactionBuilder txBuilder = WalletTransaction.builder()
                .merchantId(merchantId)
                .walletId(wallet.getId())
                .transactionCode(txCode)
                .transactionType(TX_TYPE_WITHDRAWAL)
                .amount(request.getAmount())
                .balanceAfter(wallet.getAvailableBalance())
                .status(STATUS_COMPLETED)
                .referenceCode(request.getBankAccountNumber() != null ? request.getBankAccountNumber() : wallet.getBankAccountNumber())
                .description("Rút tiền về tài khoản ngân hàng " + (request.getBankName() != null ? request.getBankName() : wallet.getBankName())
                        + " - STK: " + (request.getBankAccountNumber() != null ? request.getBankAccountNumber() : wallet.getBankAccountNumber()));

        if (isInstantDriver) {
            txBuilder.reviewedByName("AUTO_SYSTEM")
                    .reviewedAt(LocalDateTime.now())
                    .auditNote("Tự động duyệt rút tiền tài xế Hỏa tốc");
        }

        WalletTransaction savedTx = transactionRepository.save(txBuilder.build());
        return mapToTransactionResponse(savedTx);
    }

    @Override
    @Transactional
    public WalletTransactionResponse depositForDriver(DepositRequest request, Long driverId) {
        if (driverId == null) {
            throw new IllegalArgumentException("Không xác định được tài khoản tài xế!");
        }
        if (request == null || request.getAmount() == null || request.getAmount().compareTo(BigDecimal.valueOf(10000)) < 0) {
            throw new IllegalArgumentException("Số tiền nạp tối thiểu là 10,000 VNĐ!");
        }
        User driver = userRepository.findById(driverId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy tài xế ID: " + driverId));
        boolean isInstantDriver = driver.getRoles() != null && driver.getRoles().stream()
                .anyMatch(r -> "ROLE_INSTANT_DRIVER".equalsIgnoreCase(r.getRoleName()));
        if (!isInstantDriver) {
            throw new IllegalArgumentException("Chỉ tài xế Hỏa tốc (ROLE_INSTANT_DRIVER) mới được sử dụng chức năng nạp tiền tự động này!");
        }

        MerchantWallet wallet = getOrCreateWalletForUpdate(driverId);
        wallet.setAvailableBalance(wallet.getAvailableBalance().add(request.getAmount()));
        wallet = walletRepository.save(wallet);

        String txCode = generateTxCode("DEP");
        String desc = (request.getDescription() != null && !request.getDescription().isBlank())
                ? request.getDescription().trim()
                : "Nạp tiền tự động vào ví tài xế Hỏa tốc (" + (request.getPaymentMethod() != null ? request.getPaymentMethod() : "BANK_TRANSFER") + ")";
        WalletTransaction tx = WalletTransaction.builder()
                .merchantId(driverId)
                .walletId(wallet.getId())
                .transactionCode(txCode)
                .transactionType("DEPOSIT")
                .amount(request.getAmount())
                .balanceAfter(wallet.getAvailableBalance())
                .status(STATUS_COMPLETED)
                .referenceCode(request.getReferenceCode())
                .description(desc)
                .reviewedByName("AUTO_SYSTEM")
                .reviewedAt(LocalDateTime.now())
                .auditNote("Nạp tiền ví tài xế Hỏa tốc tự động")
                .build();
        WalletTransaction savedTx = transactionRepository.save(tx);

        try {
            webSocketNotificationService.notifyGeneric("/topic/wallet/" + driverId, mapToWalletResponse(wallet, driver.getFullName()));
        } catch (Exception e) {
            log.warn("Không thể gửi WebSocket cập nhật ví tài xế #{}: {}", driverId, e.getMessage());
        }

        return mapToTransactionResponse(savedTx);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<WalletTransactionResponse> getWalletTransactions(Long merchantId, Pageable pageable) {
        Page<WalletTransaction> page;
        if (merchantId != null) {
            page = transactionRepository.findByMerchantIdOrderByCreatedAtDesc(merchantId, pageable);
        } else {
            page = transactionRepository.findAll(pageable);
        }
        List<WalletTransactionResponse> list = page.getContent().stream()
                .map(this::mapToTransactionResponse)
                .toList();
        return new PageImpl<>(list, pageable, page.getTotalElements());
    }

    @Override
    @Transactional(readOnly = true)
    public String exportReconciliationCsv(Long sheetId) {
        ReconciliationSheet sheet = sheetRepository.findById(sheetId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bảng kê ID: " + sheetId));
        List<ReconciliationItem> items = itemRepository.findBySheetIdOrderByIdAsc(sheetId);

        StringBuilder sb = new StringBuilder();
        sb.append("STT,Mã đơn hàng,Người nhận,Tiền COD,Cước phí gửi,Phí bảo hiểm,Thực nhận (Net)\n");
        int idx = 1;
        for (ReconciliationItem item : items) {
            sb.append(idx++).append(",")
                    .append(item.getTrackingCode()).append(",")
                    .append("\"").append(item.getReceiverName() != null ? item.getReceiverName() : "").append("\",")
                    .append(item.getCodAmount()).append(",")
                    .append(item.getShippingFee()).append(",")
                    .append(item.getInsuranceFee()).append(",")
                    .append(item.getNetAmount()).append("\n");
        }
        sb.append("\n");
        sb.append("Tổng cộng,,,")
                .append(sheet.getTotalCod()).append(",")
                .append(sheet.getTotalShippingFee()).append(",")
                .append(sheet.getTotalInsuranceFee()).append(",")
                .append(sheet.getNetPayout()).append("\n");

        return sb.toString();
    }

    @Override
    @Transactional
    public WalletTransactionResponse creditWallet(
            Long userId,
            BigDecimal amount,
            String transactionType,
            String referenceCode,
            String description
    ) {
        if (userId == null) {
            throw new IllegalArgumentException("Không xác định được người nhận tiền vào ví!");
        }

        MerchantWallet wallet = getOrCreateWalletForUpdate(userId);
        BigDecimal safeAmount = amount != null && amount.compareTo(BigDecimal.ZERO) > 0
                ? amount
                : BigDecimal.ZERO;

        if (referenceCode != null && !referenceCode.isBlank()
                && transactionRepository.existsByReferenceCodeAndTransactionType(referenceCode, transactionType)) {
            log.info("Giao dịch {} tham chiếu {} đã được ghi nhận trước đó, bỏ qua cộng trùng.", transactionType, referenceCode);
            return null;
        }

        if (safeAmount.compareTo(BigDecimal.ZERO) > 0) {
            wallet.setAvailableBalance(wallet.getAvailableBalance().add(safeAmount));
            wallet = walletRepository.save(wallet);
        }

        String prefix = "SALARY_PAYOUT".equalsIgnoreCase(transactionType) ? "SAL" : "CRD";
        String txCode = generateTxCode(prefix);
        WalletTransaction tx = WalletTransaction.builder()
                .merchantId(userId)
                .walletId(wallet.getId())
                .transactionCode(txCode)
                .transactionType(transactionType)
                .amount(safeAmount)
                .balanceAfter(wallet.getAvailableBalance())
                .status("COMPLETED")
                .referenceCode(referenceCode)
                .description(description)
                .build();
        WalletTransaction savedTx = transactionRepository.save(tx);

        try {
            webSocketNotificationService.notifyGeneric("/topic/wallet/" + userId, mapToWalletResponse(
                    wallet,
                    userRepository.findById(userId).map(User::getFullName).orElse("")
            ));
        } catch (Exception e) {
            log.warn("Không thể gửi WebSocket cập nhật ví user #{}: {}", userId, e.getMessage());
        }

        log.info("Đã cộng {} đ ({}) vào ví user #{}, số dư mới: {} đ",
                safeAmount, transactionType, userId, wallet.getAvailableBalance());
        return mapToTransactionResponse(savedTx);
    }

    private String generateTxCode(String prefix) {
        return "TX-" + prefix + "-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12).toUpperCase();
    }

    private MerchantWallet getOrCreateWalletForUpdate(Long merchantId) {
        Optional<MerchantWallet> locked = walletRepository.findByMerchantIdForUpdate(merchantId);
        if (locked != null && locked.isPresent()) {
            return locked.get();
        }
        return getOrCreateWallet(merchantId);
    }

    private MerchantWallet getOrCreateWallet(Long merchantId) {
        return walletRepository.findByMerchantId(merchantId).orElseGet(() -> {
            User owner = userRepository.findById(merchantId).orElse(null);
            MerchantWallet newWallet = MerchantWallet.builder()
                    .merchantId(merchantId)
                    .availableBalance(BigDecimal.ZERO)
                    .holdingCodBalance(BigDecimal.ZERO)
                    .totalWithdrawn(BigDecimal.ZERO)
                    .bankName("Ví nội bộ Rikkei Post")
                    .bankAccountNumber(owner != null && owner.getPhoneNumber() != null ? owner.getPhoneNumber() : "RKP" + merchantId)
                    .bankAccountHolder(owner != null && owner.getFullName() != null ? owner.getFullName() : "NGƯỜI DÙNG #" + merchantId)
                    .build();
            return walletRepository.save(newWallet);
        });
    }

    private ReconciliationSheetResponse mapToSheetResponse(ReconciliationSheet s, User m) {
        return ReconciliationSheetResponse.builder()
                .id(s.getId())
                .sheetCode(s.getSheetCode())
                .merchantId(s.getMerchantId())
                .merchantName(m != null ? m.getFullName() : "Shop #" + s.getMerchantId())
                .merchantEmail(m != null ? m.getEmail() : "")
                .startDate(s.getStartDate())
                .endDate(s.getEndDate())
                .totalOrders(s.getTotalOrders())
                .totalCod(s.getTotalCod())
                .totalShippingFee(s.getTotalShippingFee())
                .totalInsuranceFee(s.getTotalInsuranceFee())
                .netPayout(s.getNetPayout())
                .status(s.getStatus())
                .paidAt(s.getPaidAt())
                .bankTransactionCode(s.getBankTransactionCode())
                .createdAt(s.getCreatedAt())
                .build();
    }

    private WalletResponse mapToWalletResponse(MerchantWallet w, String merchantName) {
        return WalletResponse.builder()
                .id(w.getId())
                .merchantId(w.getMerchantId())
                .merchantName(merchantName)
                .availableBalance(w.getAvailableBalance())
                .holdingCodBalance(w.getHoldingCodBalance())
                .totalWithdrawn(w.getTotalWithdrawn())
                .bankName(w.getBankName())
                .bankAccountNumber(w.getBankAccountNumber())
                .bankAccountHolder(w.getBankAccountHolder())
                .updatedAt(w.getUpdatedAt())
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public Page<AccountantWithdrawalItemResponse> getAccountantWithdrawals(
            LocalDate day,
            Integer month,
            Integer year,
            LocalDate startDate,
            LocalDate endDate,
            String status,
            String search,
            Pageable pageable
    ) {
        List<AccountantWithdrawalItemResponse> filtered = filterWithdrawals(day, month, year, startDate, endDate, status, search);
        int start = (int) pageable.getOffset();
        int end = Math.min(start + pageable.getPageSize(), filtered.size());
        List<AccountantWithdrawalItemResponse> slice = start >= filtered.size() ? Collections.emptyList() : filtered.subList(start, end);
        return new PageImpl<>(slice, pageable, filtered.size());
    }

    @Override
    @Transactional(readOnly = true)
    public WithdrawalStatsResponse getAccountantWithdrawalStats(LocalDate day, Integer month, Integer year) {
        LocalDate effectiveDay = day != null ? day : LocalDate.now();
        int effectiveMonth = month != null ? month : effectiveDay.getMonthValue();
        int effectiveYear = year != null ? year : effectiveDay.getYear();

        List<WalletTransaction> all = transactionRepository.findByTransactionTypeOrderByCreatedAtDesc(TX_TYPE_WITHDRAWAL);
        List<WalletTransaction> valid = all.stream()
                .filter(tx -> !isRejectedOrFailed(tx.getStatus()))
                .toList();

        int daysInMonth = YearMonth.of(effectiveYear, effectiveMonth).lengthOfMonth();
        WithdrawalAggregator agg = aggregateWithdrawalMetrics(valid, effectiveDay, effectiveMonth, effectiveYear);

        List<WithdrawalStatsResponse.PeriodBucket> dailyBreakdown = buildNumericBuckets(
                daysInMonth, d -> String.format("%04d-%02d-%02d", effectiveYear, effectiveMonth, d),
                d -> String.format("%02d/%02d", d, effectiveMonth), agg.dayBucketCounts, agg.dayBucketSums);
        List<WithdrawalStatsResponse.PeriodBucket> monthlyBreakdown = buildNumericBuckets(
                12, m -> String.format("%04d-%02d", effectiveYear, m),
                m -> "Tháng " + m, agg.monthBucketCounts, agg.monthBucketSums);
        List<WithdrawalStatsResponse.PeriodBucket> yearlyBreakdown = agg.yearBucketSums.entrySet().stream()
                .sorted(Map.Entry.<Integer, BigDecimal>comparingByKey().reversed())
                .map(e -> WithdrawalStatsResponse.PeriodBucket.builder()
                        .key(String.valueOf(e.getKey()))
                        .label("Năm " + e.getKey())
                        .count(agg.yearBucketCounts.getOrDefault(e.getKey(), 0L))
                        .totalAmount(e.getValue())
                        .build())
                .toList();

        long validCnt = valid.size();
        BigDecimal avgAmt = validCnt > 0 ? agg.allSum.divide(BigDecimal.valueOf(validCnt), 0, RoundingMode.HALF_UP) : BigDecimal.ZERO;

        long completedCnt = all.stream().filter(t -> STATUS_COMPLETED.equalsIgnoreCase(t.getStatus())).count();
        long pendingCnt = all.stream().filter(t -> STATUS_PENDING.equalsIgnoreCase(t.getStatus())).count();
        long rejectedCnt = all.stream().filter(t -> isRejectedOrFailed(t.getStatus())).count();

        return WithdrawalStatsResponse.builder()
                .selectedDate(effectiveDay)
                .dayTotalAmount(agg.daySum)
                .dayCount(agg.dayCnt)
                .selectedMonth(effectiveMonth)
                .selectedYear(effectiveYear)
                .monthTotalAmount(agg.monthSum)
                .monthCount(agg.monthCnt)
                .yearTotalAmount(agg.yearSum)
                .yearCount(agg.yearCnt)
                .allTimeTotalAmount(agg.allSum)
                .allTimeCount(validCnt)
                .avgWithdrawalAmount(avgAmt)
                .maxWithdrawalAmount(agg.maxAmt)
                .uniqueUsersCount(agg.uniqueUsers.size())
                .completedCount(completedCnt)
                .pendingCount(pendingCnt)
                .rejectedCount(rejectedCnt)
                .dailyBreakdownInMonth(dailyBreakdown)
                .monthlyBreakdownInYear(monthlyBreakdown)
                .yearlyBreakdown(yearlyBreakdown)
                .build();
    }

    private static final class WithdrawalAggregator {
        BigDecimal daySum = BigDecimal.ZERO;
        long dayCnt = 0;
        BigDecimal monthSum = BigDecimal.ZERO;
        long monthCnt = 0;
        BigDecimal yearSum = BigDecimal.ZERO;
        long yearCnt = 0;
        BigDecimal allSum = BigDecimal.ZERO;
        BigDecimal maxAmt = BigDecimal.ZERO;
        final Set<Long> uniqueUsers = new HashSet<>();
        final Map<Integer, BigDecimal> dayBucketSums = new HashMap<>();
        final Map<Integer, Long> dayBucketCounts = new HashMap<>();
        final Map<Integer, BigDecimal> monthBucketSums = new HashMap<>();
        final Map<Integer, Long> monthBucketCounts = new HashMap<>();
        final Map<Integer, BigDecimal> yearBucketSums = new TreeMap<>();
        final Map<Integer, Long> yearBucketCounts = new TreeMap<>();
    }

    private WithdrawalAggregator aggregateWithdrawalMetrics(
            List<WalletTransaction> valid, LocalDate effectiveDay, int effectiveMonth, int effectiveYear) {
        WithdrawalAggregator agg = new WithdrawalAggregator();
        agg.yearBucketSums.put(effectiveYear, BigDecimal.ZERO);
        agg.yearBucketCounts.put(effectiveYear, 0L);
        for (WalletTransaction tx : valid) {
            accumulateSingleWithdrawal(agg, tx, effectiveDay, effectiveMonth, effectiveYear);
        }
        return agg;
    }

    private void accumulateSingleWithdrawal(
            WithdrawalAggregator agg, WalletTransaction tx,
            LocalDate effectiveDay, int effectiveMonth, int effectiveYear) {
        BigDecimal amt = tx.getAmount() != null ? tx.getAmount() : BigDecimal.ZERO;
        agg.allSum = agg.allSum.add(amt);
        if (amt.compareTo(agg.maxAmt) > 0) {
            agg.maxAmt = amt;
        }
        if (tx.getMerchantId() != null) {
            agg.uniqueUsers.add(tx.getMerchantId());
        }
        if (tx.getCreatedAt() == null) {
            return;
        }
        LocalDate txDate = tx.getCreatedAt().toLocalDate();
        if (txDate.equals(effectiveDay)) {
            agg.daySum = agg.daySum.add(amt);
            agg.dayCnt++;
        }
        if (txDate.getYear() == effectiveYear && txDate.getMonthValue() == effectiveMonth) {
            agg.monthSum = agg.monthSum.add(amt);
            agg.monthCnt++;
            agg.dayBucketSums.merge(txDate.getDayOfMonth(), amt, BigDecimal::add);
            agg.dayBucketCounts.merge(txDate.getDayOfMonth(), 1L, Long::sum);
        }
        if (txDate.getYear() == effectiveYear) {
            agg.yearSum = agg.yearSum.add(amt);
            agg.yearCnt++;
            agg.monthBucketSums.merge(txDate.getMonthValue(), amt, BigDecimal::add);
            agg.monthBucketCounts.merge(txDate.getMonthValue(), 1L, Long::sum);
        }
        agg.yearBucketSums.merge(txDate.getYear(), amt, BigDecimal::add);
        agg.yearBucketCounts.merge(txDate.getYear(), 1L, Long::sum);
    }

    @Override
    @Transactional(readOnly = true)
    public String exportAccountantWithdrawalsCsv(
            LocalDate day,
            Integer month,
            Integer year,
            LocalDate startDate,
            LocalDate endDate,
            String status,
            String search
    ) {
        List<AccountantWithdrawalItemResponse> rows = filterWithdrawals(day, month, year, startDate, endDate, status, search);
        DateTimeFormatter fmt = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss");
        StringBuilder sb = new StringBuilder("\uFEFF");
        sb.append("STT,Mã giao dịch,Chủ tài khoản,Username,Số điện thoại,Ngân hàng,Số tài khoản,Số tiền rút (VNĐ),Số dư sau rút (VNĐ),Trạng thái,Thời gian,Ghi chú kế toán\n");
        int idx = 1;
        for (AccountantWithdrawalItemResponse r : rows) {
            sb.append(idx++).append(",")
                    .append(csvEscape(r.getTransactionCode())).append(",")
                    .append(csvEscape(r.getOwnerName())).append(",")
                    .append(csvEscape(r.getOwnerUsername())).append(",")
                    .append(csvEscape(r.getOwnerPhone())).append(",")
                    .append(csvEscape(r.getBankName())).append(",")
                    .append(csvEscape(r.getBankAccountNumber())).append(",")
                    .append(r.getAmount() != null ? r.getAmount() : BigDecimal.ZERO).append(",")
                    .append(r.getBalanceAfter() != null ? r.getBalanceAfter() : BigDecimal.ZERO).append(",")
                    .append(csvEscape(r.getStatus())).append(",")
                    .append(csvEscape(r.getCreatedAt() != null ? r.getCreatedAt().format(fmt) : "")).append(",")
                    .append(csvEscape(r.getAuditNote())).append("\n");
        }
        return sb.toString();
    }

    @Override
    @Transactional
    public AccountantWithdrawalItemResponse updateWithdrawalStatus(Long transactionId, String status, String auditNote, String reviewerName) {
        WalletTransaction tx = transactionRepository.findById(transactionId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy giao dịch rút tiền ID: " + transactionId));
        if (!TX_TYPE_WITHDRAWAL.equalsIgnoreCase(tx.getTransactionType())) {
            throw new IllegalArgumentException("Giao dịch không phải loại rút tiền (WITHDRAWAL)");
        }
        String normalizedTarget = status != null ? status.trim().toUpperCase() : tx.getStatus();
        boolean wasRejected = isRejectedOrFailed(tx.getStatus());
        boolean willReject = isRejectedOrFailed(normalizedTarget);

        if (wasRejected && willReject) {
            throw new IllegalStateException("Giao dịch rút tiền này đã bị từ chối/hoàn tiền trước đó!");
        }
        if (willReject) {
            MerchantWallet wallet = walletRepository.findByMerchantId(tx.getMerchantId())
                    .orElseThrow(() -> new IllegalStateException("Không tìm thấy ví để hoàn tiền cho giao dịch: " + tx.getTransactionCode()));
            BigDecimal refund = tx.getAmount() != null ? tx.getAmount() : BigDecimal.ZERO;
            wallet.setAvailableBalance(wallet.getAvailableBalance().add(refund));
            BigDecimal newWithdrawn = wallet.getTotalWithdrawn().subtract(refund);
            wallet.setTotalWithdrawn(newWithdrawn.compareTo(BigDecimal.ZERO) > 0 ? newWithdrawn : BigDecimal.ZERO);
            walletRepository.save(wallet);
            tx.setBalanceAfter(wallet.getAvailableBalance());
        }

        tx.setStatus(normalizedTarget);
        if (auditNote != null) tx.setAuditNote(auditNote.trim());
        tx.setReviewedByName(reviewerName);
        tx.setReviewedAt(LocalDateTime.now());
        WalletTransaction saved = transactionRepository.save(tx);

        User owner = userRepository.findById(saved.getMerchantId()).orElse(null);
        MerchantWallet wallet = walletRepository.findByMerchantId(saved.getMerchantId()).orElse(null);
        return toAccountantWithdrawalItem(saved, owner, wallet);
    }

    private List<AccountantWithdrawalItemResponse> filterWithdrawals(
            LocalDate day,
            Integer month,
            Integer year,
            LocalDate startDate,
            LocalDate endDate,
            String status,
            String search
    ) {
        List<WalletTransaction> raw = transactionRepository.findByTransactionTypeOrderByCreatedAtDesc(TX_TYPE_WITHDRAWAL);
        Set<Long> userIds = raw.stream().map(WalletTransaction::getMerchantId).filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, User> userMap = userRepository.findAllById(userIds).stream().collect(Collectors.toMap(User::getId, u -> u));
        Map<Long, MerchantWallet> walletMap = walletRepository.findByMerchantIdIn(userIds).stream()
                .collect(Collectors.toMap(MerchantWallet::getMerchantId, w -> w, (a, b) -> a));

        String kw = search != null ? search.trim().toLowerCase() : "";
        String stFilter = status != null ? status.trim().toUpperCase() : "ALL";

        return raw.stream()
                .filter(tx -> matchesWithdrawalFilter(tx, day, month, year, startDate, endDate, stFilter))
                .map(tx -> toAccountantWithdrawalItem(tx, userMap.get(tx.getMerchantId()), walletMap.get(tx.getMerchantId())))
                .filter(item -> matchesWithdrawalSearch(item, kw))
                .toList();
    }

    private boolean isRejectedOrFailed(String status) {
        return STATUS_REJECTED.equalsIgnoreCase(status) || STATUS_FAILED.equalsIgnoreCase(status);
    }

    private List<WithdrawalStatsResponse.PeriodBucket> buildNumericBuckets(
            int upperBound,
            java.util.function.IntFunction<String> keyFn,
            java.util.function.IntFunction<String> labelFn,
            Map<Integer, Long> counts,
            Map<Integer, BigDecimal> sums
    ) {
        List<WithdrawalStatsResponse.PeriodBucket> buckets = new ArrayList<>();
        for (int i = 1; i <= upperBound; i++) {
            buckets.add(WithdrawalStatsResponse.PeriodBucket.builder()
                    .key(keyFn.apply(i))
                    .label(labelFn.apply(i))
                    .count(counts.getOrDefault(i, 0L))
                    .totalAmount(sums.getOrDefault(i, BigDecimal.ZERO))
                    .build());
        }
        return buckets;
    }

    private boolean matchesWithdrawalFilter(
            WalletTransaction tx,
            LocalDate day,
            Integer month,
            Integer year,
            LocalDate startDate,
            LocalDate endDate,
            String stFilter
    ) {
        boolean hasDateFilter = day != null || month != null || year != null || startDate != null || endDate != null;
        if (tx.getCreatedAt() == null) {
            return !hasDateFilter && ("ALL".equals(stFilter) || stFilter.isBlank() || stFilter.equalsIgnoreCase(tx.getStatus()));
        }
        LocalDate txDate = tx.getCreatedAt().toLocalDate();
        boolean dateOk = (day == null || txDate.equals(day))
                && (month == null || txDate.getMonthValue() == month)
                && (year == null || txDate.getYear() == year)
                && (startDate == null || !txDate.isBefore(startDate))
                && (endDate == null || !txDate.isAfter(endDate));
        return dateOk && ("ALL".equals(stFilter) || stFilter.isBlank() || stFilter.equalsIgnoreCase(tx.getStatus()));
    }

    private boolean matchesWithdrawalSearch(AccountantWithdrawalItemResponse item, String kw) {
        if (kw.isBlank()) {
            return true;
        }
        return containsIgnoreCase(item.getTransactionCode(), kw)
                || containsIgnoreCase(item.getOwnerName(), kw)
                || containsIgnoreCase(item.getOwnerUsername(), kw)
                || containsIgnoreCase(item.getOwnerPhone(), kw)
                || containsIgnoreCase(item.getBankAccountNumber(), kw)
                || containsIgnoreCase(item.getBankName(), kw)
                || containsIgnoreCase(item.getDescription(), kw);
    }

    private AccountantWithdrawalItemResponse toAccountantWithdrawalItem(WalletTransaction tx, User owner, MerchantWallet wallet) {
        List<String> roles = owner != null && owner.getRoles() != null
                ? owner.getRoles().stream().map(Role::getRoleName).sorted().toList()
                : Collections.emptyList();
        String fallbackBankAccount = wallet != null ? wallet.getBankAccountNumber() : null;
        return AccountantWithdrawalItemResponse.builder()
                .id(tx.getId())
                .merchantId(tx.getMerchantId())
                .walletId(tx.getWalletId())
                .ownerName(owner != null ? owner.getFullName() : "Người dùng #" + tx.getMerchantId())
                .ownerUsername(owner != null ? owner.getUsername() : "")
                .ownerPhone(owner != null ? owner.getPhoneNumber() : "")
                .ownerRoles(roles)
                .transactionCode(tx.getTransactionCode())
                .amount(tx.getAmount())
                .balanceAfter(tx.getBalanceAfter())
                .status(tx.getStatus())
                .referenceCode(tx.getReferenceCode())
                .bankName(wallet != null ? wallet.getBankName() : null)
                .bankAccountNumber(tx.getReferenceCode() != null ? tx.getReferenceCode() : fallbackBankAccount)
                .bankAccountHolder(wallet != null ? wallet.getBankAccountHolder() : null)
                .description(tx.getDescription())
                .auditNote(tx.getAuditNote())
                .reviewedByName(tx.getReviewedByName())
                .reviewedAt(tx.getReviewedAt())
                .createdAt(tx.getCreatedAt())
                .build();
    }

    private boolean containsIgnoreCase(String value, String kw) {
        return value != null && value.toLowerCase().contains(kw);
    }

    private String csvEscape(String s) {
        if (s == null) return "\"\"";
        return "\"" + s.replace("\"", "\"\"") + "\"";
    }

    private WalletTransactionResponse mapToTransactionResponse(WalletTransaction tx) {
        return WalletTransactionResponse.builder()
                .id(tx.getId())
                .merchantId(tx.getMerchantId())
                .transactionCode(tx.getTransactionCode())
                .transactionType(tx.getTransactionType())
                .amount(tx.getAmount())
                .balanceAfter(tx.getBalanceAfter())
                .status(tx.getStatus())
                .referenceCode(tx.getReferenceCode())
                .description(tx.getDescription())
                .auditNote(tx.getAuditNote())
                .reviewedByName(tx.getReviewedByName())
                .reviewedAt(tx.getReviewedAt())
                .createdAt(tx.getCreatedAt())
                .build();
    }

    @Override
    @Transactional
    public PayOsTopupResponse createPayOsTopup(PayOsTopupRequest request, Long driverId, String baseUrl) {
        if (driverId == null) {
            throw new IllegalArgumentException("Không xác định được tài khoản tài xế!");
        }
        if (request == null || request.getAmount() == null || request.getAmount().compareTo(BigDecimal.valueOf(10000)) < 0) {
            throw new IllegalArgumentException("Số tiền nạp tối thiểu là 10,000 VNĐ!");
        }
        User driver = userRepository.findById(driverId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài xế ID: " + driverId));
        boolean isInstantDriver = driver.getRoles() != null && driver.getRoles().stream()
                .anyMatch(r -> "ROLE_INSTANT_DRIVER".equalsIgnoreCase(r.getRoleName()));
        if (!isInstantDriver) {
            throw new AccessDeniedException("Chỉ tài xế Hỏa tốc (ROLE_INSTANT_DRIVER) mới được nạp tiền qua cổng PayOS tài xế!");
        }
        if (!Boolean.TRUE.equals(driver.getIsActive()) || !"APPROVED".equalsIgnoreCase(driver.getApprovalStatus())) {
            throw new AccessDeniedException("Tài khoản tài xế chưa được kích hoạt hoặc chưa được phê duyệt!");
        }
        if (payOS == null || driverWalletTopupRepository == null) {
            throw new ServiceOperationException("Cổng thanh toán PayOS chưa được cấu hình trên hệ thống!");
        }

        String datePart = LocalDate.now().format(DateTimeFormatter.ofPattern("yyyyMMdd"));
        String topupCode = "TOP-" + datePart + "-" + UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase();
        long orderCode = Long.parseLong(String.valueOf(System.currentTimeMillis()).substring(3)
                + String.format("%03d", RandomCodeUtil.nextInt(1000)));
        String description = "Nap vi TX " + (orderCode % 1000000);
        if (description.length() > 25) {
            description = description.substring(0, 25);
        }

        String resolvedBase = resolveHttpBaseUrl(baseUrl);
        String defaultSuccessUrl = resolvedBase + "/api/v1/billing/wallet/payos/callback?topupCode=" + topupCode + "&status=success";
        String defaultCancelUrl = resolvedBase + "/api/v1/billing/wallet/payos/callback?topupCode=" + topupCode + "&status=cancelled";
        String returnUrl = isHttpUrl(request.getReturnUrl()) ? request.getReturnUrl().trim() : defaultSuccessUrl;
        String cancelUrl = isHttpUrl(request.getCancelUrl()) ? request.getCancelUrl().trim() : defaultCancelUrl;

        try {
            CreatePaymentLinkRequest payOsReq = CreatePaymentLinkRequest.builder()
                    .orderCode(orderCode)
                    .amount(request.getAmount().longValue())
                    .description(description)
                    .returnUrl(returnUrl)
                    .cancelUrl(cancelUrl)
                    .build();
            CreatePaymentLinkResponse payOsRes = payOS.paymentRequests().create(payOsReq);

            DriverWalletTopup topup = DriverWalletTopup.builder()
                    .topupCode(topupCode)
                    .driverId(driverId)
                    .amount(request.getAmount())
                    .status(STATUS_PENDING)
                    .payosOrderCode(orderCode)
                    .payosPaymentLinkId(payOsRes.getPaymentLinkId())
                    .checkoutUrl(payOsRes.getCheckoutUrl())
                    .qrCode(payOsRes.getQrCode())
                    .build();
            driverWalletTopupRepository.save(topup);

            return PayOsTopupResponse.builder()
                    .topupCode(topupCode)
                    .orderCode(orderCode)
                    .amount(request.getAmount())
                    .description(description)
                    .checkoutUrl(payOsRes.getCheckoutUrl())
                    .qrCode(payOsRes.getQrCode())
                    .accountName(payOsRes.getAccountName())
                    .accountNumber(payOsRes.getAccountNumber())
                    .bin(payOsRes.getBin())
                    .status(STATUS_PENDING)
                    .build();
        } catch (Exception e) {
            log.error("[PayOS Driver Top-up] Lỗi khởi tạo link thanh toán cho tài xế #{}: {}", driverId, e.getMessage(), e);
            throw new ServiceOperationException("Không thể tạo giao dịch PayOS: " + e.getMessage(), e);
        }
    }

    @Override
    @Transactional
    public PayOsTopupResponse getPayOsTopupStatus(String topupCode, Long callerId, boolean isAdmin) {
        if (driverWalletTopupRepository == null) {
            throw new ServiceOperationException("Chức năng nạp tiền PayOS chưa sẵn sàng!");
        }
        DriverWalletTopup topup = driverWalletTopupRepository.findByTopupCode(topupCode)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy giao dịch nạp tiền: " + topupCode));

        if (!isAdmin && !Objects.equals(topup.getDriverId(), callerId)) {
            throw new AccessDeniedException("Bạn không có quyền tra cứu giao dịch nạp tiền của tài xế khác!");
        }

        if (STATUS_PENDING.equalsIgnoreCase(topup.getStatus()) && topup.getPayosOrderCode() != null && payOS != null) {
            try {
                PaymentLink link = payOS.paymentRequests().get(topup.getPayosOrderCode());
                if (link != null && link.getStatus() != null) {
                    if (PaymentLinkStatus.PAID.equals(link.getStatus())) {
                        completePayOsTopup(topup.getTopupCode(), "PayOS Status Check");
                        topup = driverWalletTopupRepository.findByTopupCode(topupCode).orElse(topup);
                    } else if (PaymentLinkStatus.CANCELLED.equals(link.getStatus())) {
                        topup.setStatus("CANCELLED");
                        topup = driverWalletTopupRepository.save(topup);
                    } else if ("EXPIRED".equalsIgnoreCase(link.getStatus().name())) {
                        topup.setStatus("EXPIRED");
                        topup = driverWalletTopupRepository.save(topup);
                    }
                }
            } catch (Exception e) {
                log.warn("Không thể kiểm tra trạng thái PayOS orderCode={}: {}", topup.getPayosOrderCode(), e.getMessage());
            }
        }

        return PayOsTopupResponse.builder()
                .topupCode(topup.getTopupCode())
                .orderCode(topup.getPayosOrderCode())
                .amount(topup.getAmount())
                .checkoutUrl(topup.getCheckoutUrl())
                .qrCode(topup.getQrCode())
                .status(topup.getStatus())
                .build();
    }

    @Override
    @Transactional
    public Map<String, Object> handlePayOsTopupWebhook(Webhook webhook) {
        if (payOS == null) {
            throw new ServiceOperationException("PayOS chưa được cấu hình trên hệ thống!");
        }
        try {
            WebhookData data = payOS.webhooks().verify(webhook);
            if (data != null && ("00".equals(data.getCode()) || "success".equalsIgnoreCase(data.getDesc()))) {
                Long orderCode = data.getOrderCode();
                if (orderCode != null) {
                    boolean handled = completePayOsTopupByOrderCode(orderCode, "PayOS Webhook");
                    if (!handled && cashSubmissionRepository != null) {
                        cashSubmissionRepository.findByPayosOrderCode(orderCode).ifPresent(sub -> {
                            if (!STATUS_COMPLETED.equalsIgnoreCase(sub.getStatus())) {
                                sub.setStatus(STATUS_COMPLETED);
                                sub.setAmountPaid(sub.getTotalAmount());
                                sub.setPaidAt(LocalDateTime.now());
                                cashSubmissionRepository.save(sub);
                            }
                        });
                    }
                }
            }
            Map<String, Object> res = new HashMap<>();
            res.put("success", true);
            return res;
        } catch (Exception e) {
            log.error("[PayOS Driver Webhook] Xác thực chữ ký PayOS thất bại: {}", e.getMessage(), e);
            throw new ServiceOperationException("Xác thực chữ ký Webhook PayOS thất bại: " + e.getMessage(), e);
        }
    }

    @Override
    @Transactional
    public boolean completePayOsTopupByOrderCode(Long payosOrderCode, String source) {
        if (payosOrderCode == null || driverWalletTopupRepository == null) {
            return false;
        }
        Optional<DriverWalletTopup> topupOpt = driverWalletTopupRepository.findByPayosOrderCode(payosOrderCode);
        if (topupOpt.isEmpty()) {
            return false;
        }
        completePayOsTopup(topupOpt.get().getTopupCode(), source);
        return true;
    }

    private void completePayOsTopup(String topupCode, String source) {
        if (driverWalletTopupRepository == null || topupCode == null) {
            return;
        }
        DriverWalletTopup topup = driverWalletTopupRepository.findByTopupCodeForUpdate(topupCode)
                .or(() -> driverWalletTopupRepository.findByTopupCode(topupCode))
                .orElse(null);
        if (topup == null) {
            return;
        }
        if (STATUS_COMPLETED.equalsIgnoreCase(topup.getStatus())) {
            return;
        }
        topup.setStatus(STATUS_COMPLETED);
        topup.setPaidAt(LocalDateTime.now());
        driverWalletTopupRepository.save(topup);

        creditWallet(
                topup.getDriverId(),
                topup.getAmount(),
                "DEPOSIT",
                topup.getTopupCode(),
                "Nạp tiền ví tài xế qua PayOS VietQR #" + topup.getTopupCode() + " (" + source + ")"
        );
    }

    private String resolveHttpBaseUrl(String baseUrl) {
        if (isHttpUrl(baseUrl)) {
            return baseUrl.trim().replaceAll("/+$", "");
        }
        if (isHttpUrl(publicBaseUrl)) {
            return publicBaseUrl.trim().replaceAll("/+$", "");
        }
        return "https://rikkei-avatar.online";
    }

    private boolean isHttpUrl(String url) {
        if (url == null || url.isBlank()) {
            return false;
        }
        String lower = url.trim().toLowerCase();
        return lower.startsWith("http://") || lower.startsWith("https://");
    }

    @Override
    @Transactional(readOnly = true)
    public DriverEarningsStatsResponse getDriverEarningsStats(Long driverId, String period, LocalDate anchorDate) {
        if (driverId == null) {
            throw new IllegalArgumentException("Không xác định được tài xế!");
        }
        LocalDate anchor = anchorDate != null ? anchorDate : LocalDate.now();
        String normPeriod = (period == null || period.isBlank()) ? "MONTH" : period.trim().toUpperCase();
        if (!Set.of("DAY", "WEEK", "MONTH", "YEAR").contains(normPeriod)) {
            throw new IllegalArgumentException("Chu kỳ thống kê không hợp lệ (hỗ trợ DAY, WEEK, MONTH, YEAR): " + period);
        }

        List<Order> completedOrders = orderRepository.findByInstantDriverIdAndServiceTypeAndCurrentStatusIn(
                driverId, "INSTANT", List.of("DELIVERED", "RETURNED"));
        if (completedOrders == null) {
            completedOrders = Collections.emptyList();
        }

        LocalDate weekStart = anchor.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        LocalDate weekEnd = weekStart.plusDays(6);

        LocalDate rangeStart;
        LocalDate rangeEnd;
        switch (normPeriod) {
            case "DAY" -> {
                rangeStart = anchor;
                rangeEnd = anchor;
            }
            case "WEEK" -> {
                rangeStart = weekStart;
                rangeEnd = weekEnd;
            }
            case "YEAR" -> {
                rangeStart = LocalDate.of(anchor.getYear(), 1, 1);
                rangeEnd = LocalDate.of(anchor.getYear(), 12, 31);
            }
            default -> {
                YearMonth ym = YearMonth.from(anchor);
                rangeStart = ym.atDay(1);
                rangeEnd = ym.atEndOfMonth();
            }
        }

        BigDecimal todayEarnings = BigDecimal.ZERO;
        BigDecimal weekEarnings = BigDecimal.ZERO;
        BigDecimal monthEarnings = BigDecimal.ZERO;
        BigDecimal yearEarnings = BigDecimal.ZERO;

        BigDecimal periodGross = BigDecimal.ZERO;
        BigDecimal periodCommission = BigDecimal.ZERO;
        BigDecimal periodNet = BigDecimal.ZERO;
        BigDecimal periodOnline = BigDecimal.ZERO;
        BigDecimal periodCashNet = BigDecimal.ZERO;
        long periodCompletedCount = 0;
        long periodReturnedCount = 0;

        Map<Integer, BucketAcc> bucketAccs = new LinkedHashMap<>();
        initEarningsBuckets(bucketAccs, normPeriod, anchor, weekStart);

        for (Order o : completedOrders) {
            LocalDateTime ts = resolveInstantOrderTimestamp(o);
            if (ts == null) {
                continue;
            }
            LocalDate orderDate = ts.toLocalDate();
            BigDecimal gross = safeAmount(o.getShippingFee());
            BigDecimal commission = (o.getDriverCommissionAmount() != null && o.getDriverCommissionAmount().compareTo(BigDecimal.ZERO) > 0)
                    ? o.getDriverCommissionAmount()
                    : gross.multiply(new BigDecimal("0.20")).setScale(0, RoundingMode.HALF_UP);
            BigDecimal net = gross.subtract(commission).max(BigDecimal.ZERO);

            if (orderDate.equals(anchor)) {
                todayEarnings = todayEarnings.add(net);
            }
            if (!orderDate.isBefore(weekStart) && !orderDate.isAfter(weekEnd)) {
                weekEarnings = weekEarnings.add(net);
            }
            if (orderDate.getYear() == anchor.getYear() && orderDate.getMonthValue() == anchor.getMonthValue()) {
                monthEarnings = monthEarnings.add(net);
            }
            if (orderDate.getYear() == anchor.getYear()) {
                yearEarnings = yearEarnings.add(net);
            }

            if (!orderDate.isBefore(rangeStart) && !orderDate.isAfter(rangeEnd)) {
                periodGross = periodGross.add(gross);
                periodCommission = periodCommission.add(commission);
                periodNet = periodNet.add(net);

                String pm = o.getPaymentMethod() != null ? o.getPaymentMethod().trim().toUpperCase() : "CASH";
                if ("ONLINE".equals(pm) || "WALLET".equals(pm)) {
                    periodOnline = periodOnline.add(net);
                } else {
                    periodCashNet = periodCashNet.add(net);
                }

                boolean isReturned = "RETURNED".equalsIgnoreCase(o.getCurrentStatus());
                if (isReturned) {
                    periodReturnedCount++;
                } else {
                    periodCompletedCount++;
                }

                int bucketIdx = switch (normPeriod) {
                    case "DAY" -> ts.getHour();
                    case "WEEK" -> orderDate.getDayOfWeek().getValue();
                    case "YEAR" -> orderDate.getMonthValue();
                    default -> orderDate.getDayOfMonth();
                };
                BucketAcc acc = bucketAccs.get(bucketIdx);
                if (acc != null) {
                    acc.gross = acc.gross.add(gross);
                    acc.commission = acc.commission.add(commission);
                    acc.net = acc.net.add(net);
                    if (isReturned) {
                        acc.returnedCount++;
                    } else {
                        acc.completedCount++;
                    }
                }
            }
        }

        List<WalletTransaction> txs = transactionRepository.findByMerchantIdOrderByCreatedAtDesc(driverId);
        BigDecimal totalDeposited = BigDecimal.ZERO;
        BigDecimal totalWithdrawn = BigDecimal.ZERO;
        BigDecimal walletEarningTxSum = BigDecimal.ZERO;
        BigDecimal walletCommissionTxSum = BigDecimal.ZERO;

        if (txs != null) {
            for (WalletTransaction tx : txs) {
                if (tx.getCreatedAt() == null || !STATUS_COMPLETED.equalsIgnoreCase(tx.getStatus())) {
                    continue;
                }
                LocalDate txDate = tx.getCreatedAt().toLocalDate();
                if (txDate.isBefore(rangeStart) || txDate.isAfter(rangeEnd)) {
                    continue;
                }
                BigDecimal amt = safeAmount(tx.getAmount());
                String type = tx.getTransactionType() != null ? tx.getTransactionType().trim().toUpperCase() : "";
                switch (type) {
                    case "DEPOSIT" -> totalDeposited = totalDeposited.add(amt);
                    case "WITHDRAWAL" -> totalWithdrawn = totalWithdrawn.add(amt);
                    case "INSTANT_EARNING" -> walletEarningTxSum = walletEarningTxSum.add(amt);
                    case "INSTANT_COMMISSION_DEDUCT" -> walletCommissionTxSum = walletCommissionTxSum.add(amt);
                    default -> {
                    }
                }
            }
        }

        List<DriverEarningsStatsResponse.EarningsBucketDto> buckets = bucketAccs.values().stream()
                .map(b -> DriverEarningsStatsResponse.EarningsBucketDto.builder()
                        .key(b.key)
                        .label(b.label)
                        .grossShippingFee(b.gross)
                        .commissionAmount(b.commission)
                        .netEarnings(b.net)
                        .completedCount(b.completedCount)
                        .returnedCount(b.returnedCount)
                        .build())
                .toList();

        return DriverEarningsStatsResponse.builder()
                .period(normPeriod)
                .anchorDate(anchor)
                .todayEarnings(todayEarnings)
                .weekEarnings(weekEarnings)
                .monthEarnings(monthEarnings)
                .yearEarnings(yearEarnings)
                .periodGrossShippingFee(periodGross)
                .periodCommissionAmount(periodCommission)
                .periodNetEarnings(periodNet)
                .periodOnlineEarnings(periodOnline)
                .periodCashNetEarnings(periodCashNet)
                .periodCompletedCount(periodCompletedCount)
                .periodReturnedCount(periodReturnedCount)
                .periodTotalDeposited(totalDeposited)
                .periodTotalWithdrawn(totalWithdrawn)
                .periodWalletEarningTxSum(walletEarningTxSum)
                .periodWalletCommissionTxSum(walletCommissionTxSum)
                .buckets(buckets)
                .build();
    }

    private LocalDateTime resolveInstantOrderTimestamp(Order o) {
        if (o.getDeliveredAt() != null) return o.getDeliveredAt();
        if (o.getUpdatedAt() != null) return o.getUpdatedAt();
        return o.getCreatedAt();
    }

    private void initEarningsBuckets(Map<Integer, BucketAcc> map, String period, LocalDate anchor, LocalDate weekStart) {
        switch (period) {
            case "DAY" -> {
                for (int h = 0; h < 24; h++) {
                    String k = String.format("%02d", h);
                    map.put(h, new BucketAcc(k, k + "h"));
                }
            }
            case "WEEK" -> {
                String[] labels = {"T2", "T3", "T4", "T5", "T6", "T7", "CN"};
                for (int d = 1; d <= 7; d++) {
                    LocalDate day = weekStart.plusDays(d - 1L);
                    map.put(d, new BucketAcc(day.toString(), labels[d - 1]));
                }
            }
            case "YEAR" -> {
                for (int m = 1; m <= 12; m++) {
                    map.put(m, new BucketAcc(String.format("%04d-%02d", anchor.getYear(), m), "T" + m));
                }
            }
            default -> {
                int daysInMonth = YearMonth.from(anchor).lengthOfMonth();
                for (int d = 1; d <= daysInMonth; d++) {
                    LocalDate day = LocalDate.of(anchor.getYear(), anchor.getMonthValue(), d);
                    map.put(d, new BucketAcc(day.toString(), String.format("%02d/%02d", d, anchor.getMonthValue())));
                }
            }
        }
    }

    private static final class BucketAcc {
        final String key;
        final String label;
        BigDecimal gross = BigDecimal.ZERO;
        BigDecimal commission = BigDecimal.ZERO;
        BigDecimal net = BigDecimal.ZERO;
        long completedCount = 0;
        long returnedCount = 0;

        BucketAcc(String key, String label) {
            this.key = key;
            this.label = label;
        }
    }
}
