package vn.rikkei.post.dto.notification;

import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class DeviceTokenRequest {
    @NotBlank(message = "Push token không được để trống")
    private String token;
    private String platform; // "ANDROID" | "IOS"
    private String deviceId;
}
