package vn.rikkei.post.dto.staff;

import lombok.*;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class EmployeeProfileDto {
    private Long id;
    private Long userId;
    private String username;
    private String fullName;
    private String phoneNumber;
    private String email;
    private String avatarUrl;
    private String approvalStatus;
    private String citizenId;
    private LocalDate dateOfBirth;
    private String permanentAddress;
    private String emergencyContactName;
    private String emergencyContactPhone;
    private String driverLicenseNumber;
    private String driverLicenseClass;
    private String vehiclePlate;
    private String vehicleBrand;
    private String idCardFrontUrl;
    private String idCardBackUrl;
    private String driverLicenseUrl;
    private String criminalRecordUrl;
    private Long approvedBy;
    private LocalDateTime approvedAt;
    private String rejectionReason;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
