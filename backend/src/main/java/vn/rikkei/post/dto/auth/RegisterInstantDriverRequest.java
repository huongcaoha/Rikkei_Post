package vn.rikkei.post.dto.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;

import java.time.LocalDate;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RegisterInstantDriverRequest {

    @Size(max = 50, message = "Username tối đa 50 ký tự")
    private String username;

    @NotBlank(message = "Mật khẩu không được để trống")
    @Size(min = 6, max = 50, message = "Mật khẩu phải từ 6 ký tự trở lên")
    private String password;

    @NotBlank(message = "Họ và tên không được để trống")
    private String fullName;

    @NotBlank(message = "Số điện thoại không được để trống")
    private String phoneNumber;

    @NotBlank(message = "Email không được để trống")
    @Email(message = "Email không hợp lệ")
    private String email;

    @NotBlank(message = "Số CCCD/CMND không được để trống")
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
}
