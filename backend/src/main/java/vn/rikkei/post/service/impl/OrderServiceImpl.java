package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.context.annotation.Lazy;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.rikkei.post.dto.order.*;
import vn.rikkei.post.dto.pricing.CalculatePriceRequest;
import vn.rikkei.post.dto.pricing.PriceEstimateResponse;
import vn.rikkei.post.entity.DeliveryRoute;
import vn.rikkei.post.entity.MerchantAddress;
import vn.rikkei.post.entity.Order;
import vn.rikkei.post.entity.OrderTrackingLog;
import vn.rikkei.post.entity.ShipperAssignment;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.entity.Warehouse;
import vn.rikkei.post.repository.DeliveryRouteRepository;
import vn.rikkei.post.repository.MerchantAddressRepository;
import vn.rikkei.post.repository.OrderRepository;
import vn.rikkei.post.repository.OrderTrackingLogRepository;
import vn.rikkei.post.repository.ShipperAssignmentRepository;
import vn.rikkei.post.repository.UserRepository;
import vn.rikkei.post.repository.WarehouseRepository;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.DeliveryRouteService;
import vn.rikkei.post.service.EmailService;
import vn.rikkei.post.service.OrderService;
import vn.rikkei.post.service.PricingService;
import vn.rikkei.post.service.RedisService;
import vn.rikkei.post.service.WebSocketNotificationService;
import vn.rikkei.post.util.TrackingCodeUtil;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class OrderServiceImpl implements OrderService {

    private final OrderRepository orderRepository;
    private final OrderTrackingLogRepository trackingLogRepository;
    private final PricingService pricingService;
    private final EmailService emailService;
    private final UserRepository userRepository;
    private final WarehouseRepository warehouseRepository;
    private final ShipperAssignmentRepository assignmentRepository;
    private final MerchantAddressRepository merchantAddressRepository;
    private final DeliveryRouteService deliveryRouteService;
    private final DeliveryRouteRepository routeRepository;
    private final WebSocketNotificationService webSocketNotificationService;
    private final RedisService redisService;
    private final Map<Long, String> warehouseNameCache = new java.util.concurrent.ConcurrentHashMap<>();
    private static final String ROLE_ADMIN = "ROLE_ADMIN";
    private static final String ROLE_BRANCH_MANAGER = "ROLE_BRANCH_MANAGER";
    private static final String ROLE_POST_OFFICE_MANAGER = "ROLE_POST_OFFICE_MANAGER";
    private static final String ROLE_WAREHOUSE_STAFF = "ROLE_WAREHOUSE_STAFF";
    private static final String ROLE_DISPATCHER = "ROLE_DISPATCHER";
    private static final String ROLE_SHIPPER = "ROLE_SHIPPER";
    private static final String STATUS_CREATED = "CREATED";
    private static final String STATUS_DELIVERED = "DELIVERED";
    private static final String STATUS_RETURNED = "RETURNED";
    private static final Set<String> COMPLETED_OR_CLOSED_STATUSES = Set.of(STATUS_DELIVERED, STATUS_RETURNED,
            "CANCELLED");
    private static final Set<String> SHIPPER_UNSCANNED_HUB_STATUSES = Set.of(
            "AT_SORTING_HUB", "IN_WAREHOUSE", "IN_TRANSIT");
    private static final String WH_TYPE_SPOKE = "SPOKE_POST_OFFICE";
    private static final String KEY_INDEX = "index";
    private static final String KEY_ADDRESS = "address";
    private static final String KEY_STATUS = "status";
    private static final String KEY_STATUS_LABEL = "statusLabel";
    private static final String KEY_TIMESTAMP = "timestamp";
    private static final String KEY_IS_COMPLETED = "isCompleted";

    @Lazy
    @Autowired
    private OrderService self;

    private String getWarehouseName(Long warehouseId) {
        if (warehouseId == null)
            return null;
        return warehouseNameCache.computeIfAbsent(warehouseId,
                id -> warehouseRepository.findById(id).map(Warehouse::getName).orElse(null));
    }

    @Override
    @Transactional
    public OrderResponse createOrder(CreateOrderRequest request, Long merchantId) {
        validateMerchantOrderCreationPermission(merchantId);

        PriceEstimateResponse priceRes = pricingService.calculatePrice(CalculatePriceRequest.builder()
                .senderProvinceId(request.getSenderProvinceId())
                .receiverProvinceId(request.getReceiverProvinceId())
                .actualWeightGram(request.getActualWeightGram())
                .lengthCm(request.getLengthCm())
                .widthCm(request.getWidthCm())
                .heightCm(request.getHeightCm())
                .itemValue(request.getItemValue())
                .codAmount(request.getCodAmount())
                .serviceType(request.getServiceType())
                .pickupType(request.getPickupType() != null ? request.getPickupType() : "DROP_OFF")
                .merchantId(merchantId)
                .build());

        String trackingCode = generateUniqueTrackingCode();
        String routingCode = generateRoutingCode(request.getReceiverProvinceId(), request.getReceiverDistrictId());
        Warehouse nearestPostOffice = findNearestPostOffice(
                request.getSenderLat(), request.getSenderLng(), request.getSenderProvinceId(),
                request.getSenderWardName(), request.getSenderAddress());
        DeliveryRoute matchedRoute = findBestMatchingRouteSafe(request);
        User assignedShipper = findNearestShipper(nearestPostOffice, matchedRoute);

        Long finalPostOfficeId = resolveInitialPostOfficeId(nearestPostOffice, matchedRoute);
        NewOrderContext ctx = new NewOrderContext(
                merchantId, trackingCode, routingCode, matchedRoute, finalPostOfficeId, assignedShipper);
        Order order = buildNewOrder(request, priceRes, ctx);
        final Order savedOrder = orderRepository.save(order);

        createInitialShipperAssignment(assignedShipper != null ? assignedShipper.getId() : null,
                savedOrder.getTrackingCode());
        recordOrderCreationTrackingLog(savedOrder, nearestPostOffice, assignedShipper, merchantId,
                request.getSenderName());
        safePersistDefaultSenderAndNotify(merchantId, request, savedOrder);

        OrderResponse response = mapToResponse(savedOrder);
        try {
            redisService.evictOrderCache(savedOrder.getTrackingCode());
            webSocketNotificationService.notifyOrderCreated(response);
        } catch (Exception e) {
            log.warn("Không thể gửi thông báo WebSocket tạo đơn #{}: {}", savedOrder.getTrackingCode(), e.getMessage());
        }
        return response;
    }

    private void validateMerchantOrderCreationPermission(Long merchantId) {
        if (merchantId == null) {
            return;
        }
        User caller = userRepository.findById(merchantId).orElse(null);
        if (caller == null) {
            return;
        }
        boolean hasStaffOrAdminRole = caller.getRoles().stream()
                .anyMatch(r -> ROLE_ADMIN.equalsIgnoreCase(r.getRoleName()) ||
                        ROLE_BRANCH_MANAGER.equalsIgnoreCase(r.getRoleName()) ||
                        ROLE_POST_OFFICE_MANAGER.equalsIgnoreCase(r.getRoleName()) ||
                        ROLE_SHIPPER.equalsIgnoreCase(r.getRoleName()) ||
                        ROLE_WAREHOUSE_STAFF.equalsIgnoreCase(r.getRoleName()) ||
                        ROLE_DISPATCHER.equalsIgnoreCase(r.getRoleName()) ||
                        "ROLE_TRUCK_DRIVER".equalsIgnoreCase(r.getRoleName()) ||
                        "ROLE_ACCOUNTANT".equalsIgnoreCase(r.getRoleName()) ||
                        "ROLE_INVENTORY_MANAGER".equalsIgnoreCase(r.getRoleName()) ||
                        "ROLE_SECURITY_GUARD".equalsIgnoreCase(r.getRoleName()) ||
                        "ROLE_SECURITY".equalsIgnoreCase(r.getRoleName()));
        boolean isMerchant = caller.getRoles().stream()
                .anyMatch(r -> "ROLE_MERCHANT".equalsIgnoreCase(r.getRoleName()) ||
                        "ROLE_CUSTOMER".equalsIgnoreCase(r.getRoleName()));
        if (hasStaffOrAdminRole || !isMerchant) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Tài khoản quản trị / bưu cục / shipper không có quyền tạo đơn hàng! Chỉ tài khoản Shop hoặc Khách hàng mới được phép tạo đơn.");
        }
    }

    private DeliveryRoute findBestMatchingRouteSafe(CreateOrderRequest request) {
        try {
            return deliveryRouteService.findBestMatchingRoute(
                    request.getSenderProvinceId(),
                    request.getSenderWardName(),
                    request.getSenderAddress());
        } catch (Exception e) {
            log.warn("Không thể tự động phân bổ tuyến đường: {}", e.getMessage());
            return null;
        }
    }

    private Long resolveInitialPostOfficeId(Warehouse nearestPostOffice, DeliveryRoute matchedRoute) {
        if (nearestPostOffice != null) {
            return nearestPostOffice.getId();
        }
        return matchedRoute != null ? matchedRoute.getPostOfficeId() : 1L;
    }

    private record NewOrderContext(
            Long merchantId,
            String trackingCode,
            String routingCode,
            DeliveryRoute matchedRoute,
            Long finalPostOfficeId,
            User assignedShipper) {
    }

    private int defaultInt(Integer value, int fallback) {
        return value != null ? value : fallback;
    }

    private BigDecimal defaultDecimal(BigDecimal value) {
        return value != null ? value : BigDecimal.ZERO;
    }

    private String defaultStr(String value, String fallback) {
        return value != null ? value : fallback;
    }

    private Order buildNewOrder(CreateOrderRequest request, PriceEstimateResponse priceRes, NewOrderContext ctx) {
        DeliveryRoute route = ctx.matchedRoute();
        User shipper = ctx.assignedShipper();
        return Order.builder()
                .trackingCode(ctx.trackingCode())
                .merchantId(ctx.merchantId())
                .senderName(request.getSenderName())
                .senderPhone(request.getSenderPhone())
                .senderAddress(request.getSenderAddress())
                .senderProvinceId(request.getSenderProvinceId())
                .senderDistrictId(defaultInt(request.getSenderDistrictId(), 0))
                .senderWardId(defaultInt(request.getSenderWardId(), 0))
                .senderWardName(request.getSenderWardName())
                .senderLat(request.getSenderLat())
                .senderLng(request.getSenderLng())
                .receiverName(request.getReceiverName())
                .receiverPhone(request.getReceiverPhone())
                .receiverAddress(request.getReceiverAddress())
                .receiverProvinceId(request.getReceiverProvinceId())
                .receiverDistrictId(defaultInt(request.getReceiverDistrictId(), 0))
                .receiverWardId(defaultInt(request.getReceiverWardId(), 0))
                .receiverWardName(request.getReceiverWardName())
                .receiverLat(request.getReceiverLat())
                .receiverLng(request.getReceiverLng())
                .itemName(request.getItemName())
                .itemValue(defaultDecimal(request.getItemValue()))
                .actualWeightGram(priceRes.getActualWeightGram())
                .lengthCm(defaultInt(request.getLengthCm(), 10))
                .widthCm(defaultInt(request.getWidthCm(), 10))
                .heightCm(defaultInt(request.getHeightCm(), 10))
                .volumetricWeightGram(priceRes.getVolumetricWeightGram())
                .billableWeightGram(priceRes.getBillableWeightGram())
                .shippingFee(priceRes.getShippingFee())
                .insuranceFee(priceRes.getInsuranceFee())
                .codFee(defaultDecimal(priceRes.getCodFee()))
                .totalFee(priceRes.getTotalFee())
                .codAmount(defaultDecimal(request.getCodAmount()))
                .paymentParty(defaultStr(request.getPaymentParty(), "RECEIVER"))
                .serviceType(defaultStr(request.getServiceType(), "STANDARD"))
                .pickupType(defaultStr(priceRes.getPickupType(), "DOOR_PICKUP"))
                .pickupFee(defaultDecimal(priceRes.getPickupFee()))
                .estimatedDeliveryAt(resolveEstimatedDeliveryAt(priceRes))
                .routingCode(ctx.routingCode())
                .currentStatus(STATUS_CREATED)
                .deliveryAttempts(0)
                .notes(request.getNotes())
                .assignedRouteId(route != null ? route.getId() : null)
                .assignedPostOfficeId(ctx.finalPostOfficeId())
                .assignedShipperId(shipper != null ? shipper.getId() : null)
                .assignedShipperName(shipper != null ? shipper.getFullName() : null)
                .assignedShipperPhone(shipper != null ? shipper.getPhoneNumber() : null)
                .build();
    }

    private LocalDateTime resolveEstimatedDeliveryAt(PriceEstimateResponse priceRes) {
        if (priceRes != null && priceRes.getEstimatedDeliveryAt() != null) {
            return priceRes.getEstimatedDeliveryAt();
        }
        int hours = (priceRes != null && priceRes.getEstimatedDeliveryHours() != null
                && priceRes.getEstimatedDeliveryHours() > 0)
                        ? priceRes.getEstimatedDeliveryHours()
                        : 48;
        return LocalDateTime.now().plusHours(hours);
    }

    private void createInitialShipperAssignment(Long shipperId, String trackingCode) {
        if (shipperId == null) {
            return;
        }
        assignmentRepository.save(ShipperAssignment.builder()
                .shipperId(shipperId)
                .trackingCode(trackingCode)
                .taskType("PICKUP")
                .status("ASSIGNED")
                .sequenceOrder(1)
                .build());
    }

    private void recordOrderCreationTrackingLog(
            Order savedOrder,
            Warehouse nearestPostOffice,
            User assignedShipper,
            Long merchantId,
            String senderName) {
        String poName = nearestPostOffice != null ? nearestPostOffice.getName() : "Bưu cục điều phối";
        String initialDesc;
        if (assignedShipper != null) {
            String shipperPhone = assignedShipper.getPhoneNumber() != null ? assignedShipper.getPhoneNumber() : "N/A";
            initialDesc = String.format(
                    "Đơn hàng mới được tạo trên hệ thống Rikkei_Post. Tiếp nhận bởi %s. Đã tự động điều phối bưu tá %s (SĐT: %s) đến tận nơi lấy hàng tại Shop.",
                    poName, assignedShipper.getFullName(), shipperPhone);
        } else {
            initialDesc = String.format(
                    "Đơn hàng mới được tạo trên hệ thống Rikkei_Post. Tiếp nhận bởi %s. Chờ phân bổ bưu tá đến lấy hàng.",
                    poName);
        }

        trackingLogRepository.save(OrderTrackingLog.builder()
                .trackingCode(savedOrder.getTrackingCode())
                .status(STATUS_CREATED)
                .locationType("POST_OFFICE")
                .locationId(savedOrder.getAssignedPostOfficeId() != null ? savedOrder.getAssignedPostOfficeId() : 1L)
                .locationName("Cổng thông tin khách hàng")
                .description(initialDesc)
                .actorId(merchantId)
                .actorName(senderName)
                .deviceInfo("WEB_CUSTOMER_PORTAL")
                .build());
    }

    private void safePersistDefaultSenderAndNotify(Long merchantId, CreateOrderRequest request, Order savedOrder) {
        try {
            saveOrUpdateDefaultSenderAddress(merchantId, request);
        } catch (Exception e) {
            log.warn("Không thể lưu địa chỉ người gửi mặc định: {}", e.getMessage());
        }
        if (merchantId == null) {
            return;
        }
        try {
            userRepository.findById(merchantId).ifPresent(user -> {
                if (user.getEmail() != null && !user.getEmail().isBlank()) {
                    emailService.sendOrderCreatedEmail(
                            user.getEmail(),
                            savedOrder.getTrackingCode(),
                            savedOrder.getReceiverName(),
                            savedOrder.getTotalFee().doubleValue());
                }
            });
        } catch (Exception e) {
            log.warn("Lỗi gửi email tạo đơn: {}", e.getMessage());
        }
    }

    @Override
    @Transactional
    public BatchOrderResponse createBatchOrders(BatchOrderRequest request, Long merchantId) {
        List<OrderResponse> created = new ArrayList<>();
        List<String> errors = new ArrayList<>();

        int row = 1;
        for (CreateOrderRequest item : request.getOrders()) {
            try {
                OrderResponse res = createOrder(item, merchantId);
                created.add(res);
            } catch (Exception e) {
                errors.add("Dòng " + row + " lỗi: " + e.getMessage());
            }
            row++;
        }

        return BatchOrderResponse.builder()
                .totalSubmitted(request.getOrders().size())
                .successCount(created.size())
                .failureCount(errors.size())
                .createdOrders(created)
                .errors(errors)
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    @Cacheable(value = "order:tracking", key = "#trackingCode")
    public OrderResponse getOrderByTrackingCode(String trackingCode) {
        String cleanCode = TrackingCodeUtil.normalize(trackingCode);
        Order order = orderRepository.findByTrackingCode(cleanCode)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn hàng với mã: " + cleanCode));
        return mapToResponse(order);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<OrderResponse> getMerchantOrders(Long userId, String status, Pageable pageable) {
        return getMerchantOrders(userId, status, null, null, pageable);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<OrderResponse> getMerchantOrders(Long userId, String status, LocalDate startDate, LocalDate endDate,
            Pageable pageable) {
        boolean hasStatus = status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status);
        User user = userId != null ? userRepository.findById(userId).orElse(null) : null;

        if (startDate == null && endDate == null) {
            Page<Order> orders;
            if (user != null) {
                orders = queryOrdersByRoleScope(user, userId, hasStatus, status, pageable);
            } else {
                orders = hasStatus ? orderRepository.findByCurrentStatus(status, pageable)
                        : orderRepository.findAll(pageable);
            }
            return orders.map(this::mapToResponse);
        }

        Set<String> shipperPickedUpHistoryCodes = Collections.emptySet();
        boolean isPureShipper = user != null && hasAnyRole(user, ROLE_SHIPPER)
                && !hasAnyRole(user, ROLE_ADMIN, ROLE_BRANCH_MANAGER, ROLE_POST_OFFICE_MANAGER,
                        ROLE_WAREHOUSE_STAFF, ROLE_DISPATCHER);
        boolean includePickedUpHistory = isPureShipper && "PICKED_UP".equalsIgnoreCase(status);

        List<Order> scopedOrders;
        if (isPureShipper) {
            if (includePickedUpHistory) {
                shipperPickedUpHistoryCodes = collectShipperPickedUpCodesInDateRange(user.getId(), startDate, endDate);
                scopedOrders = collectShipperPickedUpOrders(user.getId(), shipperPickedUpHistoryCodes);
            } else {
                List<Order> assigned = orderRepository.findByAssignedShipperId(user.getId());
                scopedOrders = assigned != null ? assigned : Collections.emptyList();
            }
        } else {
            scopedOrders = getScopedOrdersByUser(user);
        }

        final Set<String> pickedUpLogCodes = shipperPickedUpHistoryCodes;
        List<Order> filtered = scopedOrders.stream()
                .filter(o -> {
                    if (isPureShipper && !hasStatus) {
                        String st = o.getCurrentStatus() != null ? o.getCurrentStatus().trim().toUpperCase() : "";
                        return !SHIPPER_UNSCANNED_HUB_STATUSES.contains(st);
                    }
                    if (includePickedUpHistory && o.getTrackingCode() != null
                            && pickedUpLogCodes.contains(o.getTrackingCode())) {
                        return true;
                    }
                    return !hasStatus || (o.getCurrentStatus() != null && status.equalsIgnoreCase(o.getCurrentStatus()));
                })
                .filter(o -> isOrderMatchingDateRange(o, status, startDate, endDate, pickedUpLogCodes))
                .sorted(Comparator.comparing(
                        (Order o) -> o.getUpdatedAt() != null ? o.getUpdatedAt() : o.getCreatedAt(),
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();

        if (pageable == null || pageable.isUnpaged()) {
            return new PageImpl<>(filtered.stream().map(this::mapToResponse).toList());
        }
        int total = filtered.size();
        int fromIndex = (int) Math.min(pageable.getOffset(), total);
        int toIndex = Math.min(fromIndex + pageable.getPageSize(), total);
        List<OrderResponse> pageContent = filtered.subList(fromIndex, toIndex).stream()
                .map(this::mapToResponse)
                .toList();
        return new PageImpl<>(pageContent, pageable, total);
    }

    private Set<String> collectShipperPickedUpCodesInDateRange(Long shipperId, LocalDate startDate, LocalDate endDate) {
        LocalDateTime startDt = startDate != null ? startDate.atStartOfDay() : LocalDate.of(2000, 1, 1).atStartOfDay();
        LocalDateTime endDt = endDate != null ? endDate.atTime(java.time.LocalTime.MAX)
                : LocalDate.of(2100, 12, 31).atTime(java.time.LocalTime.MAX);
        List<String> codes = trackingLogRepository.findDistinctTrackingCodesHandledByActorAndStatusInPeriod(
                shipperId, "PICKED_UP", startDt, endDt);
        if (codes == null || codes.isEmpty()) {
            return Collections.emptySet();
        }
        return new HashSet<>(codes);
    }

    private List<Order> collectShipperPickedUpOrders(Long shipperId, Set<String> pickedUpLogCodes) {
        Map<Long, Order> unique = new LinkedHashMap<>();
        List<Order> assigned = orderRepository.findByAssignedShipperId(shipperId);
        if (assigned != null) {
            assigned.forEach(o -> unique.put(o.getId(), o));
        }
        if (pickedUpLogCodes != null && !pickedUpLogCodes.isEmpty()) {
            List<Order> loggedOrders = orderRepository.findByTrackingCodeIn(new ArrayList<>(pickedUpLogCodes));
            if (loggedOrders != null) {
                loggedOrders.forEach(o -> unique.putIfAbsent(o.getId(), o));
            }
        }
        return new ArrayList<>(unique.values());
    }

    private boolean isOrderMatchingDateRange(Order o, String status, LocalDate startDate, LocalDate endDate,
            Set<String> pickedUpLogCodes) {
        if ("PICKED_UP".equalsIgnoreCase(status)) {
            if (pickedUpLogCodes != null && o.getTrackingCode() != null && pickedUpLogCodes.contains(o.getTrackingCode())) {
                return true;
            }
            LocalDateTime t = o.getPickupCompletedAt() != null ? o.getPickupCompletedAt()
                    : (o.getUpdatedAt() != null ? o.getUpdatedAt() : o.getCreatedAt());
            return isDateWithinRange(t, startDate, endDate);
        }
        if (STATUS_DELIVERED.equalsIgnoreCase(status)) {
            LocalDateTime t = o.getDeliveredAt() != null ? o.getDeliveredAt()
                    : (o.getUpdatedAt() != null ? o.getUpdatedAt() : o.getCreatedAt());
            return isDateWithinRange(t, startDate, endDate);
        }
        return isDateWithinRange(o.getCreatedAt(), startDate, endDate)
                || isDateWithinRange(o.getPickupCompletedAt(), startDate, endDate)
                || isDateWithinRange(o.getDeliveredAt(), startDate, endDate)
                || isDateWithinRange(o.getUpdatedAt(), startDate, endDate);
    }

    private boolean isDateWithinRange(LocalDateTime dateTime, LocalDate startDate, LocalDate endDate) {
        if (dateTime == null) {
            return false;
        }
        LocalDate d = dateTime.toLocalDate();
        return (startDate == null || !d.isBefore(startDate)) && (endDate == null || !d.isAfter(endDate));
    }

    private Page<Order> queryOrdersByRoleScope(User user, Long userId, boolean hasStatus, String status,
            Pageable pageable) {
        String optionalStatus = hasStatus ? status : null;
        if (hasAnyRole(user, ROLE_ADMIN)) {
            return hasStatus ? orderRepository.findByCurrentStatus(status, pageable)
                    : orderRepository.findAll(pageable);
        }
        if (hasAnyRole(user, ROLE_BRANCH_MANAGER) && user.getManagedProvinceId() != null) {
            return orderRepository.findByBranchProvinceAndStatus(user.getManagedProvinceId(), optionalStatus, pageable);
        }
        if (hasAnyRole(user, ROLE_POST_OFFICE_MANAGER, ROLE_WAREHOUSE_STAFF, ROLE_DISPATCHER)) {
            if (user.getAssignedPostOfficeId() != null) {
                return orderRepository.findByPostOfficeScope(user.getAssignedPostOfficeId(), optionalStatus, pageable);
            }
            if (user.getManagedProvinceId() != null) {
                return orderRepository.findByBranchProvinceAndStatus(user.getManagedProvinceId(), optionalStatus,
                        pageable);
            }
            if (hasAnyRole(user, ROLE_DISPATCHER)) {
                return hasStatus ? orderRepository.findByCurrentStatus(status, pageable)
                        : orderRepository.findAll(pageable);
            }
        }
        if (hasAnyRole(user, ROLE_SHIPPER)) {
            return hasStatus
                    ? orderRepository.findByAssignedShipperIdAndCurrentStatus(userId, status, pageable)
                    : orderRepository.findByAssignedShipperIdAndCurrentStatusNotIn(
                            userId, SHIPPER_UNSCANNED_HUB_STATUSES, pageable);
        }
        return hasStatus
                ? orderRepository.findByMerchantIdAndCurrentStatus(userId, status, pageable)
                : orderRepository.findByMerchantId(userId, pageable);
    }

    private boolean hasAnyRole(User user, String... targetRoles) {
        return user.getRoles().stream().anyMatch(r -> {
            for (String role : targetRoles) {
                if (role.equalsIgnoreCase(r.getRoleName())) {
                    return true;
                }
            }
            return false;
        });
    }

    @Override
    @Transactional(readOnly = true)
    public DashboardStatsResponse getDashboardStats(Long merchantId) {
        return getDashboardStats(null, null, null);
    }

    @Override
    @Transactional(readOnly = true)
    public DashboardStatsResponse getDashboardStats(CustomUserDetails currentUser, LocalDate startDate,
            LocalDate endDate) {
        List<Order> list = filterOrdersByDateRange(getOrdersForUserScope(currentUser), startDate, endDate);

        long total = list.size();
        long created = list.stream()
                .filter(o -> STATUS_CREATED.equals(o.getCurrentStatus()) || "PICKED_UP".equals(o.getCurrentStatus()))
                .count();
        long inTransit = list.stream()
                .filter(o -> "IN_TRANSIT".equals(o.getCurrentStatus()) || "AT_SORTING_HUB".equals(o.getCurrentStatus()))
                .count();
        long delivering = list.stream().filter(o -> "DELIVERING".equals(o.getCurrentStatus())).count();
        long delivered = list.stream().filter(o -> STATUS_DELIVERED.equals(o.getCurrentStatus())).count();
        long failed = list.stream()
                .filter(o -> "DELIVERY_FAILED".equals(o.getCurrentStatus()) || "RETURNING".equals(o.getCurrentStatus()))
                .count();

        BigDecimal codSum = list.stream()
                .filter(o -> STATUS_DELIVERED.equals(o.getCurrentStatus()))
                .map(Order::getCodAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal feeSum = list.stream()
                .map(Order::getTotalFee)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        double rate = total > 0 ? (double) delivered / total * 100.0 : 0.0;

        return DashboardStatsResponse.builder()
                .totalOrders(total)
                .createdOrders(created)
                .inTransitOrders(inTransit)
                .deliveringOrders(delivering)
                .deliveredOrders(delivered)
                .failedOrders(failed)
                .totalCodCollected(codSum)
                .totalShippingFee(feeSum)
                .successRate(Math.round(rate * 10.0) / 10.0)
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public List<Order> getOverdueOrdersForScope(CustomUserDetails currentUser) {
        LocalDateTime now = LocalDateTime.now();
        return getOrdersForUserScope(currentUser).stream()
                .filter(o -> o.getEstimatedDeliveryAt() != null && o.getEstimatedDeliveryAt().isBefore(now))
                .filter(o -> o.getCurrentStatus() == null
                        || !COMPLETED_OR_CLOSED_STATUSES.contains(o.getCurrentStatus().toUpperCase()))
                .sorted(Comparator.comparing(Order::getEstimatedDeliveryAt))
                .toList();
    }

    private List<Order> filterOrdersByDateRange(List<Order> orders, LocalDate startDate, LocalDate endDate) {
        if (startDate == null && endDate == null) {
            return orders;
        }
        return orders.stream()
                .filter(o -> isCreatedWithinDateRange(o, startDate, endDate))
                .toList();
    }

    private boolean isCreatedWithinDateRange(Order o, LocalDate startDate, LocalDate endDate) {
        if (o.getCreatedAt() == null) {
            return false;
        }
        LocalDate d = o.getCreatedAt().toLocalDate();
        return (startDate == null || !d.isBefore(startDate)) && (endDate == null || !d.isAfter(endDate));
    }

    private List<Order> getOrdersForUserScope(CustomUserDetails currentUser) {
        if (currentUser == null) {
            return orderRepository.findAll();
        }
        User user = userRepository.findById(currentUser.getId()).orElse(null);
        return getScopedOrdersByUser(user);
    }

    private List<Order> getScopedOrdersByUser(User user) {
        if (user == null) {
            return orderRepository.findAll();
        }

        if (hasAnyRole(user, ROLE_ADMIN)) {
            return orderRepository.findAll();
        }
        if (hasAnyRole(user, ROLE_BRANCH_MANAGER) && user.getManagedProvinceId() != null) {
            return orderRepository.findAll().stream()
                    .filter(o -> user.getManagedProvinceId().equals(o.getSenderProvinceId())
                            || user.getManagedProvinceId().equals(o.getReceiverProvinceId()))
                    .toList();
        }
        if (hasAnyRole(user, ROLE_POST_OFFICE_MANAGER, ROLE_WAREHOUSE_STAFF, ROLE_DISPATCHER)) {
            if (user.getAssignedPostOfficeId() != null) {
                return orderRepository.findByPostOfficeScopeList(user.getAssignedPostOfficeId());
            }
            if (user.getManagedProvinceId() != null) {
                return orderRepository.findAll().stream()
                        .filter(o -> user.getManagedProvinceId().equals(o.getSenderProvinceId())
                                || user.getManagedProvinceId().equals(o.getReceiverProvinceId()))
                        .toList();
            }
            if (hasAnyRole(user, ROLE_DISPATCHER)) {
                return orderRepository.findAll();
            }
        }
        if (hasAnyRole(user, ROLE_SHIPPER)) {
            return orderRepository.findByAssignedShipperId(user.getId());
        }
        return orderRepository.findByMerchantId(user.getId(), Pageable.unpaged()).getContent();
    }

    private Warehouse findNearestPostOffice(Double lat, Double lng, Integer provinceId, String wardName,
            String senderAddress) {
        List<Warehouse> activeWhs = warehouseRepository.findByIsActiveTrue();
        if (activeWhs.isEmpty()) {
            return null;
        }
        Warehouse gpsClosest = findClosestWarehouseByGps(activeWhs, lat, lng);
        if (gpsClosest != null) {
            return gpsClosest;
        }
        Warehouse provinceBest = findBestWarehouseInProvince(activeWhs, provinceId, wardName, senderAddress);
        if (provinceBest != null) {
            return provinceBest;
        }
        return activeWhs.stream()
                .filter(w -> WH_TYPE_SPOKE.equalsIgnoreCase(w.getType()))
                .findFirst()
                .orElse(activeWhs.get(0));
    }

    private Warehouse findClosestWarehouseByGps(List<Warehouse> activeWhs, Double lat, Double lng) {
        if (lat == null || lng == null || lat == 0.0 || lng == 0.0) {
            return null;
        }
        Warehouse closest = null;
        double minDistance = Double.MAX_VALUE;
        for (Warehouse wh : activeWhs) {
            if (wh.getLatitude() == null || wh.getLongitude() == null) {
                continue;
            }
            double dist = calculateDistanceKm(lat, lng, wh.getLatitude(), wh.getLongitude());
            double adjustedDist = WH_TYPE_SPOKE.equalsIgnoreCase(wh.getType()) ? dist * 0.9 : dist;
            if (adjustedDist < minDistance) {
                minDistance = adjustedDist;
                closest = wh;
            }
        }
        if (closest != null) {
            log.info("Tìm thấy bưu cục gần nhất theo GPS: {} (khoảng cách: ~{} km)", closest.getName(),
                    Math.round(minDistance * 10.0) / 10.0);
        }
        return closest;
    }

    private Warehouse findBestWarehouseInProvince(List<Warehouse> activeWhs, Integer provinceId, String wardName,
            String senderAddress) {
        if (provinceId == null) {
            return null;
        }
        List<Warehouse> provinceWhs = activeWhs.stream()
                .filter(w -> provinceId.equals(w.getProvinceId()))
                .toList();
        if (provinceWhs.isEmpty()) {
            return null;
        }
        Warehouse textMatched = scoreWarehouseMatches(provinceWhs, wardName, senderAddress);
        if (textMatched != null) {
            return textMatched;
        }
        Warehouse routeWh = findActiveWarehouseByWardRoute(provinceId, wardName);
        if (routeWh != null) {
            return routeWh;
        }
        return provinceWhs.stream()
                .filter(w -> WH_TYPE_SPOKE.equalsIgnoreCase(w.getType()))
                .findFirst()
                .orElse(provinceWhs.get(0));
    }

    private Warehouse scoreWarehouseMatches(List<Warehouse> provinceWhs, String wardName, String senderAddress) {
        String normWard = normalizeSearchText(wardName);
        String cleanWardKeyword = normWard.replaceAll("^(xa|phuong|thi tran|tp|thanh pho|tinh)\\s+", "").trim();
        String normAddr = normalizeSearchText(senderAddress);

        Warehouse bestMatchedWh = null;
        int maxScore = 0;
        for (Warehouse wh : provinceWhs) {
            int score = computeWarehouseMatchScore(wh, cleanWardKeyword, normAddr, senderAddress);
            if (score > maxScore) {
                maxScore = score;
                bestMatchedWh = wh;
            }
        }
        if (bestMatchedWh != null && maxScore >= 30) {
            log.info("Khớp bưu cục thành công: {} (Score: {}) cho địa chỉ: {}, Xã/Phường: {}",
                    bestMatchedWh.getName(), maxScore, senderAddress, wardName);
            return bestMatchedWh;
        }
        return null;
    }

    private int computeWarehouseMatchScore(Warehouse wh, String cleanWardKeyword, String normAddr,
            String senderAddress) {
        int score = 0;
        String whName = normalizeSearchText(wh.getName());
        String whAddr = normalizeSearchText(wh.getAddress());
        String whCode = normalizeSearchText(wh.getCode());

        if (cleanWardKeyword.length() >= 3) {
            if (whName.contains(cleanWardKeyword))
                score += 60;
            if (whAddr.contains(cleanWardKeyword))
                score += 50;
            if (whCode.contains(cleanWardKeyword.replace(" ", "")))
                score += 40;
        }
        if (!normAddr.isEmpty()) {
            if (whName.contains(normAddr))
                score += 40;
            if (whAddr.contains(normAddr))
                score += 30;
            score += computeAddressPartsScore(senderAddress, whName, whAddr);
        }
        if (WH_TYPE_SPOKE.equalsIgnoreCase(wh.getType())) {
            score += 5;
        }
        return score;
    }

    private int computeAddressPartsScore(String senderAddress, String whName, String whAddr) {
        if (senderAddress == null) {
            return 0;
        }
        int score = 0;
        for (String part : senderAddress.split("[,;\\-]")) {
            String cleanPart = normalizeSearchText(part).trim();
            if (cleanPart.length() >= 3 && !cleanPart.matches("^(ha noi|tp hcm|viet nam|so \\d+.*)$")
                    && (whName.contains(cleanPart) || whAddr.contains(cleanPart))) {
                score += 30;
            }
        }
        return score;
    }

    private Warehouse findActiveWarehouseByWardRoute(Integer provinceId, String wardName) {
        if (wardName == null || wardName.isBlank()) {
            return null;
        }
        List<DeliveryRoute> matchedRoutes = routeRepository.findMatchingRoutes(provinceId, wardName.trim());
        if (matchedRoutes.isEmpty() || matchedRoutes.get(0).getPostOfficeId() == null) {
            return null;
        }
        Optional<Warehouse> whByRoute = warehouseRepository.findById(matchedRoutes.get(0).getPostOfficeId());
        if (whByRoute.isPresent() && Boolean.TRUE.equals(whByRoute.get().getIsActive())) {
            log.info("Khớp bưu cục qua tuyến đường phân bổ: {}", whByRoute.get().getName());
            return whByRoute.get();
        }
        return null;
    }

    /**
     * Tự động tìm kiếm Shipper trực thuộc Bưu cục đó để đến lấy hàng.
     * TUYỆT ĐỐI KHÔNG gán shipper của bưu cục khác sang!
     */
    private User findNearestShipper(Warehouse postOffice, DeliveryRoute matchedRoute) {
        if (postOffice == null) {
            return null;
        }

        // 1. Nếu tuyến đường đã có bưu tá phụ trách VÀ tuyến đường đó thuộc đúng bưu
        // cục này
        if (matchedRoute != null && postOffice.getId().equals(matchedRoute.getPostOfficeId())
                && matchedRoute.getAssignedShipperId() != null) {
            Optional<User> shipperOpt = userRepository.findById(matchedRoute.getAssignedShipperId());
            if (shipperOpt.isPresent() && Boolean.TRUE.equals(shipperOpt.get().getIsActive())) {
                log.info("Gán bưu tá theo tuyến đường phụ trách [{}] của bưu cục {}: {}",
                        matchedRoute.getRouteName(), postOffice.getName(), shipperOpt.get().getFullName());
                return shipperOpt.get();
            }
        }

        // 2. Tìm bưu tá thuộc đúng bưu cục này
        List<User> poShippers = userRepository
                .findByRoles_RoleNameAndAssignedPostOfficeId(ROLE_SHIPPER, postOffice.getId())
                .stream().filter(u -> Boolean.TRUE.equals(u.getIsActive())).toList();
        if (!poShippers.isEmpty()) {
            log.info("Gán bưu tá trực thuộc bưu cục {}: {}", postOffice.getName(), poShippers.get(0).getFullName());
            return poShippers.get(0);
        }

        // 3. Nếu bưu cục chưa có shipper nào, trả về null để Quản lý bưu cục phân công
        // sau (không gán nhầm shipper bưu cục khác)
        log.warn("Bưu cục [{}] (ID: {}) hiện chưa có bưu tá hoạt động. Đơn hàng sẽ chờ bưu cục điều phối.",
                postOffice.getName(), postOffice.getId());
        return null;
    }

    private String normalizeSearchText(String input) {
        if (input == null)
            return "";
        String temp = Normalizer.normalize(input, Normalizer.Form.NFD);
        Pattern pattern = Pattern.compile("\\p{InCombiningDiacriticalMarks}+");
        String normalized = pattern.matcher(temp).replaceAll("").toLowerCase();
        return normalized.replace('đ', 'd').replace('Đ', 'd').replaceAll("[^a-z0-9\\s]", " ").replaceAll("\\s+", " ")
                .trim();
    }

    private double calculateDistanceKm(double lat1, double lon1, double lat2, double lon2) {
        final int R = 6371; // Bán kính Trái Đất (km)
        double latDistance = Math.toRadians(lat2 - lat1);
        double lonDistance = Math.toRadians(lon2 - lon1);
        double a = Math.sin(latDistance / 2) * Math.sin(latDistance / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                        * Math.sin(lonDistance / 2) * Math.sin(lonDistance / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    @Override
    @Transactional(readOnly = true)
    @Cacheable(value = "order:timeline", key = "#trackingCode")
    public List<OrderTrackingLog> getOrderTimeline(String trackingCode) {
        List<OrderTrackingLog> list = trackingLogRepository.findByTrackingCodeOrderByCreatedAtDesc(trackingCode);
        for (OrderTrackingLog logEntry : list) {
            if (logEntry.getGpsLat() == null && logEntry.getLocationId() != null) {
                warehouseRepository.findById(logEntry.getLocationId()).ifPresent(wh -> {
                    logEntry.setGpsLat(wh.getLatitude());
                    logEntry.setGpsLng(wh.getLongitude());
                });
            }
        }
        return list;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, Object> getPublicTrackingData(String trackingCode) {
        OrderResponse order = (self != null ? self.getOrderByTrackingCode(trackingCode)
                : getOrderByTrackingCode(trackingCode));
        List<OrderTrackingLog> timeline = (self != null ? self.getOrderTimeline(trackingCode)
                : getOrderTimeline(trackingCode));

        // Bảo mật thông tin cá nhân & mã OTP khi tra cứu công khai
        if (order != null) {
            order.setDeliveryOtp(null);
            if (order.getReceiverPhone() != null && order.getReceiverPhone().length() >= 7) {
                String phone = order.getReceiverPhone();
                order.setReceiverPhone(phone.substring(0, 3) + "****" + phone.substring(phone.length() - 3));
            }
            if (order.getSenderPhone() != null && order.getSenderPhone().length() >= 7) {
                String phone = order.getSenderPhone();
                order.setSenderPhone(phone.substring(0, 3) + "****" + phone.substring(phone.length() - 3));
            }
        }

        List<Map<String, Object>> routeWaypoints = buildRouteWaypoints(order, timeline);

        Map<String, Object> data = new HashMap<>();
        data.put("order", order);
        data.put("timeline", timeline);
        data.put("routeWaypoints", routeWaypoints);
        return data;
    }

    private List<Map<String, Object>> buildRouteWaypoints(OrderResponse order, List<OrderTrackingLog> timeline) {
        List<Map<String, Object>> waypoints = new ArrayList<>();
        if (order == null)
            return waypoints;

        waypoints.add(buildSenderWaypoint(order));
        appendWarehouseWaypoints(waypoints, timeline);
        waypoints.add(buildReceiverWaypoint(order, waypoints.size() + 1));

        String status = order.getCurrentStatus();
        if ("RETURNING".equalsIgnoreCase(status) || STATUS_RETURNED.equalsIgnoreCase(status)) {
            waypoints.add(buildReturnWaypoint(order, waypoints.size() + 1));
        }

        return waypoints;
    }

    private Map<String, Object> buildSenderWaypoint(OrderResponse order) {
        Map<String, Object> wp = new HashMap<>();
        wp.put("id", "WP_SENDER");
        wp.put(KEY_INDEX, 1);
        wp.put("name", "Điểm gửi (Shop): " + (order.getSenderName() != null ? order.getSenderName() : "Người gửi"));
        wp.put(KEY_ADDRESS, order.getSenderAddress());
        wp.put("lat", order.getSenderLat() != null ? order.getSenderLat() : 20.9720);
        wp.put("lng", order.getSenderLng() != null ? order.getSenderLng() : 105.7574);
        wp.put("type", "SENDER");
        wp.put(KEY_STATUS, STATUS_CREATED);
        wp.put(KEY_STATUS_LABEL, "Khởi tạo đơn hàng");
        wp.put(KEY_TIMESTAMP, order.getCreatedAt());
        wp.put(KEY_IS_COMPLETED, true);
        return wp;
    }

    private void appendWarehouseWaypoints(List<Map<String, Object>> waypoints, List<OrderTrackingLog> timeline) {
        List<OrderTrackingLog> ascLogs = new ArrayList<>(timeline);
        ascLogs.sort(Comparator.comparing(OrderTrackingLog::getCreatedAt));

        Set<Long> visitedWarehouseIds = new LinkedHashSet<>();
        for (OrderTrackingLog logEntry : ascLogs) {
            Long locId = logEntry.getLocationId();
            if (locId == null || !visitedWarehouseIds.add(locId)) {
                continue;
            }
            Warehouse wh = warehouseRepository.findById(locId).orElse(null);
            if (wh != null && wh.getLatitude() != null && wh.getLongitude() != null) {
                Map<String, Object> wp = new HashMap<>();
                wp.put("id", "WP_WH_" + wh.getId());
                wp.put(KEY_INDEX, waypoints.size() + 1);
                wp.put("name", wh.getName());
                wp.put("code", wh.getCode());
                wp.put(KEY_ADDRESS, wh.getAddress());
                wp.put("lat", wh.getLatitude());
                wp.put("lng", wh.getLongitude());
                wp.put("type", wh.getType());
                wp.put(KEY_STATUS, logEntry.getStatus());
                wp.put(KEY_STATUS_LABEL,
                        logEntry.getLocationName() != null ? logEntry.getLocationName() : wh.getName());
                wp.put(KEY_TIMESTAMP, logEntry.getCreatedAt());
                wp.put("description", logEntry.getDescription());
                wp.put("actorName", logEntry.getActorName());
                wp.put(KEY_IS_COMPLETED, true);
                waypoints.add(wp);
            }
        }
    }

    private Double fallbackCoord(Double explicitCoord, boolean isHcm, double hcmFallback, double hnFallback) {
        if (explicitCoord != null) {
            return explicitCoord;
        }
        return isHcm ? hcmFallback : hnFallback;
    }

    private Map<String, Object> buildReceiverWaypoint(OrderResponse order, int index) {
        boolean isHcm = order.getReceiverProvinceId() != null && order.getReceiverProvinceId() == 79;
        Double recLat = fallbackCoord(order.getReceiverLat(), isHcm, 10.7728, 10.8231);
        Double recLng = fallbackCoord(order.getReceiverLng(), isHcm, 106.7001, 106.6297);

        Map<String, Object> wp = new HashMap<>();
        wp.put("id", "WP_RECEIVER");
        wp.put(KEY_INDEX, index);
        wp.put("name",
                "Điểm nhận (Khách): " + (order.getReceiverName() != null ? order.getReceiverName() : "Người nhận"));
        wp.put(KEY_ADDRESS, order.getReceiverAddress());
        wp.put("lat", recLat);
        wp.put("lng", recLng);
        wp.put("type", "RECEIVER");
        wp.put(KEY_STATUS, order.getCurrentStatus());
        wp.put(KEY_STATUS_LABEL, "Điểm giao nhận chặng cuối");
        wp.put(KEY_TIMESTAMP, order.getDeliveredAt() != null ? order.getDeliveredAt() : order.getUpdatedAt());
        wp.put(KEY_IS_COMPLETED, STATUS_DELIVERED.equalsIgnoreCase(order.getCurrentStatus()));
        return wp;
    }

    private Map<String, Object> buildReturnWaypoint(OrderResponse order, int index) {
        Map<String, Object> wp = new HashMap<>();
        wp.put("id", "WP_RETURN_SHOP");
        wp.put(KEY_INDEX, index);
        wp.put("name", "Hoàn trả về Shop: " + (order.getSenderName() != null ? order.getSenderName() : "Người gửi"));
        wp.put(KEY_ADDRESS, order.getSenderAddress());
        wp.put("lat", order.getSenderLat() != null ? order.getSenderLat() : 20.9720);
        wp.put("lng", order.getSenderLng() != null ? order.getSenderLng() : 105.7574);
        wp.put("type", "RETURN_SENDER");
        wp.put(KEY_STATUS, order.getCurrentStatus());
        wp.put(KEY_STATUS_LABEL, STATUS_RETURNED.equalsIgnoreCase(order.getCurrentStatus())
                ? "Đã hoàn trả tận tay Shop thành công"
                : "Đang luân chuyển hoàn về Shop");
        wp.put(KEY_TIMESTAMP, order.getUpdatedAt());
        wp.put(KEY_IS_COMPLETED, STATUS_RETURNED.equalsIgnoreCase(order.getCurrentStatus()));
        return wp;
    }

    private String generateUniqueTrackingCode() {
        String prefix = "RKP" + LocalDate.now().format(DateTimeFormatter.ofPattern("yyMMdd"));
        String code;
        do {
            String rand = vn.rikkei.post.util.RandomCodeUtil.nextSixDigitPin();
            code = prefix + rand;
        } while (orderRepository.existsByTrackingCode(code));
        return code;
    }

    private String generateRoutingCode(Integer provId, Integer distId) {
        String pStr = provId != null ? String.format("%02d", provId) : "00";
        String dStr = distId != null ? String.format("%03d", distId) : "000";
        return "RKP-" + pStr + "-" + dStr;
    }

    private OrderResponse mapToResponse(Order order) {
        String poName = getWarehouseName(order.getAssignedPostOfficeId());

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
                .actualWeightGram(order.getActualWeightGram())
                .volumetricWeightGram(order.getVolumetricWeightGram())
                .billableWeightGram(order.getBillableWeightGram())
                .shippingFee(order.getShippingFee())
                .insuranceFee(order.getInsuranceFee())
                .codFee(defaultDecimal(order.getCodFee()))
                .totalFee(order.getTotalFee())
                .codAmount(order.getCodAmount())
                .paymentParty(order.getPaymentParty())
                .serviceType(order.getServiceType())
                .pickupType(order.getPickupType())
                .pickupFee(order.getPickupFee())
                .routingCode(order.getRoutingCode())
                .currentStatus(order.getCurrentStatus())
                .deliveryAttempts(order.getDeliveryAttempts())
                .notes(order.getNotes())
                .podPhotoUrl(order.getPodPhotoUrl())
                .podSignatureUrl(order.getPodSignatureUrl())
                .podLatitude(order.getPodLatitude())
                .podLongitude(order.getPodLongitude())
                .podReceiverName(order.getPodReceiverName())
                .deliveryOtp(order.getDeliveryOtp())
                .rescheduledDeliveryDate(order.getRescheduledDeliveryDate())
                .failureProofPhotoUrl(order.getFailureProofPhotoUrl())
                .paymentMethod(order.getPaymentMethod())
                .assignedShipperId(order.getAssignedShipperId())
                .assignedShipperName(order.getAssignedShipperName())
                .assignedShipperPhone(order.getAssignedShipperPhone())
                .assignedPostOfficeId(order.getAssignedPostOfficeId())
                .postOfficeName(poName)
                .assignedRouteId(order.getAssignedRouteId())
                .pickupCompletedAt(order.getPickupCompletedAt())
                .deliveredAt(order.getDeliveredAt())
                .estimatedDeliveryAt(order.getEstimatedDeliveryAt())
                .isReconciled(order.getIsReconciled())
                .reconciliationSheetCode(order.getReconciliationSheetCode())
                .isPickupFeeCollected(order.getIsPickupFeeCollected())
                .pickupFeeCollectedByShipperId(order.getPickupFeeCollectedByShipperId())
                .pickupFeeCollectedAt(order.getPickupFeeCollectedAt())
                .isShopReturnFeeCollected(order.getIsShopReturnFeeCollected())
                .returnFeePaidMethod(order.getReturnFeePaidMethod())
                .returnFeeAmount(order.getReturnFeeAmount())
                .createdAt(order.getCreatedAt())
                .updatedAt(order.getUpdatedAt())
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public MerchantAddress getDefaultSenderAddress(Long merchantId) {
        return merchantAddressRepository.findFirstByMerchantIdAndIsDefaultTrue(merchantId).orElse(null);
    }

    @Override
    @Transactional
    public MerchantAddress saveDefaultSenderAddress(MerchantAddress request, Long merchantId) {
        User merchant = userRepository.findById(merchantId).orElse(null);
        if (merchant == null) {
            throw new IllegalArgumentException("Không tìm thấy thông tin Merchant!");
        }

        MerchantAddress addr = merchantAddressRepository.findFirstByMerchantIdAndIsDefaultTrue(merchantId)
                .orElse(MerchantAddress.builder().merchant(merchant).isDefault(true).build());

        addr.setContactName(request.getContactName());
        addr.setContactPhone(request.getContactPhone());
        addr.setProvinceId(request.getProvinceId());
        addr.setProvinceName(request.getProvinceName() != null ? request.getProvinceName() : "");
        addr.setDistrictId(request.getDistrictId() != null ? request.getDistrictId() : 0);
        addr.setDistrictName(request.getDistrictName() != null ? request.getDistrictName() : "");
        addr.setWardId(request.getWardId() != null ? request.getWardId() : 0);
        addr.setWardName(request.getWardName() != null ? request.getWardName() : "");
        addr.setStreetAddress(request.getStreetAddress());
        addr.setIsDefault(true);

        return merchantAddressRepository.save(addr);
    }

    private void saveOrUpdateDefaultSenderAddress(Long merchantId, CreateOrderRequest request) {
        if (merchantId == null)
            return;
        boolean hasExisting = merchantAddressRepository.findFirstByMerchantIdAndIsDefaultTrue(merchantId).isPresent();

        // Tự động lưu nếu người dùng tích chọn hoặc nếu người dùng chưa từng có địa chỉ
        // gửi nào
        if (Boolean.TRUE.equals(request.getSaveAsDefaultSender()) || !hasExisting) {
            User merchant = userRepository.findById(merchantId).orElse(null);
            if (merchant == null)
                return;

            MerchantAddress addr = merchantAddressRepository.findFirstByMerchantIdAndIsDefaultTrue(merchantId)
                    .orElse(MerchantAddress.builder().merchant(merchant).isDefault(true).build());

            addr.setContactName(request.getSenderName());
            addr.setContactPhone(request.getSenderPhone());
            addr.setProvinceId(request.getSenderProvinceId());
            addr.setProvinceName("");
            addr.setDistrictId(request.getSenderDistrictId() != null ? request.getSenderDistrictId() : 0);
            addr.setDistrictName("");
            addr.setWardId(request.getSenderWardId() != null ? request.getSenderWardId() : 0);
            addr.setWardName(request.getSenderWardName() != null ? request.getSenderWardName() : "");
            addr.setStreetAddress(request.getSenderAddress());
            addr.setIsDefault(true);

            merchantAddressRepository.save(addr);
        }
    }
}
