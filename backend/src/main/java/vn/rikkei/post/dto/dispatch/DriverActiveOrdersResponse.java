package vn.rikkei.post.dto.dispatch;

import lombok.*;
import vn.rikkei.post.dto.order.OrderResponse;

import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DriverActiveOrdersResponse {
    private List<OrderResponse> orders;
    private Integer activeCount;
    private Integer maxActiveOrders;
    private Double averageRating;
    private Long ratingCount;
}
