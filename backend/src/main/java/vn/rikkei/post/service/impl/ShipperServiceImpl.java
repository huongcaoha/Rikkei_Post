package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import jakarta.persistence.criteria.Predicate;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.payos.PayOS;
import vn.payos.model.v2.paymentRequests.CreatePaymentLinkRequest;
import vn.payos.model.v2.paymentRequests.CreatePaymentLinkResponse;
import vn.payos.model.v2.paymentRequests.PaymentLink;
import vn.payos.model.v2.paymentRequests.PaymentLinkStatus;
import vn.payos.model.webhooks.Webhook;
import vn.payos.model.webhooks.WebhookData;
import vn.rikkei.post.dto.order.OrderResponse;
import vn.rikkei.post.dto.shipper.*;
import vn.rikkei.post.entity.Order;
import vn.rikkei.post.entity.OrderTrackingLog;
import vn.rikkei.post.entity.ShipperAssignment;
import vn.rikkei.post.entity.ShipperCashSubmission;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.entity.Warehouse;
import vn.rikkei.post.exception.ServiceOperationException;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.service.EmailService;
import vn.rikkei.post.service.ShipperService;
import vn.rikkei.post.service.WebSocketNotificationService;
import vn.rikkei.post.util.RandomCodeUtil;
import vn.rikkei.post.util.TrackingCodeUtil;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class ShipperServiceImpl implements ShipperService {

    private static final String STATUS_COMPLETED = "COMPLETED";
    private static final String STATUS_IN_WAREHOUSE = "IN_WAREHOUSE";
    private static final String STATUS_AT_SORTING_HUB = "AT_SORTING_HUB";
    private static final String STATUS_IN_TRANSIT = "IN_TRANSIT";
    private static final String STATUS_DELIVERING = "DELIVERING";
    private static final String STATUS_DELIVERED = "DELIVERED";
    private static final String STATUS_DELIVERY_FAILED = "DELIVERY_FAILED";
    private static final String STATUS_RETURNING = "RETURNING";
    private static final String STATUS_RETURNED = "RETURNED";
    private static final String STATUS_CREATED = "CREATED";
    private static final String STATUS_PICKED_UP = "PICKED_UP";
    private static final String STATUS_CANCELLED = "CANCELLED";
    private static final String STATUS_PENDING = "PENDING";
    private static final String CAT_PICKUP_PENDING = "PICKUP_PENDING";
    private static final String CAT_COD_COLLECTED = "COD_COLLECTED";
    private static final String CAT_PICKUP = "PICKUP";

    private static final String ROLE_ADMIN = "ROLE_ADMIN";
    private static final String ROLE_BRANCH_MANAGER = "ROLE_BRANCH_MANAGER";
    private static final String ROLE_POST_OFFICE_MANAGER = "ROLE_POST_OFFICE_MANAGER";
    private static final String ROLE_WAREHOUSE_STAFF = "ROLE_WAREHOUSE_STAFF";
    private static final String ROLE_SHIPPER = "ROLE_SHIPPER";

    private static final String LOC_POST_OFFICE = "POST_OFFICE";
    private static final String LOC_DELIVERY_POINT = "DELIVERY_POINT";
    private static final String LOC_PO_PREFIX = "Kho bưu cục: ";
    private static final String LOC_SHOP_DEFAULT = "Địa chỉ Shop";
    private static final String LOC_RECEIVER_PREFIX = "Địa chỉ người nhận: ";
    private static final String DEVICE_MOBILE_SCANNER = "SHIPPER_MOBILE_SCANNER";
    private static final String DEVICE_SHIPPER_APP = "SHIPPER_APP";
    private static final String PARTY_RECEIVER = "RECEIVER";
    private static final String PARTY_SENDER = "SENDER";
    private static final String TX_TYPE_COD_SETTLEMENT = "COD_DELIVERY_SETTLEMENT";
    private static final String PAY_METHOD_PAYOS = "PAYOS";
    private static final String PAY_METHOD_VIETQR = "VIETQR";

    private static final String KEY_MESSAGE = "message";
    private static final String KEY_SUBMISSION_CODE = "submissionCode";
    private static final String KEY_SHIFT_DATE = "shiftDate";
    private static final String KEY_STATUS = "status";

    private static final String ERR_TRACKING_NOT_FOUND = "Không tìm thấy bưu gửi với mã vận đơn: ";
    private static final String MSG_ORDER_PREFIX = "Đơn hàng [";
    private static final String ERR_SHIPPER_NOT_FOUND = "Không tìm thấy thông tin bưu tá!";
    private static final String ERR_ORDER_NOT_FOUND = "Không tìm thấy đơn hàng: ";
    private static final String ERR_ACTOR_NOT_FOUND = "Không tìm thấy thông tin tài khoản thao tác!";
    private static final String ERR_PARCEL_NOT_FOUND = "Không tìm thấy bưu gửi: ";
    private static final String WARN_WS_FAILED = "Lỗi gửi thông báo WebSocket: {}";
    private static final String KEYWORD_CANCEL_ORDER = "hủy đơn";
    private static final String KEYWORD_REJECT = "từ chối";
    private static final String NAME_DEFAULT_CUSTOMER = "Khách hàng";
    private static final String TITLE_SHIPPER = "Bưu tá";
    private static final String SUFFIX_DELIVERY_ACTOR = " (Phát hàng)";

    private static final Map<String, Set<String>> ALLOWED_STATUS_TRANSITIONS = Map.of(
            STATUS_CREATED, Set.of(STATUS_PICKED_UP, STATUS_AT_SORTING_HUB, STATUS_CANCELLED),
            STATUS_PICKED_UP, Set.of(STATUS_AT_SORTING_HUB),
            STATUS_AT_SORTING_HUB,
            Set.of(STATUS_DELIVERING, STATUS_IN_TRANSIT, STATUS_RETURNING, STATUS_AT_SORTING_HUB, STATUS_IN_WAREHOUSE),
            STATUS_IN_WAREHOUSE,
            Set.of(STATUS_DELIVERING, STATUS_IN_TRANSIT, STATUS_RETURNING, STATUS_AT_SORTING_HUB, STATUS_IN_WAREHOUSE),
            STATUS_IN_TRANSIT, Set.of(STATUS_AT_SORTING_HUB, STATUS_IN_WAREHOUSE, STATUS_DELIVERING),
            STATUS_DELIVERING,
            Set.of(STATUS_DELIVERED, STATUS_DELIVERY_FAILED, STATUS_RETURNING, STATUS_AT_SORTING_HUB,
                    STATUS_IN_WAREHOUSE),
            STATUS_DELIVERY_FAILED,
            Set.of(STATUS_DELIVERING, STATUS_DELIVERY_FAILED, STATUS_RETURNING, STATUS_AT_SORTING_HUB,
                    STATUS_IN_WAREHOUSE),
            STATUS_RETURNING, Set.of(STATUS_RETURNED, STATUS_RETURNING, STATUS_AT_SORTING_HUB, STATUS_IN_TRANSIT));

    private static final Set<String> SHIPPER_ALLOWED_TARGETS = Set.of(
            STATUS_PICKED_UP, STATUS_DELIVERING, STATUS_DELIVERED, STATUS_DELIVERY_FAILED, STATUS_RETURNING,
            STATUS_RETURNED);

    private static final DateTimeFormatter TIME_FORMATTER = DateTimeFormatter.ofPattern("HH:mm:ss 'ngày' dd/MM/yyyy");

    private final OrderRepository orderRepository;
    private final OrderTrackingLogRepository trackingLogRepository;
    private final ShipperAssignmentRepository assignmentRepository;
    private final UserRepository userRepository;
    private final WarehouseRepository warehouseRepository;
    private final WebSocketNotificationService webSocketNotificationService;
    private final EmailService emailService;
    private final ShipperCashSubmissionRepository cashSubmissionRepository;
    private final PayOS payOS;
    private final vn.rikkei.post.service.RedisService redisService;
    private final vn.rikkei.post.repository.MerchantWalletRepository walletRepository;
    private final vn.rikkei.post.repository.WalletTransactionRepository transactionRepository;
    private final Map<Long, String> warehouseNameCache = new java.util.concurrent.ConcurrentHashMap<>();

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private vn.rikkei.post.service.BillingService billingService;

    @Value("${app.public-base-url:https://rikkei-avatar.online}")
    private String publicBaseUrl = "https://rikkei-avatar.online";

    private void rejectInstantOrder(Order order) {
        if (order != null && "INSTANT".equalsIgnoreCase(order.getServiceType())) {
            throw new IllegalStateException(
                    "Đơn Hỏa tốc (INSTANT) được điều phối trực tiếp cho Tài xế Hỏa tốc, không qua bưu cục hay bưu tá!");
        }
    }

    private String getWarehouseName(Long warehouseId) {
        if (warehouseId == null)
            return null;
        return warehouseNameCache.computeIfAbsent(warehouseId,
                id -> warehouseRepository.findById(id).map(Warehouse::getName).orElse(null));
    }

    private Order saveOrderAndEvictCache(Order order) {
        Order saved = orderRepository.save(order);
        if (redisService != null && saved.getTrackingCode() != null) {
            try {
                redisService.evictOrderCache(saved.getTrackingCode());
            } catch (Exception e) {
                log.warn("Lỗi khi evict cache đơn hàng: {}", e.getMessage());
            }
        }
        return saved;
    }

    @Override
    @Transactional(readOnly = true)
    public List<OrderResponse> getMyAssignedOrders(Long shipperId, String category, LocalDate startDate,
            LocalDate endDate) {
        return getMyAssignedOrders(shipperId, null, category, startDate, endDate);
    }

    @Override
    @Transactional(readOnly = true)
    public List<OrderResponse> getMyAssignedOrders(Long userId, Long filterShipperId, String category,
            LocalDate startDate, LocalDate endDate) {
        User currentUser = userRepository.findById(userId).orElse(null);
        List<Order> orders = getOrdersByScopeAndShipper(currentUser, filterShipperId);

        // 1. Phân loại theo category yêu cầu của shipper / bưu cục
        orders = filterOrdersByCategory(orders, category);

        // 2. Lọc theo khoảng ngày (startDate, endDate)
        if (startDate != null || endDate != null) {
            orders = orders.stream()
                    .filter(o -> isMatchDate(o, category, startDate, endDate))
                    .toList();
        }

        return orders.stream().map(this::mapToResponse).toList();
    }

    private List<Order> filterOrdersByCategory(List<Order> orders, String category) {
        if (category == null || category.isBlank() || "ALL".equalsIgnoreCase(category)) {
            return orders;
        }
        String cat = category.toUpperCase().trim();
        return switch (cat) {
            case CAT_PICKUP_PENDING, CAT_PICKUP -> filterByStatuses(orders, STATUS_CREATED);
            case STATUS_PICKED_UP -> filterByStatuses(orders, STATUS_PICKED_UP);
            case STATUS_IN_WAREHOUSE, STATUS_AT_SORTING_HUB ->
                filterByStatuses(orders, STATUS_AT_SORTING_HUB, STATUS_IN_TRANSIT, STATUS_PICKED_UP);
            case STATUS_DELIVERING, "DELIVERY" -> filterByStatuses(orders, STATUS_DELIVERING);
            case STATUS_DELIVERED -> filterByStatuses(orders, STATUS_DELIVERED);
            case CAT_COD_COLLECTED -> orders.stream()
                    .filter(o -> (STATUS_DELIVERED.equalsIgnoreCase(o.getCurrentStatus())
                            && computeExpectedCustomerCollection(o).compareTo(BigDecimal.ZERO) > 0)
                            || Boolean.TRUE.equals(o.getIsPickupFeeCollected()))
                    .toList();
            case STATUS_DELIVERY_FAILED -> filterByStatuses(orders, STATUS_DELIVERY_FAILED, STATUS_RETURNING);
            default -> orders;
        };
    }

    private List<Order> filterByStatuses(List<Order> orders, String... allowedStatuses) {
        Set<String> statusSet = Set.of(allowedStatuses);
        return orders.stream()
                .filter(o -> o.getCurrentStatus() != null && statusSet.contains(o.getCurrentStatus().toUpperCase()))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, Object> getShipperSummary(Long shipperId, LocalDate startDate, LocalDate endDate) {
        return getShipperSummary(shipperId, null, startDate, endDate);
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, Object> getShipperSummary(Long userId, Long filterShipperId, LocalDate startDate,
            LocalDate endDate) {
        User currentUser = userRepository.findById(userId).orElse(null);
        List<Order> orders = getOrdersByScopeAndShipper(currentUser, filterShipperId);

        // Đếm theo từng phân loại chuẩn xác
        long pickupPending = countOrders(orders, CAT_PICKUP_PENDING, startDate, endDate, STATUS_CREATED);
        long pickedUp = countOrders(orders, STATUS_PICKED_UP, startDate, endDate, STATUS_PICKED_UP);
        long inWarehouse = countOrders(orders, STATUS_IN_WAREHOUSE, startDate, endDate, STATUS_AT_SORTING_HUB,
                STATUS_IN_TRANSIT, STATUS_PICKED_UP);
        long delivering = countOrders(orders, STATUS_DELIVERING, startDate, endDate, STATUS_DELIVERING);
        long delivered = countOrders(orders, STATUS_DELIVERED, startDate, endDate, STATUS_DELIVERED);
        long deliveryFailed = countOrders(orders, STATUS_DELIVERY_FAILED, startDate, endDate, STATUS_DELIVERY_FAILED,
                STATUS_RETURNING);

        // 1. Tính tiền COD & cước thu từ khách ở bước giao hàng (DELIVERED)
        List<Order> deliveredOrders = orders.stream()
                .filter(o -> STATUS_DELIVERED.equalsIgnoreCase(o.getCurrentStatus())
                        && isMatchDate(o, STATUS_DELIVERED, startDate, endDate))
                .toList();

        BigDecimal totalCodCollected = deliveredOrders.stream()
                .map(o -> safeDecimal(o.getCodAmount()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalFeeFromReceiver = deliveredOrders.stream()
                .filter(o -> PARTY_RECEIVER.equalsIgnoreCase(o.getPaymentParty()))
                .map(o -> safeDecimal(o.getTotalFee()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        // 2. Tính tiền ship đã thu của Shop khi quét lấy hàng (đơn 0 COD, SENDER trả
        // phí)
        Long resolvedTargetShipperId = resolveEffectiveShipperId(currentUser, filterShipperId);
        List<Order> shopPickupFeeOrders = orders.stream()
                .filter(o -> Boolean.TRUE.equals(o.getIsPickupFeeCollected())
                        && isShipperPickupCollector(o, resolvedTargetShipperId)
                        && isPickupCollectedInDateRange(o, startDate, endDate))
                .toList();

        BigDecimal totalFeeFromShopPickup = shopPickupFeeOrders.stream()
                .map(o -> safeDecimal(o.getTotalFee()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalCustomerCollected = totalCodCollected.add(totalFeeFromReceiver);
        BigDecimal totalFeeCollected = totalFeeFromReceiver.add(totalFeeFromShopPickup);
        BigDecimal totalCollected = totalCustomerCollected.add(totalFeeFromShopPickup);

        Set<Long> collectedOrderIds = new HashSet<>();
        deliveredOrders.stream()
                .filter(o -> computeExpectedCustomerCollection(o).compareTo(BigDecimal.ZERO) > 0)
                .map(Order::getId)
                .forEach(collectedOrderIds::add);
        shopPickupFeeOrders.stream()
                .filter(o -> safeDecimal(o.getTotalFee()).compareTo(BigDecimal.ZERO) > 0)
                .map(Order::getId)
                .forEach(collectedOrderIds::add);
        long codOrdersCount = collectedOrderIds.size();

        long totalAssigned = orders.stream()
                .filter(o -> isMatchDate(o, null, startDate, endDate))
                .count();

        Map<String, Object> summary = new HashMap<>();
        summary.put("totalAssigned", totalAssigned);
        summary.put("pickupPending", pickupPending);
        summary.put("pickedUp", pickedUp);
        summary.put("inWarehouse", inWarehouse);
        summary.put("delivering", delivering);
        summary.put("delivered", delivered);
        summary.put("deliveryFailed", deliveryFailed);
        summary.put("totalCodCollected", totalCodCollected);
        summary.put("totalFeeFromReceiver", totalFeeFromReceiver);
        summary.put("totalFeeFromShopPickup", totalFeeFromShopPickup);
        summary.put("totalFeeCollected", totalFeeCollected);
        summary.put("totalCustomerCollected", totalCustomerCollected);
        summary.put("totalCollected", totalCollected);
        summary.put("codOrdersCount", codOrdersCount);

        return summary;
    }

    private Long resolveEffectiveShipperId(User currentUser, Long filterShipperId) {
        if (filterShipperId != null) {
            return filterShipperId;
        }
        if (currentUser != null && hasRole(currentUser, ROLE_SHIPPER) && !isWarehouseAuthorized(currentUser)) {
            return currentUser.getId();
        }
        return null;
    }

    private boolean isShipperPickupCollector(Order o, Long shipperId) {
        if (shipperId == null) {
            return true;
        }
        if (o.getPickupFeeCollectedByShipperId() != null) {
            return shipperId.equals(o.getPickupFeeCollectedByShipperId());
        }
        return shipperId.equals(o.getAssignedShipperId());
    }

    private boolean isPickupCollectedInDateRange(Order o, LocalDate startDate, LocalDate endDate) {
        if (startDate == null && endDate == null) {
            return true;
        }
        LocalDateTime ts = o.getPickupFeeCollectedAt() != null ? o.getPickupFeeCollectedAt()
                : (o.getPickupCompletedAt() != null ? o.getPickupCompletedAt() : o.getCreatedAt());
        if (ts == null) {
            return true;
        }
        LocalDate d = ts.toLocalDate();
        return (startDate == null || !d.isBefore(startDate)) && (endDate == null || !d.isAfter(endDate));
    }

    private BigDecimal safeDecimal(BigDecimal value) {
        return value != null ? value : BigDecimal.ZERO;
    }

    private boolean requiresShopPickupFee(Order order) {
        boolean zeroCod = order.getCodAmount() == null || order.getCodAmount().compareTo(BigDecimal.ZERO) <= 0;
        boolean senderPays = PARTY_SENDER.equalsIgnoreCase(order.getPaymentParty());
        boolean hasFee = order.getTotalFee() != null && order.getTotalFee().compareTo(BigDecimal.ZERO) > 0;
        return zeroCod && senderPays && hasFee;
    }

    private BigDecimal computeExpectedCustomerCollection(Order o) {
        BigDecimal cod = safeDecimal(o.getCodAmount());
        BigDecimal fee = PARTY_RECEIVER.equalsIgnoreCase(o.getPaymentParty())
                ? safeDecimal(o.getTotalFee())
                : BigDecimal.ZERO;
        return cod.add(fee);
    }

    private BigDecimal computeOrderCashForShipper(Order o, Long targetShipperId) {
        BigDecimal cash = BigDecimal.ZERO;
        boolean includeDeliveryCash = STATUS_DELIVERED.equalsIgnoreCase(o.getCurrentStatus())
                && !PAY_METHOD_VIETQR.equalsIgnoreCase(o.getPaymentMethod())
                && (targetShipperId == null || targetShipperId.equals(o.getAssignedShipperId()));
        if (includeDeliveryCash) {
            cash = cash.add(computeExpectedCustomerCollection(o));
        }
        boolean includePickupFee = Boolean.TRUE.equals(o.getIsPickupFeeCollected())
                && isShipperPickupCollector(o, targetShipperId);
        if (includePickupFee) {
            cash = cash.add(safeDecimal(o.getTotalFee()));
        }
        return cash;
    }

    private long countOrders(List<Order> orders, String category, LocalDate startDate, LocalDate endDate,
            String... statuses) {
        Set<String> allowed = Set.of(statuses);
        return orders.stream()
                .filter(o -> o.getCurrentStatus() != null && allowed.contains(o.getCurrentStatus().toUpperCase())
                        && isMatchDate(o, category, startDate, endDate))
                .count();
    }

    private BigDecimal computeOrderCashTotal(Order o) {
        return computeOrderCashForShipper(o, null);
    }

    private boolean hasRole(User user, String roleName) {
        return user != null && user.getRoles() != null
                && user.getRoles().stream().anyMatch(r -> roleName.equalsIgnoreCase(r.getRoleName()));
    }

    private List<Order> mergeShipperOrders(Long shipperId) {
        List<Order> assigned = orderRepository.findByAssignedShipperId(shipperId);
        List<Order> pickupFeeOrders = orderRepository.findByPickupFeeCollectedByShipperId(shipperId);
        Map<Long, Order> unique = new LinkedHashMap<>();
        if (assigned != null) {
            assigned.forEach(o -> unique.put(o.getId(), o));
        }
        if (pickupFeeOrders != null) {
            pickupFeeOrders.forEach(o -> unique.putIfAbsent(o.getId(), o));
        }
        return new ArrayList<>(unique.values());
    }

    private List<Order> getOrdersByScopeAndShipper(User currentUser, Long filterShipperId) {
        List<Order> raw;
        if (filterShipperId != null) {
            raw = mergeShipperOrders(filterShipperId);
        } else if (currentUser == null || hasRole(currentUser, ROLE_ADMIN)) {
            raw = orderRepository.findAll();
        } else if (hasRole(currentUser, ROLE_BRANCH_MANAGER) && currentUser.getManagedProvinceId() != null) {
            Integer provinceId = currentUser.getManagedProvinceId();
            raw = orderRepository.findAll().stream()
                    .filter(o -> provinceId.equals(o.getSenderProvinceId())
                            || provinceId.equals(o.getReceiverProvinceId()))
                    .toList();
        } else if ((hasRole(currentUser, ROLE_POST_OFFICE_MANAGER) || hasRole(currentUser, ROLE_WAREHOUSE_STAFF))
                && currentUser.getAssignedPostOfficeId() != null) {
            raw = orderRepository.findByPostOfficeScopeList(currentUser.getAssignedPostOfficeId());
        } else if (hasRole(currentUser, ROLE_SHIPPER)) {
            raw = collectShipperAvailableOrders(currentUser);
        } else {
            raw = orderRepository.findAll();
        }
        return raw.stream()
                .filter(o -> !"INSTANT".equalsIgnoreCase(o.getServiceType()))
                .toList();
    }

    private List<Order> collectShipperAvailableOrders(User currentUser) {
        List<Order> result = mergeShipperOrders(currentUser.getId());
        Set<Long> orderIds = result.stream().map(Order::getId).collect(Collectors.toSet());
        if (currentUser.getAssignedPostOfficeId() == null) {
            return result;
        }
        Set<String> poolStatuses = Set.of(STATUS_AT_SORTING_HUB, STATUS_IN_WAREHOUSE, STATUS_DELIVERY_FAILED,
                STATUS_RETURNING);
        for (Order wo : orderRepository.findByPostOfficeScopeList(currentUser.getAssignedPostOfficeId())) {
            String st = wo.getCurrentStatus() != null ? wo.getCurrentStatus().toUpperCase() : "";
            boolean unassignedOrMine = wo.getAssignedShipperId() == null
                    || wo.getAssignedShipperId().equals(currentUser.getId());
            if (!"INSTANT".equalsIgnoreCase(wo.getServiceType()) && !orderIds.contains(wo.getId()) && poolStatuses.contains(st) && unassignedOrMine) {
                result.add(wo);
                orderIds.add(wo.getId());
            }
        }
        return result;
    }

    @Override
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getPostOfficeShippers(Long currentUserId) {
        User currentUser = userRepository.findById(currentUserId).orElse(null);
        if (currentUser == null) {
            return Collections.emptyList();
        }
        List<User> shippers;
        if (currentUser.getAssignedPostOfficeId() != null) {
            shippers = userRepository.findByRoles_RoleNameAndAssignedPostOfficeId(ROLE_SHIPPER,
                    currentUser.getAssignedPostOfficeId());
        } else if (currentUser.getManagedProvinceId() != null) {
            shippers = userRepository.findByRoles_RoleNameAndManagedProvinceId(ROLE_SHIPPER,
                    currentUser.getManagedProvinceId());
        } else {
            shippers = userRepository.findByRoles_RoleName(ROLE_SHIPPER);
        }

        return shippers.stream()
                .filter(u -> Boolean.TRUE.equals(u.getIsActive()))
                .map(u -> {
                    Map<String, Object> map = new HashMap<>();
                    map.put("id", u.getId());
                    map.put("fullName", u.getFullName());
                    map.put("phoneNumber", u.getPhoneNumber());
                    map.put("username", u.getUsername());
                    return map;
                })
                .toList();
    }

    @Override
    @Transactional
    public OrderResponse scanReturnToWarehouse(Long userId, String trackingCode, String reason, String note) {
        final String cleanCode = TrackingCodeUtil.normalize(trackingCode);
        Order order = orderRepository.findByTrackingCode(cleanCode)
                .orElseThrow(() -> new IllegalArgumentException(ERR_TRACKING_NOT_FOUND + cleanCode));
        rejectInstantOrder(order);

        User actor = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_ACTOR_NOT_FOUND));

        if (!isWarehouseAuthorized(actor)) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Chỉ quản lý bưu cục hoặc nhân viên kho mới có quyền quét thu hồi đơn hàng về kho!");
        }

        String reasonStr = (reason != null && !reason.isBlank()) ? reason.trim()
                : "Giao hàng không thành công sau các lần phát";
        validateScanReturnEligibility(order, cleanCode, reasonStr);
        validateStatusTransition(order, STATUS_RETURNING, actor);

        LocalDateTime now = LocalDateTime.now();
        String timeStr = now.format(TIME_FORMATTER);
        String roleTitle = getRoleTitle(actor);

        order.setCurrentStatus(STATUS_RETURNING);
        if (actor.getAssignedPostOfficeId() != null) {
            order.setAssignedPostOfficeId(actor.getAssignedPostOfficeId());
        }
        Order saved = saveOrderAndEvictCache(order);

        Long whId = actor.getAssignedPostOfficeId() != null ? actor.getAssignedPostOfficeId()
                : order.getAssignedPostOfficeId();
        String whName = resolveWarehouseLabel(whId, "Bưu cục thu hồi");
        String noteSuffix = (note != null && !note.isBlank()) ? ". Ghi chú bưu cục: " + note.trim() : "";

        String desc = String.format(
                "Bưu cục %s đã quét mã thu hồi đơn hàng hoàn về kho vào lúc %s. Người thực hiện thu hồi: %s (%s - SĐT: %s). Lý do không giao được / hoàn hàng: %s%s. Kiện hàng đã lưu kho bưu cục an toàn chờ xử lý hoàn trả về cho Shop/Người gửi.",
                whName, timeStr, actor.getFullName(), roleTitle,
                actor.getPhoneNumber() != null ? actor.getPhoneNumber() : "N/A",
                reasonStr, noteSuffix);

        trackingLogRepository.save(OrderTrackingLog.builder()
                .trackingCode(cleanCode)
                .status(STATUS_RETURNING)
                .locationType(LOC_POST_OFFICE)
                .locationId(whId != null ? whId : 1L)
                .locationName(LOC_PO_PREFIX + whName)
                .description(desc)
                .actorId(userId)
                .actorName(actor.getFullName() + " (" + roleTitle + ")")
                .deviceInfo("POST_OFFICE_RETURN_SCANNER")
                .build());

        log.info("Bưu cục {} đã quét thu hồi đơn hàng {} sang RETURNING bởi {} lúc {}",
                whName, cleanCode, actor.getFullName(), timeStr);
        OrderResponse res = mapToResponse(saved);
        safeNotifyOrderStatusUpdated(res, STATUS_DELIVERY_FAILED, actor.getFullName(),
                "Thu hồi hoàn kho: " + reasonStr);
        return res;
    }

    private void validateScanReturnEligibility(Order order, String cleanCode, String reasonStr) {
        String currentStatus = order.getCurrentStatus() != null ? order.getCurrentStatus().toUpperCase() : "";
        if (STATUS_RETURNING.equals(currentStatus)) {
            throw new IllegalStateException(
                    MSG_ORDER_PREFIX + cleanCode + "] ĐÃ ĐƯỢC THU HỒI VỀ KHO trước đó rồi! Vui lòng không quét lại.");
        }
        if (STATUS_DELIVERED.equals(currentStatus)) {
            throw new IllegalStateException(
                    MSG_ORDER_PREFIX + cleanCode + "] ĐÃ GIAO THÀNH CÔNG cho khách rồi! Không thể thu hồi hoàn kho.");
        }
        if (!STATUS_DELIVERY_FAILED.equals(currentStatus) && !STATUS_DELIVERING.equals(currentStatus)) {
            throw new IllegalStateException(MSG_ORDER_PREFIX + cleanCode + "] hiện đang ở trạng thái [" + currentStatus
                    + "], không phải đơn giao thất bại nên không thể thu hồi hoàn kho!");
        }
        int attempts = order.getDeliveryAttempts() != null ? order.getDeliveryAttempts() : 0;
        String lowerReason = reasonStr.toLowerCase();
        boolean isExplicitReject = lowerReason.contains(KEYWORD_REJECT) || lowerReason.contains(KEYWORD_CANCEL_ORDER);
        if (attempts < 3 && !isExplicitReject) {
            throw new IllegalStateException(String.format(
                    "CHẶN CHUYỂN HOÀN: Đơn hàng [%s] mới phát thất bại %d/3 lần. Theo quy định, nếu do không liên lạc được với khách thì phải phát đủ 3 lần mới được phép chuyển hoàn về Shop! Vui lòng mang kiện hàng về bưu cục để nhân viên kho quét nhập kho (AT_SORTING_HUB) lưu trữ và giao lại vào hôm sau.",
                    cleanCode, attempts));
        }
    }

    private String resolveWarehouseLabel(Long whId, String fallback) {
        Warehouse wh = whId != null ? warehouseRepository.findById(whId).orElse(null) : null;
        return wh != null ? wh.getName() + " (" + wh.getCode() + ")" : fallback;
    }

    private void safeNotifyOrderStatusUpdated(OrderResponse res, String fromStatus, String actorName, String reason) {
        try {
            webSocketNotificationService.notifyOrderStatusUpdated(res, fromStatus, actorName, reason);
        } catch (Exception e) {
            log.warn(WARN_WS_FAILED, e.getMessage());
        }
    }

    private boolean isMatchDate(Order o, String category, LocalDate startDate, LocalDate endDate) {
        if (startDate == null && endDate == null) {
            return true;
        }
        LocalDateTime fallbackTime = o.getUpdatedAt() != null ? o.getUpdatedAt() : o.getCreatedAt();
        LocalDateTime targetTime;
        if (category == null) {
            targetTime = fallbackTime;
        } else {
            targetTime = switch (category.toUpperCase()) {
                case CAT_PICKUP_PENDING, CAT_PICKUP -> o.getCreatedAt();
                case STATUS_PICKED_UP -> o.getPickupCompletedAt() != null ? o.getPickupCompletedAt() : fallbackTime;
                case STATUS_DELIVERED -> o.getDeliveredAt() != null ? o.getDeliveredAt() : fallbackTime;
                case CAT_COD_COLLECTED -> Boolean.TRUE.equals(o.getIsPickupFeeCollected())
                        && (!STATUS_DELIVERED.equalsIgnoreCase(o.getCurrentStatus())
                                || computeExpectedCustomerCollection(o).compareTo(BigDecimal.ZERO) <= 0)
                                        ? (o.getPickupFeeCollectedAt() != null ? o.getPickupFeeCollectedAt()
                                                : fallbackTime)
                                        : (o.getDeliveredAt() != null ? o.getDeliveredAt() : fallbackTime);
                default -> fallbackTime;
            };
        }
        if (targetTime == null) {
            targetTime = o.getCreatedAt();
        }
        if (targetTime == null) {
            return true;
        }
        LocalDate orderDate = targetTime.toLocalDate();
        if (startDate != null && orderDate.isBefore(startDate)) {
            return false;
        }
        return endDate == null || !orderDate.isAfter(endDate);
    }

    private void validateStatusTransition(Order order, String newStatus, User actor) {
        String current = order.getCurrentStatus() != null ? order.getCurrentStatus().trim().toUpperCase(Locale.ROOT)
                : STATUS_CREATED;
        String target = newStatus != null ? newStatus.trim().toUpperCase(Locale.ROOT) : "";

        if (current.equals(target) && !STATUS_DELIVERY_FAILED.equals(current)) {
            throw new IllegalStateException(MSG_ORDER_PREFIX + order.getTrackingCode() + "] hiện đã ở trạng thái ["
                    + current + "], không cần cập nhật lại.");
        }
        if (STATUS_DELIVERED.equals(current)) {
            throw new IllegalStateException(MSG_ORDER_PREFIX + order.getTrackingCode()
                    + "] ĐÃ GIAO THÀNH CÔNG (DELIVERED). Đây là trạng thái hoàn tất cuối cùng, tuyệt đối không được phép chỉnh sửa, hủy hoặc chuyển về trạng thái trước!");
        }
        if (STATUS_CANCELLED.equals(current)) {
            throw new IllegalStateException(
                    MSG_ORDER_PREFIX + order.getTrackingCode()
                            + "] ĐÃ BỊ HỦY (CANCELLED), không thể thay đổi trạng thái!");
        }
        if (STATUS_RETURNED.equals(current)) {
            throw new IllegalStateException(MSG_ORDER_PREFIX + order.getTrackingCode()
                    + "] ĐÃ HOÀN TRẢ VỀ SHOP (RETURNED), không thể thay đổi trạng thái!");
        }

        Set<String> allowed = ALLOWED_STATUS_TRANSITIONS.getOrDefault(current, Set.of());
        if (!allowed.contains(target)) {
            throw new IllegalStateException("Quy trình trạng thái không hợp lệ: Không thể chuyển đơn hàng từ ["
                    + current + "] sang [" + target + "]. Vui lòng tác nghiệp theo đúng thứ tự giao nhận!");
        }

        validateActorRoleTransitionPermissions(current, target, actor);
    }

    private void validateActorRoleTransitionPermissions(String current, String target, User actor) {
        if (actor == null || actor.getRoles() == null) {
            return;
        }
        boolean isAdmin = hasRole(actor, ROLE_ADMIN);
        boolean isWarehouseStaff = isWarehouseAuthorized(actor);
        boolean isShipper = hasRole(actor, ROLE_SHIPPER);
        boolean isMerchant = hasRole(actor, "ROLE_MERCHANT");

        if (isMerchant && !isAdmin && !isWarehouseStaff && !isShipper
                && (!STATUS_CANCELLED.equals(target) || !STATUS_CREATED.equals(current))) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Tài khoản Shop chỉ có quyền hủy đơn hàng khi đơn còn ở trạng thái Mới tạo (CREATED)!");
        }
        if (STATUS_AT_SORTING_HUB.equals(target) && !isWarehouseStaff && !isAdmin) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Chỉ nhân viên kho hoặc quản lý bưu cục mới có quyền quét xác nhận nhập kho!");
        }
        if (isShipper && !isWarehouseStaff && !isAdmin && !SHIPPER_ALLOWED_TARGETS.contains(target)) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Bưu tá không có quyền cập nhật trạng thái [" + target + "]!");
        }
    }

    private boolean isWarehouseAuthorized(User user) {
        return hasRole(user, ROLE_WAREHOUSE_STAFF)
                || hasRole(user, ROLE_POST_OFFICE_MANAGER)
                || hasRole(user, ROLE_BRANCH_MANAGER)
                || hasRole(user, ROLE_ADMIN);
    }

    private String formatPersonName(String rolePrefix, String fullName) {
        if (fullName == null || fullName.isBlank()) {
            return rolePrefix;
        }
        if (fullName.toLowerCase().startsWith(rolePrefix.toLowerCase())) {
            return fullName;
        }
        return rolePrefix + " " + fullName;
    }

    private String getRoleTitle(User user) {
        if (user == null || user.getRoles() == null) {
            return "Nhân viên";
        }
        if (hasRole(user, ROLE_ADMIN))
            return "Quản trị viên";
        if (hasRole(user, ROLE_BRANCH_MANAGER))
            return "Quản lý Chi nhánh";
        if (hasRole(user, ROLE_POST_OFFICE_MANAGER))
            return "Quản lý Bưu cục";
        if (hasRole(user, ROLE_WAREHOUSE_STAFF))
            return "Nhân viên khai thác kho";
        if (hasRole(user, ROLE_SHIPPER))
            return TITLE_SHIPPER;
        return "Nhân viên bưu chính";
    }

    @Override
    @Transactional
    public OrderResponse scanPickupOrder(Long shipperId, String trackingCode) {
        return scanPickupOrder(shipperId, trackingCode, null);
    }

    @Override
    @Transactional
    public OrderResponse scanPickupOrder(Long shipperId, String trackingCode, Boolean shopShippingFeeConfirmed) {
        final String cleanCode = TrackingCodeUtil.normalize(trackingCode);
        Order order = orderRepository.findByTrackingCode(cleanCode)
                .orElseThrow(() -> new IllegalArgumentException(ERR_TRACKING_NOT_FOUND + cleanCode));
        rejectInstantOrder(order);

        User shipper = userRepository.findById(shipperId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_SHIPPER_NOT_FOUND));

        validateStatusTransition(order, STATUS_PICKED_UP, shipper);

        LocalDateTime now = LocalDateTime.now();
        String timeStr = now.format(TIME_FORMATTER);
        String pickupFeeNote = validateAndApplyShopPickupFee(order, shipperId, cleanCode, shopShippingFeeConfirmed,
                now);

        order.setCurrentStatus(STATUS_PICKED_UP);
        order.setPickupCompletedAt(now);
        order.setAssignedShipperId(shipperId);
        order.setAssignedShipperName(shipper.getFullName());
        order.setAssignedShipperPhone(shipper.getPhoneNumber());

        Order saved = saveOrderAndEvictCache(order);

        assignmentRepository.findByTrackingCode(cleanCode).ifPresent(a -> {
            a.setStatus("SUCCESS");
            assignmentRepository.save(a);
        });

        String senderAddr = (order.getSenderAddress() != null ? order.getSenderAddress() : "")
                + (order.getSenderWardName() != null ? ", " + order.getSenderWardName() : "");

        String shipperDisplayName = formatPersonName(TITLE_SHIPPER, shipper.getFullName());
        String desc = String.format(
                "%s (SĐT: %s) đã lấy hàng thành công từ Shop/Người gửi (%s) vào lúc %s.%s Kiện hàng đang trên đường vận chuyển về kho bưu cục để làm thủ tục nhập kho.",
                shipperDisplayName,
                shipper.getPhoneNumber() != null ? shipper.getPhoneNumber() : "N/A",
                order.getSenderName() != null ? order.getSenderName() : "Shop",
                timeStr,
                pickupFeeNote);

        trackingLogRepository.save(OrderTrackingLog.builder()
                .trackingCode(cleanCode)
                .status(STATUS_PICKED_UP)
                .locationType("CUSTOMER_ADDRESS")
                .locationId(order.getAssignedPostOfficeId() != null ? order.getAssignedPostOfficeId() : 1L)
                .locationName("Địa chỉ người gửi: " + senderAddr)
                .description(desc)
                .actorId(shipperId)
                .actorName(shipperDisplayName + " (Lấy hàng)")
                .deviceInfo(DEVICE_MOBILE_SCANNER)
                .build());

        log.info("Shipper {} đã quét lấy hàng thành công đơn: {} vào lúc {}", shipper.getFullName(), cleanCode,
                timeStr);
        OrderResponse res = mapToResponse(saved);
        safeNotifyOrderStatusUpdated(res, STATUS_CREATED, shipper.getFullName(),
                "Bưu tá đã lấy hàng thành công tại Shop");
        return res;
    }

    private String validateAndApplyShopPickupFee(
            Order order,
            Long collectorId,
            String cleanCode,
            Boolean confirmed,
            LocalDateTime now) {
        if (!requiresShopPickupFee(order) || Boolean.TRUE.equals(order.getIsPickupFeeCollected())) {
            return "";
        }
        long feeValue = safeDecimal(order.getTotalFee()).longValue();
        if (!Boolean.TRUE.equals(confirmed)) {
            throw new IllegalStateException(String.format(
                    "CẢNH BÁO THU TIỀN SHIP TẠI SHOP: Đơn hàng [%s] không thu hộ COD và người nhận không trả phí. Bưu tá cần xác nhận đã thu %,d đ tiền ship của Shop trước khi quét lấy hàng!",
                    cleanCode, feeValue));
        }
        order.setIsPickupFeeCollected(true);
        order.setPickupFeeCollectedAt(now);
        order.setPickupFeeCollectedByShipperId(collectorId);
        return String.format(" [Bưu tá đã thu tiền ship của Shop lúc lấy hàng: %,d đ].", feeValue);
    }

    @Override
    @Transactional
    public OrderResponse scanInboundToPostOffice(Long userId, String trackingCode, Long warehouseId) {
        final String cleanCode = TrackingCodeUtil.normalize(trackingCode);
        Order order = orderRepository.findByTrackingCode(cleanCode)
                .orElseThrow(() -> new IllegalArgumentException(ERR_PARCEL_NOT_FOUND + cleanCode));
        rejectInstantOrder(order);

        User actor = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_ACTOR_NOT_FOUND));

        validateStatusTransition(order, STATUS_AT_SORTING_HUB, actor);

        Long targetWhId = resolveTargetWarehouseId(warehouseId, actor, order);
        Warehouse wh = warehouseRepository.findById(targetWhId).orElse(null);
        String whName = wh != null ? wh.getName() + " (" + wh.getCode() + ")" : "Bưu cục tiếp nhận khai thác";

        LocalDateTime now = LocalDateTime.now();
        String timeStr = now.format(TIME_FORMATTER);
        String roleTitle = getRoleTitle(actor);
        String shipperHandover = buildShipperHandoverNote(order, false);

        String previousStatus = order.getCurrentStatus() != null ? order.getCurrentStatus().toUpperCase() : "";
        int attempts = order.getDeliveryAttempts() != null ? order.getDeliveryAttempts() : 0;
        boolean isReturning = STATUS_RETURNING.equalsIgnoreCase(previousStatus) || attempts >= 3;
        boolean isFailedRedelivery = !isReturning && (STATUS_DELIVERY_FAILED.equals(previousStatus)
                || (attempts > 0 && STATUS_DELIVERING.equals(previousStatus)));

        String newStatus = isReturning ? STATUS_RETURNING : STATUS_AT_SORTING_HUB;
        order.setCurrentStatus(newStatus);
        if (wh != null) {
            order.setAssignedPostOfficeId(wh.getId());
        }
        order.setAssignedShipperId(null);
        order.setAssignedShipperName(null);
        order.setAssignedShipperPhone(null);
        Order saved = saveOrderAndEvictCache(order);

        String desc = buildInboundTrackingDescription(isReturning, isFailedRedelivery, attempts,
                whName, timeStr, actor, shipperHandover);

        trackingLogRepository.save(OrderTrackingLog.builder()
                .trackingCode(cleanCode)
                .status(newStatus)
                .locationType(LOC_POST_OFFICE)
                .locationId(targetWhId)
                .locationName(LOC_PO_PREFIX + whName)
                .description(desc)
                .actorId(userId)
                .actorName(actor.getFullName() + " (" + roleTitle + ")")
                .deviceInfo("POST_OFFICE_INBOUND_SCANNER")
                .build());

        log.info("Nhân sự kho {} ({}) đã quét nhập kho đơn hàng: {} tại {} vào lúc {}",
                actor.getFullName(), roleTitle, cleanCode, whName, timeStr);
        OrderResponse res = mapToResponse(saved);
        String wsReason;
        if (isFailedRedelivery) {
            int attemptDisplay = attempts > 0 ? attempts : 1;
            wsReason = "Nhập lại kho bưu cục sau giao thất bại (Lần " + attemptDisplay + "/3)";
        } else {
            wsReason = "Đã nhập kho bưu cục " + whName;
        }
        safeNotifyOrderStatusUpdated(res, previousStatus, actor.getFullName(), wsReason);
        return res;
    }

    private Long resolveTargetWarehouseId(Long warehouseId, User actor, Order order) {
        if (warehouseId != null)
            return warehouseId;
        if (actor.getAssignedPostOfficeId() != null)
            return actor.getAssignedPostOfficeId();
        if (order.getAssignedPostOfficeId() != null)
            return order.getAssignedPostOfficeId();
        return 1L;
    }

    private String buildShipperHandoverNote(Order order, boolean formatPrefix) {
        if (order.getAssignedShipperName() == null) {
            return "";
        }
        String name = formatPrefix ? formatPersonName(TITLE_SHIPPER, order.getAssignedShipperName())
                : order.getAssignedShipperName();
        String phone = order.getAssignedShipperPhone() != null ? " (SĐT: " + order.getAssignedShipperPhone() + ")" : "";
        return ". Bưu tá bàn giao kiện hàng: " + name + phone;
    }

    private String buildInboundTrackingDescription(boolean isReturning, boolean isFailedRedelivery, int attempts,
            String whName, String timeStr, User actor, String shipperHandover) {
        String phone = actor.getPhoneNumber() != null ? actor.getPhoneNumber() : "N/A";
        String roleTitle = getRoleTitle(actor);
        if (isReturning) {
            return String.format(
                    "Đơn hàng chuyển hoàn đã được mang về tiếp nhận nhập kho tại %s vào lúc %s. Người thực hiện: %s (%s - SĐT: %s)%s. Kiện hàng lưu kho an toàn, kích hoạt quy trình chuyển hoàn và sẵn sàng điều phối hoàn trả về cho Shop/Người gửi.",
                    whName, timeStr, actor.getFullName(), roleTitle, phone, shipperHandover);
        }
        if (isFailedRedelivery) {
            return String.format(
                    "Đơn hàng giao không thành công (Lần phát %d/3) đã được mang về bưu cục %s vào lúc %s. Nhân viên kho %s (%s - SĐT: %s) đã quét tiếp nhận nhập kho lưu trữ an toàn, sẵn sàng để bưu tá xuất kho đi phát lại vào hôm sau%s.",
                    attempts > 0 ? attempts : 1, whName, timeStr, actor.getFullName(), roleTitle, phone,
                    shipperHandover);
        }
        return String.format(
                "Đơn hàng đã được nhập kho thành công tại %s vào lúc %s. Người thực hiện nhập kho: %s (%s - SĐT: %s)%s. Kiện hàng đã lưu kho an toàn và sẵn sàng chia chọn, phân tuyến phát.",
                whName, timeStr, actor.getFullName(), roleTitle, phone, shipperHandover);
    }

    @Override
    @Transactional
    public OrderResponse updateDeliveryStatus(Long userId, String trackingCode, String status, String note) {
        return updateDeliveryStatus(userId, trackingCode, status, note, null);
    }

    @Override
    @Transactional
    public OrderResponse updateDeliveryStatus(Long userId, String trackingCode, String status, String note,
            Boolean cashConfirmed) {
        final String cleanCode = TrackingCodeUtil.normalize(trackingCode);
        final String cleanStatus = status != null ? status.trim().toUpperCase(Locale.ROOT) : "";
        Order order = orderRepository.findByTrackingCode(cleanCode)
                .orElseThrow(() -> new IllegalArgumentException(ERR_PARCEL_NOT_FOUND + cleanCode));
        rejectInstantOrder(order);

        User actor = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_ACTOR_NOT_FOUND));

        validateStatusTransition(order, cleanStatus, actor);

        if (STATUS_RETURNING.equals(cleanStatus)) {
            int attempts = order.getDeliveryAttempts() != null ? order.getDeliveryAttempts() : 0;
            String noteCheck = (note != null ? note : "").toLowerCase();
            boolean isExplicitReject = noteCheck.contains(KEYWORD_REJECT) || noteCheck.contains(KEYWORD_CANCEL_ORDER);
            if (attempts < 3 && !isExplicitReject) {
                throw new IllegalStateException(String.format(
                        "CHẶN CHUYỂN HOÀN: Đơn hàng [%s] mới giao thất bại %d/3 lần. Theo quy định, nếu do không liên lạc được với khách thì phải giao đủ 3 lần mới được phép chuyển hoàn về Shop! Vui lòng quét mã nhập lại vào kho bưu cục (AT_SORTING_HUB) để lưu kho và giao lại vào hôm sau.",
                        cleanCode, attempts));
            }
        }

        LocalDateTime now = LocalDateTime.now();
        String timeStr = now.format(TIME_FORMATTER);
        String roleTitle = getRoleTitle(actor);

        if (STATUS_PICKED_UP.equals(cleanStatus)) {
            validateAndApplyShopPickupFee(order, actor.getId(), cleanCode, cashConfirmed, now);
        } else if (STATUS_DELIVERED.equals(cleanStatus)) {
            if (Boolean.TRUE.equals(order.getRequireOtp()) || isHighValueOrder(order)) {
                throw new IllegalArgumentException(
                        "Đơn hàng yêu cầu xác thực OTP 6 số (giá trị cao hoặc chống bom hàng) không thể cập nhật trạng thái trực tiếp! Vui lòng hoàn tất giao hàng qua màn hình POD kèm mã OTP.");
            }
            validateCustomerDeliveryCashConfirmed(order, cleanCode, cashConfirmed);
        }

        applyDeliveryStatusOrderFields(order, cleanStatus, actor, now);
        if (STATUS_DELIVERED.equals(cleanStatus)) {
            settleMerchantWalletOnDelivery(order);
        }
        OrderTrackingLog logEntry = buildStatusUpdateTrackingLog(order, actor, cleanCode, cleanStatus, note, timeStr,
                roleTitle);
        Order saved = saveOrderAndEvictCache(order);
        trackingLogRepository.save(logEntry);

        log.info("User {} ({}) đã cập nhật trạng thái đơn {} sang {} vào lúc {}",
                actor.getFullName(), roleTitle, cleanCode, cleanStatus, timeStr);
        OrderResponse res = mapToResponse(saved);
        safeNotifyOrderStatusUpdated(res, order.getCurrentStatus(), actor.getFullName(), note);
        return res;
    }

    private void validateCustomerDeliveryCashConfirmed(Order order, String cleanCode, Boolean cashConfirmed) {
        BigDecimal collectible = computeExpectedCustomerCollection(order);
        if (collectible.compareTo(BigDecimal.ZERO) > 0 && !Boolean.TRUE.equals(cashConfirmed)) {
            throw new IllegalArgumentException(String.format(
                    "CẦN XÁC NHẬN THU TIỀN: Đơn [%s] cần thu từ khách %,d đ (tiền hàng COD / tiền ship). Vui lòng xác nhận bưu tá đã thu đủ tiền trước khi hoàn thành đơn hàng!",
                    cleanCode, collectible.longValue()));
        }
    }

    private void settleMerchantWalletOnDelivery(Order order) {
        if (order.getMerchantId() == null || walletRepository == null || transactionRepository == null) {
            return;
        }
        BigDecimal cod = safeDecimal(order.getCodAmount());
        if (cod.compareTo(BigDecimal.ZERO) <= 0 || Boolean.TRUE.equals(order.getIsReconciled())) {
            return;
        }
        if (transactionRepository.existsByReferenceCodeAndTransactionType(order.getTrackingCode(),
                TX_TYPE_COD_SETTLEMENT)) {
            order.setIsReconciled(true);
            return;
        }

        boolean shouldDeductShipFee = PARTY_SENDER.equalsIgnoreCase(order.getPaymentParty())
                && !Boolean.TRUE.equals(order.getIsPickupFeeCollected());
        BigDecimal shipDeduction = shouldDeductShipFee ? safeDecimal(order.getTotalFee()) : BigDecimal.ZERO;
        BigDecimal netCredit = cod.subtract(shipDeduction);

        User merchant = userRepository.findById(order.getMerchantId()).orElse(null);
        vn.rikkei.post.entity.MerchantWallet wallet = walletRepository.findByMerchantId(order.getMerchantId())
                .orElseGet(() -> walletRepository.save(vn.rikkei.post.entity.MerchantWallet.builder()
                        .merchantId(order.getMerchantId())
                        .availableBalance(BigDecimal.ZERO)
                        .holdingCodBalance(BigDecimal.ZERO)
                        .totalWithdrawn(BigDecimal.ZERO)
                        .bankName("Ví nội bộ Rikkei Post")
                        .bankAccountNumber(
                                merchant != null && merchant.getPhoneNumber() != null ? merchant.getPhoneNumber()
                                        : "RKP" + order.getMerchantId())
                        .bankAccountHolder(merchant != null && merchant.getFullName() != null ? merchant.getFullName()
                                : "SHOP #" + order.getMerchantId())
                        .build()));

        BigDecimal nextBalance = wallet.getAvailableBalance().add(netCredit).max(BigDecimal.ZERO);
        wallet.setAvailableBalance(nextBalance);
        wallet = walletRepository.save(wallet);

        String desc = shouldDeductShipFee
                ? String.format("Cộng tiền COD đơn %s: %,d đ - trừ tiền ship Shop trả %,d đ = Thực nhận %,d đ",
                        order.getTrackingCode(), cod.longValue(), shipDeduction.longValue(), netCredit.longValue())
                : String.format(
                        "Cộng nguyên tiền COD đơn %s: %,d đ (Người nhận trả cước, không trừ tiền ship của Shop)",
                        order.getTrackingCode(), cod.longValue());

        transactionRepository.save(vn.rikkei.post.entity.WalletTransaction.builder()
                .merchantId(order.getMerchantId())
                .walletId(wallet.getId())
                .transactionCode("TX-COD-" + System.currentTimeMillis() + "-" + RandomCodeUtil.nextInt(100, 1000))
                .transactionType(TX_TYPE_COD_SETTLEMENT)
                .amount(netCredit)
                .balanceAfter(nextBalance)
                .status(STATUS_COMPLETED)
                .referenceCode(order.getTrackingCode())
                .description(desc)
                .build());

        order.setIsReconciled(true);
        order.setReconciliationSheetCode("AUTO-" + order.getTrackingCode());
        log.info("Đã tự động quyết toán đơn {} vào ví Shop #{}: {} đ", order.getTrackingCode(), order.getMerchantId(),
                netCredit);
    }

    private void applyDeliveryStatusOrderFields(Order order, String status, User actor, LocalDateTime now) {
        order.setCurrentStatus(status);
        if (STATUS_PICKED_UP.equalsIgnoreCase(status)) {
            order.setPickupCompletedAt(now);
            if (order.getAssignedShipperId() == null && hasRole(actor, ROLE_SHIPPER)) {
                order.setAssignedShipperId(actor.getId());
                order.setAssignedShipperName(actor.getFullName());
                order.setAssignedShipperPhone(actor.getPhoneNumber());
            }
        } else if (STATUS_DELIVERED.equalsIgnoreCase(status)) {
            order.setDeliveredAt(now);
        } else if (STATUS_DELIVERY_FAILED.equalsIgnoreCase(status)) {
            int cur = order.getDeliveryAttempts() != null ? order.getDeliveryAttempts() : 0;
            order.setDeliveryAttempts(cur + 1);
        }
    }

    private OrderTrackingLog buildStatusUpdateTrackingLog(Order order, User actor, String cleanCode,
            String status, String note, String timeStr, String roleTitle) {
        String phone = actor.getPhoneNumber() != null ? actor.getPhoneNumber() : "N/A";
        String noteSuffix = (note != null && !note.isBlank()) ? ". Ghi chú tác nghiệp: " + note.trim() : "";
        String shipperDisplayName = formatPersonName(TITLE_SHIPPER, actor.getFullName());

        return switch (status) {
            case STATUS_PICKED_UP ->
                buildPickedUpLog(order, actor, cleanCode, timeStr, phone, noteSuffix, shipperDisplayName);
            case STATUS_AT_SORTING_HUB ->
                buildSortingHubLog(order, actor, cleanCode, timeStr, phone, roleTitle, noteSuffix);
            case STATUS_DELIVERING ->
                buildDeliveringLog(order, actor, cleanCode, timeStr, phone, noteSuffix, shipperDisplayName);
            case STATUS_DELIVERED ->
                buildDeliveredStatusLog(order, actor, cleanCode, timeStr, phone, noteSuffix, shipperDisplayName);
            case STATUS_DELIVERY_FAILED ->
                buildDeliveryFailedStatusLog(order, actor, cleanCode, note, timeStr, phone, shipperDisplayName);
            case STATUS_RETURNING -> buildReturningStatusLog(order, actor, cleanCode, note, timeStr, phone, roleTitle);
            case STATUS_RETURNED -> buildReturnedStatusLog(order, actor, cleanCode, note, timeStr, phone, roleTitle);
            default -> OrderTrackingLog.builder()
                    .trackingCode(cleanCode).status(status).locationType(LOC_DELIVERY_POINT)
                    .locationId(order.getAssignedPostOfficeId() != null ? order.getAssignedPostOfficeId() : 1L)
                    .locationName(LOC_RECEIVER_PREFIX
                            + (order.getReceiverAddress() != null ? order.getReceiverAddress() : ""))
                    .description(String.format("Trạng thái đơn hàng được cập nhật sang [%s] vào lúc %s bởi %s (%s)%s.",
                            status, timeStr, actor.getFullName(), roleTitle, noteSuffix))
                    .actorId(actor.getId()).actorName(actor.getFullName() + " (" + roleTitle + ")")
                    .deviceInfo("LOGISTICS_PORTAL").build();
        };
    }

    private OrderTrackingLog buildPickedUpLog(Order order, User actor, String cleanCode,
            String timeStr, String phone, String noteSuffix, String shipperDisplayName) {
        String senderAddr = (order.getSenderAddress() != null ? order.getSenderAddress() : "")
                + (order.getSenderWardName() != null ? ", " + order.getSenderWardName() : "");
        String desc = String.format(
                "%s (SĐT: %s) đã lấy hàng thành công từ Shop/Người gửi (%s) vào lúc %s%s. Kiện hàng đang trên đường vận chuyển về kho bưu cục để làm thủ tục nhập kho.",
                shipperDisplayName, phone, order.getSenderName() != null ? order.getSenderName() : "Shop", timeStr,
                noteSuffix);
        return OrderTrackingLog.builder()
                .trackingCode(cleanCode).status(STATUS_PICKED_UP).locationType("CUSTOMER_ADDRESS")
                .locationId(order.getAssignedPostOfficeId() != null ? order.getAssignedPostOfficeId() : 1L)
                .locationName("Địa chỉ người gửi: " + senderAddr).description(desc)
                .actorId(actor.getId()).actorName(shipperDisplayName + " (Lấy hàng)").deviceInfo(DEVICE_SHIPPER_APP)
                .build();
    }

    private OrderTrackingLog buildSortingHubLog(Order order, User actor, String cleanCode,
            String timeStr, String phone, String roleTitle, String noteSuffix) {
        String whName = resolveWarehouseLabel(resolveTargetWarehouseId(null, actor, order), "Bưu cục / Kho khai thác");
        String desc = String.format(
                "Đơn hàng đã được nhập kho thành công tại %s vào lúc %s. Người thực hiện nhập kho: %s (%s - SĐT: %s)%s%s. Kiện hàng đã lưu kho an toàn và sẵn sàng phân tuyến phát.",
                whName, timeStr, actor.getFullName(), roleTitle, phone, buildShipperHandoverNote(order, true),
                noteSuffix);
        return OrderTrackingLog.builder()
                .trackingCode(cleanCode).status(STATUS_AT_SORTING_HUB).locationType(LOC_POST_OFFICE)
                .locationId(order.getAssignedPostOfficeId() != null ? order.getAssignedPostOfficeId() : 1L)
                .locationName(LOC_PO_PREFIX + whName).description(desc)
                .actorId(actor.getId()).actorName(actor.getFullName() + " (" + roleTitle + ")")
                .deviceInfo("POST_OFFICE_PORTAL").build();
    }

    private OrderTrackingLog buildDeliveringLog(Order order, User actor, String cleanCode,
            String timeStr, String phone, String noteSuffix, String shipperDisplayName) {
        String receiverAddr = (order.getReceiverAddress() != null ? order.getReceiverAddress() : "")
                + (order.getReceiverWardName() != null ? ", " + order.getReceiverWardName() : "");
        String desc = String.format("%s (SĐT: %s) đang trên đường giao hàng đến người nhận (%s - %s) vào lúc %s%s.",
                shipperDisplayName, phone,
                order.getReceiverName() != null ? order.getReceiverName() : NAME_DEFAULT_CUSTOMER,
                receiverAddr, timeStr, noteSuffix);
        return OrderTrackingLog.builder()
                .trackingCode(cleanCode).status(STATUS_DELIVERING).locationType(LOC_DELIVERY_POINT)
                .locationId(order.getAssignedPostOfficeId() != null ? order.getAssignedPostOfficeId() : 1L)
                .locationName(LOC_RECEIVER_PREFIX + receiverAddr).description(desc)
                .actorId(actor.getId()).actorName(shipperDisplayName + SUFFIX_DELIVERY_ACTOR)
                .deviceInfo(DEVICE_SHIPPER_APP).build();
    }

    private OrderTrackingLog buildDeliveredStatusLog(Order order, User actor, String cleanCode,
            String timeStr, String phone, String noteSuffix, String shipperDisplayName) {
        String desc = String.format(
                "Đơn hàng đã được giao thành công cho người nhận (%s) vào lúc %s. Bưu tá phát: %s (SĐT: %s)%s. Khách hàng đã kiểm tra và nhận hàng.",
                order.getReceiverName() != null ? order.getReceiverName() : NAME_DEFAULT_CUSTOMER,
                timeStr, shipperDisplayName, phone, noteSuffix);
        return OrderTrackingLog.builder()
                .trackingCode(cleanCode).status(STATUS_DELIVERED).locationType(LOC_DELIVERY_POINT)
                .locationId(order.getAssignedPostOfficeId() != null ? order.getAssignedPostOfficeId() : 1L)
                .locationName(
                        LOC_RECEIVER_PREFIX + (order.getReceiverAddress() != null ? order.getReceiverAddress() : ""))
                .description(desc).actorId(actor.getId()).actorName(shipperDisplayName + SUFFIX_DELIVERY_ACTOR)
                .deviceInfo(DEVICE_SHIPPER_APP).build();
    }

    private OrderTrackingLog buildDeliveryFailedStatusLog(Order order, User actor, String cleanCode,
            String note, String timeStr, String phone, String shipperDisplayName) {
        String reason = (note != null && !note.isBlank()) ? note.trim()
                : "Khách hẹn lại thời gian phát hoặc không liên lạc được";
        String desc = String.format(
                "Giao hàng không thành công vào lúc %s. Bưu tá phụ trách: %s (SĐT: %s). Lý do phát thất bại: %s.",
                timeStr, shipperDisplayName, phone, reason);
        return OrderTrackingLog.builder()
                .trackingCode(cleanCode).status(STATUS_DELIVERY_FAILED).locationType(LOC_DELIVERY_POINT)
                .locationId(order.getAssignedPostOfficeId() != null ? order.getAssignedPostOfficeId() : 1L)
                .locationName(
                        LOC_RECEIVER_PREFIX + (order.getReceiverAddress() != null ? order.getReceiverAddress() : ""))
                .description(desc).actorId(actor.getId()).actorName(shipperDisplayName + SUFFIX_DELIVERY_ACTOR)
                .deviceInfo(DEVICE_SHIPPER_APP).build();
    }

    private OrderTrackingLog buildReturningStatusLog(Order order, User actor, String cleanCode,
            String note, String timeStr, String phone, String roleTitle) {
        Long whId = actor.getAssignedPostOfficeId() != null ? actor.getAssignedPostOfficeId()
                : order.getAssignedPostOfficeId();
        Warehouse wh = whId != null ? warehouseRepository.findById(whId).orElse(null) : null;
        String whName = wh != null ? wh.getName() : "Kho bưu cục";
        String desc;
        String actorDisplayName;
        String deviceInfo;
        if (hasRole(actor, ROLE_SHIPPER)) {
            order.setAssignedShipperId(actor.getId());
            order.setAssignedShipperName(actor.getFullName());
            order.setAssignedShipperPhone(actor.getPhoneNumber());
            desc = String.format(
                    "Bưu tá %s (SĐT: %s) đã xuất kho bưu cục lấy kiện hàng hoàn và đang trên đường đi trả hàng cho Shop/Người gửi (%s) tại %s vào lúc %s.",
                    actor.getFullName(), phone,
                    order.getSenderName() != null ? order.getSenderName() : "Shop",
                    order.getSenderAddress() != null ? order.getSenderAddress() : LOC_SHOP_DEFAULT,
                    timeStr);
            actorDisplayName = actor.getFullName() + " (Bưu tá đi trả hàng hoàn)";
            deviceInfo = DEVICE_MOBILE_SCANNER;
        } else {
            String reason = (note != null && !note.isBlank()) ? note.trim()
                    : "Kiện hàng lưu kho bưu cục an toàn chờ xử lý hoàn trả về cho Shop/Người gửi";
            desc = String.format(
                    "Kho bưu cục %s đã tiếp nhận lưu kho kiện hàng hoàn vào lúc %s bởi %s (%s). Ghi chú: %s.",
                    whName, timeStr, actor.getFullName(), roleTitle, reason);
            actorDisplayName = actor.getFullName() + " (" + roleTitle + ")";
            deviceInfo = "POST_OFFICE_PORTAL";
        }
        return OrderTrackingLog.builder()
                .trackingCode(cleanCode).status(STATUS_RETURNING).locationType(LOC_POST_OFFICE)
                .locationId(order.getAssignedPostOfficeId() != null ? order.getAssignedPostOfficeId() : 1L)
                .locationName(LOC_PO_PREFIX + whName).description(desc)
                .actorId(actor.getId()).actorName(actorDisplayName).deviceInfo(deviceInfo).build();
    }

    private OrderTrackingLog buildReturnedStatusLog(Order order, User actor, String cleanCode,
            String note, String timeStr, String phone, String roleTitle) {
        String noteInfo = (note != null && !note.isBlank()) ? ". Ghi chú trả hàng: " + note.trim() : "";
        String desc = String.format(
                "Bưu tá %s (%s - SĐT: %s) đã hoàn trả kiện hàng tận tay cho Shop/Người gửi (%s) tại địa chỉ %s vào lúc %s thành công%s. Kết thúc toàn trình đơn hàng hoàn.",
                actor.getFullName(), roleTitle, phone,
                order.getSenderName() != null ? order.getSenderName() : "Shop",
                order.getSenderAddress() != null ? order.getSenderAddress() : LOC_SHOP_DEFAULT,
                timeStr, noteInfo);
        order.setDeliveredAt(LocalDateTime.now());
        return OrderTrackingLog.builder()
                .trackingCode(cleanCode).status(STATUS_RETURNED).locationType("SENDER_ADDRESS")
                .locationId(order.getAssignedPostOfficeId() != null ? order.getAssignedPostOfficeId() : 1L)
                .locationName("Địa chỉ người gửi / Shop: "
                        + (order.getSenderAddress() != null ? order.getSenderAddress() : ""))
                .description(desc).actorId(actor.getId())
                .actorName(actor.getFullName() + " (" + roleTitle + " - Hoàn hàng thành công)")
                .deviceInfo("SHIPPER_MOBILE_APP").build();
    }

    @Override
    @Transactional
    public OrderResponse scanOutForDelivery(Long shipperId, String trackingCode) {
        final String cleanCode = TrackingCodeUtil.normalize(trackingCode);
        Order order = orderRepository.findByTrackingCode(cleanCode)
                .orElseThrow(() -> new IllegalArgumentException(ERR_TRACKING_NOT_FOUND + cleanCode));
        rejectInstantOrder(order);

        User shipper = userRepository.findById(shipperId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_SHIPPER_NOT_FOUND));

        validateScanOutDebtLock(shipperId);
        validateScanOutOrderStatus(order, cleanCode);
        validateStatusTransition(order, STATUS_DELIVERING, shipper);

        LocalDateTime now = LocalDateTime.now();
        String timeStr = now.format(TIME_FORMATTER);

        order.setCurrentStatus(STATUS_DELIVERING);
        order.setAssignedShipperId(shipperId);
        order.setAssignedShipperName(shipper.getFullName());
        order.setAssignedShipperPhone(shipper.getPhoneNumber());
        if (shipper.getAssignedPostOfficeId() != null) {
            order.setAssignedPostOfficeId(shipper.getAssignedPostOfficeId());
        }

        Order saved = saveOrderAndEvictCache(order);

        String shipperDisplayName = formatPersonName(TITLE_SHIPPER, shipper.getFullName());
        String shipperPhone = shipper.getPhoneNumber() != null ? shipper.getPhoneNumber() : "N/A";
        String receiverName = order.getReceiverName() != null ? order.getReceiverName() : NAME_DEFAULT_CUSTOMER;
        String receiverAddr = (order.getReceiverAddress() != null ? order.getReceiverAddress() : "")
                + (order.getReceiverWardName() != null ? ", " + order.getReceiverWardName() : "");

        int attempts = order.getDeliveryAttempts() != null ? order.getDeliveryAttempts() : 0;
        String desc = attempts > 0
                ? String.format(
                        "%s (SĐT: %s) đã quét xuất kho bưu cục lấy kiện hàng đi phát lại (Lần phát thứ %d/3) đến người nhận (%s - %s) vào lúc %s.",
                        shipperDisplayName, shipperPhone, attempts + 1, receiverName, receiverAddr, timeStr)
                : String.format(
                        "%s (SĐT: %s) đã quét xuất kho bưu cục lấy kiện hàng đi phát đến người nhận (%s - %s) vào lúc %s.",
                        shipperDisplayName, shipperPhone, receiverName, receiverAddr, timeStr);

        trackingLogRepository.save(OrderTrackingLog.builder()
                .trackingCode(cleanCode)
                .status(STATUS_DELIVERING)
                .locationType(LOC_POST_OFFICE)
                .locationId(order.getAssignedPostOfficeId() != null ? order.getAssignedPostOfficeId() : 1L)
                .locationName("Bưu cục khai thác phát")
                .description(desc)
                .actorId(shipperId)
                .actorName(shipperDisplayName + " (Xuất kho đi phát)")
                .deviceInfo(DEVICE_MOBILE_SCANNER)
                .build());

        log.info("Shipper {} đã quét xuất kho đơn {} mang đi phát lúc {}", shipper.getFullName(), cleanCode, timeStr);
        OrderResponse res = mapToResponse(saved);
        safeNotifyOrderStatusUpdated(res, STATUS_AT_SORTING_HUB, shipper.getFullName(), "Bưu tá xuất kho mang đi phát");
        return res;
    }

    private void validateScanOutDebtLock(Long shipperId) {
        List<Order> cashEligible = getCashEligibleOrdersForShipper(shipperId);
        BigDecimal pastUnsettledDebt = computePastUnsettledDebt(cashEligible, shipperId, LocalDate.now(),
                new ArrayList<>());
        if (pastUnsettledDebt.compareTo(BigDecimal.ZERO) > 0) {
            throw new IllegalStateException(String.format(
                    "KHÓA XUẤT KHO: Bạn đang còn nợ %,d đ tiền thu hộ COD từ các ca ngày trước chưa nộp! Vui lòng hoàn tất nộp tiền cuối ca (qua PayOS VietQR hoặc nộp tiền mặt tại bưu cục) trước khi được lấy đơn mới đi giao.",
                    pastUnsettledDebt.longValue()));
        }
    }

    private List<Order> getCashEligibleOrdersForShipper(Long shipperId) {
        return mergeShipperOrders(shipperId).stream()
                .filter(o -> isDeliveredCashOrderForShipper(o, shipperId) || isPickupCashOrderForShipper(o, shipperId))
                .toList();
    }

    private boolean isDeliveredCashOrderForShipper(Order o, Long shipperId) {
        return STATUS_DELIVERED.equalsIgnoreCase(o.getCurrentStatus())
                && o.getDeliveredAt() != null
                && !PAY_METHOD_VIETQR.equalsIgnoreCase(o.getPaymentMethod())
                && (shipperId == null || shipperId.equals(o.getAssignedShipperId()))
                && computeExpectedCustomerCollection(o).compareTo(BigDecimal.ZERO) > 0;
    }

    private boolean isPickupCashOrderForShipper(Order o, Long shipperId) {
        return Boolean.TRUE.equals(o.getIsPickupFeeCollected())
                && safeDecimal(o.getTotalFee()).compareTo(BigDecimal.ZERO) > 0
                && isShipperPickupCollector(o, shipperId);
    }

    private LocalDateTime resolveCashCollectionTimestamp(Order o, Long shipperId) {
        if (isDeliveredCashOrderForShipper(o, shipperId) && o.getDeliveredAt() != null) {
            return o.getDeliveredAt();
        }
        return o.getPickupFeeCollectedAt() != null ? o.getPickupFeeCollectedAt()
                : (o.getPickupCompletedAt() != null ? o.getPickupCompletedAt() : o.getCreatedAt());
    }

    private void validateScanOutOrderStatus(Order order, String cleanCode) {
        String st = order.getCurrentStatus();
        if (STATUS_DELIVERING.equalsIgnoreCase(st)) {
            throw new IllegalStateException(
                    MSG_ORDER_PREFIX + cleanCode + "] ĐÃ ĐƯỢC XUẤT KHO ĐI GIAO trước đó rồi! Vui lòng không quét lại.");
        }
        if (STATUS_DELIVERED.equalsIgnoreCase(st)) {
            throw new IllegalStateException(
                    MSG_ORDER_PREFIX + cleanCode
                            + "] ĐÃ GIAO THÀNH CÔNG cho khách rồi! Không thể xuất kho đi giao lại.");
        }
        if (!STATUS_AT_SORTING_HUB.equalsIgnoreCase(st)
                && !STATUS_IN_WAREHOUSE.equalsIgnoreCase(st)
                && !STATUS_IN_TRANSIT.equalsIgnoreCase(st)
                && !STATUS_DELIVERY_FAILED.equalsIgnoreCase(st)) {
            throw new IllegalStateException(MSG_ORDER_PREFIX + cleanCode + "] hiện đang ở trạng thái ["
                    + st + "], không thể xuất kho đi giao phát!");
        }
    }

    private BigDecimal computePastUnsettledDebt(List<Order> cashEligibleOrders, Long shipperId, LocalDate beforeDate,
            List<Order> pastOrdersOut) {
        BigDecimal pastDebt = BigDecimal.ZERO;
        for (Order po : cashEligibleOrders) {
            LocalDateTime ts = resolveCashCollectionTimestamp(po, shipperId);
            if (ts != null && ts.toLocalDate().isBefore(beforeDate)
                    && !Boolean.TRUE.equals(po.getIsCashSettled())) {
                BigDecimal totalOrderCash = computeOrderCashForShipper(po, shipperId);
                BigDecimal settled = safeDecimal(po.getSettledCashAmount());
                BigDecimal remaining = totalOrderCash.subtract(settled);
                if (remaining.compareTo(BigDecimal.ZERO) > 0) {
                    pastDebt = pastDebt.add(remaining);
                    pastOrdersOut.add(po);
                }
            }
        }
        return pastDebt;
    }

    // ==========================================
    // SPRINT 3: VẬN TẢI TMS, BƯU TÁ & POD
    // ==========================================

    @Override
    @Transactional
    public OrderResponse smartDispatchOrder(String trackingCode, Long manualShipperId, Long currentUserId) {
        final String cleanCode = TrackingCodeUtil.normalize(trackingCode);
        Order order = orderRepository.findByTrackingCode(cleanCode)
                .orElseThrow(() -> new IllegalArgumentException(ERR_PARCEL_NOT_FOUND + cleanCode));
        rejectInstantOrder(order);

        User actor = userRepository.findById(currentUserId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_ACTOR_NOT_FOUND));

        if (!isWarehouseAuthorized(actor)) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Chỉ quản lý bưu cục, chi nhánh hoặc admin mới có quyền điều phối bưu tá!");
        }

        User chosenShipper = resolveDispatchShipper(order, actor, manualShipperId);
        order.setAssignedShipperId(chosenShipper.getId());
        order.setAssignedShipperName(chosenShipper.getFullName());
        order.setAssignedShipperPhone(chosenShipper.getPhoneNumber());
        Order saved = saveOrderAndEvictCache(order);

        String taskType = STATUS_CREATED.equalsIgnoreCase(order.getCurrentStatus()) ? CAT_PICKUP : "DELIVERY";
        ShipperAssignment assignment = assignmentRepository.findByTrackingCode(cleanCode)
                .orElse(ShipperAssignment.builder()
                        .trackingCode(cleanCode)
                        .taskType(taskType)
                        .sequenceOrder(1)
                        .build());
        assignment.setShipperId(chosenShipper.getId());
        assignment.setStatus("ASSIGNED");
        assignmentRepository.save(assignment);

        String timeStr = LocalDateTime.now().format(TIME_FORMATTER);
        String vehicleInfo = chosenShipper.getVehicleType() != null ? chosenShipper.getVehicleType() : "Xe máy";
        String desc = String.format(
                "Thuật toán Smart Dispatch đã tự động điều phối bưu tá: %s (SĐT: %s, Phương tiện: %s) tiếp nhận đơn hàng vào lúc %s. Người điều phối: %s (%s).",
                chosenShipper.getFullName(),
                chosenShipper.getPhoneNumber() != null ? chosenShipper.getPhoneNumber() : "N/A",
                vehicleInfo, timeStr, actor.getFullName(), getRoleTitle(actor));

        trackingLogRepository.save(OrderTrackingLog.builder()
                .trackingCode(cleanCode)
                .status(order.getCurrentStatus())
                .locationType(LOC_POST_OFFICE)
                .locationId(order.getAssignedPostOfficeId() != null ? order.getAssignedPostOfficeId() : 1L)
                .locationName("Bưu cục điều phối vận tải TMS")
                .description(desc)
                .actorId(actor.getId())
                .actorName(actor.getFullName() + " (" + getRoleTitle(actor) + ")")
                .deviceInfo("TMS_SMART_DISPATCH_ENGINE")
                .build());

        OrderResponse res = mapToResponse(saved);
        safeNotifyOrderStatusUpdated(res, order.getCurrentStatus(), actor.getFullName(),
                "Smart Dispatch: Điều phối bưu tá " + chosenShipper.getFullName());
        return res;
    }

    private User resolveDispatchShipper(Order order, User actor, Long manualShipperId) {
        if (manualShipperId != null) {
            User manualShipper = userRepository.findById(manualShipperId)
                    .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bưu tá được chỉ định!"));
            if (!Boolean.TRUE.equals(manualShipper.getIsActive())) {
                throw new IllegalStateException("Bưu tá được chọn hiện không ở trạng thái sẵn sàng hoạt động!");
            }
            return manualShipper;
        }

        Long poId = resolveTargetWarehouseId(order.getAssignedPostOfficeId(), actor, order);
        List<User> activeShippers = userRepository.findByRoles_RoleNameAndAssignedPostOfficeId(ROLE_SHIPPER, poId)
                .stream()
                .filter(u -> Boolean.TRUE.equals(u.getIsActive()))
                .toList();

        if (activeShippers.isEmpty() && actor.getManagedProvinceId() != null) {
            activeShippers = userRepository
                    .findByRoles_RoleNameAndManagedProvinceId(ROLE_SHIPPER, actor.getManagedProvinceId())
                    .stream().filter(u -> Boolean.TRUE.equals(u.getIsActive())).toList();
        }
        if (activeShippers.isEmpty()) {
            throw new IllegalStateException("Không tìm thấy bưu tá nào đang hoạt động trong bưu cục hoặc khu vực này!");
        }

        int orderWeight = order.getBillableWeightGram() != null ? order.getBillableWeightGram() : 500;
        User bestShipper = findBestCapacityShipper(activeShippers, orderWeight);
        if (bestShipper != null) {
            return bestShipper;
        }
        return activeShippers.stream()
                .min(Comparator.comparingLong(
                        s -> orderRepository.countByAssignedShipperIdAndCurrentStatus(s.getId(), STATUS_DELIVERING)))
                .orElse(activeShippers.get(0));
    }

    private User findBestCapacityShipper(List<User> activeShippers, int orderWeight) {
        User bestShipper = null;
        int maxRemainingCapacity = Integer.MIN_VALUE;
        for (User s : activeShippers) {
            List<Order> assignedOrders = orderRepository.findByAssignedShipperIdAndCurrentStatusIn(
                    s.getId(), List.of(STATUS_CREATED, STATUS_PICKED_UP, STATUS_DELIVERING));
            int currentTotalWeight = assignedOrders.stream()
                    .mapToInt(o -> o.getBillableWeightGram() != null ? o.getBillableWeightGram() : 500)
                    .sum();
            int maxCapacity = s.getMaxWeightCapacityGram() != null ? s.getMaxWeightCapacityGram() : 50000;
            int remaining = maxCapacity - currentTotalWeight;
            if (remaining >= orderWeight && remaining > maxRemainingCapacity) {
                maxRemainingCapacity = remaining;
                bestShipper = s;
            }
        }
        return bestShipper;
    }

    @Override
    @Transactional
    public Map<String, Object> smartDispatchBatch(Long postOfficeId, Long currentUserId) {
        User actor = userRepository.findById(currentUserId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_ACTOR_NOT_FOUND));

        if (!isWarehouseAuthorized(actor)) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Chỉ quản lý bưu cục, chi nhánh hoặc admin mới có quyền điều phối hàng loạt!");
        }

        Long targetPoId = postOfficeId != null ? postOfficeId : actor.getAssignedPostOfficeId();
        List<Order> sourceOrders = targetPoId != null
                ? orderRepository.findByAssignedPostOfficeId(targetPoId)
                : orderRepository.findAll();
        List<Order> unassignedOrders = sourceOrders.stream()
                .filter(o -> !"INSTANT".equalsIgnoreCase(o.getServiceType()))
                .filter(o -> o.getAssignedShipperId() == null && (STATUS_CREATED.equalsIgnoreCase(o.getCurrentStatus())
                        || STATUS_AT_SORTING_HUB.equalsIgnoreCase(o.getCurrentStatus())))
                .toList();

        int successCount = 0;
        int failureCount = 0;
        for (Order o : unassignedOrders) {
            try {
                smartDispatchOrder(o.getTrackingCode(), null, currentUserId);
                successCount++;
            } catch (Exception e) {
                log.warn("Không thể điều phối đơn #{}: {}", o.getTrackingCode(), e.getMessage());
                failureCount++;
            }
        }

        Map<String, Object> result = new HashMap<>();
        result.put("totalEligible", unassignedOrders.size());
        result.put("successCount", successCount);
        result.put("failureCount", failureCount);
        result.put(KEY_MESSAGE, String.format("Đã điều phối thành công %d/%d đơn hàng bằng Smart Dispatch!",
                successCount, unassignedOrders.size()));
        return result;
    }

    @Override
    @Transactional
    public Map<String, Object> sendDeliveryOtp(String trackingCode, Long currentUserId) {
        final String cleanCode = TrackingCodeUtil.normalize(trackingCode);
        Order order = orderRepository.findByTrackingCode(cleanCode)
                .orElseThrow(() -> new IllegalArgumentException(ERR_ORDER_NOT_FOUND + cleanCode));
        rejectInstantOrder(order);

        String otpCode = RandomCodeUtil.nextSixDigitPin();
        order.setDeliveryOtp(otpCode);
        saveOrderAndEvictCache(order);

        assignmentRepository.findByTrackingCode(cleanCode).ifPresent(a -> {
            a.setOtpCode(otpCode);
            assignmentRepository.save(a);
        });

        try {
            userRepository.findById(order.getMerchantId()).ifPresent(user -> {
                if (user.getEmail() != null && !user.getEmail().isBlank()) {
                    emailService.sendOtpEmail(user.getEmail(), otpCode);
                }
            });
        } catch (Exception e) {
            log.warn("Không thể gửi email OTP: {}", e.getMessage());
        }

        log.info("Đã sinh mã OTP giao hàng cho đơn {}: {}", cleanCode, otpCode);
        Map<String, Object> res = new HashMap<>();
        res.put("trackingCode", cleanCode);
        res.put("otpCode", otpCode);
        res.put(KEY_MESSAGE, "Mã xác thực OTP 6 số đã được kích hoạt thành công!");
        return res;
    }

    @Override
    @Transactional
    public OrderResponse completeDelivery(Long shipperId, CompleteDeliveryRequest request) {
        if (request == null || request.getTrackingCode() == null) {
            throw new IllegalArgumentException("Thông tin hoàn tất giao hàng không hợp lệ!");
        }

        final String cleanCode = TrackingCodeUtil.normalize(request.getTrackingCode());
        Order order = orderRepository.findByTrackingCode(cleanCode)
                .orElseThrow(() -> new IllegalArgumentException(ERR_ORDER_NOT_FOUND + cleanCode));
        rejectInstantOrder(order);

        User shipper = userRepository.findById(shipperId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_SHIPPER_NOT_FOUND));

        validateStatusTransition(order, STATUS_DELIVERED, shipper);
        validateCustomerDeliveryCashConfirmed(order, cleanCode, request.getCashCollectedConfirmed());
        validateHighValueDeliveryOtp(order, request);

        LocalDateTime now = LocalDateTime.now();
        String timeStr = now.format(TIME_FORMATTER);

        order.setCurrentStatus(STATUS_DELIVERED);
        order.setDeliveredAt(now);
        order.setPodPhotoUrl(request.getPodPhotoUrl());
        order.setPodSignatureUrl(request.getPodSignatureUrl());
        order.setPodLatitude(request.getPodLatitude());
        order.setPodLongitude(request.getPodLongitude());
        order.setPodReceiverName(
                request.getReceiverName() != null ? request.getReceiverName().trim() : order.getReceiverName());
        order.setPaymentMethod(request.getPaymentMethod() != null ? request.getPaymentMethod().trim() : "CASH");
        if (request.getNotes() != null && !request.getNotes().isBlank()) {
            order.setNotes(request.getNotes().trim());
        }

        settleMerchantWalletOnDelivery(order);
        Order saved = saveOrderAndEvictCache(order);
        updateAssignmentOnDeliverySuccess(cleanCode, now, request);
        recordCompleteDeliveryLog(saved, shipper, cleanCode, timeStr, request);

        notifyMerchantDeliverySuccessEmail(order.getMerchantId(), cleanCode, request.getPodPhotoUrl());
        OrderResponse res = mapToResponse(saved);
        safeNotifyOrderStatusUpdated(res, STATUS_DELIVERING, shipper.getFullName(), "Giao hàng POD thành công");
        return res;
    }

    private void recordCompleteDeliveryLog(Order order, User shipper, String cleanCode,
            String timeStr, CompleteDeliveryRequest request) {
        String shipperDisplayName = formatPersonName(TITLE_SHIPPER, shipper.getFullName());
        String receiverDisplayName = order.getPodReceiverName() != null ? order.getPodReceiverName()
                : order.getReceiverName();
        String receiverAddr = order.getReceiverAddress() != null ? order.getReceiverAddress() : "";
        String paymentInfo = PAY_METHOD_VIETQR.equalsIgnoreCase(order.getPaymentMethod())
                ? "Thanh toán quét mã VietQR động NAPAS thành công"
                : "Thu tiền mặt trực tiếp";

        String sigLabel = (request.getPodSignatureUrl() != null && !request.getPodSignatureUrl().isBlank()) ? "Đã ký"
                : "Chưa có";
        String photoLabel = (request.getPodPhotoUrl() != null && !request.getPodPhotoUrl().isBlank()) ? "Đã chụp"
                : "Chưa có";
        String latStr = request.getPodLatitude() != null ? String.format("%.6f", request.getPodLatitude()) : "N/A";
        String lngStr = request.getPodLongitude() != null ? String.format("%.6f", request.getPodLongitude()) : "N/A";
        String podDetails = String.format(
                "[Chữ ký điện tử cảm ứng: %s] | [Ảnh hiện trường Watermark GPS: %s (Tọa độ: %s, %s)]",
                sigLabel, photoLabel, latStr, lngStr);

        String shipperPhone = shipper.getPhoneNumber() != null ? shipper.getPhoneNumber() : "N/A";
        String desc = String.format(
                "Đơn hàng đã được giao thành công cho người nhận (%s) vào lúc %s. Bưu tá phát: %s (SĐT: %s). Hình thức thanh toán: %s. Bằng chứng giao hàng POD: %s.",
                receiverDisplayName, timeStr, shipperDisplayName, shipperPhone, paymentInfo, podDetails);

        trackingLogRepository.save(OrderTrackingLog.builder()
                .trackingCode(cleanCode)
                .status(STATUS_DELIVERED)
                .locationType(LOC_DELIVERY_POINT)
                .locationId(order.getAssignedPostOfficeId() != null ? order.getAssignedPostOfficeId() : 1L)
                .locationName(LOC_RECEIVER_PREFIX + receiverAddr)
                .description(desc)
                .actorId(shipper.getId())
                .actorName(shipperDisplayName + " (Giao hàng POD)")
                .deviceInfo("SHIPPER_MOBILE_POD")
                .build());
    }

    private boolean isHighValueOrder(Order order) {
        if (order == null) {
            return false;
        }
        BigDecimal highValueThreshold = new BigDecimal("2000000");
        return (order.getItemValue() != null && order.getItemValue().compareTo(highValueThreshold) >= 0)
                || (order.getCodAmount() != null && order.getCodAmount().compareTo(highValueThreshold) >= 0);
    }

    private void validateHighValueDeliveryOtp(Order order, CompleteDeliveryRequest request) {
        boolean isHighValue = isHighValueOrder(order);
        boolean requireOtp = Boolean.TRUE.equals(order.getRequireOtp());
        if (!requireOtp && !isHighValue) {
            return;
        }
        String enteredOtp = request.getOtpCode() != null ? request.getOtpCode().trim() : "";
        if (enteredOtp.isEmpty()) {
            if (requireOtp && !isHighValue) {
                throw new IllegalArgumentException(
                        "Đơn hàng đã bật yêu cầu xác thực OTP chống bom hàng — bắt buộc phải nhập mã xác thực OTP 6 số từ người nhận!");
            }
            throw new IllegalArgumentException(
                    "Đơn hàng giá trị cao (trên 2.000.000 đ) bắt buộc phải nhập mã xác thực OTP 6 số từ người nhận!");
        }
        if (!enteredOtp.matches("\\d{6}")) {
            throw new IllegalArgumentException(
                    "Mã xác thực OTP không hợp lệ! Vui lòng nhập đúng mã OTP gồm 6 chữ số từ người nhận.");
        }
        String expectedOtp = order.getDeliveryOtp() != null ? order.getDeliveryOtp().trim() : "";
        if (expectedOtp.isEmpty()) {
            throw new IllegalArgumentException(
                    "Đơn hàng chưa kích hoạt mã xác thực OTP! Vui lòng bấm 'Gửi mã OTP' tới người nhận trước khi hoàn tất giao hàng.");
        }
        if (!expectedOtp.equalsIgnoreCase(enteredOtp)) {
            throw new IllegalArgumentException(
                    "Mã xác thực OTP không chính xác! Vui lòng hỏi lại mã 6 số từ người nhận.");
        }
    }

    private void updateAssignmentOnDeliverySuccess(String cleanCode, LocalDateTime now,
            CompleteDeliveryRequest request) {
        assignmentRepository.findByTrackingCode(cleanCode).ifPresent(a -> {
            a.setStatus("SUCCESS");
            a.setCompletedAt(now);
            a.setPodPhotoUrl(request.getPodPhotoUrl());
            a.setPodSignatureUrl(request.getPodSignatureUrl());
            a.setPodLatitude(request.getPodLatitude());
            a.setPodLongitude(request.getPodLongitude());
            assignmentRepository.save(a);
        });
    }

    private void notifyMerchantDeliverySuccessEmail(Long merchantId, String cleanCode, String podPhotoUrl) {
        try {
            userRepository.findById(merchantId).ifPresent(user -> {
                if (user.getEmail() != null && !user.getEmail().isBlank()) {
                    emailService.sendDeliverySuccessEmail(user.getEmail(), cleanCode, podPhotoUrl);
                }
            });
        } catch (Exception e) {
            log.warn("Không thể gửi email giao hàng thành công: {}", e.getMessage());
        }
    }

    @Override
    @Transactional
    public OrderResponse reportDeliveryFailure(Long shipperId, DeliveryFailureRequest request) {
        if (request == null || request.getTrackingCode() == null) {
            throw new IllegalArgumentException("Thông tin báo phát thất bại không hợp lệ!");
        }

        final String cleanCode = TrackingCodeUtil.normalize(request.getTrackingCode());
        Order order = orderRepository.findByTrackingCode(cleanCode)
                .orElseThrow(() -> new IllegalArgumentException(ERR_ORDER_NOT_FOUND + cleanCode));
        rejectInstantOrder(order);

        User shipper = userRepository.findById(shipperId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_SHIPPER_NOT_FOUND));

        int nextAttempts = (order.getDeliveryAttempts() != null ? order.getDeliveryAttempts() : 0) + 1;
        order.setDeliveryAttempts(nextAttempts);
        order.setFailureProofPhotoUrl(request.getFailureProofPhotoUrl());
        order.setRescheduledDeliveryDate(request.getRescheduledDate());

        String reason = (request.getReason() != null && !request.getReason().isBlank())
                ? request.getReason().trim()
                : "Không liên lạc được với người nhận";

        String lowerReason = reason.toLowerCase();
        boolean isExplicitReject = lowerReason.contains(KEYWORD_REJECT) || lowerReason.contains(KEYWORD_CANCEL_ORDER);
        boolean autoReturn = nextAttempts >= 3 || isExplicitReject;
        String targetStatus = autoReturn ? STATUS_RETURNING : STATUS_DELIVERY_FAILED;

        validateStatusTransition(order, targetStatus, shipper);
        order.setCurrentStatus(targetStatus);
        Order saved = saveOrderAndEvictCache(order);

        assignmentRepository.findByTrackingCode(cleanCode).ifPresent(a -> {
            a.setStatus("FAILED");
            a.setFailReason(reason);
            a.setPodPhotoUrl(request.getFailureProofPhotoUrl());
            assignmentRepository.save(a);
        });

        String timeStr = LocalDateTime.now().format(TIME_FORMATTER);
        String shipperDisplayName = formatPersonName(TITLE_SHIPPER, shipper.getFullName());
        String rescheduleInfo = request.getRescheduledDate() != null
                ? ". Hẹn phát lại vào ngày: " + request.getRescheduledDate()
                : "";
        String returnNotice = autoReturn
                ? String.format(
                        " [CẢNH BÁO: Đã phát thất bại %d lần hoặc khách từ chối nhận hàng -> Đơn hàng kích hoạt quy trình CHUYỂN HOÀN về cho người gửi/Shop!]",
                        nextAttempts)
                : String.format(
                        " [Lần phát thứ %d/3. Kiện hàng mang về bưu cục để nhân viên kho quét nhập lại vào kho lưu, bưu tá sẽ xuất kho phát lại vào hôm sau]",
                        nextAttempts);

        String desc = String.format(
                "Giao hàng không thành công vào lúc %s. Bưu tá phụ trách: %s (SĐT: %s). Lý do: %s%s%s. Bằng chứng hiện trường: %s.",
                timeStr, shipperDisplayName,
                shipper.getPhoneNumber() != null ? shipper.getPhoneNumber() : "N/A",
                reason, rescheduleInfo, returnNotice,
                (request.getFailureProofPhotoUrl() != null && !request.getFailureProofPhotoUrl().isBlank())
                        ? "Đã đính kèm ảnh xác minh"
                        : "Không có ảnh");

        trackingLogRepository.save(OrderTrackingLog.builder()
                .trackingCode(cleanCode)
                .status(targetStatus)
                .locationType(LOC_DELIVERY_POINT)
                .locationId(order.getAssignedPostOfficeId() != null ? order.getAssignedPostOfficeId() : 1L)
                .locationName(
                        LOC_RECEIVER_PREFIX + (order.getReceiverAddress() != null ? order.getReceiverAddress() : ""))
                .description(desc)
                .actorId(shipperId)
                .actorName(shipperDisplayName + " (Báo thất bại)")
                .deviceInfo("SHIPPER_MOBILE_EXCEPTION")
                .build());

        OrderResponse res = mapToResponse(saved);
        safeNotifyOrderStatusUpdated(res, STATUS_DELIVERING, shipper.getFullName(), "Giao thất bại: " + reason);
        return res;
    }

    @Override
    @Transactional
    public OrderResponse scanOutboundForReturn(Long shipperId, String trackingCode) {
        final String cleanCode = TrackingCodeUtil.normalize(trackingCode);
        Order order = orderRepository.findByTrackingCode(cleanCode)
                .orElseThrow(() -> new IllegalArgumentException(ERR_TRACKING_NOT_FOUND + cleanCode));
        rejectInstantOrder(order);

        User shipper = userRepository.findById(shipperId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_SHIPPER_NOT_FOUND));

        String currentStatus = order.getCurrentStatus() != null ? order.getCurrentStatus().toUpperCase() : "";
        if (STATUS_RETURNED.equalsIgnoreCase(currentStatus)) {
            throw new IllegalStateException(MSG_ORDER_PREFIX + cleanCode
                    + "] ĐÃ ĐƯỢC HOÀN TRẢ VỀ SHOP THÀNH CÔNG rồi! Không thể xuất kho đi trả lại.");
        }
        if (STATUS_DELIVERED.equalsIgnoreCase(currentStatus)) {
            throw new IllegalStateException(
                    MSG_ORDER_PREFIX + cleanCode + "] ĐÃ GIAO THÀNH CÔNG cho người nhận rồi! Không thể chuyển hoàn.");
        }

        int attempts = order.getDeliveryAttempts() != null ? order.getDeliveryAttempts() : 0;
        boolean isEligibleForReturn = STATUS_RETURNING.equalsIgnoreCase(currentStatus)
                || attempts >= 3
                || (STATUS_AT_SORTING_HUB.equalsIgnoreCase(currentStatus) && attempts > 0);
        if (!isEligibleForReturn) {
            throw new IllegalStateException(String.format(
                    "Đơn hàng [%s] hiện đang ở trạng thái [%s] (chưa kích hoạt chuyển hoàn). Chỉ các đơn đã phát thất bại 3 lần hoặc đang chuyển hoàn mới được xuất kho trả Shop!",
                    cleanCode, currentStatus));
        }

        order.setCurrentStatus(STATUS_RETURNING);
        order.setAssignedShipperId(shipper.getId());
        order.setAssignedShipperName(shipper.getFullName());
        order.setAssignedShipperPhone(shipper.getPhoneNumber());

        String feeLogNote = settleOrMarkReturnFee(order, cleanCode);
        Order saved = saveOrderAndEvictCache(order);

        String timeStr = LocalDateTime.now().format(TIME_FORMATTER);
        String desc = String.format(
                "Bưu tá %s (SĐT: %s) đã quét xuất kho bưu cục lấy kiện hàng chuyển hoàn và đang trên đường mang đi trả cho Shop/Người gửi (%s) tại địa chỉ %s vào lúc %s.%s",
                shipper.getFullName(),
                shipper.getPhoneNumber() != null ? shipper.getPhoneNumber() : "N/A",
                order.getSenderName() != null ? order.getSenderName() : "Shop",
                order.getSenderAddress() != null ? order.getSenderAddress() : LOC_SHOP_DEFAULT,
                timeStr, feeLogNote);

        String poName = order.getAssignedPostOfficeId() != null
                ? warehouseRepository.findById(order.getAssignedPostOfficeId()).map(Warehouse::getName)
                        .orElse("Bưu cục phát")
                : "Bưu cục phát";

        trackingLogRepository.save(OrderTrackingLog.builder()
                .trackingCode(cleanCode)
                .status(STATUS_RETURNING)
                .locationType(LOC_POST_OFFICE)
                .locationId(order.getAssignedPostOfficeId() != null ? order.getAssignedPostOfficeId() : 1L)
                .locationName(LOC_PO_PREFIX + poName)
                .description(desc)
                .actorId(shipperId)
                .actorName(shipper.getFullName() + " (Bưu tá đi trả hàng Shop)")
                .deviceInfo(DEVICE_MOBILE_SCANNER)
                .build());

        OrderResponse res = mapToResponse(saved);
        safeNotifyOrderStatusUpdated(res, STATUS_RETURNING, shipper.getFullName(),
                "Bưu tá xuất kho lấy hàng đi hoàn trả cho Shop");
        return res;
    }

    private String settleOrMarkReturnFee(Order order, String cleanCode) {
        BigDecimal fallbackFee = order.getShippingFee() != null ? order.getShippingFee() : BigDecimal.ZERO;
        BigDecimal returnFee = (order.getTotalFee() != null && order.getTotalFee().compareTo(BigDecimal.ZERO) > 0)
                ? order.getTotalFee()
                : fallbackFee;
        order.setReturnFeeAmount(returnFee);

        if (Boolean.TRUE.equals(order.getIsShopReturnFeeCollected())) {
            return String.format(" [Cước hoàn: %s đ - ĐÃ THU từ trước qua %s].",
                    returnFee.toPlainString(), order.getReturnFeePaidMethod());
        }
        if (order.getMerchantId() == null) {
            return "";
        }
        vn.rikkei.post.entity.MerchantWallet wallet = walletRepository.findByMerchantId(order.getMerchantId())
                .orElse(null);
        if (wallet != null && wallet.getAvailableBalance() != null
                && wallet.getAvailableBalance().compareTo(returnFee) >= 0
                && returnFee.compareTo(BigDecimal.ZERO) > 0) {
            wallet.setAvailableBalance(wallet.getAvailableBalance().subtract(returnFee));
            walletRepository.save(wallet);

            transactionRepository.save(vn.rikkei.post.entity.WalletTransaction.builder()
                    .merchantId(order.getMerchantId())
                    .walletId(wallet.getId())
                    .transactionCode("TX-RET-" + System.currentTimeMillis())
                    .transactionType("RETURN_FEE_DEDUCTION")
                    .amount(returnFee)
                    .balanceAfter(wallet.getAvailableBalance())
                    .status(STATUS_COMPLETED)
                    .referenceCode(cleanCode)
                    .description("Tự động trừ tiền cước hoàn hàng cho bưu gửi " + cleanCode)
                    .build());

            order.setIsShopReturnFeeCollected(true);
            order.setReturnFeePaidMethod("WALLET");
            log.info("🎉 Đã tự động trừ ví Shop {} số tiền {} đ cước hoàn cho đơn {}", order.getMerchantId(), returnFee,
                    cleanCode);
            return String.format(
                    " [TÀI CHÍNH VÍ SHOP: Đã tự động trừ %s đ cước hoàn hàng từ ví của Shop. Trạng thái: ĐÃ THU CƯỚC HOÀN].",
                    returnFee.toPlainString());
        }

        order.setIsShopReturnFeeCollected(false);
        order.setReturnFeePaidMethod(null);
        log.info("⚠️ Ví Shop {} không đủ tiền để trừ cước hoàn {} đ cho đơn {}", order.getMerchantId(), returnFee,
                cleanCode);
        return String.format(
                " [TÀI CHÍNH VÍ SHOP: Số dư ví Shop không đủ để trừ cước hoàn (%s đ). Bưu tá cần thu tiền mặt trực tiếp từ chủ Shop khi hoàn hàng].",
                returnFee.toPlainString());
    }

    @Override
    @Transactional
    public OrderResponse completeReturn(Long shipperId, CompleteReturnRequest request) {
        if (request == null || request.getTrackingCode() == null) {
            throw new IllegalArgumentException("Thông tin hoàn tất chuyển hoàn không hợp lệ!");
        }

        final String cleanCode = TrackingCodeUtil.normalize(request.getTrackingCode());
        Order order = orderRepository.findByTrackingCode(cleanCode)
                .orElseThrow(() -> new IllegalArgumentException(ERR_ORDER_NOT_FOUND + cleanCode));
        rejectInstantOrder(order);

        User shipper = userRepository.findById(shipperId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_SHIPPER_NOT_FOUND));

        String photo = request.getProofPhotoUrl();
        if (photo == null || photo.trim().isEmpty()) {
            throw new IllegalArgumentException(
                    "Bắt buộc phải chụp ảnh bằng chứng bàn giao hàng hoàn cho Shop/Người gửi để lưu trữ hồ sơ!");
        }

        if (STATUS_RETURNED.equalsIgnoreCase(order.getCurrentStatus())) {
            throw new IllegalStateException(
                    MSG_ORDER_PREFIX + cleanCode + "] đã được xác nhận hoàn hàng thành công trước đó rồi!");
        }

        int attempts = order.getDeliveryAttempts() != null ? order.getDeliveryAttempts() : 0;
        boolean isReturning = STATUS_RETURNING.equalsIgnoreCase(order.getCurrentStatus());
        boolean isThreeFailsAtHub = STATUS_AT_SORTING_HUB.equalsIgnoreCase(order.getCurrentStatus()) && attempts >= 3;
        if (!isReturning && !isThreeFailsAtHub) {
            throw new IllegalStateException(
                    MSG_ORDER_PREFIX + cleanCode + "] đang ở trạng thái [" + order.getCurrentStatus()
                            + "] (số lần giao thất bại: " + attempts
                            + "), chưa đủ điều kiện hoàn trả Shop! Đơn hàng phải ở trạng thái Đang hoàn trả (RETURNING) hoặc đã giao thất bại >= 3 lần tại kho.");
        }

        LocalDateTime now = LocalDateTime.now();
        String timeStr = now.format(TIME_FORMATTER);
        String receiverAtShop = resolveReceiverAtShop(request, order);
        String feeCompletedDesc = resolveReturnFeeOnComplete(order, shipper.getFullName(), cleanCode);

        order.setCurrentStatus(STATUS_RETURNED);
        order.setDeliveredAt(now);
        order.setPodPhotoUrl(photo.trim());
        order.setPodReceiverName(receiverAtShop);
        if (request.getLatitude() != null)
            order.setPodLatitude(request.getLatitude());
        if (request.getLongitude() != null)
            order.setPodLongitude(request.getLongitude());
        if (request.getNotes() != null && !request.getNotes().isBlank())
            order.setNotes(request.getNotes().trim());

        Order saved = saveOrderAndEvictCache(order);
        updateAssignmentOnReturnComplete(cleanCode, now, photo.trim());
        recordReturnCompleteLog(saved, shipper, cleanCode, timeStr, receiverAtShop, feeCompletedDesc,
                request.getNotes());

        OrderResponse res = mapToResponse(saved);
        safeNotifyOrderStatusUpdated(res, STATUS_RETURNED, shipper.getFullName(),
                "Đã hoàn trả hàng về Shop thành công");
        return res;
    }

    private String resolveReceiverAtShop(CompleteReturnRequest request, Order order) {
        if (request.getReceiverName() != null && !request.getReceiverName().isBlank()) {
            return request.getReceiverName().trim();
        }
        return order.getSenderName() != null ? order.getSenderName() : "Chủ Shop / Người gửi";
    }

    private void updateAssignmentOnReturnComplete(String cleanCode, LocalDateTime now, String photoUrl) {
        assignmentRepository.findByTrackingCode(cleanCode).ifPresent(a -> {
            a.setStatus(STATUS_RETURNED);
            a.setCompletedAt(now);
            a.setPodPhotoUrl(photoUrl);
            assignmentRepository.save(a);
        });
    }

    private void recordReturnCompleteLog(Order order, User shipper, String cleanCode,
            String timeStr, String receiverAtShop, String feeCompletedDesc, String notes) {
        String noteInfo = (notes != null && !notes.isBlank()) ? ". Ghi chú: " + notes.trim() : "";
        String phone = shipper.getPhoneNumber() != null ? shipper.getPhoneNumber() : "N/A";
        String senderName = order.getSenderName() != null ? order.getSenderName() : "Shop";
        String senderAddr = order.getSenderAddress() != null ? order.getSenderAddress() : "";
        String desc = String.format(
                "Bưu tá %s (SĐT: %s) đã hoàn trả kiện hàng tận tay cho người gửi (%s) tại địa chỉ %s vào lúc %s thành công. Người nhận tại Shop: %s. Đã lưu ảnh chụp bằng chứng hoàn hàng hiện trường.%s%s",
                shipper.getFullName(), phone, senderName,
                !senderAddr.isEmpty() ? senderAddr : LOC_SHOP_DEFAULT,
                timeStr, receiverAtShop, feeCompletedDesc, noteInfo);

        trackingLogRepository.save(OrderTrackingLog.builder()
                .trackingCode(cleanCode)
                .status(STATUS_RETURNED)
                .locationType("SENDER_ADDRESS")
                .locationId(order.getAssignedPostOfficeId() != null ? order.getAssignedPostOfficeId() : 1L)
                .locationName("Địa chỉ người gửi / Shop: " + senderAddr)
                .description(desc)
                .actorId(shipper.getId())
                .actorName(shipper.getFullName() + " (Bưu tá - Đã hoàn trả Shop)")
                .deviceInfo("SHIPPER_MOBILE_APP")
                .build());
    }

    private String resolveReturnFeeOnComplete(Order order, String shipperName, String cleanCode) {
        String feeStr = order.getReturnFeeAmount() != null ? order.getReturnFeeAmount().toPlainString() : "0";
        if (!Boolean.TRUE.equals(order.getIsShopReturnFeeCollected())) {
            order.setIsShopReturnFeeCollected(true);
            order.setReturnFeePaidMethod("CASH");
            log.info("Bưu tá {} đã xác nhận thu tiền mặt cước hoàn hàng {} đ từ chủ Shop cho đơn {}",
                    shipperName, order.getReturnFeeAmount(), cleanCode);
            return String.format(" [Bưu tá đã thu tiền mặt cước hoàn %s đ trực tiếp từ chủ Shop].", feeStr);
        }
        return String.format(" [Cước hoàn %s đ đã được thanh toán qua %s].",
                feeStr, order.getReturnFeePaidMethod() != null ? order.getReturnFeePaidMethod() : "Ví Shop");
    }

    @Override
    @Transactional(readOnly = true)
    public CashReconciliationResponse getCashReconciliation(Long userId, Long filterShipperId, LocalDate date) {
        LocalDate targetDate = date != null ? date : LocalDate.now();
        return getCashReconciliation(userId, filterShipperId, targetDate, targetDate);
    }

    @Override
    @Transactional(readOnly = true)
    public CashReconciliationResponse getCashReconciliation(Long userId, Long filterShipperId, LocalDate startDate,
            LocalDate endDate) {
        Long targetShipperId = filterShipperId != null ? filterShipperId : userId;
        User targetShipper = userRepository.findById(targetShipperId).orElse(null);

        LocalDate fallbackDate = endDate != null ? endDate : LocalDate.now();
        LocalDate effectiveStart = startDate != null ? startDate : fallbackDate;
        LocalDate effectiveEnd = endDate != null ? endDate : effectiveStart;

        List<Order> allCashOrders = getCashEligibleOrdersForShipper(targetShipperId);

        List<Order> pastUnsettledOrders = new ArrayList<>();
        BigDecimal pastUnsettledDebt = computePastUnsettledDebt(allCashOrders, targetShipperId, effectiveStart,
                pastUnsettledOrders);

        List<Order> periodOrders = allCashOrders.stream()
                .filter(o -> {
                    LocalDateTime ts = resolveCashCollectionTimestamp(o, targetShipperId);
                    if (ts == null)
                        return false;
                    LocalDate d = ts.toLocalDate();
                    return !d.isBefore(effectiveStart) && !d.isAfter(effectiveEnd);
                })
                .toList();

        CashTotals totals = aggregateCashTotals(periodOrders, targetShipperId);
        BigDecimal totalCashToSubmit = totals.unsettled().add(pastUnsettledDebt);
        List<Order> displayOrders = new ArrayList<>(periodOrders);
        for (Order po : pastUnsettledOrders) {
            if (!displayOrders.contains(po)) {
                displayOrders.add(po);
            }
        }

        return CashReconciliationResponse.builder()
                .shipperId(targetShipperId)
                .shipperName(targetShipper != null ? targetShipper.getFullName() : TITLE_SHIPPER)
                .shipperPhone(targetShipper != null ? targetShipper.getPhoneNumber() : "N/A")
                .shiftDate(effectiveEnd)
                .startDate(effectiveStart)
                .endDate(effectiveEnd)
                .totalOrdersDelivered(periodOrders.size())
                .totalCodCollected(totals.cod())
                .totalFeeCollected(totals.fee())
                .totalFeeFromReceiver(totals.feeFromReceiver())
                .totalFeeFromShopPickup(totals.feeFromShopPickup())
                .totalCustomerCollected(totals.cod().add(totals.feeFromReceiver()))
                .totalCollected(totals.cod().add(totals.fee()))
                .totalCashToSubmit(totalCashToSubmit)
                .pastUnsettledDebt(pastUnsettledDebt)
                .isBlockedFromDelivery(pastUnsettledDebt.compareTo(BigDecimal.ZERO) > 0)
                .settledOrdersCount(totals.settledCount())
                .unsettledOrdersCount(totals.unsettledCount() + pastUnsettledOrders.size())
                .orders(displayOrders.stream().map(this::mapToResponse).toList())
                .build();
    }

    @Override
    @Transactional
    public Map<String, Object> submitCashReconciliation(Long shipperId, CashSubmitRequest request) {
        User shipper = userRepository.findById(shipperId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_SHIPPER_NOT_FOUND));

        LocalDate shiftDate = (request != null && request.getShiftDate() != null)
                ? request.getShiftDate()
                : LocalDate.now();
        String method = (request != null && request.getPaymentMethod() != null && !request.getPaymentMethod().isBlank())
                ? request.getPaymentMethod().toUpperCase()
                : PAY_METHOD_PAYOS;

        List<Order> unsettledOrders = findUnsettledDeliveredOrdersUpToDate(shipperId, shiftDate, request);
        CashTotals totals = aggregateCashTotals(unsettledOrders, shipperId);

        BigDecimal amountToSubmit = (request != null && request.getAmountSubmitted() != null
                && request.getAmountSubmitted().compareTo(BigDecimal.ZERO) > 0)
                        ? request.getAmountSubmitted()
                        : totals.unsettled();
        if (amountToSubmit.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException(
                    "Số tiền nộp phải lớn hơn 0 VNĐ (Không có khoản tiền thu hộ COD nào cần nộp)!");
        }

        String submissionCode = "CSUB-" + LocalDate.now().format(DateTimeFormatter.ofPattern("yyyyMMdd"))
                + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        String trackingCodesStr = unsettledOrders.stream().map(Order::getTrackingCode).collect(Collectors.joining(","));
        String notes = (request != null && request.getNotes() != null && !request.getNotes().isBlank())
                ? request.getNotes()
                : ("Nộp tiền cuối ca ngày " + shiftDate);

        ShipperCashSubmission submission = ShipperCashSubmission.builder()
                .submissionCode(submissionCode)
                .shipperId(shipperId)
                .shipperName(shipper.getFullName())
                .shipperPhone(shipper.getPhoneNumber())
                .postOfficeId(shipper.getAssignedPostOfficeId())
                .shiftDate(shiftDate)
                .totalOrders(unsettledOrders.size())
                .totalCodAmount(totals.cod())
                .totalFeeAmount(totals.fee())
                .totalAmount(amountToSubmit)
                .amountPaid(BigDecimal.ZERO)
                .paymentMethod(method)
                .status(STATUS_PENDING)
                .notes(notes)
                .orderCodesJson(trackingCodesStr)
                .build();

        Map<String, Object> res = new HashMap<>();
        res.put(KEY_SUBMISSION_CODE, submissionCode);
        res.put("shipperId", shipperId);
        res.put("shipperName", shipper.getFullName());
        res.put("totalAmount", amountToSubmit);
        res.put("totalOrders", unsettledOrders.size());
        res.put("paymentMethod", method);
        res.put(KEY_SHIFT_DATE, shiftDate);

        if (PAY_METHOD_PAYOS.equalsIgnoreCase(method)) {
            initiatePayOsCashLink(submission, res, request, submissionCode, amountToSubmit);
        } else {
            res.put(KEY_STATUS, STATUS_PENDING);
            res.put(KEY_MESSAGE,
                    "Đã tạo yêu cầu nộp tiền mặt. Vui lòng bàn giao tiền cho Thủ quỹ bưu cục để xác nhận hoàn tất!");
        }

        cashSubmissionRepository.save(submission);
        return res;
    }

    private record CashTotals(
            BigDecimal cod,
            BigDecimal fee,
            BigDecimal feeFromReceiver,
            BigDecimal feeFromShopPickup,
            BigDecimal unsettled,
            int settledCount,
            int unsettledCount) {
    }

    private CashTotals aggregateCashTotals(List<Order> orders, Long shipperId) {
        BigDecimal totalCod = BigDecimal.ZERO;
        BigDecimal totalFeeFromReceiver = BigDecimal.ZERO;
        BigDecimal totalFeeFromShopPickup = BigDecimal.ZERO;
        BigDecimal totalUnsettled = BigDecimal.ZERO;
        int settledCount = 0;
        int unsettledCount = 0;

        for (Order o : orders) {
            boolean deliveryMatch = isDeliveredCashOrderForShipper(o, shipperId);
            boolean pickupMatch = isPickupCashOrderForShipper(o, shipperId);

            BigDecimal orderCod = deliveryMatch ? safeDecimal(o.getCodAmount()) : BigDecimal.ZERO;
            BigDecimal orderReceiverFee = (deliveryMatch && PARTY_RECEIVER.equalsIgnoreCase(o.getPaymentParty()))
                    ? safeDecimal(o.getTotalFee())
                    : BigDecimal.ZERO;
            BigDecimal orderShopPickupFee = pickupMatch ? safeDecimal(o.getTotalFee()) : BigDecimal.ZERO;

            BigDecimal settled = safeDecimal(o.getSettledCashAmount());
            BigDecimal remaining = orderCod.add(orderReceiverFee).add(orderShopPickupFee).subtract(settled);

            totalCod = totalCod.add(orderCod);
            totalFeeFromReceiver = totalFeeFromReceiver.add(orderReceiverFee);
            totalFeeFromShopPickup = totalFeeFromShopPickup.add(orderShopPickupFee);
            if (remaining.compareTo(BigDecimal.ZERO) <= 0 && Boolean.TRUE.equals(o.getIsCashSettled())) {
                settledCount++;
            } else {
                unsettledCount++;
                if (remaining.compareTo(BigDecimal.ZERO) > 0) {
                    totalUnsettled = totalUnsettled.add(remaining);
                }
            }
        }
        return new CashTotals(
                totalCod,
                totalFeeFromReceiver.add(totalFeeFromShopPickup),
                totalFeeFromReceiver,
                totalFeeFromShopPickup,
                totalUnsettled,
                settledCount,
                unsettledCount);
    }

    private List<Order> findUnsettledDeliveredOrdersUpToDate(Long shipperId, LocalDate shiftDate,
            CashSubmitRequest request) {
        List<Order> unsettled = getCashEligibleOrdersForShipper(shipperId).stream()
                .filter(o -> {
                    LocalDateTime ts = resolveCashCollectionTimestamp(o, shipperId);
                    return ts != null && !ts.toLocalDate().isAfter(shiftDate)
                            && !Boolean.TRUE.equals(o.getIsCashSettled());
                })
                .toList();
        if (request != null && request.getTrackingCodes() != null && !request.getTrackingCodes().isEmpty()) {
            Set<String> selectedCodes = new HashSet<>(request.getTrackingCodes());
            return unsettled.stream().filter(o -> selectedCodes.contains(o.getTrackingCode())).toList();
        }
        return unsettled;
    }

    private void initiatePayOsCashLink(ShipperCashSubmission submission, Map<String, Object> res,
            CashSubmitRequest request, String submissionCode, BigDecimal amountToSubmit) {
        long orderCode = Long.parseLong(String.valueOf(System.currentTimeMillis()).substring(3)
                + String.format("%03d", RandomCodeUtil.nextInt(1000)));
        String description = "Nop COD " + (orderCode % 1000000);
        if (description.length() > 25) {
            description = description.substring(0, 25);
        }
        String returnUrl = resolvePayOsCashRedirectUrl(
                request != null ? request.getReturnUrl() : null, submissionCode, "success");
        String cancelUrl = resolvePayOsCashRedirectUrl(
                request != null ? request.getCancelUrl() : null, submissionCode, "cancelled");

        try {
            CreatePaymentLinkRequest payOsReq = CreatePaymentLinkRequest.builder()
                    .orderCode(orderCode)
                    .amount(amountToSubmit.longValue())
                    .description(description)
                    .returnUrl(returnUrl)
                    .cancelUrl(cancelUrl)
                    .build();
            CreatePaymentLinkResponse payOsRes = payOS.paymentRequests().create(payOsReq);
            submission.setPayosOrderCode(orderCode);
            submission.setPayosPaymentLinkId(payOsRes.getPaymentLinkId());
            submission.setCheckoutUrl(payOsRes.getCheckoutUrl());
            submission.setQrCode(payOsRes.getQrCode());

            res.put("orderCode", orderCode);
            res.put("checkoutUrl", payOsRes.getCheckoutUrl());
            res.put("qrCode", payOsRes.getQrCode());
            res.put("accountName", payOsRes.getAccountName());
            res.put("accountNumber", payOsRes.getAccountNumber());
            res.put("bin", payOsRes.getBin());
            res.put(KEY_STATUS, STATUS_PENDING);
            res.put(KEY_MESSAGE, "Đã tạo link thanh toán VietQR PayOS thành công!");
        } catch (Exception e) {
            log.warn("⚠️ [PayOS] Lỗi kết nối PayOS API: {}. Sử dụng thanh toán QR PayOS dự phòng.", e.getMessage());
            submission.setPayosOrderCode(orderCode);
            String fallbackCheckoutUrl = "https://pay.payos.vn/web/" + orderCode;
            submission.setCheckoutUrl(fallbackCheckoutUrl);
            res.put("orderCode", orderCode);
            res.put("checkoutUrl", fallbackCheckoutUrl);
            res.put(KEY_STATUS, STATUS_PENDING);
            res.put(KEY_MESSAGE, "Đã tạo yêu cầu thanh toán VietQR PayOS thành công!");
        }
    }

    private String resolvePayOsCashRedirectUrl(String requestedUrl, String submissionCode, String status) {
        if (isHttpUrl(requestedUrl)) {
            return requestedUrl.trim();
        }
        String base = resolvePublicBaseUrl();
        if (requestedUrl != null && !requestedUrl.isBlank()) {
            return base + "/api/v1/billing/wallet/payos/callback?csubCode=" + submissionCode + "&status=" + status;
        }
        return base + "/shipper-portal?csubCode=" + submissionCode + "&status=" + status;
    }

    private String resolvePublicBaseUrl() {
        if (isHttpUrl(publicBaseUrl)) {
            return publicBaseUrl.trim().replaceAll("/+$", "");
        }
        return "https://rikkei-avatar.online";
    }

    private boolean isHttpUrl(String url) {
        if (url == null || url.isBlank()) {
            return false;
        }
        String lower = url.trim().toLowerCase();
        return lower.startsWith("http://") || lower.startsWith("https://");
    }

    @Override
    @Transactional
    public Map<String, Object> checkSubmissionPaymentStatus(String submissionCode) {
        ShipperCashSubmission submission = cashSubmissionRepository.findBySubmissionCode(submissionCode)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bảng kê nộp tiền: " + submissionCode));

        if (STATUS_COMPLETED.equalsIgnoreCase(submission.getStatus())) {
            return buildSubmissionStatusResponse(submissionCode, STATUS_COMPLETED,
                    "Giao dịch nộp tiền đã hoàn tất thành công!");
        }

        if (PAY_METHOD_PAYOS.equalsIgnoreCase(submission.getPaymentMethod())
                && submission.getPayosOrderCode() != null) {
            try {
                PaymentLink link = payOS.paymentRequests().get(submission.getPayosOrderCode());
                PaymentLinkStatus linkStatus = link.getStatus();
                if (PaymentLinkStatus.PAID.equals(linkStatus)) {
                    markSubmissionCompleted(submission, null, "PayOS VietQR Gateway");
                    return buildSubmissionStatusResponse(submissionCode, STATUS_COMPLETED,
                            "Thanh toán VietQR PayOS thành công!");
                }
                if (PaymentLinkStatus.CANCELLED.equals(linkStatus)) {
                    submission.setStatus(STATUS_CANCELLED);
                    cashSubmissionRepository.save(submission);
                    return buildSubmissionStatusResponse(submissionCode, STATUS_CANCELLED,
                            "Giao dịch nộp tiền đã bị hủy.");
                }
            } catch (Exception e) {
                log.warn("⚠️ Kiểm tra PayOS payment request {}: {}", submission.getPayosOrderCode(), e.getMessage());
            }
        }

        return buildSubmissionStatusResponse(submissionCode, submission.getStatus(), "Đang chờ thanh toán...");
    }

    private Map<String, Object> buildSubmissionStatusResponse(String submissionCode, String status, String message) {
        Map<String, Object> res = new HashMap<>();
        res.put(KEY_SUBMISSION_CODE, submissionCode);
        res.put(KEY_STATUS, status);
        res.put(KEY_MESSAGE, message);
        return res;
    }

    @Override
    @Transactional
    public Map<String, Object> handlePayOsWebhook(Webhook webhook) {
        try {
            WebhookData data = payOS.webhooks().verify(webhook);
            if (data != null && ("00".equals(data.getCode()) || "success".equalsIgnoreCase(data.getDesc()))) {
                Long orderCode = data.getOrderCode();
                cashSubmissionRepository.findByPayosOrderCode(orderCode)
                        .ifPresent(sub -> markSubmissionCompleted(sub, null, "PayOS Webhook"));
                if (billingService != null) {
                    billingService.completePayOsTopupByOrderCode(orderCode, "PayOS Webhook");
                }
            }
            Map<String, Object> res = new HashMap<>();
            res.put("success", true);
            return res;
        } catch (Exception e) {
            log.error("❌ Lỗi xác thực Webhook PayOS: {}", e.getMessage(), e);
            throw new ServiceOperationException("Xác thực Webhook PayOS thất bại: " + e.getMessage(), e);
        }
    }

    @Override
    @Transactional
    public Map<String, Object> approveCashSubmission(String submissionCode, Long managerId) {
        ShipperCashSubmission submission = cashSubmissionRepository.findBySubmissionCode(submissionCode)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bảng kê nộp tiền: " + submissionCode));

        User manager = userRepository.findById(managerId).orElse(null);
        String managerName = manager != null ? manager.getFullName() : "Thủ quỹ bưu cục";

        markSubmissionCompleted(submission, managerId, managerName);
        return buildSubmissionStatusResponse(submissionCode, STATUS_COMPLETED,
                "Thủ quỹ " + managerName + " đã duyệt nhận đủ tiền mặt!");
    }

    @Override
    @Transactional(readOnly = true)
    public Page<CashSubmissionResponse> getCashSubmissions(Long shipperId, Long postOfficeId, LocalDate startDate,
            LocalDate endDate, Pageable pageable) {
        Specification<ShipperCashSubmission> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (shipperId != null) {
                predicates.add(cb.equal(root.get("shipperId"), shipperId));
            }
            if (postOfficeId != null) {
                predicates.add(cb.equal(root.get("postOfficeId"), postOfficeId));
            }
            if (startDate != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get(KEY_SHIFT_DATE), startDate));
            }
            if (endDate != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get(KEY_SHIFT_DATE), endDate));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<ShipperCashSubmission> page = cashSubmissionRepository.findAll(spec, pageable);

        return page.map(s -> CashSubmissionResponse.builder()
                .id(s.getId())
                .submissionCode(s.getSubmissionCode())
                .shipperId(s.getShipperId())
                .shipperName(s.getShipperName())
                .shipperPhone(s.getShipperPhone())
                .postOfficeId(s.getPostOfficeId())
                .shiftDate(s.getShiftDate())
                .totalOrders(s.getTotalOrders())
                .totalCodAmount(s.getTotalCodAmount())
                .totalFeeAmount(s.getTotalFeeAmount())
                .totalAmount(s.getTotalAmount())
                .amountPaid(s.getAmountPaid())
                .paymentMethod(s.getPaymentMethod())
                .status(s.getStatus())
                .payosOrderCode(s.getPayosOrderCode())
                .checkoutUrl(s.getCheckoutUrl())
                .qrCode(s.getQrCode())
                .approvedBy(s.getApprovedBy())
                .approvedByName(s.getApprovedByName())
                .approvedAt(s.getApprovedAt())
                .paidAt(s.getPaidAt())
                .notes(s.getNotes())
                .createdAt(s.getCreatedAt())
                .build());
    }

    private void markSubmissionCompleted(ShipperCashSubmission submission, Long approverId, String approverName) {
        if (STATUS_COMPLETED.equalsIgnoreCase(submission.getStatus())) {
            return;
        }

        submission.setStatus(STATUS_COMPLETED);
        submission.setAmountPaid(submission.getTotalAmount());
        submission.setPaidAt(LocalDateTime.now());
        if (approverId != null) {
            submission.setApprovedBy(approverId);
            submission.setApprovedByName(approverName);
            submission.setApprovedAt(LocalDateTime.now());
        }
        cashSubmissionRepository.save(submission);

        allocateCashPaymentFifo(submission);

        log.info("🎉 [Nộp tiền cuối ca] Bảng kê {} đã hoàn tất thành công! Đã quyết toán trừ nợ cho bưu tá {}",
                submission.getSubmissionCode(), submission.getShipperName());

        try {
            webSocketNotificationService.notifyGeneric(
                    "/topic/cash-submissions",
                    Map.of(
                            "type", "CASH_SUBMISSION_COMPLETED",
                            KEY_SUBMISSION_CODE, submission.getSubmissionCode(),
                            KEY_MESSAGE, "Giao dịch nộp tiền [" + submission.getSubmissionCode() + "] của bưu tá "
                                    + submission.getShipperName() + " đã thành công!"));
        } catch (Exception e) {
            log.warn("Lỗi gửi thông báo WebSocket nộp tiền: {}", e.getMessage());
        }
    }

    private void allocateCashPaymentFifo(ShipperCashSubmission submission) {
        if (submission.getOrderCodesJson() == null || submission.getOrderCodesJson().isBlank()) {
            return;
        }
        List<Order> orders = new ArrayList<>();
        for (String c : submission.getOrderCodesJson().split(",")) {
            orderRepository.findByTrackingCode(c.trim().toUpperCase()).ifPresent(orders::add);
        }
        orders.sort(Comparator.comparing(
                o -> o.getDeliveredAt() != null ? o.getDeliveredAt() : LocalDateTime.MIN));

        BigDecimal remainingPayment = submission.getTotalAmount() != null ? submission.getTotalAmount()
                : BigDecimal.ZERO;
        for (Order order : orders) {
            BigDecimal orderCashTotal = computeOrderCashTotal(order);
            BigDecimal alreadySettled = order.getSettledCashAmount() != null ? order.getSettledCashAmount()
                    : BigDecimal.ZERO;
            BigDecimal neededForOrder = orderCashTotal.subtract(alreadySettled);

            if (neededForOrder.compareTo(BigDecimal.ZERO) <= 0) {
                order.setIsCashSettled(true);
            } else if (remainingPayment.compareTo(BigDecimal.ZERO) <= 0) {
                order.setIsCashSettled(false);
            } else if (remainingPayment.compareTo(neededForOrder) >= 0) {
                order.setSettledCashAmount(orderCashTotal);
                order.setIsCashSettled(true);
                order.setCashSubmissionCode(submission.getSubmissionCode());
                remainingPayment = remainingPayment.subtract(neededForOrder);
            } else {
                order.setSettledCashAmount(alreadySettled.add(remainingPayment));
                order.setIsCashSettled(false);
                order.setCashSubmissionCode(submission.getSubmissionCode());
                remainingPayment = BigDecimal.ZERO;
            }
            saveOrderAndEvictCache(order);
        }
    }

    private OrderResponse mapToResponse(Order order) {
        BigDecimal totalOrderCash = computeOrderCashTotal(order);
        BigDecimal settled = order.getSettledCashAmount() != null ? order.getSettledCashAmount() : BigDecimal.ZERO;
        BigDecimal remaining = totalOrderCash.subtract(settled).max(BigDecimal.ZERO);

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
                .codFee(safeDecimal(order.getCodFee()))
                .pickupType(order.getPickupType())
                .pickupFee(order.getPickupFee())
                .totalFee(order.getTotalFee())
                .codAmount(order.getCodAmount())
                .paymentParty(order.getPaymentParty())
                .serviceType(order.getServiceType())
                .routingCode(order.getRoutingCode())
                .currentStatus(order.getCurrentStatus())
                .deliveryAttempts(order.getDeliveryAttempts())
                .notes(order.getNotes())
                .assignedShipperId(order.getAssignedShipperId())
                .assignedShipperName(order.getAssignedShipperName())
                .assignedShipperPhone(order.getAssignedShipperPhone())
                .assignedPostOfficeId(order.getAssignedPostOfficeId())
                .postOfficeName(poName)
                .podPhotoUrl(order.getPodPhotoUrl())
                .podSignatureUrl(order.getPodSignatureUrl())
                .podLatitude(order.getPodLatitude())
                .podLongitude(order.getPodLongitude())
                .podReceiverName(order.getPodReceiverName())
                .deliveryOtp(order.getDeliveryOtp())
                .requireOtp(order.getRequireOtp())
                .riskScore(order.getRiskScore())
                .riskLevel(order.getRiskLevel())
                .rescheduledDeliveryDate(order.getRescheduledDeliveryDate())
                .failureProofPhotoUrl(order.getFailureProofPhotoUrl())
                .paymentMethod(order.getPaymentMethod())
                .isReconciled(order.getIsReconciled())
                .reconciliationSheetCode(order.getReconciliationSheetCode())
                .isShopReturnFeeCollected(order.getIsShopReturnFeeCollected())
                .returnFeePaidMethod(order.getReturnFeePaidMethod())
                .returnFeeAmount(order.getReturnFeeAmount())
                .isCashSettled(order.getIsCashSettled())
                .settledCashAmount(settled)
                .remainingCashAmount(remaining)
                .cashSubmissionCode(order.getCashSubmissionCode())
                .isPickupFeeCollected(order.getIsPickupFeeCollected())
                .pickupFeeCollectedByShipperId(order.getPickupFeeCollectedByShipperId())
                .pickupFeeCollectedAt(order.getPickupFeeCollectedAt())
                .pickupCompletedAt(order.getPickupCompletedAt())
                .deliveredAt(order.getDeliveredAt())
                .estimatedDeliveryAt(order.getEstimatedDeliveryAt())
                .createdAt(order.getCreatedAt())
                .updatedAt(order.getUpdatedAt())
                .build();
    }
}
