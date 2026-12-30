package vn.rikkei.post.dto.order;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OcrOrderExtractionResponse {
    private String receiverName;
    private String receiverPhone;
    private String receiverAddress;
    private String provinceText;
    private Integer matchedProvinceId;
    private String wardText;
    private String matchedWardName;
    private String itemName;
    private Integer actualWeightGram;
    private BigDecimal codAmount;
    private String notes;
    private Double confidence;

    @Builder.Default
    private List<String> warnings = new ArrayList<>();

    private boolean requiresManualReview;
}
