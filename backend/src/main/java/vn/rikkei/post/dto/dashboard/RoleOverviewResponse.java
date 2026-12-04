package vn.rikkei.post.dto.dashboard;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import vn.rikkei.post.dto.order.DashboardStatsResponse;

import java.math.BigDecimal;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RoleOverviewResponse {
    private String primaryRole;
    private String scopeTitle;
    private String scopeSubtitle;
    private List<String> roleBadges;
    private DashboardStatsResponse orderStats;
    private List<OverviewCard> cards;
    private List<OverviewSection> sections;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OverviewCard {
        private String key;
        private String title;
        private String value;
        private BigDecimal numericValue;
        private String unit;
        private String subtitle;
        private String icon;
        private String tone;
        private String route;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OverviewSection {
        private String key;
        private String title;
        private String description;
        private List<OverviewItem> items;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OverviewItem {
        private String label;
        private String value;
        private String subtext;
        private String badge;
        private String tone;
        private String route;
    }
}
