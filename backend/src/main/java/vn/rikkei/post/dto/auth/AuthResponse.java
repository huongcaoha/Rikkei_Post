package vn.rikkei.post.dto.auth;

import lombok.*;

import java.time.LocalDateTime;
import java.util.Set;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AuthResponse {
    private String accessToken;
    private String refreshToken;
    @Builder.Default
    private String tokenType = "Bearer";
    private Long userId;
    private String username;
    private String fullName;
    private String phoneNumber;
    private String email;
    private Integer managedProvinceId;
    private String managedProvinceName;
    private Long assignedPostOfficeId;
    private String postOfficeName;
    private String approvalStatus;
    private String rejectionReason;
    private String avatarUrl;
    private Set<String> roles;
    private Integer driverDailyCancelCount;
    private Integer driverDailyCancelLimit;
    private LocalDateTime driverCancelLockedUntil;
    private Double driverAverageRating;
    private Long driverRatingCount;
    private Integer maxActiveInstantOrdersPerDriver;
}
