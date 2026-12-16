package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.rikkei.post.dto.billing.*;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.service.BillingService;
import vn.rikkei.post.service.EmailService;
import vn.rikkei.post.service.WebSocketNotificationService;
import vn.rikkei.post.util.RandomCodeUtil;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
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
                    .filter(o -> "DELIVERED".equalsIgnoreCase(o.getCurrentStatus()))
                    .filter(o -> !Boolean.TRUE.equals(o.getIsReconciled()))
                    .toList();
        }
        return orderRepository.findByMerchantIdAndCurrentStatusAndIsReconciledFalse(targetMerchantId, "DELIVERED");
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
        MerchantWallet wallet = getOrCreateWallet(sheet.getMerchantId());
        BigDecimal net = sheet.getNetPayout();

        wallet.setHoldingCodBalance(wallet.getHoldingCodBalance().subtract(net).max(BigDecimal.ZERO));
        wallet.setAvailableBalance(wallet.getAvailableBalance().add(net));
        walletRepository.save(wallet);

        // Tạo WalletTransaction
        String txCode = "TX-PAY-" + System.currentTimeMillis();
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
        MerchantWallet wallet = getOrCreateWallet(merchantId);

        if (wallet.getAvailableBalance().compareTo(request.getAmount()) < 0) {
            throw new IllegalArgumentException("Số dư khả dụng không đủ để rút tiền! Số dư hiện tại: " + wallet.getAvailableBalance() + " đ");
        }

        wallet.setAvailableBalance(wallet.getAvailableBalance().subtract(request.getAmount()));
        wallet.setTotalWithdrawn(wallet.getTotalWithdrawn().add(request.getAmount()));
        walletRepository.save(wallet);

        String txCode = "TX-WTD-" + System.currentTimeMillis();
        WalletTransaction tx = WalletTransaction.builder()
                .merchantId(merchantId)
                .walletId(wallet.getId())
                .transactionCode(txCode)
                .transactionType(TX_TYPE_WITHDRAWAL)
                .amount(request.getAmount())
                .balanceAfter(wallet.getAvailableBalance())
                .status(STATUS_COMPLETED)
                .referenceCode(request.getBankAccountNumber() != null ? request.getBankAccountNumber() : wallet.getBankAccountNumber())
                .description("Rút tiền về tài khoản ngân hàng " + (request.getBankName() != null ? request.getBankName() : wallet.getBankName())
                        + " - STK: " + (request.getBankAccountNumber() != null ? request.getBankAccountNumber() : wallet.getBankAccountNumber()))
                .build();

        WalletTransaction savedTx = transactionRepository.save(tx);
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

        MerchantWallet wallet = getOrCreateWallet(userId);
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

        String prefix = "SALARY_PAYOUT".equalsIgnoreCase(transactionType) ? "TX-SAL-" : "TX-CRD-";
        String txCode = prefix + System.currentTimeMillis() + "-" + RandomCodeUtil.nextInt(100, 1000);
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
}
