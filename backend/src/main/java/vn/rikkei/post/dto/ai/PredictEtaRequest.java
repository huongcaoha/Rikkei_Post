package vn.rikkei.post.dto.ai;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PredictEtaRequest {
    private Integer senderProvinceId;
    private Integer receiverProvinceId;
    private String serviceType; // "INSTANT", "EXPRESS", "STANDARD", "ROAD_FREIGHT"
    private Double distanceKm;

    private Integer senderDistrictId;
    private Integer receiverDistrictId;
    private String senderWardName;
    private String receiverWardName;
    private Double senderLat;
    private Double senderLng;
    private Double receiverLat;
    private Double receiverLng;
    private Integer departureHour;
    private String weatherCondition; // "CLEAR", "RAIN", "HEAVY_RAIN", "STORM"
}
