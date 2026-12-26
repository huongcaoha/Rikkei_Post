package vn.rikkei.post.dto.auth;

import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InstantDriverStatusResponse {
    private Long userId;
    private String username;
    private String fullName;
    private String approvalStatus;
    private String rejectionReason;
    private Boolean isActive;
}
