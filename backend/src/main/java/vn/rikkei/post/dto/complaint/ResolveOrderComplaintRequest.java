package vn.rikkei.post.dto.complaint;

import jakarta.validation.constraints.NotBlank;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ResolveOrderComplaintRequest {

    @NotBlank(message = "Trạng thái xử lý không được để trống")
    private String status; // INVESTIGATING, RESOLVED, REJECTED

    @NotBlank(message = "Vui lòng nhập nội dung phản hồi / hướng xử lý")
    private String resolutionNote;
}
