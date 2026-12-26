package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.rikkei.post.dto.dispatch.InstantOrderCompletedEvent;
import vn.rikkei.post.entity.MerchantWallet;
import vn.rikkei.post.entity.Order;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.entity.WalletTransaction;
import vn.rikkei.post.repository.MerchantWalletRepository;
import vn.rikkei.post.repository.OrderRepository;
import vn.rikkei.post.repository.UserRepository;
import vn.rikkei.post.repository.WalletTransactionRepository;
import vn.rikkei.post.service.InstantSettlementService;
import vn.rikkei.post.service.RedisService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class InstantSettlementServiceImpl implements InstantSettlementService {

    private static final String TX_INSTANT_EARNING = "INSTANT_EARNING";
    private static final String TX_INSTANT_COMMISSION_DEDUCT = "INSTANT_COMMISSION_DEDUCT";
    private static final String TX_COMPANY_COMMISSION_INCOME = "COMPANY_COMMISSION_INCOME";

    private final OrderRepository orderRepository;
    private final UserRepository userRepository;
    private final MerchantWalletRepository walletRepository;
    private final WalletTransactionRepository transactionRepository;

    @Autowired(required = false)
    private RedisService redisService;

    @Override
    @Transactional
    public void settleCompletedOrder(InstantOrderCompletedEvent event) {
        if (event == null || (event.getOrderId() == null && (event.getTrackingCode() == null || event.getTrackingCode().isBlank()))) {
            log.warn("Bỏ qua sự kiện instant-order-completed không hợp lệ: thiếu orderId và trackingCode");
            return;
        }

        Order order = resolveOrder(event);
        String trackingCode = (order != null && order.getTrackingCode() != null)
                ? order.getTrackingCode()
                : event.getTrackingCode();
        if (trackingCode == null || trackingCode.isBlank()) {
            log.warn("Không xác định được trackingCode cho sự kiện thanh toán Hỏa tốc: orderId={}", event.getOrderId());
            return;
        }

        Long driverId = (order != null && order.getInstantDriverId() != null)
                ? order.getInstantDriverId()
                : event.getDriverId();

        BigDecimal shippingFee = (order != null && order.getShippingFee() != null)
                ? order.getShippingFee()
                : (event.getShippingFee() != null ? event.getShippingFee() : BigDecimal.ZERO);

        BigDecimal commission;
        if (order != null && order.getDriverCommissionAmount() != null && order.getDriverCommissionAmount().compareTo(BigDecimal.ZERO) > 0) {
            commission = order.getDriverCommissionAmount();
        } else if (order == null && event.getDriverCommissionAmount() != null && event.getDriverCommissionAmount().compareTo(BigDecimal.ZERO) > 0) {
            commission = event.getDriverCommissionAmount();
        } else {
            commission = shippingFee.multiply(new BigDecimal("0.20")).setScale(0, RoundingMode.HALF_UP);
        }

        BigDecimal driverNet = shippingFee.subtract(commission).max(BigDecimal.ZERO);
        String rawPaymentMethod = (order != null && order.getPaymentMethod() != null)
                ? order.getPaymentMethod()
                : event.getPaymentMethod();
        String pm = rawPaymentMethod != null ? rawPaymentMethod.trim().toUpperCase() : "CASH";
        boolean isOnlineOrWallet = "ONLINE".equals(pm) || "WALLET".equals(pm);
        String driverTxType = isOnlineOrWallet ? TX_INSTANT_EARNING : TX_INSTANT_COMMISSION_DEDUCT;
        String refCode = "INSTANT-" + trackingCode;

        // 1. Quyết toán ví Tài xế (idempotent theo referenceCode + transactionType)
        if (driverId != null && !transactionRepository.existsByReferenceCodeAndTransactionType(refCode, driverTxType)) {
            MerchantWallet driverWallet = getOrCreateWalletForUpdate(driverId);
            BigDecimal txAmount;
            String desc;
            if (isOnlineOrWallet) {
                driverWallet.setAvailableBalance(driverWallet.getAvailableBalance().add(driverNet));
                txAmount = driverNet;
                desc = "Nhận 80% cước đơn Hỏa tốc thanh toán " + pm + " #" + trackingCode;
            } else {
                driverWallet.setAvailableBalance(driverWallet.getAvailableBalance().subtract(commission));
                txAmount = commission;
                desc = "Khấu trừ 20% chiết khấu công ty đơn Hỏa tốc thu tiền mặt (CASH) #" + trackingCode;
            }
            driverWallet = walletRepository.save(driverWallet);

            transactionRepository.save(WalletTransaction.builder()
                    .merchantId(driverId)
                    .walletId(driverWallet.getId())
                    .transactionCode(generateTxCode("INS"))
                    .transactionType(driverTxType)
                    .amount(txAmount)
                    .balanceAfter(driverWallet.getAvailableBalance())
                    .status("COMPLETED")
                    .referenceCode(refCode)
                    .description(desc)
                    .reviewedByName("AUTO_SYSTEM")
                    .reviewedAt(LocalDateTime.now())
                    .build());
        }

        // 2. Quyết toán ví Công ty / Admin (20% hoa hồng, idempotent)
        User companyAdmin = resolveCompanyAdmin();
        if (companyAdmin != null && !transactionRepository.existsByReferenceCodeAndTransactionType(refCode, TX_COMPANY_COMMISSION_INCOME)) {
            MerchantWallet companyWallet = getOrCreateWalletForUpdate(companyAdmin.getId());
            companyWallet.setAvailableBalance(companyWallet.getAvailableBalance().add(commission));
            companyWallet = walletRepository.save(companyWallet);

            transactionRepository.save(WalletTransaction.builder()
                    .merchantId(companyAdmin.getId())
                    .walletId(companyWallet.getId())
                    .transactionCode(generateTxCode("COM"))
                    .transactionType(TX_COMPANY_COMMISSION_INCOME)
                    .amount(commission)
                    .balanceAfter(companyWallet.getAvailableBalance())
                    .status("COMPLETED")
                    .referenceCode(refCode)
                    .description("Thu 20% hoa hồng đơn Hỏa tốc #" + trackingCode + " (" + pm + ")")
                    .reviewedByName("AUTO_SYSTEM")
                    .reviewedAt(LocalDateTime.now())
                    .build());
        }

        if (redisService != null) {
            try {
                redisService.evictAccountantDashboardCache();
            } catch (Exception e) {
                log.warn("Không thể xóa cache dashboard kế toán: {}", e.getMessage());
            }
        }
    }

    private Order resolveOrder(InstantOrderCompletedEvent event) {
        if (event.getOrderId() != null) {
            Optional<Order> byId = orderRepository.findById(event.getOrderId());
            if (byId.isPresent()) {
                return byId.get();
            }
        }
        if (event.getTrackingCode() != null && !event.getTrackingCode().isBlank()) {
            return orderRepository.findByTrackingCode(event.getTrackingCode()).orElse(null);
        }
        return null;
    }

    private User resolveCompanyAdmin() {
        Optional<User> rikkeiAdmin = userRepository.findByUsername("admin_rikkei");
        if (rikkeiAdmin.isPresent()) {
            return rikkeiAdmin.get();
        }
        return userRepository.findByRoles_RoleName("ROLE_ADMIN").stream()
                .findFirst()
                .orElse(null);
    }

    private MerchantWallet getOrCreateWalletForUpdate(Long userId) {
        Optional<MerchantWallet> locked = walletRepository.findByMerchantIdForUpdate(userId);
        if (locked != null && locked.isPresent()) {
            return locked.get();
        }
        return walletRepository.findByMerchantId(userId).orElseGet(() -> {
            User owner = userRepository.findById(userId).orElse(null);
            return walletRepository.save(MerchantWallet.builder()
                    .merchantId(userId)
                    .availableBalance(BigDecimal.ZERO)
                    .holdingCodBalance(BigDecimal.ZERO)
                    .totalWithdrawn(BigDecimal.ZERO)
                    .bankName("Ví nội bộ Rikkei Post")
                    .bankAccountNumber(owner != null && owner.getPhoneNumber() != null ? owner.getPhoneNumber() : "RKP" + userId)
                    .bankAccountHolder(owner != null && owner.getFullName() != null ? owner.getFullName() : "USER #" + userId)
                    .build());
        });
    }

    private String generateTxCode(String prefix) {
        return "TX-" + prefix + "-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12).toUpperCase();
    }
}
