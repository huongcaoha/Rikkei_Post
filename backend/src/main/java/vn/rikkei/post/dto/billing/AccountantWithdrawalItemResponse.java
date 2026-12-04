package vn.rikkei.post.dto.billing;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AccountantWithdrawalItemResponse {
    private Long id;
    private Long merchantId;
    private Long walletId;
    private String ownerName;
    private String ownerUsername;
    private String ownerPhone;
    private List<String> ownerRoles;
    private String transactionCode;
    private BigDecimal amount;
    private BigDecimal balanceAfter;
    private String status;
    private String referenceCode;
    private String bankName;
    private String bankAccountNumber;
    private String bankAccountHolder;
    private String description;
    private String auditNote;
    private String reviewedByName;
    private LocalDateTime reviewedAt;
    private LocalDateTime createdAt;
}
