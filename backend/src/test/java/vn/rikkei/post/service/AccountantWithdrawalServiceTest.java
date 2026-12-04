package vn.rikkei.post.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import vn.rikkei.post.dto.billing.AccountantWithdrawalItemResponse;
import vn.rikkei.post.dto.billing.WithdrawalStatsResponse;
import vn.rikkei.post.entity.MerchantWallet;
import vn.rikkei.post.entity.Role;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.entity.WalletTransaction;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.service.impl.BillingServiceImpl;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AccountantWithdrawalServiceTest {

    @Mock private MerchantWalletRepository walletRepository;
    @Mock private ReconciliationSheetRepository sheetRepository;
    @Mock private ReconciliationItemRepository itemRepository;
    @Mock private WalletTransactionRepository transactionRepository;
    @Mock private OrderRepository orderRepository;
    @Mock private UserRepository userRepository;
    @Mock private EmailService emailService;
    @Mock private WebSocketNotificationService webSocketNotificationService;

    @InjectMocks
    private BillingServiceImpl billingService;

    private List<WalletTransaction> sampleWithdrawals() {
        WalletTransaction t1 = WalletTransaction.builder()
                .id(1L).merchantId(1L).walletId(10L)
                .transactionCode("TX-WTD-1001").transactionType("WITHDRAWAL")
                .amount(BigDecimal.valueOf(1000000)).balanceAfter(BigDecimal.valueOf(500000))
                .status("COMPLETED").referenceCode("999988887777")
                .description("Rút tiền về MB Bank - STK: 999988887777")
                .createdAt(LocalDateTime.of(2026, 12, 3, 9, 30))
                .build();
        WalletTransaction t2 = WalletTransaction.builder()
                .id(2L).merchantId(9L).walletId(20L)
                .transactionCode("TX-WTD-1002").transactionType("WITHDRAWAL")
                .amount(BigDecimal.valueOf(500000)).balanceAfter(BigDecimal.valueOf(1500000))
                .status("COMPLETED").referenceCode("111122223333")
                .description("Rút tiền về VCB - STK: 111122223333")
                .createdAt(LocalDateTime.of(2026, 12, 1, 14, 0))
                .build();
        WalletTransaction t3 = WalletTransaction.builder()
                .id(3L).merchantId(1L).walletId(10L)
                .transactionCode("TX-WTD-1003").transactionType("WITHDRAWAL")
                .amount(BigDecimal.valueOf(2000000)).balanceAfter(BigDecimal.valueOf(3000000))
                .status("PENDING").referenceCode("999988887777")
                .description("Rút tiền chờ xác nhận")
                .createdAt(LocalDateTime.of(2026, 11, 20, 10, 0))
                .build();
        return List.of(t1, t2, t3);
    }

    @Test
    @DisplayName("Thống kê rút tiền tổng hợp chuẩn xác theo Ngày, Tháng, Năm và 12 tháng trong năm")
    void getAccountantWithdrawalStats_ShouldAggregateDayMonthYear() {
        when(transactionRepository.findByTransactionTypeOrderByCreatedAtDesc("WITHDRAWAL"))
                .thenReturn(sampleWithdrawals());

        WithdrawalStatsResponse stats = billingService.getAccountantWithdrawalStats(
                LocalDate.of(2026, 12, 3), 12, 2026
        );

        assertEquals(0, BigDecimal.valueOf(1000000).compareTo(stats.getDayTotalAmount()));
        assertEquals(1L, stats.getDayCount());
        assertEquals(0, BigDecimal.valueOf(1500000).compareTo(stats.getMonthTotalAmount()));
        assertEquals(2L, stats.getMonthCount());
        assertEquals(0, BigDecimal.valueOf(3500000).compareTo(stats.getYearTotalAmount()));
        assertEquals(3L, stats.getYearCount());
        assertEquals(2L, stats.getUniqueUsersCount());
        assertEquals(12, stats.getMonthlyBreakdownInYear().size());
        assertEquals(31, stats.getDailyBreakdownInMonth().size());
    }

    @Test
    @DisplayName("Lọc lịch sử rút tiền kế toán trả về đầy đủ thông tin chủ ví, SĐT, ngân hàng và lọc được theo tháng/từ khóa")
    void getAccountantWithdrawals_ShouldEnrichOwnerAndFilter() {
        when(transactionRepository.findByTransactionTypeOrderByCreatedAtDesc("WITHDRAWAL"))
                .thenReturn(sampleWithdrawals());
        when(userRepository.findAllById(any())).thenReturn(List.of(
                User.builder().id(1L).username("merchant_demo").fullName("Chủ Shop Demo").phoneNumber("0901112222")
                        .roles(Set.of(Role.builder().roleName("ROLE_MERCHANT").build())).build(),
                User.builder().id(9L).username("shipper_duytan").fullName("Shipper Duy Tân").phoneNumber("0903334444")
                        .roles(Set.of(Role.builder().roleName("ROLE_SHIPPER").build())).build()
        ));
        when(walletRepository.findByMerchantIdIn(any())).thenReturn(List.of(
                MerchantWallet.builder().merchantId(1L).bankName("MB Bank").bankAccountNumber("999988887777").bankAccountHolder("CHU SHOP DEMO").build(),
                MerchantWallet.builder().merchantId(9L).bankName("Vietcombank").bankAccountNumber("111122223333").bankAccountHolder("SHIPPER DUY TAN").build()
        ));

        Page<AccountantWithdrawalItemResponse> page = billingService.getAccountantWithdrawals(
                null, 12, 2026, null, null, "ALL", "Shipper", PageRequest.of(0, 10)
        );

        assertEquals(1, page.getTotalElements());
        AccountantWithdrawalItemResponse item = page.getContent().get(0);
        assertEquals("TX-WTD-1002", item.getTransactionCode());
        assertEquals("Shipper Duy Tân", item.getOwnerName());
        assertEquals("Vietcombank", item.getBankName());
    }

    @Test
    @DisplayName("Kế toán từ chối giao dịch rút tiền sẽ hoàn tiền lại ví 1 lần duy nhất (idempotent)")
    void updateWithdrawalStatus_RejectShouldRefundOnceAndPreventDoubleRefund() {
        WalletTransaction tx = WalletTransaction.builder()
                .id(3L).merchantId(1L).walletId(10L)
                .transactionCode("TX-WTD-1003").transactionType("WITHDRAWAL")
                .amount(BigDecimal.valueOf(2000000)).balanceAfter(BigDecimal.valueOf(3000000))
                .status("PENDING")
                .build();
        MerchantWallet wallet = MerchantWallet.builder()
                .id(10L).merchantId(1L)
                .availableBalance(BigDecimal.valueOf(3000000))
                .totalWithdrawn(BigDecimal.valueOf(2000000))
                .build();

        when(transactionRepository.findById(3L)).thenReturn(Optional.of(tx));
        when(walletRepository.findByMerchantId(1L)).thenReturn(Optional.of(wallet));
        when(transactionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.findById(1L)).thenReturn(Optional.empty());

        AccountantWithdrawalItemResponse res = billingService.updateWithdrawalStatus(
                3L, "REJECTED", "Sai số tài khoản ngân hàng", "Kế Toán Trưởng"
        );

        assertEquals("REJECTED", res.getStatus());
        assertEquals(0, BigDecimal.valueOf(5000000).compareTo(wallet.getAvailableBalance()));
        assertEquals(0, BigDecimal.ZERO.compareTo(wallet.getTotalWithdrawn()));

        // Từ chối lần 2 phải báo lỗi để chống hoàn tiền trùng
        assertThrows(IllegalStateException.class, () ->
                billingService.updateWithdrawalStatus(3L, "REJECTED", "Thử hoàn lại", "Kế Toán Trưởng")
        );
    }
}
