package vn.rikkei.post.service;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import vn.rikkei.post.dto.billing.*;

import java.math.BigDecimal;
import java.time.LocalDate;

public interface BillingService {

    WalletResponse getMerchantWallet(Long merchantId);

    WalletResponse updateWalletBank(Long merchantId, String bankName, String bankAccountNumber, String bankAccountHolder);

    ReconciliationSheetResponse createReconciliationSheet(CreateReconciliationRequest request, Long currentUserId);

    ReconciliationDetailResponse getSheetDetail(Long sheetId);

    ReconciliationDetailResponse getSheetDetailByCode(String sheetCode);

    Page<ReconciliationSheetResponse> getReconciliationSheets(Long merchantId, String status, Pageable pageable);

    ReconciliationSheetResponse approveAndPayout(Long sheetId, ApprovePayoutRequest request, Long currentUserId);

    WalletTransactionResponse requestWithdrawal(WithdrawalRequest request, Long merchantId);

    WalletTransactionResponse depositForDriver(DepositRequest request, Long driverId);

    Page<WalletTransactionResponse> getWalletTransactions(Long merchantId, Pageable pageable);

    String exportReconciliationCsv(Long sheetId);

    WalletTransactionResponse creditWallet(Long userId, BigDecimal amount, String transactionType, String referenceCode, String description);

    Page<AccountantWithdrawalItemResponse> getAccountantWithdrawals(
            LocalDate day,
            Integer month,
            Integer year,
            LocalDate startDate,
            LocalDate endDate,
            String status,
            String search,
            Pageable pageable
    );

    WithdrawalStatsResponse getAccountantWithdrawalStats(LocalDate day, Integer month, Integer year);

    String exportAccountantWithdrawalsCsv(
            LocalDate day,
            Integer month,
            Integer year,
            LocalDate startDate,
            LocalDate endDate,
            String status,
            String search
    );

    AccountantWithdrawalItemResponse updateWithdrawalStatus(Long transactionId, String status, String auditNote, String reviewerName);

    PayOsTopupResponse createPayOsTopup(PayOsTopupRequest request, Long driverId, String baseUrl);

    PayOsTopupResponse getPayOsTopupStatus(String topupCode, Long callerId, boolean isAdmin);

    java.util.Map<String, Object> handlePayOsTopupWebhook(vn.payos.model.webhooks.Webhook webhook);

    boolean completePayOsTopupByOrderCode(Long payosOrderCode, String source);

    DriverEarningsStatsResponse getDriverEarningsStats(Long driverId, String period, LocalDate anchorDate);
}
