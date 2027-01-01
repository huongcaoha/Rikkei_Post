package vn.rikkei.post.service.impl;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import vn.rikkei.post.dto.dispatch.DriverCancelOrderRequest;
import vn.rikkei.post.dto.dispatch.DriverCancelOrderResponse;
import vn.rikkei.post.dto.dispatch.DriverEligibilityResponse;
import vn.rikkei.post.dto.dispatch.DriverRatingSummary;
import vn.rikkei.post.dto.dispatch.InternalOrderDto;
import vn.rikkei.post.dto.dispatch.InternalOrderStatusRequest;
import vn.rikkei.post.dto.order.OrderResponse;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.exception.ResourceNotFoundException;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.service.InstantPricingService;
import vn.rikkei.post.service.InternalDispatchService;
import vn.rikkei.post.service.OrderChatService;
import vn.rikkei.post.service.RedisService;
import vn.rikkei.post.service.WebSocketNotificationService;
import vn.rikkei.post.util.DriverCancelLimitUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Slf4j
public class InternalDispatchServiceImpl implements InternalDispatchService {

    private static final String SERVICE_INSTANT = "INSTANT";
    private static final String ROLE_INSTANT_DRIVER = "ROLE_INSTANT_DRIVER";
    private static final String STATUS_SEARCHING = "SEARCHING";
    private static final String STATUS_WAITING_DRIVER = "WAITING_DRIVER";
    private static final String STATUS_ASSIGNED = "ASSIGNED";
    private static final String STATUS_PICKED_UP = "PICKED_UP";
    private static final String STATUS_DELIVERED = "DELIVERED";
    private static final String STATUS_RETURNING = "RETURNING";
    private static final String STATUS_RETURNED = "RETURNED";
    private static final String STATUS_NO_DRIVER = "NO_DRIVER";
    private static final List<String> ACTIVE_DRIVER_DISPATCH_STATUSES = List.of(
            STATUS_ASSIGNED, STATUS_PICKED_UP, STATUS_RETURNING
    );
    private static final Set<String> ASSIGNABLE_DISPATCH_STATUSES = Set.of(
            STATUS_SEARCHING, STATUS_WAITING_DRIVER, STATUS_NO_DRIVER
    );

    private final UserRepository userRepository;
    private final EmployeeProfileRepository employeeProfileRepository;
    private final MerchantWalletRepository walletRepository;
    private final OrderRepository orderRepository;
    private final OrderTrackingLogRepository trackingLogRepository;

    @Autowired(required = false)
    private InstantPricingService instantPricingService;

    @Autowired(required = false)
    private RedisService redisService;

    @Autowired(required = false)
    private WebSocketNotificationService webSocketNotificationService;

    @Autowired(required = false)
    private EmployeeFaceProfileRepository employeeFaceProfileRepository;

    @Autowired(required = false)
    private OrderChatService orderChatService;

    @Override
    @Transactional(readOnly = true)
    public DriverEligibilityResponse checkDriverEligibility(Long driverId, BigDecimal shippingFee) {
        BigDecimal fee = shippingFee != null && shippingFee.compareTo(BigDecimal.ZERO) > 0
                ? shippingFee
                : BigDecimal.ZERO;
        BigDecimal commissionRate = resolveCommissionRate();
        BigDecimal requiredCommission = fee.multiply(commissionRate).setScale(0, RoundingMode.HALF_UP);

        User driver = userRepository.findById(driverId).orElse(null);
        if (driver == null) {
            return DriverEligibilityResponse.builder()
                    .eligible(false)
                    .driverId(driverId)
                    .availableBalance(BigDecimal.ZERO)
                    .requiredCommission(requiredCommission)
                    .reason("Không tìm thấy tài xế ID: " + driverId)
                    .build();
        }

        String vehiclePlate = employeeProfileRepository.findByUserId(driverId)
                .map(EmployeeProfile::getVehiclePlate)
                .orElse(null);

        boolean hasDriverRole = driver.getRoles() != null && driver.getRoles().stream()
                .anyMatch(r -> ROLE_INSTANT_DRIVER.equalsIgnoreCase(r.getRoleName()));
        if (!hasDriverRole) {
            return DriverEligibilityResponse.builder()
                    .eligible(false)
                    .driverId(driverId)
                    .fullName(driver.getFullName())
                    .phoneNumber(driver.getPhoneNumber())
                    .vehiclePlate(vehiclePlate)
                    .availableBalance(BigDecimal.ZERO)
                    .requiredCommission(requiredCommission)
                    .reason("Tài khoản không có quyền tài xế Hỏa tốc (ROLE_INSTANT_DRIVER)")
                    .build();
        }

        if (!Boolean.TRUE.equals(driver.getIsActive()) || !"APPROVED".equalsIgnoreCase(driver.getApprovalStatus())) {
            return DriverEligibilityResponse.builder()
                    .eligible(false)
                    .driverId(driverId)
                    .fullName(driver.getFullName())
                    .phoneNumber(driver.getPhoneNumber())
                    .vehiclePlate(vehiclePlate)
                    .availableBalance(BigDecimal.ZERO)
                    .requiredCommission(requiredCommission)
                    .reason("Tài khoản tài xế chưa được kích hoạt hoặc chưa được văn phòng duyệt")
                    .build();
        }

        LocalDate today = LocalDate.now();
        LocalDateTime now = LocalDateTime.now();
        int dailyCancelCount = DriverCancelLimitUtils.getEffectiveDailyCancelCount(driver, today, now);
        if (DriverCancelLimitUtils.isDriverLocked(driver, now)) {
            return DriverEligibilityResponse.builder()
                    .eligible(false)
                    .driverId(driverId)
                    .fullName(driver.getFullName())
                    .phoneNumber(driver.getPhoneNumber())
                    .vehiclePlate(vehiclePlate)
                    .availableBalance(BigDecimal.ZERO)
                    .requiredCommission(requiredCommission)
                    .driverDailyCancelCount(dailyCancelCount)
                    .driverCancelLockedUntil(driver.getDriverCancelLockedUntil())
                    .reason("Tài khoản tài xế đã bị tạm khóa nhận đơn đến 00:00 ngày mai do hủy quá 5 đơn trong ngày")
                    .build();
        }

        int maxActiveOrders = resolveMaxActiveOrdersPerDriver();
        long activeOrderCount;
        BigDecimal reservedActiveCashCommission = BigDecimal.ZERO;
        if (maxActiveOrders <= 1) {
            boolean hasActive = orderRepository.existsByInstantDriverIdAndInstantDispatchStatusIn(driverId, ACTIVE_DRIVER_DISPATCH_STATUSES);
            activeOrderCount = hasActive ? 1L : 0L;
        } else {
            List<Order> activeOrders = orderRepository
                    .findByInstantDriverIdAndServiceTypeAndInstantDispatchStatusInOrderByCreatedAtDesc(
                            driverId, SERVICE_INSTANT, ACTIVE_DRIVER_DISPATCH_STATUSES);
            List<Order> validActive = activeOrders != null
                    ? activeOrders.stream()
                            .filter(o -> !"DELIVERED".equalsIgnoreCase(o.getCurrentStatus())
                                    && !"RETURNED".equalsIgnoreCase(o.getCurrentStatus())
                                    && !"CANCELLED".equalsIgnoreCase(o.getCurrentStatus()))
                            .toList()
                    : List.of();
            activeOrderCount = validActive.size();
            for (Order ao : validActive) {
                String pm = ao.getPaymentMethod() != null ? ao.getPaymentMethod().trim().toUpperCase() : "CASH";
                if (!"ONLINE".equals(pm) && !"WALLET".equals(pm)) {
                    BigDecimal activeComm = ao.getDriverCommissionAmount();
                    if (activeComm == null || activeComm.compareTo(BigDecimal.ZERO) <= 0) {
                        BigDecimal activeFee = ao.getShippingFee() != null ? ao.getShippingFee() : BigDecimal.ZERO;
                        activeComm = activeFee.multiply(commissionRate).setScale(0, RoundingMode.HALF_UP);
                    }
                    reservedActiveCashCommission = reservedActiveCashCommission.add(activeComm);
                }
            }
        }

        DriverRatingSummary ratingSummary = getDriverRatings(List.of(driverId))
                .getOrDefault(driverId, DriverRatingSummary.builder()
                        .driverId(driverId).averageRating(5.0).ratingCount(0L).build());

        if (activeOrderCount >= maxActiveOrders) {
            return DriverEligibilityResponse.builder()
                    .eligible(false)
                    .driverId(driverId)
                    .fullName(driver.getFullName())
                    .phoneNumber(driver.getPhoneNumber())
                    .vehiclePlate(vehiclePlate)
                    .availableBalance(BigDecimal.ZERO)
                    .requiredCommission(requiredCommission)
                    .activeOrderCount((int) activeOrderCount)
                    .maxActiveOrders(maxActiveOrders)
                    .averageRating(ratingSummary.getAverageRating())
                    .ratingCount(ratingSummary.getRatingCount())
                    .reason(maxActiveOrders <= 1
                            ? "Tài xế đang thực hiện đơn Hỏa tốc khác"
                            : "Tài xế đã đạt giới hạn tối đa " + maxActiveOrders + " đơn Hỏa tốc cùng lúc")
                    .build();
        }

        BigDecimal availableBalance = walletRepository.findByMerchantId(driverId)
                .map(MerchantWallet::getAvailableBalance)
                .orElse(BigDecimal.ZERO);

        BigDecimal totalRequiredCommission = reservedActiveCashCommission.add(requiredCommission);
        boolean sufficient = availableBalance.compareTo(totalRequiredCommission) >= 0;
        String failReason = reservedActiveCashCommission.compareTo(BigDecimal.ZERO) > 0
                ? "Số dư ví tài xế không đủ ký quỹ " + totalRequiredCommission + " đ (bao gồm " + reservedActiveCashCommission + " đ đơn đang chạy)"
                : "Số dư ví tài xế không đủ tối thiểu 20% phí vận chuyển (" + requiredCommission + " đ)";
        return DriverEligibilityResponse.builder()
                .eligible(sufficient)
                .driverId(driverId)
                .fullName(driver.getFullName())
                .phoneNumber(driver.getPhoneNumber())
                .vehiclePlate(vehiclePlate)
                .availableBalance(availableBalance)
                .requiredCommission(totalRequiredCommission)
                .driverDailyCancelCount(dailyCancelCount)
                .driverCancelLockedUntil(null)
                .activeOrderCount((int) activeOrderCount)
                .maxActiveOrders(maxActiveOrders)
                .averageRating(ratingSummary.getAverageRating())
                .ratingCount(ratingSummary.getRatingCount())
                .reason(sufficient ? "OK" : failReason)
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public Map<Long, DriverRatingSummary> getDriverRatings(java.util.Collection<Long> driverIds) {
        Map<Long, DriverRatingSummary> result = new LinkedHashMap<>();
        if (driverIds == null || driverIds.isEmpty()) {
            return result;
        }
        List<Long> validIds = driverIds.stream()
                .filter(Objects::nonNull)
                .filter(id -> id > 0)
                .distinct()
                .toList();
        if (validIds.isEmpty()) {
            return result;
        }
        for (Long id : validIds) {
            result.put(id, DriverRatingSummary.builder()
                    .driverId(id)
                    .averageRating(5.0)
                    .ratingCount(0L)
                    .build());
        }
        List<Object[]> rows = orderRepository.getInstantDriverRatingStats(validIds);
        if (rows != null) {
            for (Object[] row : rows) {
                if (row == null || row.length < 3 || row[0] == null) {
                    continue;
                }
                Long dId = ((Number) row[0]).longValue();
                double rawAvg = row[1] != null ? ((Number) row[1]).doubleValue() : 5.0;
                double roundedAvg = Math.round(rawAvg * 100.0) / 100.0;
                long count = row[2] != null ? ((Number) row[2]).longValue() : 0L;
                result.put(dId, DriverRatingSummary.builder()
                        .driverId(dId)
                        .averageRating(roundedAvg)
                        .ratingCount(count)
                        .build());
            }
        }
        return result;
    }

    @Override
    @Transactional
    public InternalOrderDto assignDriverToOrder(Long orderId, Long driverId) {
        if (driverId == null) {
            throw new IllegalArgumentException("driverId không được để trống");
        }

        Order order = orderRepository.findByIdForUpdate(orderId)
                .or(() -> orderRepository.findById(orderId))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng ID: " + orderId));

        if (!SERVICE_INSTANT.equalsIgnoreCase(order.getServiceType())) {
            throw new IllegalArgumentException("Đơn hàng ID " + orderId + " không phải dịch vụ Hỏa tốc (INSTANT)");
        }

        String dispatchStatus = order.getInstantDispatchStatus() != null
                ? order.getInstantDispatchStatus().trim().toUpperCase()
                : STATUS_SEARCHING;

        if (STATUS_ASSIGNED.equals(dispatchStatus) && Objects.equals(order.getInstantDriverId(), driverId)) {
            return mapToInternalDto(order);
        }

        if ("CANCELLED".equalsIgnoreCase(order.getCurrentStatus()) || !ASSIGNABLE_DISPATCH_STATUSES.contains(dispatchStatus)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Đơn hàng #" + order.getTrackingCode() + " đã được gán cho tài xế khác, đã hủy hoặc không còn chờ tài xế (" + dispatchStatus + ")");
        }

        BigDecimal shippingFee = order.getShippingFee() != null ? order.getShippingFee() : BigDecimal.ZERO;
        DriverEligibilityResponse eligibility = checkDriverEligibility(driverId, shippingFee);
        if (!eligibility.isEligible()) {
            throw new ResponseStatusException(HttpStatus.PAYMENT_REQUIRED, eligibility.getReason());
        }

        User driver = userRepository.findById(driverId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài xế ID: " + driverId));

        order.setInstantDriverId(driverId);
        order.setAssignedShipperId(null);
        order.setAssignedPostOfficeId(null);
        order.setAssignedRouteId(null);
        order.setAssignedShipperName(driver.getFullName());
        order.setAssignedShipperPhone(driver.getPhoneNumber());
        order.setInstantDispatchStatus(STATUS_ASSIGNED);
        Order saved = orderRepository.save(order);

        trackingLogRepository.save(OrderTrackingLog.builder()
                .trackingCode(saved.getTrackingCode())
                .status(STATUS_ASSIGNED)
                .locationType("INSTANT_DISPATCH")
                .locationId(0L)
                .locationName("Điều phối Hỏa tốc")
                .description("Tài xế Hỏa tốc " + driver.getFullName() + " (SĐT: " + driver.getPhoneNumber() + ") đã nhận đơn.")
                .actorId(driverId)
                .actorName(driver.getFullName())
                .deviceInfo("GO_DISPATCH")
                .build());

        evictOrderCacheSafe(saved.getTrackingCode());
        notifyInstantOrderStatusUpdatedSafe(
                saved,
                dispatchStatus,
                driver.getFullName(),
                "Tài xế Hỏa tốc " + driver.getFullName() + " đã nhận đơn."
        );
        return mapToInternalDto(saved);
    }

    @Override
    @Transactional
    public InternalOrderDto updateInstantOrderStatus(Long orderId, InternalOrderStatusRequest request) {
        if (request == null || request.getStatus() == null || request.getStatus().isBlank()) {
            throw new IllegalArgumentException("Trạng thái cập nhật không được để trống");
        }

        Order order = orderRepository.findByIdForUpdate(orderId)
                .or(() -> orderRepository.findById(orderId))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng ID: " + orderId));

        if (!SERVICE_INSTANT.equalsIgnoreCase(order.getServiceType())) {
            throw new IllegalArgumentException("Đơn hàng ID " + orderId + " không phải dịch vụ Hỏa tốc (INSTANT)");
        }

        String targetStatus = request.getStatus().trim().toUpperCase();
        String currentDispatch = order.getInstantDispatchStatus() != null
                ? order.getInstantDispatchStatus().trim().toUpperCase()
                : STATUS_SEARCHING;

        if (STATUS_PICKED_UP.equals(targetStatus)
                || STATUS_DELIVERED.equals(targetStatus)
                || STATUS_RETURNING.equals(targetStatus)
                || STATUS_RETURNED.equals(targetStatus)) {
            if (request.getDriverId() == null || !Objects.equals(request.getDriverId(), order.getInstantDriverId())) {
                throw new AccessDeniedException("Bạn không phải tài xế được gán cho đơn hàng Hỏa tốc này!");
            }
        }

        String logDescription = "Cập nhật trạng thái điều phối Hỏa tốc: " + targetStatus;

        switch (targetStatus) {
            case STATUS_PICKED_UP -> {
                if (!STATUS_ASSIGNED.equals(currentDispatch)) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT,
                            "Chỉ có thể xác nhận lấy hàng khi đơn ở trạng thái ASSIGNED (hiện tại: " + currentDispatch + ")");
                }
                order.setInstantDispatchStatus(STATUS_PICKED_UP);
                order.setCurrentStatus(STATUS_PICKED_UP);
                order.setPickupCompletedAt(LocalDateTime.now());
            }
            case STATUS_DELIVERED -> {
                if (!STATUS_PICKED_UP.equals(currentDispatch)) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT,
                            "Chỉ có thể hoàn thành giao hàng khi đơn ở trạng thái PICKED_UP (hiện tại: " + currentDispatch + ")");
                }
                order.setInstantDispatchStatus(STATUS_DELIVERED);
                order.setCurrentStatus(STATUS_DELIVERED);
                order.setDeliveredAt(LocalDateTime.now());
                if (request.getPodPhotoUrl() != null) order.setPodPhotoUrl(request.getPodPhotoUrl());
                if (request.getPodSignatureUrl() != null) order.setPodSignatureUrl(request.getPodSignatureUrl());
                if (request.getPodLatitude() != null) order.setPodLatitude(request.getPodLatitude());
                if (request.getPodLongitude() != null) order.setPodLongitude(request.getPodLongitude());
                if (request.getPodReceiverName() != null) order.setPodReceiverName(request.getPodReceiverName());
            }
            case STATUS_RETURNING -> {
                if (!STATUS_PICKED_UP.equals(currentDispatch)) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT,
                            "Chỉ có thể chuyển sang hoàn hàng (RETURNING) khi đơn đang ở trạng thái PICKED_UP (hiện tại: " + currentDispatch + ")");
                }
                BigDecimal returnFee = request.getReturnFeeAmount() != null
                        ? request.getReturnFeeAmount().max(BigDecimal.ZERO)
                        : BigDecimal.ZERO;
                order.setInstantDispatchStatus(STATUS_RETURNING);
                order.setCurrentStatus(STATUS_RETURNING);
                order.setReturnFeeAmount(returnFee);
                String reason = (request.getReturnReason() != null && !request.getReturnReason().isBlank())
                        ? request.getReturnReason().trim()
                        : "Khách từ chối nhận hàng / Bom hàng";
                logDescription = String.format(
                        "Tài xế xác nhận hoàn hàng về Shop (RETURNING). Lý do: %s. Phí hoàn hàng thỏa thuận: %s đ (Giữ nguyên phí ship ban đầu).",
                        reason, returnFee.toPlainString());
            }
            case STATUS_RETURNED -> {
                if (!STATUS_RETURNING.equals(currentDispatch)) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT,
                            "Chỉ có thể hoàn tất trả hàng (RETURNED) khi đơn đang ở trạng thái RETURNING (hiện tại: " + currentDispatch + ")");
                }
                if (request.getReturnFeeAmount() != null) {
                    order.setReturnFeeAmount(request.getReturnFeeAmount().max(BigDecimal.ZERO));
                }
                order.setInstantDispatchStatus(STATUS_RETURNED);
                order.setCurrentStatus(STATUS_RETURNED);
                order.setDeliveredAt(LocalDateTime.now());
                order.setIsShopReturnFeeCollected(true);
                order.setReturnFeePaidMethod("DIRECT_NEGOTIATED");
                if (request.getPodPhotoUrl() != null) order.setPodPhotoUrl(request.getPodPhotoUrl());
                if (request.getPodSignatureUrl() != null) order.setPodSignatureUrl(request.getPodSignatureUrl());
                if (request.getPodLatitude() != null) order.setPodLatitude(request.getPodLatitude());
                if (request.getPodLongitude() != null) order.setPodLongitude(request.getPodLongitude());
                if (request.getPodReceiverName() != null) order.setPodReceiverName(request.getPodReceiverName());
                BigDecimal finalReturnFee = order.getReturnFeeAmount() != null ? order.getReturnFeeAmount() : BigDecimal.ZERO;
                logDescription = String.format(
                        "Tài xế đã hoàn trả hàng thành công cho Shop (RETURNED). Phí hoàn hàng đã thỏa thuận: %s đ.",
                        finalReturnFee.toPlainString());
            }
            case STATUS_WAITING_DRIVER -> {
                if (!ASSIGNABLE_DISPATCH_STATUSES.contains(currentDispatch)) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT,
                            "Chỉ có thể đưa đơn vào hàng chờ khu vực khi đơn chưa được gán tài xế (hiện tại: " + currentDispatch + ")");
                }
                order.setInstantDispatchStatus(STATUS_WAITING_DRIVER);
            }
            case STATUS_NO_DRIVER -> {
                if (!STATUS_SEARCHING.equals(currentDispatch) && !STATUS_WAITING_DRIVER.equals(currentDispatch)) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT,
                            "Chỉ có thể chuyển sang NO_DRIVER khi đơn ở trạng thái SEARCHING/WAITING_DRIVER (hiện tại: " + currentDispatch + ")");
                }
                order.setInstantDispatchStatus(STATUS_NO_DRIVER);
            }
            default -> throw new IllegalArgumentException("Trạng thái điều phối không hợp lệ: " + targetStatus);
        }

        Order saved = orderRepository.save(order);
        trackingLogRepository.save(OrderTrackingLog.builder()
                .trackingCode(saved.getTrackingCode())
                .status(saved.getCurrentStatus())
                .locationType("INSTANT_DISPATCH")
                .locationId(0L)
                .locationName("Giao nhận Hỏa tốc")
                .description(logDescription)
                .actorId(request.getDriverId() != null ? request.getDriverId() : 0L)
                .actorName(saved.getAssignedShipperName() != null ? saved.getAssignedShipperName() : "Hệ thống điều phối Hỏa tốc")
                .deviceInfo("GO_DISPATCH")
                .build());

        evictOrderCacheSafe(saved.getTrackingCode());
        String actorName = saved.getAssignedShipperName() != null && !saved.getAssignedShipperName().isBlank()
                ? saved.getAssignedShipperName()
                : "Điều phối Hỏa tốc";
        notifyInstantOrderStatusUpdatedSafe(saved, currentDispatch, actorName, logDescription);
        if (STATUS_DELIVERED.equals(saved.getCurrentStatus())) {
            notifyChatClosedSafe(saved, "Đơn hàng đã giao thành công — phiên trò chuyện đã kết thúc");
        } else if (STATUS_RETURNED.equals(saved.getCurrentStatus())) {
            notifyChatClosedSafe(saved, "Đơn hàng đã hoàn trả về Shop — phiên trò chuyện đã kết thúc");
        }
        return mapToInternalDto(saved);
    }

    @Override
    @Transactional
    public DriverCancelOrderResponse driverCancelOrder(Long orderId, DriverCancelOrderRequest request) {
        if (request == null || request.getDriverId() == null) {
            throw new IllegalArgumentException("driverId không được để trống");
        }
        String cleanReason = request.getReason() != null ? request.getReason().trim() : "";
        if (cleanReason.isBlank()) {
            throw new IllegalArgumentException("Vui lòng cung cấp lý do hủy nhận đơn");
        }

        Order order = orderRepository.findByIdForUpdate(orderId)
                .or(() -> orderRepository.findById(orderId))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng ID: " + orderId));

        if (!SERVICE_INSTANT.equalsIgnoreCase(order.getServiceType())) {
            throw new IllegalArgumentException("Đơn hàng ID " + orderId + " không phải dịch vụ Hỏa tốc (INSTANT)");
        }

        String currentDispatch = order.getInstantDispatchStatus() != null
                ? order.getInstantDispatchStatus().trim().toUpperCase()
                : STATUS_SEARCHING;
        if (!STATUS_ASSIGNED.equals(currentDispatch)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Chỉ có thể hủy nhận đơn khi đơn đang ở trạng thái ASSIGNED trước khi lấy hàng (hiện tại: " + currentDispatch + ")");
        }
        if (!Objects.equals(request.getDriverId(), order.getInstantDriverId())) {
            throw new AccessDeniedException("Bạn không phải tài xế đang giữ đơn hàng này!");
        }

        User driver = userRepository.findById(request.getDriverId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài xế ID: " + request.getDriverId()));

        LocalDate today = LocalDate.now();
        LocalDateTime now = LocalDateTime.now();
        boolean driverLocked = DriverCancelLimitUtils.recordCancellation(driver, today, now);
        userRepository.save(driver);

        int nextOrderCancelCount = (order.getDriverCancelCount() != null ? order.getDriverCancelCount() : 0) + 1;
        String updatedReasonsJson = appendDriverCancelReason(order.getDriverCancelReasons(), nextOrderCancelCount, driver, cleanReason, now);
        order.setDriverCancelCount(nextOrderCancelCount);
        order.setDriverCancelReasons(updatedReasonsJson);
        order.setInstantDriverId(null);
        order.setAssignedShipperId(null);
        order.setAssignedShipperName(null);
        order.setAssignedShipperPhone(null);
        order.setAssignedPostOfficeId(null);
        order.setAssignedRouteId(null);

        boolean orderAutoCancelled = nextOrderCancelCount > DriverCancelLimitUtils.MAX_ORDER_DRIVER_CANCELS;
        String logStatus;
        String logDescription;
        if (orderAutoCancelled) {
            order.setCurrentStatus("CANCELLED");
            order.setInstantDispatchStatus("CANCELLED");
            logStatus = "CANCELLED";
            logDescription = String.format(
                    "Đơn hàng tự động hủy sau %d lần bị tài xế hủy nhận đơn (quá 5 lần). Lần cuối bởi %s: %s. Danh sách lý do: %s",
                    nextOrderCancelCount,
                    driver.getFullName(),
                    cleanReason,
                    summarizeCancelReasonsText(updatedReasonsJson)
            );
        } else {
            order.setCurrentStatus("CREATED");
            order.setInstantDispatchStatus(STATUS_SEARCHING);
            logStatus = STATUS_SEARCHING;
            logDescription = String.format(
                    "Tài xế %s đã hủy nhận đơn (lần %d/5 của đơn). Lý do: %s. Đơn quay về trạng thái tìm tài xế khác.",
                    driver.getFullName(),
                    nextOrderCancelCount,
                    cleanReason
            );
        }

        Order saved = orderRepository.save(order);
        trackingLogRepository.save(OrderTrackingLog.builder()
                .trackingCode(saved.getTrackingCode())
                .status(logStatus)
                .locationType("INSTANT_DISPATCH")
                .locationId(0L)
                .locationName("Điều phối Hỏa tốc")
                .description(logDescription)
                .actorId(driver.getId())
                .actorName(driver.getFullName())
                .deviceInfo("GO_DISPATCH")
                .build());

        evictOrderCacheSafe(saved.getTrackingCode());
        notifyInstantOrderStatusUpdatedSafe(saved, currentDispatch, driver.getFullName(), logDescription);
        if (orderAutoCancelled) {
            notifyChatClosedSafe(saved, "Đơn hàng đã bị hủy tự động — phiên trò chuyện đã kết thúc");
        }

        int driverCount = DriverCancelLimitUtils.getEffectiveDailyCancelCount(driver, today, now);
        String resultMsg = driverLocked
                ? "Bạn đã hủy đơn lần thứ " + driverCount + " trong ngày. Tài khoản tạm khóa nhận đơn đến 00:00 ngày mai."
                : "Đã hủy nhận đơn (Lần " + driverCount + "/5 trong ngày). "
                        + (orderAutoCancelled
                        ? "Đơn hàng đã bị hủy tự động do quá 5 lần tài xế hủy."
                        : "Đơn hàng đã được đưa lại vào hàng đợi tìm tài xế khác.");

        return DriverCancelOrderResponse.builder()
                .order(mapToInternalDto(saved))
                .driverId(driver.getId())
                .driverDailyCancelCount(driverCount)
                .driverDailyCancelLimit(DriverCancelLimitUtils.MAX_DAILY_DRIVER_CANCELS)
                .driverLocked(driverLocked)
                .driverCancelLockedUntil(driver.getDriverCancelLockedUntil())
                .orderAutoCancelled(orderAutoCancelled)
                .orderDriverCancelCount(nextOrderCancelCount)
                .message(resultMsg)
                .build();
    }

    private String appendDriverCancelReason(String existingJson, int attempt, User driver, String reason, LocalDateTime cancelledAt) {
        ObjectMapper mapper = new ObjectMapper();
        List<Map<String, Object>> items = new ArrayList<>();
        if (existingJson != null && !existingJson.isBlank()) {
            try {
                items = mapper.readValue(existingJson, new TypeReference<>() {});
            } catch (Exception ignored) {
                items = new ArrayList<>();
            }
        }
        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("attempt", attempt);
        entry.put("driverId", driver.getId());
        entry.put("driverName", driver.getFullName());
        entry.put("driverPhone", driver.getPhoneNumber());
        entry.put("reason", reason);
        entry.put("cancelledAt", cancelledAt.toString());
        items.add(entry);
        try {
            return mapper.writeValueAsString(items);
        } catch (Exception e) {
            return existingJson;
        }
    }

    private String summarizeCancelReasonsText(String reasonsJson) {
        if (reasonsJson == null || reasonsJson.isBlank()) {
            return "";
        }
        try {
            ObjectMapper mapper = new ObjectMapper();
            List<Map<String, Object>> items = mapper.readValue(reasonsJson, new TypeReference<>() {});
            List<String> parts = new ArrayList<>();
            for (Map<String, Object> item : items) {
                Object attempt = item.get("attempt");
                Object driverName = item.get("driverName");
                Object reason = item.get("reason");
                parts.add("#" + attempt + " (" + driverName + "): " + reason);
            }
            return String.join("; ", parts);
        } catch (Exception e) {
            return reasonsJson;
        }
    }

    @Override
    @Transactional(readOnly = true)
    public InternalOrderDto getOrder(Long orderId) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng ID: " + orderId));
        return mapToInternalDto(order);
    }

    @Override
    @Transactional(readOnly = true)
    public List<InternalOrderDto> getSearchingOrders() {
        List<Order> list = orderRepository.findByServiceTypeAndInstantDispatchStatusInOrderByCreatedAtAsc(
                SERVICE_INSTANT, List.of(STATUS_SEARCHING, STATUS_WAITING_DRIVER, STATUS_NO_DRIVER));
        if (list == null || list.isEmpty()) {
            list = orderRepository.findByServiceTypeAndInstantDispatchStatusOrderByCreatedAtAsc(SERVICE_INSTANT, STATUS_SEARCHING);
        }
        return list.stream()
                .filter(o -> !"CANCELLED".equalsIgnoreCase(o.getCurrentStatus()))
                .map(this::mapToInternalDto)
                .toList();
    }

    private int resolveMaxActiveOrdersPerDriver() {
        if (instantPricingService != null) {
            InstantPricingConfig cfg = instantPricingService.getActiveConfig();
            if (cfg != null && cfg.getMaxActiveInstantOrdersPerDriver() != null && cfg.getMaxActiveInstantOrdersPerDriver() >= 1) {
                return cfg.getMaxActiveInstantOrdersPerDriver();
            }
        }
        return 1;
    }

    private BigDecimal resolveCommissionRate() {
        if (instantPricingService != null) {
            InstantPricingConfig cfg = instantPricingService.getActiveConfig();
            if (cfg != null && cfg.getDriverCommissionRate() != null) {
                return cfg.getDriverCommissionRate();
            }
        }
        return new BigDecimal("0.2000");
    }

    private void evictOrderCacheSafe(String trackingCode) {
        if (redisService != null && trackingCode != null) {
            try {
                redisService.evictOrderCache(trackingCode);
            } catch (Exception e) {
                log.warn("Không thể xóa cache đơn {}: {}", trackingCode, e.getMessage());
            }
        }
    }

    private void notifyInstantOrderStatusUpdatedSafe(Order order, String previousStatus, String actorName, String note) {
        if (webSocketNotificationService == null || order == null) {
            return;
        }
        try {
            webSocketNotificationService.notifyOrderStatusUpdated(
                    toOrderResponseForWs(order),
                    previousStatus,
                    actorName,
                    note
            );
        } catch (Exception e) {
            log.warn("Không thể phát WebSocket cập nhật đơn Hỏa tốc #{}: {}", order.getTrackingCode(), e.getMessage());
        }
    }

    private OrderResponse toOrderResponseForWs(Order order) {
        String driverName = order.getAssignedShipperName();
        String driverPhone = order.getAssignedShipperPhone();
        String driverAvatarUrl = null;
        String driverVehiclePlate = null;
        String driverVehicleBrand = null;

        if (order.getInstantDriverId() != null) {
            User driverUser = userRepository.findById(order.getInstantDriverId()).orElse(null);
            if (driverUser != null) {
                if (driverName == null || driverName.isBlank()) {
                    driverName = driverUser.getFullName();
                }
                if (driverPhone == null || driverPhone.isBlank()) {
                    driverPhone = driverUser.getPhoneNumber();
                }
                driverAvatarUrl = driverUser.getAvatarUrl();
            }
            if ((driverAvatarUrl == null || driverAvatarUrl.isBlank()) && employeeFaceProfileRepository != null) {
                driverAvatarUrl = employeeFaceProfileRepository.findByUserId(order.getInstantDriverId())
                        .map(EmployeeFaceProfile::getFacePhotoUrl)
                        .orElse(null);
            }
            if (employeeProfileRepository != null) {
                EmployeeProfile ep = employeeProfileRepository.findByUserId(order.getInstantDriverId()).orElse(null);
                if (ep != null) {
                    driverVehiclePlate = ep.getVehiclePlate();
                    driverVehicleBrand = ep.getVehicleBrand();
                }
            }
        }

        return OrderResponse.builder()
                .id(order.getId())
                .trackingCode(order.getTrackingCode())
                .merchantId(order.getMerchantId())
                .senderName(order.getSenderName())
                .senderPhone(order.getSenderPhone())
                .senderAddress(order.getSenderAddress())
                .senderProvinceId(order.getSenderProvinceId())
                .senderWardName(order.getSenderWardName())
                .senderLat(order.getSenderLat())
                .senderLng(order.getSenderLng())
                .receiverName(order.getReceiverName())
                .receiverPhone(order.getReceiverPhone())
                .receiverAddress(order.getReceiverAddress())
                .receiverProvinceId(order.getReceiverProvinceId())
                .receiverWardName(order.getReceiverWardName())
                .receiverLat(order.getReceiverLat())
                .receiverLng(order.getReceiverLng())
                .itemName(order.getItemName())
                .itemValue(order.getItemValue())
                .shippingFee(order.getShippingFee())
                .insuranceFee(order.getInsuranceFee())
                .codFee(order.getCodFee())
                .totalFee(order.getTotalFee())
                .codAmount(order.getCodAmount())
                .paymentParty(order.getPaymentParty())
                .paymentMethod(order.getPaymentMethod())
                .serviceType(order.getServiceType())
                .distanceKm(order.getDistanceKm())
                .surgeAmount(order.getSurgeAmount())
                .surgeRuleSummary(order.getSurgeRuleSummary())
                .driverCommissionAmount(order.getDriverCommissionAmount())
                .instantDriverId(order.getInstantDriverId())
                .instantDispatchStatus(order.getInstantDispatchStatus())
                .instantDriverName(driverName)
                .instantDriverPhone(driverPhone)
                .instantDriverAvatarUrl(driverAvatarUrl)
                .instantDriverVehiclePlate(driverVehiclePlate)
                .instantDriverVehicleBrand(driverVehicleBrand)
                .driverCancelCount(order.getDriverCancelCount() != null ? order.getDriverCancelCount() : 0)
                .driverCancelReasons(order.getDriverCancelReasons())
                .currentStatus(order.getCurrentStatus())
                .notes(order.getNotes())
                .requireOtp(order.getRequireOtp())
                .riskScore(order.getRiskScore())
                .riskLevel(order.getRiskLevel())
                .podPhotoUrl(order.getPodPhotoUrl())
                .podSignatureUrl(order.getPodSignatureUrl())
                .podLatitude(order.getPodLatitude())
                .podLongitude(order.getPodLongitude())
                .podReceiverName(order.getPodReceiverName())
                .assignedShipperId(order.getAssignedShipperId())
                .assignedShipperName(order.getAssignedShipperName())
                .assignedShipperPhone(order.getAssignedShipperPhone())
                .pickupCompletedAt(order.getPickupCompletedAt())
                .deliveredAt(order.getDeliveredAt())
                .isShopReturnFeeCollected(order.getIsShopReturnFeeCollected())
                .returnFeePaidMethod(order.getReturnFeePaidMethod())
                .returnFeeAmount(order.getReturnFeeAmount())
                .createdAt(order.getCreatedAt())
                .updatedAt(order.getUpdatedAt())
                .build();
    }

    private void notifyChatClosedSafe(Order order, String reason) {
        try {
            if (orderChatService != null) {
                orderChatService.notifyChatClosed(order, reason);
            }
        } catch (Exception e) {
            log.warn("Không thể gửi sự kiện đóng phiên chat đơn #{}: {}", order != null ? order.getTrackingCode() : "?", e.getMessage());
        }
    }

    private InternalOrderDto mapToInternalDto(Order o) {
        return InternalOrderDto.builder()
                .orderId(o.getId())
                .trackingCode(o.getTrackingCode())
                .serviceType(o.getServiceType())
                .senderName(o.getSenderName())
                .senderPhone(o.getSenderPhone())
                .senderAddress(o.getSenderAddress())
                .senderLat(o.getSenderLat())
                .senderLng(o.getSenderLng())
                .receiverName(o.getReceiverName())
                .receiverPhone(o.getReceiverPhone())
                .receiverAddress(o.getReceiverAddress())
                .receiverLat(o.getReceiverLat())
                .receiverLng(o.getReceiverLng())
                .itemName(o.getItemName())
                .actualWeightGram(o.getActualWeightGram())
                .distanceKm(o.getDistanceKm())
                .shippingFee(o.getShippingFee())
                .surgeAmount(o.getSurgeAmount())
                .totalFee(o.getTotalFee())
                .codAmount(o.getCodAmount())
                .paymentParty(o.getPaymentParty())
                .paymentMethod(o.getPaymentMethod())
                .driverCommissionAmount(o.getDriverCommissionAmount())
                .instantDriverId(o.getInstantDriverId())
                .instantDispatchStatus(o.getInstantDispatchStatus())
                .currentStatus(o.getCurrentStatus())
                .driverCancelCount(o.getDriverCancelCount())
                .driverCancelReasons(o.getDriverCancelReasons())
                .build();
    }
}
