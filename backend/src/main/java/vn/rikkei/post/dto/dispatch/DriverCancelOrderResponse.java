package vn.rikkei.post.dto.dispatch;

import lombok.*;

import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DriverCancelOrderResponse {
    private InternalOrderDto order;
    private Long driverId;
    private int driverDailyCancelCount;
    private int driverDailyCancelLimit;
    private boolean driverLocked;
    private LocalDateTime driverCancelLockedUntil;
    private boolean orderAutoCancelled;
    private int orderDriverCancelCount;
    private String message;
}
