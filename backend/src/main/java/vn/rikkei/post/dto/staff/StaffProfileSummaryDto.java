package vn.rikkei.post.dto.staff;

import lombok.*;

import java.time.LocalDateTime;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class StaffProfileSummaryDto {
    private Long userId;
    private String username;
    private String fullName;
    private String phoneNumber;
    private String email;
    private List<String> roles;
    private Integer managedProvinceId;
    private String managedProvinceName;
    private Long assignedPostOfficeId;
    private String postOfficeName;
    private Boolean isActive;
    private String approvalStatus;
    private EmployeeProfileDto profile;
    private LocalDateTime createdAt;
}
