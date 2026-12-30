package vn.rikkei.post.dto.pricing;

import lombok.*;
import vn.rikkei.post.entity.PricingSurgeRule;

import java.math.BigDecimal;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SurgeSuggestionResponse {
    private boolean shouldEnableSurge;
    private boolean shouldDisableSurge;
    private String recommendedRuleType;
    private BigDecimal recommendedMultiplier;
    private String summary;
    private List<DemandZoneDto> hotZones;
    private List<PricingSurgeRule> activePeakRules;
    private boolean goDispatchAvailable;
    private int totalWaitingOrders;
    private int totalOnlineDrivers;
    private String generatedAt;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class DemandZoneDto {
        private String zoneId;
        private double centerLat;
        private double centerLng;
        private double radiusMeters;
        private int waitingOrders;
        private int onlineDrivers;
        private double demandRatio;
        private double recommendedMultiplier;
        private String intensity;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class GoDemandZonesPayload {
        private String generatedAt;
        private int totalWaitingOrders;
        private int totalOnlineDrivers;
        private List<DemandZoneDto> zones;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ApplyRequest {
        private String action; // "ENABLE", "DISABLE", or null for auto
        private BigDecimal multiplier;
    }
}
