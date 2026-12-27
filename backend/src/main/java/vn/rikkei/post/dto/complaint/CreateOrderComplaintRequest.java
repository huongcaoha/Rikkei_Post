package vn.rikkei.post.dto.complaint;

import jakarta.validation.constraints.NotBlank;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CreateOrderComplaintRequest {

    @NotBlank(message = "Mã vận đơn không được để trống")
    private String trackingCode;

    @NotBlank(message = "Vui lòng chọn chủ đề khiếu nại")
    private String category; // NOT_DELIVERED, RUDE_BEHAVIOR, OVERCHARGED, DAMAGED_GOODS, WRONG_COD, OTHER

    private String title;

    @NotBlank(message = "Vui lòng nhập nội dung chi tiết khiếu nại")
    private String description;

    private String evidenceUrls;
}
