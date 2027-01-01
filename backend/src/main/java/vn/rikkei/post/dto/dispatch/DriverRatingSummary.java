package vn.rikkei.post.dto.dispatch;

import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DriverRatingSummary {
    private Long driverId;
    private Double averageRating;
    private Long ratingCount;
}
