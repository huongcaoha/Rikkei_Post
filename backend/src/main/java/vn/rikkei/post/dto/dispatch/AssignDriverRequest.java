package vn.rikkei.post.dto.dispatch;

import jakarta.validation.constraints.NotNull;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AssignDriverRequest {
    @NotNull(message = "driverId không được để trống")
    private Long driverId;
}
