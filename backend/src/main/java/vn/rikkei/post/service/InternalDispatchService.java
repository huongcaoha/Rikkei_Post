package vn.rikkei.post.service;

import vn.rikkei.post.dto.dispatch.DriverCancelOrderRequest;
import vn.rikkei.post.dto.dispatch.DriverCancelOrderResponse;
import vn.rikkei.post.dto.dispatch.DriverEligibilityResponse;
import vn.rikkei.post.dto.dispatch.InternalOrderDto;
import vn.rikkei.post.dto.dispatch.InternalOrderStatusRequest;

import java.math.BigDecimal;
import java.util.List;

public interface InternalDispatchService {

    DriverEligibilityResponse checkDriverEligibility(Long driverId, BigDecimal shippingFee);

    InternalOrderDto assignDriverToOrder(Long orderId, Long driverId);

    InternalOrderDto updateInstantOrderStatus(Long orderId, InternalOrderStatusRequest request);

    DriverCancelOrderResponse driverCancelOrder(Long orderId, DriverCancelOrderRequest request);

    InternalOrderDto getOrder(Long orderId);

    List<InternalOrderDto> getSearchingOrders();
}
