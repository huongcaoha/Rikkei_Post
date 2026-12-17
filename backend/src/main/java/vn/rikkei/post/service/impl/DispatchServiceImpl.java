package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import jakarta.persistence.criteria.Predicate;
import vn.rikkei.post.dto.dispatch.*;
import vn.rikkei.post.dto.wms.BagItemResponse;
import vn.rikkei.post.dto.wms.MasterBagResponse;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.service.DispatchService;
import vn.rikkei.post.service.WebSocketNotificationService;
import vn.rikkei.post.util.RandomCodeUtil;
import vn.rikkei.post.util.TrackingCodeUtil;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class DispatchServiceImpl implements DispatchService {

    private static final String ROLE_ADMIN = "ROLE_ADMIN";
    private static final String ROLE_BRANCH_MANAGER = "ROLE_BRANCH_MANAGER";
    private static final String ROLE_POST_OFFICE_MANAGER = "ROLE_POST_OFFICE_MANAGER";
    private static final String ROLE_WAREHOUSE_STAFF = "ROLE_WAREHOUSE_STAFF";
    private static final String ROLE_DISPATCHER = "ROLE_DISPATCHER";
    private static final String ROLE_TRUCK_DRIVER = "ROLE_TRUCK_DRIVER";
    private static final List<String> MANAGER_OR_ADMIN_ROLES = List.of(
            ROLE_ADMIN, ROLE_BRANCH_MANAGER, ROLE_POST_OFFICE_MANAGER, ROLE_WAREHOUSE_STAFF, ROLE_DISPATCHER);

    private static final String STATUS_COMPLETED = "COMPLETED";
    private static final String STATUS_CANCELLED = "CANCELLED";
    private static final String STATUS_IN_TRANSIT = "IN_TRANSIT";
    private static final String STATUS_PICKED_UP = "PICKED_UP";
    private static final String STATUS_SEALED = "SEALED";
    private static final String STATUS_ASSIGNED_TO_DRIVER = "ASSIGNED_TO_DRIVER";
    private static final String STATUS_ARRIVED_AT_HUB = "ARRIVED_AT_HUB";
    private static final String STATUS_UNSEALED = "UNSEALED";
    private static final String STATUS_RECEIVED = "RECEIVED";
    private static final String STATUS_AT_SORTING_HUB = "AT_SORTING_HUB";
    private static final List<String> TERMINAL_BAG_STATUSES = List.of(
            STATUS_ARRIVED_AT_HUB, STATUS_RECEIVED, STATUS_UNSEALED);

    private static final String ERR_DISPATCH_NOT_FOUND = "Không tìm thấy lệnh điều vận ID: ";
    private static final String PREFIX_BAG = "Bao tải [";
    private static final String KEY_STATUS = "status";
    private static final String KEY_DISPATCH_CODE = "dispatchCode";
    private static final String KEY_MESSAGE = "message";
    private static final String FIELD_CREATED_AT = "createdAt";
    private static final String TOPIC_MASTER_BAGS = "/topic/master-bags";
    private static final String TOPIC_DRIVER_PREFIX = "/topic/driver/";

    private final DispatchOrderRepository dispatchOrderRepository;
    private final DispatchOrderItemRepository dispatchOrderItemRepository;
    private final MasterBagRepository masterBagRepository;
    private final BagItemRepository bagItemRepository;
    private final WarehouseRepository warehouseRepository;
    private final UserRepository userRepository;
    private final TruckRepository truckRepository;
    private final OrderRepository orderRepository;
    private final OrderTrackingLogRepository trackingLogRepository;
    private final WebSocketNotificationService webSocketNotificationService;
    private final vn.rikkei.post.service.RedisService redisService;

    @Override
    public List<DispatchOrderResponse> getDispatchOrders(
            Long originWarehouseId,
            Long destWarehouseId,
            String status,
            LocalDateTime startDate,
            LocalDateTime endDate,
            Long currentUserId,
            List<String> currentUserRoles) {
        String cleanStatus = (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status))
                ? status.trim().toUpperCase()
                : null;

        boolean isDriverOnly = isTruckDriverOnly(currentUserRoles);
        Specification<DispatchOrder> spec = buildDispatchSpec(
                originWarehouseId, destWarehouseId, cleanStatus, startDate, endDate, currentUserId, isDriverOnly);

        return dispatchOrderRepository.findAll(spec).stream().map(this::mapToResponse).toList();
    }

    private Specification<DispatchOrder> buildDispatchSpec(
            Long originWarehouseId,
            Long destWarehouseId,
            String cleanStatus,
            LocalDateTime startDate,
            LocalDateTime endDate,
            Long currentUserId,
            boolean isDriverOnly) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (isDriverOnly && currentUserId != null) {
                predicates.add(cb.equal(root.get("driver").get("id"), currentUserId));
            } else if (originWarehouseId != null) {
                predicates.add(cb.equal(root.get("originWarehouse").get("id"), originWarehouseId));
            }
            if (destWarehouseId != null) {
                predicates.add(cb.equal(root.get("destWarehouse").get("id"), destWarehouseId));
            }
            if (cleanStatus != null) {
                predicates.add(cb.equal(root.get(KEY_STATUS), cleanStatus));
            }
            if (startDate != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get(FIELD_CREATED_AT), startDate));
            }
            if (endDate != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get(FIELD_CREATED_AT), endDate));
            }
            if (query != null) {
                query.orderBy(cb.desc(root.get(FIELD_CREATED_AT)));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    private boolean isTruckDriverOnly(List<String> roles) {
        boolean isTruckDriver = roles != null && roles.stream().anyMatch(ROLE_TRUCK_DRIVER::equalsIgnoreCase);
        boolean isManagerOrAdmin = roles != null && roles.stream()
                .anyMatch(r -> MANAGER_OR_ADMIN_ROLES.contains(r.toUpperCase()));
        return isTruckDriver && !isManagerOrAdmin;
    }

    @Override
    public DispatchOrderResponse getDispatchById(Long id, Long currentUserId, List<String> currentUserRoles) {
        DispatchOrder order = dispatchOrderRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_DISPATCH_NOT_FOUND + id));

        if (isTruckDriverOnly(currentUserRoles) && currentUserId != null
                && (order.getDriver() == null || !currentUserId.equals(order.getDriver().getId()))) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Bạn không có quyền truy cập lệnh điều vận này!");
        }

        return mapToResponse(order);
    }

    @Override
    public DispatchOrderResponse getDispatchByCode(String code, Long currentUserId, List<String> currentUserRoles) {
        DispatchOrder order = dispatchOrderRepository.findByDispatchCode(code.trim().toUpperCase())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy lệnh điều vận mã: " + code));

        if (isTruckDriverOnly(currentUserRoles) && currentUserId != null
                && (order.getDriver() == null || !currentUserId.equals(order.getDriver().getId()))) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Bạn không có quyền truy cập lệnh điều vận này!");
        }

        return mapToResponse(order);
    }

    @Override
    @Transactional
    public DispatchOrderResponse createDispatchOrder(CreateDispatchOrderRequest request, Long userId,
            List<String> userRoles) {
        boolean isAuthorized = userRoles != null && userRoles.stream()
                .anyMatch(r -> List.of(ROLE_ADMIN, ROLE_BRANCH_MANAGER, ROLE_POST_OFFICE_MANAGER, ROLE_DISPATCHER)
                        .contains(r.toUpperCase()));
        if (!isAuthorized) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Chỉ có Quản lý kho Hub / Điều phối viên trở lên (Admin, Quản lý chi nhánh, Quản lý bưu cục/Hub, Điều phối viên) mới có quyền tạo lệnh điều vận!");
        }

        Warehouse origin = warehouseRepository.findById(request.getOriginWarehouseId())
                .orElseThrow(() -> new IllegalArgumentException(
                        "Không tìm thấy kho xuất phát ID: " + request.getOriginWarehouseId()));
        Warehouse dest = warehouseRepository.findById(request.getDestWarehouseId())
                .orElseThrow(() -> new IllegalArgumentException(
                        "Không tìm thấy kho đích đến ID: " + request.getDestWarehouseId()));
        if (origin.getId().equals(dest.getId())) {
            throw new IllegalArgumentException("Kho xuất phát và Kho đích đến không được trùng nhau!");
        }

        User driver = userRepository.findById(request.getDriverId())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy tài xế ID: " + request.getDriverId()));
        User creator = userRepository.findById(userId).orElse(null);
        Truck truck = request.getTruckId() != null
                ? truckRepository.findById(request.getTruckId()).orElse(null)
                : null;

        boolean isAdmin = userRoles.stream().anyMatch(ROLE_ADMIN::equalsIgnoreCase);
        validateDispatchCreatorScope(isAdmin, userRoles, creator, origin, driver, truck);

        String dispatchCode = generateUniqueDispatchCode();
        LocalDateTime departureTime = request.getDepartureTime() != null ? request.getDepartureTime()
                : LocalDateTime.now();

        DispatchOrder saved = dispatchOrderRepository.save(DispatchOrder.builder()
                .dispatchCode(dispatchCode)
                .originWarehouse(origin)
                .destWarehouse(dest)
                .driver(driver)
                .driverName(driver.getFullName())
                .driverPhone(driver.getPhoneNumber())
                .truck(truck)
                .truckPlate(truck != null ? truck.getLicensePlate() : null)
                .status(STATUS_PICKED_UP)
                .notes(request.getNotes())
                .departureTime(departureTime)
                .createdUserId(userId)
                .createdUserName(creator != null ? creator.getFullName() : "Quản lý Hub")
                .totalBags(0)
                .totalWeightKg(BigDecimal.ZERO)
                .totalItems(0)
                .build());

        int bagCount = populateInitialDispatchBags(saved, request.getBagCodes(), driver, truck);
        dispatchOrderRepository.save(saved);

        if (truck != null) {
            truck.setCurrentWarehouse(origin);
            truckRepository.save(truck);
        }

        notifyDispatchCreated(dispatchCode, origin, dest, driver, truck, bagCount);
        return mapToResponse(saved);
    }

    private void validateDispatchCreatorScope(boolean isAdmin, List<String> userRoles, User creator, Warehouse origin, User driver, Truck truck) {
        if (isAdmin || creator == null) {
            return;
        }
        boolean isBranchManager = (userRoles != null && userRoles.stream().anyMatch(ROLE_BRANCH_MANAGER::equalsIgnoreCase))
                || (creator.getRoles() != null && creator.getRoles().stream()
                        .anyMatch(r -> ROLE_BRANCH_MANAGER.equalsIgnoreCase(r.getRoleName())));
        if (creator.getAssignedPostOfficeId() == null) {
            if (isBranchManager && creator.getManagedProvinceId() != null
                    && origin.getProvinceId() != null
                    && !creator.getManagedProvinceId().equals(origin.getProvinceId())) {
                throw new org.springframework.security.access.AccessDeniedException(
                        "Bạn chỉ được phép khởi tạo lệnh điều vận xuất phát từ kho thuộc chi nhánh tỉnh quản lý!");
            }
            return;
        }
        Long managedWhId = creator.getAssignedPostOfficeId();
        if (!managedWhId.equals(origin.getId())) {
            String poLabel = creator.getPostOfficeName() != null ? creator.getPostOfficeName() : ("ID " + managedWhId);
            throw new IllegalArgumentException(
                    "Bạn chỉ được phép khởi tạo lệnh điều vận xuất phát từ kho bưu cục trực thuộc [" + poLabel + "]!");
        }
        if (driver.getAssignedPostOfficeId() != null && !managedWhId.equals(driver.getAssignedPostOfficeId())) {
            throw new IllegalArgumentException("Tài xế [" + driver.getFullName()
                    + "] không trực thuộc kho bưu cục của bạn ("
                    + (driver.getPostOfficeName() != null ? driver.getPostOfficeName() : "Kho khác") + ")!");
        }
        if (truck != null && truck.getCurrentWarehouse() != null
                && !managedWhId.equals(truck.getCurrentWarehouse().getId())) {
            throw new IllegalArgumentException(
                    "Xe tải [" + truck.getLicensePlate() + "] không trực thuộc kho bưu cục của bạn ("
                            + truck.getCurrentWarehouse().getName() + ")!");
        }
    }

    private int populateInitialDispatchBags(DispatchOrder saved, List<String> bagCodes, User driver, Truck truck) {
        int bagCount = 0;
        int totalItems = 0;
        BigDecimal totalWeight = BigDecimal.ZERO;
        List<DispatchOrderItem> items = new ArrayList<>();

        if (bagCodes != null && !bagCodes.isEmpty()) {
            for (String rawCode : new LinkedHashSet<>(bagCodes)) {
                DispatchOrderItem item = createDispatchItemForCode(saved, rawCode, driver, truck);
                if (item != null) {
                    items.add(item);
                    bagCount++;
                    totalItems += item.getTotalItems();
                    totalWeight = totalWeight.add(item.getWeightKg());
                }
            }
        }

        saved.setTotalBags(bagCount);
        saved.setTotalItems(totalItems);
        saved.setTotalWeightKg(totalWeight);
        if (saved.getItems() == null) {
            saved.setItems(new ArrayList<>(items));
        } else {
            saved.getItems().clear();
            saved.getItems().addAll(items);
        }
        return bagCount;
    }

    private DispatchOrderItem createDispatchItemForCode(DispatchOrder saved, String rawCode, User driver, Truck truck) {
        if (rawCode == null || rawCode.isBlank()) {
            return null;
        }
        String cleanCode = TrackingCodeUtil.normalize(rawCode);
        if (cleanCode.isBlank()) {
            return null;
        }
        MasterBag bag = masterBagRepository.findByBagCode(cleanCode)
                .or(() -> masterBagRepository.findBySealNumber(cleanCode))
                .orElseThrow(() -> new IllegalArgumentException(
                        "Không tìm thấy bao tải với mã bao/seal: " + cleanCode));

        DispatchOrderItem item = DispatchOrderItem.builder()
                .dispatchOrder(saved)
                .masterBag(bag)
                .bagCode(bag.getBagCode())
                .sealNumber(bag.getSealNumber())
                .totalItems(bag.getTotalItems() != null ? bag.getTotalItems() : 0)
                .weightKg(bag.getTotalWeightKg() != null ? bag.getTotalWeightKg() : BigDecimal.ZERO)
                .isReceivedAtDest(false)
                .build();
        dispatchOrderItemRepository.save(item);

        bag.setAssignedDriverId(driver.getId());
        bag.setAssignedDriverName(driver.getFullName());
        bag.setAssignedDriverPhone(driver.getPhoneNumber());
        if (truck != null) {
            bag.setAssignedTruckId(truck.getId());
            bag.setAssignedTruckPlate(truck.getLicensePlate());
        }
        bag.setStatus(STATUS_ASSIGNED_TO_DRIVER);
        masterBagRepository.save(bag);
        return item;
    }

    private void notifyDispatchCreated(String dispatchCode, Warehouse origin, Warehouse dest, User driver, Truck truck, int bagCount) {
        try {
            Map<String, Object> notifData = new HashMap<>();
            notifData.put("type", "NEW_DISPATCH_ORDER");
            notifData.put(KEY_DISPATCH_CODE, dispatchCode);
            notifData.put("originWarehouseName", origin.getName());
            notifData.put("destWarehouseName", dest.getName());
            notifData.put("destWarehouseId", dest.getId());
            notifData.put("driverName", driver.getFullName());
            notifData.put("truckPlate", truck != null ? truck.getLicensePlate() : "N/A");
            notifData.put("totalBags", bagCount);
            notifData.put(KEY_MESSAGE, String.format(
                    "Chuyến xe điều vận [%s] từ [%s] chở [%d bao tải] đang được chuẩn bị trung chuyển tới kho của bạn.",
                    dispatchCode, origin.getName(), bagCount));

            webSocketNotificationService.notifyGeneric("/topic/hub/" + dest.getId() + "/dispatch", notifData);
            webSocketNotificationService.notifyGeneric(TOPIC_DRIVER_PREFIX + driver.getId(), notifData);
            webSocketNotificationService.notifyGeneric("/topic/notifications", notifData);
            log.info("Đã gửi thông báo điều vận chuyến xe {} tới kho Hub đích {}", dispatchCode, dest.getName());
        } catch (Exception ex) {
            log.warn("Lỗi gửi thông báo WebSocket điều vận: {}", ex.getMessage());
        }
    }

    @Override
    @Transactional
    public DispatchOrderResponse updateDispatchOrder(Long id, UpdateDispatchOrderRequest request, Long userId) {
        DispatchOrder dispatch = dispatchOrderRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_DISPATCH_NOT_FOUND + id));

        if (STATUS_COMPLETED.equalsIgnoreCase(dispatch.getStatus())) {
            throw new IllegalStateException(
                    "Chuyến xe điều vận đã hoàn tất giao xong (COMPLETED), không thể chỉnh sửa!");
        }
        if (STATUS_CANCELLED.equalsIgnoreCase(dispatch.getStatus())) {
            throw new IllegalStateException("Chuyến xe điều vận đã bị hủy, không thể chỉnh sửa!");
        }

        applyBasicDispatchOrderUpdates(dispatch, request);

        if (request.getBagCodes() != null) {
            replaceDispatchBags(dispatch, request.getBagCodes());
        }

        DispatchOrder saved = dispatchOrderRepository.save(dispatch);
        return mapToResponse(saved);
    }

    private void applyBasicDispatchOrderUpdates(DispatchOrder dispatch, UpdateDispatchOrderRequest request) {
        if (request.getDriverId() != null) {
            User driver = userRepository.findById(request.getDriverId())
                    .orElseThrow(
                            () -> new IllegalArgumentException("Không tìm thấy tài xế ID: " + request.getDriverId()));
            dispatch.setDriver(driver);
            dispatch.setDriverName(driver.getFullName());
            dispatch.setDriverPhone(driver.getPhoneNumber());
        }
        if (request.getTruckId() != null) {
            Truck truck = truckRepository.findById(request.getTruckId()).orElse(null);
            dispatch.setTruck(truck);
            dispatch.setTruckPlate(truck != null ? truck.getLicensePlate() : null);
        }
        if (request.getDestWarehouseId() != null) {
            Warehouse dest = warehouseRepository.findById(request.getDestWarehouseId())
                    .orElseThrow(() -> new IllegalArgumentException(
                            "Không tìm thấy kho đích ID: " + request.getDestWarehouseId()));
            dispatch.setDestWarehouse(dest);
        }
        if (request.getNotes() != null) {
            dispatch.setNotes(request.getNotes());
        }
        if (request.getDepartureTime() != null) {
            dispatch.setDepartureTime(request.getDepartureTime());
        }
    }

    private void replaceDispatchBags(DispatchOrder dispatch, List<String> bagCodes) {
        dispatch.getItems().clear();
        int bagCount = 0;
        int totalItems = 0;
        BigDecimal totalWeight = BigDecimal.ZERO;

        for (String rawCode : new LinkedHashSet<>(bagCodes)) {
            if (rawCode == null || rawCode.isBlank()) {
                continue;
            }
            String cleanCode = TrackingCodeUtil.normalize(rawCode);
            if (cleanCode.isBlank()) {
                continue;
            }
            MasterBag bag = masterBagRepository.findByBagCode(cleanCode)
                    .or(() -> masterBagRepository.findBySealNumber(cleanCode))
                    .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bao tải: " + cleanCode));

            DispatchOrderItem item = DispatchOrderItem.builder()
                    .dispatchOrder(dispatch)
                    .masterBag(bag)
                    .bagCode(bag.getBagCode())
                    .sealNumber(bag.getSealNumber())
                    .totalItems(bag.getTotalItems() != null ? bag.getTotalItems() : 0)
                    .weightKg(bag.getTotalWeightKg() != null ? bag.getTotalWeightKg() : BigDecimal.ZERO)
                    .isReceivedAtDest(false)
                    .build();

            dispatch.getItems().add(item);
            bagCount++;
            totalItems += item.getTotalItems();
            totalWeight = totalWeight.add(item.getWeightKg());
        }

        dispatch.setTotalBags(bagCount);
        dispatch.setTotalItems(totalItems);
        dispatch.setTotalWeightKg(totalWeight);
    }

    @Override
    @Transactional
    public DispatchOrderResponse updateDispatchStatus(Long id, UpdateDispatchStatusRequest request, Long userId,
            List<String> userRoles) {
        DispatchOrder dispatch = dispatchOrderRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_DISPATCH_NOT_FOUND + id));

        if (isTruckDriverOnly(userRoles)
                && (dispatch.getDriver() == null || !dispatch.getDriver().getId().equals(userId))) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Từ chối quyền: Bạn không phải tài xế phụ trách lệnh điều vận này!");
        }

        String currentStatus = dispatch.getStatus();
        String targetStatus = request.getStatus() != null ? request.getStatus().trim().toUpperCase() : "";
        validateStatusTransition(currentStatus, targetStatus);

        dispatch.setStatus(targetStatus);
        applyTargetStatusSideEffects(dispatch, targetStatus);

        if (request.getNotes() != null) {
            dispatch.setNotes(request.getNotes());
        }

        DispatchOrder saved = dispatchOrderRepository.save(dispatch);
        log.info("Lệnh điều vận {} chuyển trạng thái: {} -> {}", dispatch.getDispatchCode(), currentStatus,
                targetStatus);

        notifyDispatchStatusUpdate(saved, targetStatus);
        return mapToResponse(saved);
    }

    private void validateStatusTransition(String currentStatus, String targetStatus) {
        if (STATUS_COMPLETED.equalsIgnoreCase(currentStatus)) {
            throw new IllegalStateException(
                    "Lệnh điều vận đã ở trạng thái [ĐÃ GIAO XONG], không thể chuyển trạng thái hay hủy chuyến!");
        }
        if (STATUS_CANCELLED.equalsIgnoreCase(currentStatus)) {
            throw new IllegalStateException(
                    "Lệnh điều vận đã ở trạng thái [ĐÃ HỦY], không thể thay đổi trạng thái nữa!");
        }
        if (STATUS_IN_TRANSIT.equalsIgnoreCase(currentStatus)) {
            if (STATUS_PICKED_UP.equalsIgnoreCase(targetStatus)) {
                throw new IllegalStateException(
                        "Chuyến xe đang đi giao (IN_TRANSIT), không thể quay lùi trạng thái về [ĐÃ NHẬN HÀNG TẠI KHO]!");
            }
            if (STATUS_CANCELLED.equalsIgnoreCase(targetStatus)) {
                throw new IllegalStateException(
                        "Chuyến xe đang trên đường đi giao (IN_TRANSIT), không thể hủy lệnh điều vận!");
            }
        }
        if (STATUS_PICKED_UP.equalsIgnoreCase(currentStatus) && STATUS_COMPLETED.equalsIgnoreCase(targetStatus)) {
            throw new IllegalStateException(
                    "Chuyến xe chưa xuất phát đi giao, không thể chuyển ngay sang [ĐÃ GIAO XONG]!");
        }
    }

    private void applyTargetStatusSideEffects(DispatchOrder dispatch, String targetStatus) {
        if (STATUS_IN_TRANSIT.equalsIgnoreCase(targetStatus)) {
            if (dispatch.getDepartureTime() == null) {
                dispatch.setDepartureTime(LocalDateTime.now());
            }
            if (dispatch.getTruck() != null) {
                dispatch.getTruck().setStatus(STATUS_IN_TRANSIT);
                truckRepository.save(dispatch.getTruck());
            }
            updateDispatchBagsTransitStatus(dispatch, STATUS_IN_TRANSIT, true);
        } else if (STATUS_COMPLETED.equalsIgnoreCase(targetStatus)) {
            completeDispatchOrder(dispatch);
        } else if (STATUS_CANCELLED.equalsIgnoreCase(targetStatus)) {
            updateDispatchBagsTransitStatus(dispatch, STATUS_SEALED, false);
        }
    }

    private void updateDispatchBagsTransitStatus(DispatchOrder dispatch, String bagStatus, boolean markDispatched) {
        for (DispatchOrderItem item : dispatch.getItems()) {
            MasterBag bag = item.getMasterBag();
            if (bag != null) {
                bag.setStatus(bagStatus);
                if (markDispatched) {
                    bag.setDispatchedAt(LocalDateTime.now());
                }
                masterBagRepository.save(bag);
            }
        }
    }

    private void completeDispatchOrder(DispatchOrder dispatch) {
        if (dispatch.getItems() == null || dispatch.getItems().isEmpty()) {
            throw new IllegalStateException("Chuyến xe chưa nạp bao tải nào, không thể hoàn thành chuyến đi!");
        }
        List<DispatchOrderItem> unreceived = dispatch.getItems().stream()
                .filter(it -> !isBagReceivedAtDestination(it))
                .toList();
        if (!unreceived.isEmpty()) {
            String unreceivedCodes = unreceived.stream()
                    .map(DispatchOrderItem::getBagCode)
                    .limit(5)
                    .collect(Collectors.joining(", "));
            throw new IllegalStateException(String.format(
                    "Không thể hoàn thành chuyến đi! Còn %d bao tải [%s%s] chưa được kho đích [%s] quét tiếp nhận nhập kho. Tài xế chỉ được phép hoàn thành khi toàn bộ bao tải đã nhập hết vào kho đích.",
                    unreceived.size(),
                    unreceivedCodes,
                    unreceived.size() > 5 ? "..." : "",
                    dispatch.getDestWarehouse().getName()));
        }
        dispatch.setCompletedTime(LocalDateTime.now());
        if (dispatch.getTruck() != null) {
            dispatch.getTruck().setStatus("AT_WAREHOUSE");
            dispatch.getTruck().setCurrentWarehouse(dispatch.getDestWarehouse());
            truckRepository.save(dispatch.getTruck());
        }
    }

    private boolean isBagReceivedAtDestination(DispatchOrderItem it) {
        return Boolean.TRUE.equals(it.getIsReceivedAtDest())
                || (it.getMasterBag() != null && TERMINAL_BAG_STATUSES.contains(it.getMasterBag().getStatus()));
    }

    private void notifyDispatchStatusUpdate(DispatchOrder saved, String targetStatus) {
        try {
            Map<String, Object> dispatchMsg = new HashMap<>();
            dispatchMsg.put("type", "DISPATCH_STATUS_UPDATED");
            dispatchMsg.put("dispatchId", saved.getId());
            dispatchMsg.put(KEY_DISPATCH_CODE, saved.getDispatchCode());
            dispatchMsg.put(KEY_STATUS, saved.getStatus());
            dispatchMsg.put(KEY_MESSAGE, String.format("Chuyến xe điều vận [%s] đã cập nhật sang trạng thái [%s]!",
                    saved.getDispatchCode(), targetStatus));

            webSocketNotificationService.notifyGeneric("/topic/dispatch-orders", dispatchMsg);
            webSocketNotificationService.notifyGeneric(TOPIC_MASTER_BAGS, dispatchMsg);
            if (saved.getDriver() != null) {
                webSocketNotificationService.notifyGeneric(TOPIC_DRIVER_PREFIX + saved.getDriver().getId(), dispatchMsg);
            }
        } catch (Exception ex) {
            log.warn("Lỗi gửi WebSocket updateDispatchStatus: {}", ex.getMessage());
        }
    }

    @Override
    @Transactional
    public DispatchOrderResponse driverLoadBag(Long dispatchId, String bagCode, Long driverId, List<String> userRoles) {
        final String cleanCode = TrackingCodeUtil.normalize(bagCode);
        if (cleanCode.isBlank()) {
            throw new IllegalArgumentException("Vui lòng nhập hoặc quét mã bao tải!");
        }

        DispatchOrder dispatch = dispatchOrderRepository.findById(dispatchId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_DISPATCH_NOT_FOUND + dispatchId));

        if (isTruckDriverOnly(userRoles)
                && (dispatch.getDriver() == null || !dispatch.getDriver().getId().equals(driverId))) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Từ chối quyền: Lệnh điều vận này được phân công cho tài xế khác!");
        }

        validateDispatchOpenForLoading(dispatch);
        MasterBag bag = findAndValidateBagForLoading(cleanCode, dispatch);

        DispatchOrderItem item = DispatchOrderItem.builder()
                .dispatchOrder(dispatch)
                .masterBag(bag)
                .bagCode(bag.getBagCode())
                .sealNumber(bag.getSealNumber())
                .totalItems(bag.getTotalItems() != null ? bag.getTotalItems() : 0)
                .weightKg(bag.getTotalWeightKg() != null ? bag.getTotalWeightKg() : BigDecimal.ZERO)
                .isReceivedAtDest(false)
                .build();
        dispatchOrderItemRepository.save(item);
        dispatch.getItems().add(item);

        User driver = dispatch.getDriver();
        if (driver != null) {
            bag.setAssignedDriverId(driver.getId());
            bag.setAssignedDriverName(driver.getFullName());
            bag.setAssignedDriverPhone(driver.getPhoneNumber());
        }
        if (dispatch.getTruck() != null) {
            bag.setAssignedTruckId(dispatch.getTruck().getId());
            bag.setAssignedTruckPlate(dispatch.getTruckPlate());
        }
        bag.setStatus(STATUS_IN_TRANSIT);
        bag.setDispatchedAt(LocalDateTime.now());
        masterBagRepository.save(bag);

        int totalBags = updateDispatchAggregatesAndStartTransit(dispatch);
        DispatchOrder saved = dispatchOrderRepository.save(dispatch);

        logLoadedBagItems(bag, dispatch, driver, driverId);
        notifyBagLoadedToDispatch(dispatch, bag, totalBags);

        log.info("Tài xế {} đã quét nạp thành công bao tải {} lên chuyến xe điều vận {}",
                dispatch.getDriverName(), bag.getBagCode(), dispatch.getDispatchCode());

        return mapToResponse(saved);
    }

    private void validateDispatchOpenForLoading(DispatchOrder dispatch) {
        if (STATUS_COMPLETED.equalsIgnoreCase(dispatch.getStatus())) {
            throw new IllegalStateException("Chuyến xe điều vận đã hoàn tất (COMPLETED), không thể nạp thêm bao tải!");
        }
        if (STATUS_CANCELLED.equalsIgnoreCase(dispatch.getStatus())) {
            throw new IllegalStateException("Chuyến xe điều vận đã bị hủy, không thể nạp bao tải!");
        }
    }

    private MasterBag findAndValidateBagForLoading(String cleanCode, DispatchOrder dispatch) {
        MasterBag bag = masterBagRepository.findByBagCode(cleanCode)
                .or(() -> masterBagRepository.findBySealNumber(cleanCode))
                .orElseThrow(
                        () -> new IllegalArgumentException("Không tìm thấy bao tải với mã bao/mã seal: " + cleanCode));

        if (bag.getOriginWarehouse() == null
                || !bag.getOriginWarehouse().getId().equals(dispatch.getOriginWarehouse().getId())) {
            String originName = bag.getOriginWarehouse() != null ? bag.getOriginWarehouse().getName()
                    : "Không xác định";
            throw new IllegalArgumentException(String.format(
                    "Bao tải [%s] đang ở kho [%s], không thuộc kho xuất phát [%s] của chuyến xe điều vận!",
                    bag.getBagCode(), originName, dispatch.getOriginWarehouse().getName()));
        }
        if (bag.getDestWarehouse() == null
                || !bag.getDestWarehouse().getId().equals(dispatch.getDestWarehouse().getId())) {
            String destName = bag.getDestWarehouse() != null ? bag.getDestWarehouse().getName() : "Không xác định";
            throw new IllegalArgumentException(String.format(
                    "Bao tải [%s] có tuyến đích đến là [%s], không khớp với kho đích [%s] của chuyến xe này!",
                    bag.getBagCode(), destName, dispatch.getDestWarehouse().getName()));
        }
        if ("OPEN".equalsIgnoreCase(bag.getStatus())) {
            throw new IllegalStateException(PREFIX_BAG + bag.getBagCode()
                    + "] chưa được kẹp chì niêm phong (OPEN)! Vui lòng kẹp chì trước khi nạp lên xe.");
        }
        if (TERMINAL_BAG_STATUSES.stream().anyMatch(s -> s.equalsIgnoreCase(bag.getStatus()))) {
            throw new IllegalStateException(
                    PREFIX_BAG + bag.getBagCode() + "] đã hoàn thành tiếp nhận tại kho đích trước đó!");
        }
        boolean alreadyInDispatch = dispatch.getItems().stream()
                .anyMatch(it -> it.getBagCode().equalsIgnoreCase(bag.getBagCode()));
        if (alreadyInDispatch) {
            throw new IllegalArgumentException(PREFIX_BAG + bag.getBagCode() + "] đã được nạp vào chuyến xe này rồi!");
        }
        return bag;
    }

    private int updateDispatchAggregatesAndStartTransit(DispatchOrder dispatch) {
        int totalBags = dispatch.getItems().size();
        int totalItems = dispatch.getItems().stream()
                .mapToInt(it -> it.getTotalItems() != null ? it.getTotalItems() : 0).sum();
        BigDecimal totalWeight = dispatch.getItems().stream()
                .map(it -> it.getWeightKg() != null ? it.getWeightKg() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        dispatch.setTotalBags(totalBags);
        dispatch.setTotalItems(totalItems);
        dispatch.setTotalWeightKg(totalWeight);
        if (STATUS_PICKED_UP.equalsIgnoreCase(dispatch.getStatus())) {
            dispatch.setStatus(STATUS_IN_TRANSIT);
        }
        if (dispatch.getDepartureTime() == null) {
            dispatch.setDepartureTime(LocalDateTime.now());
        }
        if (dispatch.getTruck() != null) {
            dispatch.getTruck().setStatus(STATUS_IN_TRANSIT);
            truckRepository.save(dispatch.getTruck());
        }
        return totalBags;
    }

    private void logLoadedBagItems(MasterBag bag, DispatchOrder dispatch, User driver, Long driverId) {
        String truckSuffix = dispatch.getTruckPlate() != null ? " - Xe: " + dispatch.getTruckPlate() : "";
        String desc = String.format(
                "Tài xế [%s] (SĐT: %s%s) đã quét nạp bao tải [%s] lên chuyến xe điều vận [%s], đang trung chuyển tới [%s]",
                dispatch.getDriverName(), dispatch.getDriverPhone(), truckSuffix,
                bag.getBagCode(), dispatch.getDispatchCode(), dispatch.getDestWarehouse().getName());
        String wsMessage = String.format("Đang trên chuyến xe điều vận [%s] tới [%s]",
                dispatch.getDispatchCode(), dispatch.getDestWarehouse().getName());

        for (BagItem bi : bagItemRepository.findByMasterBagIdOrderByScannedAtDesc(bag.getId())) {
            trackingLogRepository.save(OrderTrackingLog.builder()
                    .trackingCode(bi.getTrackingCode())
                    .status(STATUS_IN_TRANSIT)
                    .locationType("TRUCK")
                    .locationId(dispatch.getOriginWarehouse().getId())
                    .locationName(dispatch.getOriginWarehouse().getName())
                    .description(desc)
                    .actorId(driver != null ? driver.getId() : driverId)
                    .actorName(dispatch.getDriverName())
                    .build());

            try {
                webSocketNotificationService.notifyOrderTracking(bi.getTrackingCode(), STATUS_IN_TRANSIT, wsMessage);
            } catch (Exception ex) {
                log.debug("WebSocket notify skipped for order {}: {}", bi.getTrackingCode(), ex.getMessage());
            }
        }
    }

    private void notifyBagLoadedToDispatch(DispatchOrder dispatch, MasterBag bag, int totalBags) {
        try {
            Map<String, Object> notif = new HashMap<>();
            notif.put("type", "BAG_LOADED_TO_DISPATCH");
            notif.put(KEY_DISPATCH_CODE, dispatch.getDispatchCode());
            notif.put("bagCode", bag.getBagCode());
            notif.put("sealNumber", bag.getSealNumber());
            notif.put("driverName", dispatch.getDriverName());
            notif.put("truckPlate", dispatch.getTruckPlate());
            notif.put("totalBags", totalBags);
            notif.put(KEY_MESSAGE, String.format("Tài xế [%s] đã quét nạp bao tải [%s] lên chuyến xe điều vận [%s]!",
                    dispatch.getDriverName(), bag.getBagCode(), dispatch.getDispatchCode()));

            webSocketNotificationService.notifyGeneric(TOPIC_MASTER_BAGS, notif);
            webSocketNotificationService
                    .notifyGeneric("/topic/hub/" + dispatch.getDestWarehouse().getId() + "/dispatch", notif);
        } catch (Exception ex) {
            log.warn("Lỗi gửi notify WebSocket khi nạp bao: {}", ex.getMessage());
        }
    }

    @Override
    @Transactional
    public DispatchOrderResponse scanBagInbound(Long dispatchId, String bagCode, Long warehouseId, Long userId) {
        final String cleanCode = TrackingCodeUtil.normalize(bagCode);
        DispatchOrder dispatch = dispatchOrderRepository.findById(dispatchId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_DISPATCH_NOT_FOUND + dispatchId));

        User receiver = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy thông tin nhân viên thao tác!"));

        Warehouse destWh = dispatch.getDestWarehouse();

        DispatchOrderItem targetItem = dispatch.getItems().stream()
                .filter(it -> cleanCode.equalsIgnoreCase(it.getBagCode())
                        || cleanCode.equalsIgnoreCase(it.getSealNumber()))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException(PREFIX_BAG + cleanCode
                        + "] không thuộc chuyến xe điều vận [" + dispatch.getDispatchCode() + "]!"));

        if (Boolean.TRUE.equals(targetItem.getIsReceivedAtDest())) {
            throw new IllegalStateException(PREFIX_BAG + targetItem.getBagCode()
                    + "] đã được quét nhập kho đích trước đó vào lúc " + targetItem.getReceivedAt() + "!");
        }

        targetItem.setIsReceivedAtDest(true);
        targetItem.setReceivedAt(LocalDateTime.now());
        targetItem.setReceiverUserId(userId);
        targetItem.setReceiverUserName(receiver.getFullName());
        dispatchOrderItemRepository.save(targetItem);

        MasterBag bag = targetItem.getMasterBag();
        bag.setStatus(STATUS_ARRIVED_AT_HUB);
        bag.setArrivedAtHubAt(LocalDateTime.now());
        masterBagRepository.save(bag);

        markInboundBagOrdersAtHub(bag, dispatch, destWh, receiver, userId);

        log.info("Kho {} đã quét tiếp nhận bao tải {} thuộc chuyến xe {}", destWh.getName(), bag.getBagCode(),
                dispatch.getDispatchCode());

        boolean allReceived = dispatch.getItems().stream()
                .allMatch(it -> Boolean.TRUE.equals(it.getIsReceivedAtDest()));
        dispatchOrderRepository.save(dispatch);

        notifyBagScannedInbound(dispatch, bag, destWh, receiver, allReceived);
        return mapToResponse(dispatch);
    }

    private void markInboundBagOrdersAtHub(
            MasterBag bag,
            DispatchOrder dispatch,
            Warehouse destWh,
            User receiver,
            Long userId
    ) {
        List<BagItem> bagItems = bagItemRepository.findByMasterBagIdOrderByScannedAtDesc(bag.getId());
        String locType = (destWh.getType() != null) ? destWh.getType() : "HUB";
        String desc = String.format(
                "Bao tải [%s] (Seal: %s) trên chuyến xe điều vận [%s] đã cập bến và quét nhập kho [%s] an toàn.",
                bag.getBagCode(), bag.getSealNumber(), dispatch.getDispatchCode(), destWh.getName());
        String wsMsg = String.format("Kiện hàng đã đến kho [%s] qua chuyến xe điều vận %s",
                destWh.getName(), dispatch.getDispatchCode());

        for (BagItem bi : bagItems) {
            orderRepository.findByTrackingCode(bi.getTrackingCode()).ifPresent(order -> {
                order.setCurrentStatus(STATUS_AT_SORTING_HUB);
                order.setAssignedPostOfficeId(destWh.getId());
                order.setAssignedShipperId(null);
                order.setAssignedShipperName(null);
                order.setAssignedShipperPhone(null);
                orderRepository.save(order);
                if (redisService != null) {
                    redisService.evictOrderCache(order.getTrackingCode());
                }

                trackingLogRepository.save(OrderTrackingLog.builder()
                        .trackingCode(order.getTrackingCode())
                        .status(STATUS_AT_SORTING_HUB)
                        .locationType(locType)
                        .locationId(destWh.getId())
                        .locationName(destWh.getName())
                        .actorId(userId)
                        .actorName(receiver.getFullName() + " (Kho Hub đích)")
                        .description(desc)
                        .build());

                try {
                    webSocketNotificationService.notifyOrderTracking(order.getTrackingCode(), STATUS_AT_SORTING_HUB, wsMsg);
                } catch (Exception ex) {
                    log.debug("WebSocket notify skipped for order {}: {}", order.getTrackingCode(), ex.getMessage());
                }
            });
        }
    }

    private void notifyBagScannedInbound(
            DispatchOrder dispatch,
            MasterBag bag,
            Warehouse destWh,
            User receiver,
            boolean allReceived
    ) {
        try {
            Map<String, Object> dispatchMsg = new HashMap<>();
            dispatchMsg.put("type", "DISPATCH_BAG_RECEIVED");
            dispatchMsg.put("bagCode", bag.getBagCode());
            dispatchMsg.put("sealNumber", bag.getSealNumber());
            dispatchMsg.put("dispatchId", dispatch.getId());
            dispatchMsg.put(KEY_DISPATCH_CODE, dispatch.getDispatchCode());
            dispatchMsg.put(KEY_STATUS, dispatch.getStatus());
            dispatchMsg.put("isReceivedAtDest", true);
            dispatchMsg.put("allReceived", allReceived);
            dispatchMsg.put("receiverUserName", receiver.getFullName());
            dispatchMsg.put("receivedAt", LocalDateTime.now().toString());
            dispatchMsg.put(KEY_MESSAGE, String.format("Bao tải [%s] đã được quét tiếp nhận tại kho đích [%s]!",
                    bag.getBagCode(), destWh.getName()));

            webSocketNotificationService.notifyGeneric("/topic/dispatch-orders", dispatchMsg);
            webSocketNotificationService.notifyGeneric(TOPIC_MASTER_BAGS, dispatchMsg);
            if (dispatch.getDriver() != null) {
                webSocketNotificationService.notifyGeneric(TOPIC_DRIVER_PREFIX + dispatch.getDriver().getId(),
                        dispatchMsg);
            }
        } catch (Exception ex) {
            log.warn("Lỗi gửi WebSocket khi scanBagInbound: {}", ex.getMessage());
        }
    }

    @Override
    public List<MasterBagResponse> getAvailableBagsForDispatch(Long originWarehouseId, Long destWarehouseId) {
        // Lấy các bao tải đang ở trạng thái SEALED hoặc OPEN tại kho xuất phát hướng về
        // kho đích
        List<MasterBag> bags = masterBagRepository.findByOriginWarehouseIdOrderByCreatedAtDesc(originWarehouseId);

        return bags.stream()
                .filter(b -> destWarehouseId == null
                        || (b.getDestWarehouse() != null && destWarehouseId.equals(b.getDestWarehouse().getId())))
                .filter(b -> STATUS_SEALED.equalsIgnoreCase(b.getStatus()) || "OPEN".equalsIgnoreCase(b.getStatus())
                        || STATUS_ASSIGNED_TO_DRIVER.equalsIgnoreCase(b.getStatus()))
                .map(this::mapBagToResponse)
                .toList();
    }

    private MasterBagResponse mapBagToResponse(MasterBag bag) {
        String statusDesc = switch (bag.getStatus()) {
            case "OPEN" -> "Đang gom hàng";
            case STATUS_SEALED -> "Đã kẹp chì niêm phong";
            case STATUS_ASSIGNED_TO_DRIVER -> "Đã gán tài xế xe tải";
            case STATUS_IN_TRANSIT -> "Đang trên xe trung chuyển";
            case STATUS_ARRIVED_AT_HUB -> "Đã đến kho Hub trung chuyển";
            case STATUS_UNSEALED -> "Đã cắt chì mở bao";
            default -> bag.getStatus();
        };

        return MasterBagResponse.builder()
                .id(bag.getId())
                .bagCode(bag.getBagCode())
                .originWarehouseId(bag.getOriginWarehouse() != null ? bag.getOriginWarehouse().getId() : null)
                .originWarehouseName(bag.getOriginWarehouse() != null ? bag.getOriginWarehouse().getName() : "")
                .destWarehouseId(bag.getDestWarehouse() != null ? bag.getDestWarehouse().getId() : null)
                .destWarehouseName(bag.getDestWarehouse() != null ? bag.getDestWarehouse().getName() : "")
                .sealNumber(bag.getSealNumber())
                .status(bag.getStatus())
                .statusDescription(statusDesc)
                .totalItems(bag.getTotalItems())
                .totalWeightKg(bag.getTotalWeightKg())
                .createdAt(bag.getCreatedAt())
                .build();
    }

    private DispatchOrderResponse mapToResponse(DispatchOrder d) {
        List<DispatchOrderItemResponse> itemDtos = d.getItems().stream()
                .map(this::mapDispatchOrderItem)
                .toList();

        String statusDesc = switch (d.getStatus()) {
            case STATUS_PICKED_UP -> "Đã nhận hàng tại kho";
            case STATUS_IN_TRANSIT -> "Đang vận chuyển";
            case STATUS_COMPLETED -> "Đã hoàn thành chuyến";
            case STATUS_CANCELLED -> "Đã hủy chuyến";
            default -> d.getStatus();
        };

        return DispatchOrderResponse.builder()
                .id(d.getId())
                .dispatchCode(d.getDispatchCode())
                .originWarehouseId(d.getOriginWarehouse() != null ? d.getOriginWarehouse().getId() : null)
                .originWarehouseName(d.getOriginWarehouse() != null ? d.getOriginWarehouse().getName() : "")
                .originWarehouseCode(d.getOriginWarehouse() != null ? d.getOriginWarehouse().getCode() : "")
                .destWarehouseId(d.getDestWarehouse() != null ? d.getDestWarehouse().getId() : null)
                .destWarehouseName(d.getDestWarehouse() != null ? d.getDestWarehouse().getName() : "")
                .destWarehouseCode(d.getDestWarehouse() != null ? d.getDestWarehouse().getCode() : "")
                .driverId(d.getDriver() != null ? d.getDriver().getId() : null)
                .driverName(d.getDriverName())
                .driverPhone(d.getDriverPhone())
                .truckId(d.getTruck() != null ? d.getTruck().getId() : null)
                .truckPlate(d.getTruckPlate())
                .status(d.getStatus())
                .statusDescription(statusDesc)
                .totalBags(d.getTotalBags())
                .totalWeightKg(d.getTotalWeightKg())
                .totalItems(d.getTotalItems())
                .notes(d.getNotes())
                .departureTime(d.getDepartureTime())
                .completedTime(d.getCompletedTime())
                .createdUserId(d.getCreatedUserId())
                .createdUserName(d.getCreatedUserName())
                .createdAt(d.getCreatedAt())
                .updatedAt(d.getUpdatedAt())
                .items(itemDtos)
                .build();
    }

    private DispatchOrderItemResponse mapDispatchOrderItem(DispatchOrderItem it) {
        MasterBag mb = it.getMasterBag();
        boolean isReceived = syncReceivedStateIfArrived(it, mb);
        LocalDateTime receivedAt = it.getReceivedAt();
        if (receivedAt == null && mb != null) {
            receivedAt = mb.getArrivedAtHubAt();
        }
        String originName = resolveBagWarehouseName(mb != null ? mb.getOriginWarehouse() : null);
        String destName = resolveBagWarehouseName(mb != null ? mb.getDestWarehouse() : null);
        return DispatchOrderItemResponse.builder()
                .id(it.getId())
                .masterBagId(mb != null ? mb.getId() : null)
                .bagCode(it.getBagCode())
                .sealNumber(it.getSealNumber())
                .originWarehouseName(originName)
                .destWarehouseName(destName)
                .bagStatus(mb != null ? mb.getStatus() : "")
                .totalItems(it.getTotalItems())
                .weightKg(it.getWeightKg())
                .isReceivedAtDest(isReceived)
                .receivedAt(receivedAt)
                .receiverUserId(it.getReceiverUserId())
                .receiverUserName(it.getReceiverUserName())
                .scannedAt(it.getScannedAt())
                .build();
    }

    private boolean syncReceivedStateIfArrived(DispatchOrderItem it, MasterBag mb) {
        boolean isReceived = isBagReceivedAtDestination(it);
        if (isReceived && !Boolean.TRUE.equals(it.getIsReceivedAtDest())) {
            it.setIsReceivedAtDest(true);
            if (it.getReceivedAt() == null) {
                LocalDateTime arrived = mb != null ? mb.getArrivedAtHubAt() : null;
                it.setReceivedAt(arrived != null ? arrived : LocalDateTime.now());
            }
            dispatchOrderItemRepository.save(it);
        }
        return isReceived;
    }

    private String resolveBagWarehouseName(Warehouse wh) {
        return wh != null ? wh.getName() : "";
    }

    private synchronized String generateUniqueDispatchCode() {
        String datePrefix = "DO" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyMMdd"));
        String code;
        do {
            int seq = RandomCodeUtil.nextInt(1000, 10000);
            code = datePrefix + "-" + seq;
        } while (dispatchOrderRepository.existsByDispatchCode(code));
        return code;
    }
}
