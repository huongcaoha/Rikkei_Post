package vn.rikkei.post.dto.billing;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PayOsTopupResponse {
    private String topupCode;
    private Long orderCode;
    private BigDecimal amount;
    private String description;
    private String checkoutUrl;
    private String qrCode;
    private String accountName;
    private String accountNumber;
    private String bin;
    private String status;
}
