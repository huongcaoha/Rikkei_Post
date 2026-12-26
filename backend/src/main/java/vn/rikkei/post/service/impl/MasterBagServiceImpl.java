package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.rikkei.post.dto.wms.*;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.service.MasterBagService;
import vn.rikkei.post.util.RandomCodeUtil;
import vn.rikkei.post.util.TrackingCodeUtil;
import vn.rikkei.post.service.WebSocketNotificationService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class MasterBagServiceImpl implements MasterBagService {

        private static final String ERR_BAG_NOT_FOUND = "Không tìm thấy bao tải ID: ";
        private static final String ERR_ORDER_NOT_FOUND = "Không tìm thấy vận đơn: ";
        private static final String STATUS_OPEN = "OPEN";
        private static final String STATUS_SEALED = "SEALED";
        private static final String STATUS_ASSIGNED_TO_DRIVER = "ASSIGNED_TO_DRIVER";
        private static final String STATUS_IN_TRANSIT = "IN_TRANSIT";
        private static final String STATUS_ARRIVED_AT_HUB = "ARRIVED_AT_HUB";
        private static final String STATUS_UNSEALED = "UNSEALED";
        private static final String STATUS_RECEIVED = "RECEIVED";
        private static final String STATUS_IN_WAREHOUSE = "IN_WAREHOUSE";
        private static final Set<String> ELIGIBLE_BAG_ORDER_STATUSES = Set.of(
                        "CREATED", "PICKED_UP", "AT_SORTING_HUB", STATUS_IN_WAREHOUSE, "DELIVERY_FAILED");
        private static final String PREFIX_BAG = "Bao tải [";
        private static final String FIELD_BAG_CODE = "bagCode";
        private static final String FIELD_SEAL_NUMBER = "sealNumber";
        private static final String FIELD_ORIGIN_WH_NAME = "originWarehouseName";
        private static final String FIELD_DEST_WH_NAME = "destWarehouseName";
        private static final String FIELD_TOTAL_ITEMS = "totalItems";
        private static final String FIELD_MESSAGE = "message";
        private static final String TOPIC_MASTER_BAGS = "/topic/master-bags";
        private static final String TOPIC_DRIVER_PREFIX = "/topic/driver/";

        private final MasterBagRepository masterBagRepository;
        private final BagItemRepository bagItemRepository;
        private final WarehouseRepository warehouseRepository;
        private final OrderRepository orderRepository;
        private final OrderTrackingLogRepository trackingLogRepository;
        private final UserRepository userRepository;
        private final ShipmentManifestRepository manifestRepository;
        private final WebSocketNotificationService webSocketNotificationService;
        private final vn.rikkei.post.repository.TruckRepository truckRepository;
        private final vn.rikkei.post.kafka.MasterBagKafkaProducer kafkaProducer;
        private final vn.rikkei.post.service.RedisService redisService;
        private final DispatchOrderItemRepository dispatchOrderItemRepository;

        @Override
        public List<MasterBagResponse> getAllBags() {
                return masterBagRepository.findAllByOrderByCreatedAtDesc().stream()
                                .map(this::mapToResponse)
                                .toList();
        }

        @Override
        public List<MasterBagResponse> getBagsByWarehouse(Long warehouseId) {
                return masterBagRepository.findByOriginWarehouseIdOrderByCreatedAtDesc(warehouseId).stream()
                                .map(this::mapToResponse)
                                .toList();
        }

        @Override
        public MasterBagResponse getBagById(Long id) {
                MasterBag bag = masterBagRepository.findById(id)
                                .orElseThrow(() -> new IllegalArgumentException(ERR_BAG_NOT_FOUND + id));
                return mapToResponse(bag);
        }

        @Override
        public MasterBagResponse getBagByCode(String bagCode) {
                MasterBag bag = masterBagRepository.findByBagCode(bagCode.trim().toUpperCase())
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Không tìm thấy bao tải mã: " + bagCode));
                return mapToResponse(bag);
        }

        @Override
        @Transactional
        public MasterBagResponse createBag(CreateMasterBagRequest request, Long userId) {
                Warehouse origin = warehouseRepository.findById(request.getOriginWarehouseId())
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Không tìm thấy kho xuất phát ID: " + request.getOriginWarehouseId()));

                Warehouse dest = warehouseRepository.findById(request.getDestWarehouseId())
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Không tìm thấy kho đích ID: " + request.getDestWarehouseId()));

                if (origin.getId().equals(dest.getId())) {
                        throw new IllegalArgumentException("Kho xuất phát và Kho đích không được trùng nhau!");
                }

                String bagCode = generateUniqueBagCode();
                String sealNumber = (request.getSealNumber() != null && !request.getSealNumber().isBlank())
                                ? request.getSealNumber().trim().toUpperCase()
                                : ("SEAL-" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMdd")) + "-"
                                                + RandomCodeUtil.nextFourDigits());

                User actor = userId != null ? userRepository.findById(userId).orElse(null) : null;
                if (actor != null) {
                        validateActorCanOperateOriginWarehouse(actor, origin);
                }

                MasterBag bag = MasterBag.builder()
                                .bagCode(bagCode)
                                .originWarehouse(origin)
                                .destWarehouse(dest)
                                .sealNumber(sealNumber)
                                .status(STATUS_OPEN)
                                .totalItems(0)
                                .totalWeightKg(BigDecimal.ZERO)
                                .notes(request.getNotes())
                                .sealedByUserId(userId)
                                .assignedDriverId(null)
                                .assignedDriverName(null)
                                .assignedDriverPhone(null)
                                .assignedTruckId(null)
                                .assignedTruckPlate(null)
                                .build();

                MasterBag saved = masterBagRepository.save(bag);

                if (request.getTrackingCodes() != null && !request.getTrackingCodes().isEmpty()) {
                        saved = populateInitialBagItems(saved, request.getTrackingCodes(), origin, dest, bagCode, sealNumber, userId, actor);
                }

                log.info("Đã tạo bao tải mới mã {} kẹp chì {} từ {} tới {}", bagCode, sealNumber, origin.getName(),
                                dest.getName());

                notifyMasterBagCreated(saved, origin, dest, bagCode, sealNumber);

                return mapToResponse(saved);
        }

        private MasterBag populateInitialBagItems(
                        MasterBag bag,
                        List<String> trackingCodes,
                        Warehouse origin,
                        Warehouse dest,
                        String bagCode,
                        String sealNumber,
                        Long userId,
                        User actor) {
                int totalItems = 0;
                BigDecimal totalWeightKg = BigDecimal.ZERO;
                List<BagItem> items = new ArrayList<>();
                Set<String> seenCodes = new HashSet<>();

                for (String rawCode : trackingCodes) {
                        if (rawCode == null || rawCode.isBlank()) {
                                continue;
                        }
                        String trackingCode = TrackingCodeUtil.normalize(rawCode);
                        if (trackingCode.isBlank()) {
                                continue;
                        }
                        if (!seenCodes.add(trackingCode)) {
                                throw new IllegalArgumentException(
                                                "Mã vận đơn [" + trackingCode + "] bị trùng lặp trong danh sách quét đóng bao!");
                        }
                        Order order = orderRepository.findByTrackingCode(trackingCode)
                                        .orElseThrow(() -> new IllegalArgumentException(ERR_ORDER_NOT_FOUND + trackingCode));

                        validateOrderCanBeAddedToBag(order, bag, actor);

                        int weight = order.getBillableWeightGram() != null ? order.getBillableWeightGram() : 500;
                        BagItem item = BagItem.builder()
                                        .masterBag(bag)
                                        .trackingCode(trackingCode)
                                        .weightGram(weight)
                                        .itemName(order.getItemName())
                                        .receiverAddress(order.getReceiverAddress())
                                        .routingCode(order.getRoutingCode())
                                        .build();

                        bagItemRepository.save(item);
                        items.add(item);

                        totalItems++;
                        BigDecimal addWeightKg = BigDecimal.valueOf(weight).divide(BigDecimal.valueOf(1000), 2,
                                        RoundingMode.HALF_UP);
                        totalWeightKg = totalWeightKg.add(addWeightKg);

                        logBagItemTracking(trackingCode, origin, dest.getName(), bagCode, sealNumber, userId);
                }

                bag.setTotalItems(totalItems);
                bag.setTotalWeightKg(totalWeightKg);
                if (totalItems > 0) {
                        bag.setStatus(STATUS_SEALED);
                        bag.setSealedAt(LocalDateTime.now());
                }
                if (bag.getItems() == null) {
                        bag.setItems(new ArrayList<>(items));
                } else {
                        bag.getItems().clear();
                        bag.getItems().addAll(items);
                }
                return masterBagRepository.save(bag);
        }

        private void logBagItemTracking(
                        String trackingCode,
                        Warehouse origin,
                        String destName,
                        String bagCode,
                        String sealNumber,
                        Long userId) {
                OrderTrackingLog trackingLog = OrderTrackingLog.builder()
                                .trackingCode(trackingCode)
                                .status(STATUS_IN_WAREHOUSE)
                                .locationType(origin.getType() != null ? origin.getType() : "HUB")
                                .locationId(origin.getId())
                                .locationName(origin.getName())
                                .description(String.format(
                                                "Đã quét gom vào Bao tải [%s] kẹp chì [%s] chuẩn bị gửi tới [%s]",
                                                bagCode, sealNumber, destName))
                                .actorId(userId)
                                .actorName("Nhân viên Bàn Đóng bao")
                                .build();
                trackingLogRepository.save(trackingLog);

                try {
                        webSocketNotificationService.notifyOrderTracking(trackingCode, STATUS_IN_WAREHOUSE,
                                        String.format("Kiện hàng đã gom vào bao tải [%s] kẹp chì [%s]", bagCode, sealNumber));
                } catch (Exception e) {
                        log.warn("Lỗi gửi notify tracking order: {}", e.getMessage());
                }
        }

        private void notifyMasterBagCreated(MasterBag saved, Warehouse origin, Warehouse dest, String bagCode, String sealNumber) {
                try {
                        String destTopic = "/topic/warehouse/" + dest.getId();
                        Map<String, Object> notificationData = new HashMap<>();
                        notificationData.put("type", "MASTER_BAG_CREATED");
                        notificationData.put(FIELD_BAG_CODE, bagCode);
                        notificationData.put(FIELD_SEAL_NUMBER, sealNumber);
                        notificationData.put("originWarehouseId", origin.getId());
                        notificationData.put(FIELD_ORIGIN_WH_NAME, origin.getName());
                        notificationData.put("destWarehouseId", dest.getId());
                        notificationData.put(FIELD_DEST_WH_NAME, dest.getName());
                        notificationData.put(FIELD_TOTAL_ITEMS, saved.getTotalItems());
                        notificationData.put("totalWeightKg", saved.getTotalWeightKg());
                        notificationData.put("status", saved.getStatus());
                        notificationData.put(FIELD_MESSAGE, String.format(
                                        "Bưu cục [%s] vừa đóng bao tải [%s] (kẹp chì %s) gồm %d kiện hàng gửi tới bưu cục của bạn!",
                                        origin.getName(), bagCode, sealNumber, saved.getTotalItems()));

                        webSocketNotificationService.notifyGeneric(destTopic, notificationData);
                        webSocketNotificationService.notifyGeneric(TOPIC_MASTER_BAGS, notificationData);
                } catch (Exception e) {
                        log.warn("Lỗi gửi thông báo WebSocket đóng bao tới kho đích: {}", e.getMessage());
                }
        }

        @Override
        @Transactional
        public MasterBagResponse addItemToBag(Long bagId, AddBagItemRequest request) {
                return addItemToBag(bagId, request, null);
        }

        @Override
        @Transactional
        public MasterBagResponse addItemToBag(Long bagId, AddBagItemRequest request, Long userId) {
                MasterBag bag = masterBagRepository.findById(bagId)
                                .orElseThrow(() -> new IllegalArgumentException(ERR_BAG_NOT_FOUND + bagId));

                if (!STATUS_OPEN.equalsIgnoreCase(bag.getStatus())) {
                        throw new IllegalStateException(
                                        PREFIX_BAG + bag.getBagCode() + "] đã được niêm phong/kẹp chì ("
                                                        + bag.getStatus() + "), không thể thêm kiện!");
                }

                String trackingCode = TrackingCodeUtil.normalize(request != null ? request.getTrackingCode() : null);
                if (trackingCode.isBlank()) {
                        throw new IllegalArgumentException("Vui lòng nhập hoặc quét mã vận đơn hợp lệ!");
                }

                if (bagItemRepository.existsByMasterBagIdAndTrackingCode(bagId, trackingCode)) {
                        throw new IllegalArgumentException(
                                        "Kiện hàng [" + trackingCode + "] đã có trong bao tải này rồi!");
                }

                Order order = orderRepository.findByTrackingCode(trackingCode)
                                .orElseThrow(() -> new IllegalArgumentException(
                                                ERR_ORDER_NOT_FOUND + trackingCode));

                User actor = userId != null ? userRepository.findById(userId).orElse(null) : null;
                validateOrderCanBeAddedToBag(order, bag, actor);

                int weight = order.getBillableWeightGram() != null ? order.getBillableWeightGram() : 500;

                BagItem item = BagItem.builder()
                                .masterBag(bag)
                                .trackingCode(trackingCode)
                                .weightGram(weight)
                                .itemName(order.getItemName())
                                .receiverAddress(order.getReceiverAddress())
                                .routingCode(order.getRoutingCode())
                                .build();

                bagItemRepository.save(item);

                // Cập nhật thống kê bao
                int newTotalItems = bag.getTotalItems() + 1;
                BigDecimal addWeightKg = BigDecimal.valueOf(weight).divide(BigDecimal.valueOf(1000), 2,
                                RoundingMode.HALF_UP);
                BigDecimal newTotalWeightKg = bag.getTotalWeightKg().add(addWeightKg);

                bag.setTotalItems(newTotalItems);
                bag.setTotalWeightKg(newTotalWeightKg);
                masterBagRepository.save(bag);

                // Ghi log hành trình đơn hàng
                Long effectiveActorId = userId != null ? userId
                                : (bag.getSealedByUserId() != null ? bag.getSealedByUserId() : 1L);
                String effectiveActorName = actor != null && actor.getFullName() != null
                                ? actor.getFullName()
                                : "Nhân viên Bàn Đóng bao";
                OrderTrackingLog trackingLog = OrderTrackingLog.builder()
                                .trackingCode(trackingCode)
                                .status(STATUS_IN_WAREHOUSE)
                                .locationType(bag.getOriginWarehouse().getType() != null
                                                ? bag.getOriginWarehouse().getType()
                                                : "HUB")
                                .locationId(bag.getOriginWarehouse().getId())
                                .locationName(bag.getOriginWarehouse().getName())
                                .description(String.format(
                                                "Đã quét gom vào Bao tải gom hàng [%s] chuẩn bị gửi tới [%s]",
                                                bag.getBagCode(), bag.getDestWarehouse().getName()))
                                .actorId(effectiveActorId)
                                .actorName(effectiveActorName)
                                .build();
                trackingLogRepository.save(trackingLog);

                webSocketNotificationService.notifyOrderTracking(trackingCode, STATUS_IN_WAREHOUSE,
                                String.format("Kiện hàng đã gom vào bao tải [%s]", bag.getBagCode()));

                return mapToResponse(bag);
        }

        private void validateOrderCanBeAddedToBag(Order order, MasterBag bag, User actor) {
                if (!STATUS_OPEN.equalsIgnoreCase(bag.getStatus())) {
                        throw new IllegalStateException(
                                        PREFIX_BAG + bag.getBagCode() + "] đã được niêm phong/kẹp chì ("
                                                        + bag.getStatus() + "), không thể thêm kiện!");
                }
                Warehouse originWarehouse = bag.getOriginWarehouse();
                if (originWarehouse == null || originWarehouse.getId() == null) {
                        throw new IllegalStateException("Bao tải chưa xác định kho/bưu cục xuất phát!");
                }

                if (actor != null) {
                        validateActorCanOperateOriginWarehouse(actor, originWarehouse);
                }

                if ("INSTANT".equalsIgnoreCase(order.getServiceType())) {
                        throw new IllegalStateException(String.format(
                                        "Đơn hàng Hỏa tốc [%s] (INSTANT) được giao trực tiếp bởi Tài xế Hỏa tốc, không được phép đóng bao qua bưu cục!",
                                        order.getTrackingCode()));
                }

                if (order.getAssignedPostOfficeId() == null) {
                        throw new IllegalStateException(String.format(
                                        "Đơn hàng [%s] chưa xác định được bưu cục/kho hiện tại (assignedPostOfficeId trống), không thể đóng vào bao!",
                                        order.getTrackingCode()));
                }

                if (!order.getAssignedPostOfficeId().equals(originWarehouse.getId())) {
                        String orderPoName = warehouseRepository.findById(order.getAssignedPostOfficeId())
                                        .map(Warehouse::getName)
                                        .orElse("Bưu cục ID #" + order.getAssignedPostOfficeId());
                        throw new IllegalArgumentException(String.format(
                                        "Đơn hàng [%s] hiện đang ở [%s], KHÔNG khớp với bưu cục đóng bao [%s]! Không thể cho vào bao.",
                                        order.getTrackingCode(), orderPoName, originWarehouse.getName()));
                }

                String statusUpper = order.getCurrentStatus() != null
                                ? order.getCurrentStatus().trim().toUpperCase()
                                : "";
                if (!ELIGIBLE_BAG_ORDER_STATUSES.contains(statusUpper)) {
                        throw new IllegalStateException(String.format(
                                        "Đơn hàng [%s] đang ở trạng thái [%s], không thể quét đóng vào bao!",
                                        order.getTrackingCode(), order.getCurrentStatus()));
                }

                Long currentBagId = bag.getId() != null ? bag.getId() : -1L;
                List<BagItem> activeInOtherBags = bagItemRepository.findActiveItemsByTrackingCodeInOtherBags(
                                order.getTrackingCode(), currentBagId);
                if (activeInOtherBags != null) {
                        for (BagItem activeItem : activeInOtherBags) {
                                MasterBag otherBag = activeItem.getMasterBag();
                                if (otherBag == null) {
                                        continue;
                                }
                                // Nếu bao trước đã quét nhập kho (ARRIVED_AT_HUB) tại chính kho xuất phát hiện tại,
                                // cho phép chia chọn đóng tiếp vào bao mới đi chặng tiếp theo mà không bắt buộc cắt chì trước.
                                boolean arrivedAtCurrentOriginHub = STATUS_ARRIVED_AT_HUB.equalsIgnoreCase(otherBag.getStatus())
                                                && otherBag.getDestWarehouse() != null
                                                && originWarehouse.getId().equals(otherBag.getDestWarehouse().getId());
                                if (!arrivedAtCurrentOriginHub) {
                                        String otherBagCode = otherBag.getBagCode() != null ? otherBag.getBagCode() : "khác";
                                        throw new IllegalStateException(String.format(
                                                        "Đơn hàng [%s] đã được đóng trong bao tải [%s] rồi!",
                                                        order.getTrackingCode(), otherBagCode));
                                }
                        }
                }
        }

        private void validateActorCanOperateOriginWarehouse(User actor, Warehouse originWarehouse) {
                boolean isAdmin = hasRole(actor, "ROLE_ADMIN");
                boolean isBranchManager = hasRole(actor, "ROLE_BRANCH_MANAGER");
                if (!isAdmin && !isBranchManager) {
                        if (actor.getAssignedPostOfficeId() == null) {
                                throw new IllegalStateException(
                                                "Tài khoản của bạn chưa được gán bưu cục/kho làm việc nên không thể quét đơn đóng bao!");
                        }
                        if (!actor.getAssignedPostOfficeId().equals(originWarehouse.getId())) {
                                throw new AccessDeniedException(
                                                "Bạn chỉ được phép quét đơn vào bao tại bưu cục được phân công!");
                        }
                        return;
                }
                if (isBranchManager && !isAdmin) {
                        if (actor.getAssignedPostOfficeId() != null
                                        && !actor.getAssignedPostOfficeId().equals(originWarehouse.getId())) {
                                throw new AccessDeniedException(
                                                "Bạn chỉ được phép quét đơn vào bao tại bưu cục được phân công!");
                        }
                        if (actor.getAssignedPostOfficeId() == null
                                        && actor.getManagedProvinceId() != null
                                        && originWarehouse.getProvinceId() != null
                                        && !actor.getManagedProvinceId().equals(originWarehouse.getProvinceId())) {
                                throw new AccessDeniedException(
                                                "Bạn chỉ được phép đóng bao tại bưu cục/kho thuộc chi nhánh tỉnh quản lý!");
                        }
                }
        }

        private boolean hasRole(User user, String roleName) {
                return user != null && user.getRoles() != null && user.getRoles().stream()
                                .anyMatch(r -> roleName.equalsIgnoreCase(r.getRoleName()));
        }

        @Override
        @Transactional
        public MasterBagResponse removeItemFromBag(Long bagId, String trackingCode) {
                MasterBag bag = masterBagRepository.findById(bagId)
                                .orElseThrow(() -> new IllegalArgumentException(ERR_BAG_NOT_FOUND + bagId));

                if (!STATUS_OPEN.equalsIgnoreCase(bag.getStatus())) {
                        throw new IllegalStateException("Bao tải đã niêm phong, không thể gỡ kiện hàng!");
                }

                String cleanCode = TrackingCodeUtil.normalize(trackingCode);
                BagItem item = bagItemRepository.findByMasterBagIdAndTrackingCode(bagId, cleanCode)
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Không tìm thấy kiện hàng " + cleanCode + " trong bao"));

                int weight = item.getWeightGram();
                bagItemRepository.delete(item);

                bag.setTotalItems(Math.max(0, bag.getTotalItems() - 1));
                BigDecimal subWeightKg = BigDecimal.valueOf(weight).divide(BigDecimal.valueOf(1000), 2,
                                RoundingMode.HALF_UP);
                bag.setTotalWeightKg(bag.getTotalWeightKg().subtract(subWeightKg).max(BigDecimal.ZERO));
                masterBagRepository.save(bag);

                return mapToResponse(bag);
        }

        @Override
        @Transactional
        public MasterBagResponse sealBag(Long bagId, SealMasterBagRequest request, Long userId) {
                MasterBag bag = masterBagRepository.findById(bagId)
                                .orElseThrow(() -> new IllegalArgumentException(ERR_BAG_NOT_FOUND + bagId));

                if (!STATUS_OPEN.equalsIgnoreCase(bag.getStatus())) {
                        throw new IllegalStateException("Bao tải này đã được niêm phong trước đó rồi!");
                }

                if (bag.getTotalItems() == 0) {
                        throw new IllegalStateException(
                                        "Không thể niêm phong bao tải rỗng! Vui lòng quét ít nhất 1 kiện hàng vào bao.");
                }

                String cleanSeal = request.getSealNumber().trim().toUpperCase();

                if (masterBagRepository.existsBySealNumber(cleanSeal)) {
                        throw new IllegalArgumentException(
                                        "Mã kẹp chì (Seal) [" + cleanSeal + "] đã được sử dụng cho một bao tải khác!");
                }

                bag.setSealNumber(cleanSeal);
                bag.setStatus(STATUS_SEALED);
                bag.setSealedAt(LocalDateTime.now());
                bag.setSealedByUserId(userId);
                masterBagRepository.save(bag);

                // Ghi log kẹp chì cho tất cả các kiện bên trong
                List<BagItem> items = bagItemRepository.findByMasterBagIdOrderByScannedAtDesc(bagId);
                for (BagItem it : items) {
                        OrderTrackingLog trackingLog = OrderTrackingLog.builder()
                                        .trackingCode(it.getTrackingCode())
                                        .status(STATUS_IN_WAREHOUSE)
                                        .locationType("HUB")
                                        .locationId(bag.getOriginWarehouse().getId())
                                        .locationName(bag.getOriginWarehouse().getName())
                                        .description(String.format(
                                                        "Bao tải [%s] đã được niêm phong kẹp chì số [%s] (Tổng %d kiện, %.2f kg). Sẵn sàng xuất kho lên xe.",
                                                        bag.getBagCode(), cleanSeal, bag.getTotalItems(),
                                                        bag.getTotalWeightKg()))
                                        .actorId(userId)
                                        .actorName("Nhân viên Niêm phong")
                                        .build();
                        trackingLogRepository.save(trackingLog);

                        webSocketNotificationService.notifyOrderTracking(it.getTrackingCode(), "IN_WAREHOUSE",
                                        String.format("Bao tải đã niêm phong kẹp chì [%s]", cleanSeal));
                }

                log.info("Đã niêm phong kẹp chì bao tải {} với mã seal {}", bag.getBagCode(), cleanSeal);
                return mapToResponse(bag);
        }

        @Override
        @Transactional
        public MasterBagResponse unsealBag(Long bagId, Long userId) {
                MasterBag bag = masterBagRepository.findById(bagId)
                                .orElseThrow(() -> new IllegalArgumentException(ERR_BAG_NOT_FOUND + bagId));

                if (!STATUS_SEALED.equalsIgnoreCase(bag.getStatus())
                                && !STATUS_ARRIVED_AT_HUB.equalsIgnoreCase(bag.getStatus())) {
                        throw new IllegalStateException(
                                        PREFIX_BAG + bag.getBagCode() + "] đang ở trạng thái [" + bag.getStatus()
                                                        + "], chỉ có thể cắt chì mở bao khi bao đã niêm phong hoặc đã đến kho Hub!");
                }

                User actor = userId != null ? userRepository.findById(userId).orElse(null) : null;
                if (actor != null) {
                        validateActorCanUnsealBag(actor, bag);
                }

                bag.setStatus(STATUS_UNSEALED);
                masterBagRepository.save(bag);

                // Đánh dấu các kiện hàng bên trong đã nhập kho tại kho đích
                List<BagItem> items = bagItemRepository.findByMasterBagIdOrderByScannedAtDesc(bagId);
                for (BagItem it : items) {
                        orderRepository.findByTrackingCode(it.getTrackingCode()).ifPresent(order -> {
                                order.setCurrentStatus("AT_SORTING_HUB");
                                order.setAssignedPostOfficeId(bag.getDestWarehouse().getId());
                                order.setAssignedShipperId(null);
                                order.setAssignedShipperName(null);
                                order.setAssignedShipperPhone(null);
                                orderRepository.save(order);
                                if (redisService != null) {
                                        redisService.evictOrderCache(order.getTrackingCode());
                                }
                        });

                        OrderTrackingLog trackingLog = OrderTrackingLog.builder()
                                        .trackingCode(it.getTrackingCode())
                                        .status(STATUS_IN_WAREHOUSE)
                                        .locationType(bag.getDestWarehouse().getType() != null
                                                        ? bag.getDestWarehouse().getType()
                                                        : "HUB")
                                        .locationId(bag.getDestWarehouse().getId())
                                        .locationName(bag.getDestWarehouse().getName())
                                        .description(String.format(
                                                        "Bao tải [%s] (Kẹp chì [%s]) đã đến và được cắt chì, nhập kho tại [%s]",
                                                        bag.getBagCode(), bag.getSealNumber(),
                                                        bag.getDestWarehouse().getName()))
                                        .actorId(userId)
                                        .actorName("Nhân viên Tiếp nhận & Mở bao")
                                        .build();
                        trackingLogRepository.save(trackingLog);

                        webSocketNotificationService.notifyOrderTracking(it.getTrackingCode(), STATUS_IN_WAREHOUSE,
                                        String.format("Đã cắt chì bao tải tại kho [%s]",
                                                        bag.getDestWarehouse().getName()));
                }

                return mapToResponse(bag);
        }

        @Override
        @Transactional
        public MasterBagResponse assignDriver(Long bagId, vn.rikkei.post.dto.wms.AssignBagDriverRequest request,
                        Long userId) {
                MasterBag bag = masterBagRepository.findById(bagId)
                                .orElseThrow(() -> new IllegalArgumentException(ERR_BAG_NOT_FOUND + bagId));

                User driver = userRepository.findById(request.getDriverId())
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Không tìm thấy thông tin tài xế ID: " + request.getDriverId()));

                vn.rikkei.post.entity.Truck truck = null;
                if (request.getTruckId() != null) {
                        truck = truckRepository.findById(request.getTruckId()).orElse(null);
                }

                bag.setAssignedDriverId(driver.getId());
                bag.setAssignedDriverName(driver.getFullName());
                bag.setAssignedDriverPhone(driver.getPhoneNumber());
                if (truck != null) {
                        bag.setAssignedTruckId(truck.getId());
                        bag.setAssignedTruckPlate(truck.getLicensePlate());
                }
                if (request.getNotes() != null && !request.getNotes().isBlank()) {
                        bag.setNotes((bag.getNotes() != null ? bag.getNotes() + ". " : "") + request.getNotes());
                }
                bag.setStatus(STATUS_ASSIGNED_TO_DRIVER);
                MasterBag saved = masterBagRepository.save(bag);

                log.info("Đã gán tài xế xe tải {} (SĐT: {}) cho bao tải {}", driver.getFullName(),
                                driver.getPhoneNumber(), bag.getBagCode());

                // Bắn thông báo realtime tới tài xế xe tải
                try {
                        Map<String, Object> notif = new HashMap<>();
                        notif.put("type", "BAG_ASSIGNED_TO_DRIVER");
                        notif.put(FIELD_BAG_CODE, bag.getBagCode());
                        notif.put(FIELD_SEAL_NUMBER, bag.getSealNumber());
                        notif.put(FIELD_ORIGIN_WH_NAME, bag.getOriginWarehouse().getName());
                        notif.put(FIELD_DEST_WH_NAME, bag.getDestWarehouse().getName());
                        notif.put(FIELD_TOTAL_ITEMS, bag.getTotalItems());
                        notif.put("totalWeightKg", bag.getTotalWeightKg());
                        notif.put("truckPlate", bag.getAssignedTruckPlate());
                        notif.put(FIELD_MESSAGE,
                                        String.format("Bạn vừa được gán nhận vận chuyển Bao tải [%s] từ [%s] tới [%s]!",
                                                        bag.getBagCode(), bag.getOriginWarehouse().getName(),
                                                        bag.getDestWarehouse().getName()));

                        webSocketNotificationService.notifyGeneric(TOPIC_DRIVER_PREFIX + driver.getId(), notif);
                        webSocketNotificationService.notifyGeneric(TOPIC_MASTER_BAGS, notif);
                } catch (Exception ex) {
                        log.warn("Lỗi gửi thông báo websocket tới tài xế: {}", ex.getMessage());
                }

                return mapToResponse(saved);
        }

        @Override
        @Transactional(readOnly = true)
        public List<MasterBagResponse> getDriverBags(Long driverId) {
                return masterBagRepository.findDriverTasksWithAvailableBags(driverId).stream()
                                .map(this::mapToResponse)
                                .toList();
        }

        @Override
        @Transactional(readOnly = true)
        public List<MasterBagResponse> getIncomingBagsForHub(Long hubWarehouseId) {
                List<String> activeStatuses = List.of(STATUS_SEALED, STATUS_ASSIGNED_TO_DRIVER, STATUS_IN_TRANSIT, STATUS_ARRIVED_AT_HUB);
                return masterBagRepository
                                .findByDestWarehouseIdAndStatusInOrderByCreatedAtDesc(hubWarehouseId, activeStatuses)
                                .stream()
                                .map(this::mapToResponse)
                                .toList();
        }

        @Override
        @Transactional
        public MasterBagResponse driverScanTransit(String bagCode, Long driverId) {
                final String cleanCode = TrackingCodeUtil.normalize(bagCode);
                MasterBag bag = masterBagRepository.findByBagCode(cleanCode)
                                .or(() -> masterBagRepository.findBySealNumber(cleanCode))
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Không tìm thấy bao tải với mã bao/mã seal: " + cleanCode));

                User driver = userRepository.findById(driverId)
                                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy thông tin tài xế!"));

                validateBagReadyForDriverTransit(bag, driver, driverId);

                // Gán tên và thông tin tài xế cho bao tải khi tài xế quét mã
                bag.setAssignedDriverId(driver.getId());
                bag.setAssignedDriverName(driver.getFullName());
                bag.setAssignedDriverPhone(driver.getPhoneNumber());

                assignTruckForDriverTransit(bag, driver.getId());

                bag.setStatus(STATUS_IN_TRANSIT);
                bag.setDispatchedAt(LocalDateTime.now());
                MasterBag saved = masterBagRepository.save(bag);

                // Lấy danh sách tracking codes trong bao tải
                List<BagItem> items = bagItemRepository.findByMasterBagIdOrderByScannedAtDesc(saved.getId());
                List<String> trackingCodes = items.stream().map(BagItem::getTrackingCode).toList();

                logDriverTransitTracking(saved, driver, trackingCodes);

                kafkaProducer.sendTransitEvent(vn.rikkei.post.dto.kafka.MasterBagTransitKafkaEvent.builder()
                                .eventType("DEPARTURE_TO_HUB")
                                .bagCode(saved.getBagCode())
                                .sealNumber(saved.getSealNumber())
                                .originWarehouseId(saved.getOriginWarehouse().getId())
                                .originWarehouseName(saved.getOriginWarehouse().getName())
                                .destWarehouseId(saved.getDestWarehouse().getId())
                                .destWarehouseName(saved.getDestWarehouse().getName())
                                .driverId(driver.getId())
                                .driverName(driver.getFullName())
                                .driverPhone(driver.getPhoneNumber())
                                .truckId(saved.getAssignedTruckId())
                                .truckPlate(saved.getAssignedTruckPlate())
                                .timestamp(LocalDateTime.now())
                                .trackingCodes(trackingCodes)
                                .build());

                notifyDriverTransitStart(saved, driver);

                log.info("Tài xế {} ({}) đã quét mã code bao tải {} lên xe khởi hành trung chuyển",
                                driver.getFullName(), driver.getId(), saved.getBagCode());

                return mapToResponse(saved);
        }

        private void validateBagReadyForDriverTransit(MasterBag bag, User driver, Long driverId) {
                if (STATUS_OPEN.equalsIgnoreCase(bag.getStatus())) {
                        throw new IllegalStateException(PREFIX_BAG + bag.getBagCode()
                                        + "] chưa được kẹp chì niêm phong! Vui lòng kẹp chì trước khi xuất kho.");
                }
                if (STATUS_IN_TRANSIT.equalsIgnoreCase(bag.getStatus())) {
                        throw new IllegalStateException(PREFIX_BAG + bag.getBagCode()
                                        + "] đã ở trạng thái Đang trung chuyển trước đó!");
                }
                if (STATUS_ARRIVED_AT_HUB.equalsIgnoreCase(bag.getStatus())
                                || STATUS_UNSEALED.equalsIgnoreCase(bag.getStatus())
                                || STATUS_RECEIVED.equalsIgnoreCase(bag.getStatus())) {
                        throw new IllegalStateException(PREFIX_BAG + bag.getBagCode()
                                        + "] đã đến kho đích hoặc đã hoàn thành, không thể quét nhận!");
                }
                boolean isAdmin = driver.getRoles().stream()
                                .anyMatch(r -> "ROLE_ADMIN".equalsIgnoreCase(r.getRoleName()));
                if (!isAdmin && bag.getAssignedDriverId() != null && !bag.getAssignedDriverId().equals(driverId)) {
                        String assignedName = bag.getAssignedDriverName() != null ? bag.getAssignedDriverName()
                                        : "tài xế khác";
                        throw new org.springframework.security.access.AccessDeniedException(
                                        "Từ chối quyền quét nhận: Bao tải này đã được tài xế [" + assignedName
                                                        + "] nhận trước đó! Vui lòng kiểm tra lại.");
                }
        }

        private void assignTruckForDriverTransit(MasterBag bag, Long driverId) {
                List<vn.rikkei.post.entity.Truck> driverTrucks = truckRepository.findByCurrentDriverId(driverId);
                if (!driverTrucks.isEmpty()) {
                        vn.rikkei.post.entity.Truck currentTruck = driverTrucks.get(0);
                        bag.setAssignedTruckId(currentTruck.getId());
                        bag.setAssignedTruckPlate(currentTruck.getLicensePlate());
                        currentTruck.setStatus(STATUS_IN_TRANSIT);
                        truckRepository.save(currentTruck);
                } else if (bag.getAssignedTruckId() != null) {
                        truckRepository.findById(bag.getAssignedTruckId()).ifPresent(tr -> {
                                tr.setStatus(STATUS_IN_TRANSIT);
                                truckRepository.save(tr);
                        });
                }
        }

        private void logDriverTransitTracking(MasterBag saved, User driver, List<String> trackingCodes) {
                String truckSuffix = saved.getAssignedTruckPlate() != null ? " - Xe: " + saved.getAssignedTruckPlate() : "";
                String desc = String.format(
                                "Tài xế [%s] (SĐT: %s%s) đã quét nhận bao tải [%s] lên xe, đang trung chuyển tới [%s]",
                                driver.getFullName(), driver.getPhoneNumber(), truckSuffix,
                                saved.getBagCode(), saved.getDestWarehouse().getName());
                for (String tc : trackingCodes) {
                        OrderTrackingLog trackingLog = OrderTrackingLog.builder()
                                        .trackingCode(tc)
                                        .status(STATUS_IN_TRANSIT)
                                        .locationType("TRUCK")
                                        .locationId(saved.getOriginWarehouse().getId())
                                        .locationName(saved.getOriginWarehouse().getName())
                                        .description(desc)
                                        .actorId(driver.getId())
                                        .actorName(driver.getFullName())
                                        .build();
                        trackingLogRepository.save(trackingLog);

                        try {
                                webSocketNotificationService.notifyOrderTracking(tc, STATUS_IN_TRANSIT,
                                                String.format("Đang trên xe trung chuyển của tài xế [%s] tới [%s]",
                                                                driver.getFullName(),
                                                                saved.getDestWarehouse().getName()));
                        } catch (Exception e) {
                                log.warn("Lỗi gửi notify tracking order: {}", e.getMessage());
                        }
                }
        }

        private void notifyDriverTransitStart(MasterBag saved, User driver) {
                try {
                        Map<String, Object> notif = new HashMap<>();
                        notif.put("type", "MASTER_BAG_IN_TRANSIT");
                        notif.put(FIELD_BAG_CODE, saved.getBagCode());
                        notif.put(FIELD_SEAL_NUMBER, saved.getSealNumber());
                        notif.put("driverName", driver.getFullName());
                        notif.put("driverPhone", driver.getPhoneNumber());
                        notif.put("truckPlate", saved.getAssignedTruckPlate());
                        notif.put(FIELD_ORIGIN_WH_NAME, saved.getOriginWarehouse().getName());
                        notif.put(FIELD_DEST_WH_NAME, saved.getDestWarehouse().getName());
                        notif.put(FIELD_TOTAL_ITEMS, saved.getTotalItems());
                        notif.put(FIELD_MESSAGE, String.format("Tài xế [%s] đã quét nhận bao tải [%s] lên xe vận chuyển!",
                                        driver.getFullName(), saved.getBagCode()));

                        webSocketNotificationService.notifyGeneric(TOPIC_MASTER_BAGS, notif);
                        webSocketNotificationService.notifyGeneric(TOPIC_DRIVER_PREFIX + driver.getId(), notif);
                } catch (Exception ex) {
                        log.warn("Lỗi gửi thông báo websocket khi tài xế quét nhận: {}", ex.getMessage());
                }
        }

        @Override
        @Transactional
        public MasterBagResponse hubScanInbound(String bagCode, Long hubWarehouseId, Long operatorId) {
                if (hubWarehouseId == null) {
                        throw new IllegalArgumentException("Vui lòng chọn kho Hub nhập bao!");
                }
                final String cleanCode = TrackingCodeUtil.normalize(bagCode);
                if (cleanCode.isBlank()) {
                        throw new IllegalArgumentException("Vui lòng nhập hoặc quét mã bao tải hợp lệ!");
                }
                MasterBag bag = masterBagRepository.findByBagCode(cleanCode)
                                .or(() -> masterBagRepository.findBySealNumber(cleanCode))
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Không tìm thấy bao tải với mã bao/mã seal: " + cleanCode));

                User operator = userRepository.findById(operatorId)
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Không tìm thấy thông tin nhân sự thao tác!"));

                Warehouse hub = warehouseRepository.findById(hubWarehouseId)
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Không tìm thấy kho Hub ID: " + hubWarehouseId));

                boolean isAdmin = hasRole(operator, "ROLE_ADMIN");
                boolean isBranchManager = hasRole(operator, "ROLE_BRANCH_MANAGER");
                if (!isAdmin && !isBranchManager) {
                        if (operator.getAssignedPostOfficeId() == null) {
                                throw new IllegalStateException(
                                                "Tài khoản của bạn chưa được gán bưu cục/kho làm việc nên không thể quét nhập kho bao tải!");
                        }
                        if (!operator.getAssignedPostOfficeId().equals(hubWarehouseId)) {
                                throw new AccessDeniedException(
                                                "Bạn chỉ được phép quét nhập kho bao tải tại bưu cục/kho được phân công!");
                        }
                }
                if (isBranchManager && !isAdmin && operator.getAssignedPostOfficeId() == null
                                && operator.getManagedProvinceId() != null
                                && hub.getProvinceId() != null
                                && !operator.getManagedProvinceId().equals(hub.getProvinceId())) {
                        throw new AccessDeniedException(
                                        "Bạn chỉ được phép quét nhập kho bao tải tại kho thuộc chi nhánh tỉnh quản lý!");
                }

                if (STATUS_ARRIVED_AT_HUB.equalsIgnoreCase(bag.getStatus())) {
                        throw new IllegalStateException(PREFIX_BAG + bag.getBagCode()
                                        + "] đã được quét tiếp nhận nhập kho đích từ trước rồi!");
                }

                if (STATUS_OPEN.equalsIgnoreCase(bag.getStatus())) {
                        throw new IllegalStateException(PREFIX_BAG + bag.getBagCode()
                                        + "] hiện đang mở, chưa được đóng bao và kẹp chì!");
                }

                if (!STATUS_IN_TRANSIT.equalsIgnoreCase(bag.getStatus())
                                && !STATUS_ASSIGNED_TO_DRIVER.equalsIgnoreCase(bag.getStatus())
                                && !STATUS_SEALED.equalsIgnoreCase(bag.getStatus())
                                && !"MANIFESTED".equalsIgnoreCase(bag.getStatus())
                                && !"DISPATCHED".equalsIgnoreCase(bag.getStatus())) {
                        throw new IllegalStateException(PREFIX_BAG + bag.getBagCode() + "] hiện đang ở trạng thái ["
                                        + bag.getStatus() + "], không thể quét tiếp nhận nhập kho!");
                }

                bag.setStatus(STATUS_ARRIVED_AT_HUB);
                bag.setArrivedAtHubAt(LocalDateTime.now());
                MasterBag saved = masterBagRepository.save(bag);

                // Cập nhật trạng thái xe tải về AT_WAREHOUSE tại Hub này
                if (saved.getAssignedTruckId() != null) {
                        truckRepository.findById(saved.getAssignedTruckId()).ifPresent(tr -> {
                                tr.setStatus("AT_WAREHOUSE");
                                tr.setCurrentWarehouse(hub);
                                truckRepository.save(tr);
                        });
                }

                List<BagItem> items = bagItemRepository.findByMasterBagIdOrderByScannedAtDesc(saved.getId());
                List<String> trackingCodes = items.stream().map(BagItem::getTrackingCode).toList();

                // Đồng bộ ngay trạng thái và bưu cục/kho hiện tại của đơn hàng về Hub tiếp nhận
                // (không phụ thuộc độ trễ của Kafka consumer), giúp có thể chia chọn/đóng bao chặng tiếp theo ngay lập tức.
                for (String tc : trackingCodes) {
                        orderRepository.findByTrackingCode(tc).ifPresent(order -> {
                                order.setCurrentStatus("AT_SORTING_HUB");
                                order.setAssignedPostOfficeId(hub.getId());
                                order.setAssignedShipperId(null);
                                order.setAssignedShipperName(null);
                                order.setAssignedShipperPhone(null);
                                orderRepository.save(order);
                                if (redisService != null) {
                                        redisService.evictOrderCache(order.getTrackingCode());
                                }
                        });
                }

                // Bắn sự kiện qua KAFKA để chuyển toàn bộ trạng thái đơn hàng trong bao tải về
                // đang ở kho trung chuyển hiện tại
                vn.rikkei.post.dto.kafka.MasterBagTransitKafkaEvent event = vn.rikkei.post.dto.kafka.MasterBagTransitKafkaEvent
                                .builder()
                                .eventType(STATUS_ARRIVED_AT_HUB)
                                .bagCode(saved.getBagCode())
                                .sealNumber(saved.getSealNumber())
                                .originWarehouseId(saved.getOriginWarehouse().getId())
                                .originWarehouseName(saved.getOriginWarehouse().getName())
                                .destWarehouseId(hub.getId())
                                .destWarehouseName(hub.getName())
                                .driverId(saved.getAssignedDriverId())
                                .driverName(saved.getAssignedDriverName())
                                .driverPhone(saved.getAssignedDriverPhone())
                                .truckId(saved.getAssignedTruckId())
                                .truckPlate(saved.getAssignedTruckPlate())
                                .operatorId(operator.getId())
                                .operatorName(operator.getFullName())
                                .timestamp(LocalDateTime.now())
                                .trackingCodes(trackingCodes)
                                .build();

                kafkaProducer.sendTransitEvent(event);

                // Cập nhật trạng thái DispatchOrderItem nếu bao tải này nằm trong chuyến xe
                // điều vận
                try {
                        dispatchOrderItemRepository.findFirstByBagCodeOrderByScannedAtDesc(saved.getBagCode())
                                        .ifPresent(item -> {
                                                item.setIsReceivedAtDest(true);
                                                item.setReceivedAt(LocalDateTime.now());
                                                item.setReceiverUserId(operator.getId());
                                                item.setReceiverUserName(operator.getFullName());
                                                dispatchOrderItemRepository.save(item);

                                                DispatchOrder dispatch = item.getDispatchOrder();
                                                if (dispatch != null) {
                                                        boolean allReceived = dispatch.getItems().stream()
                                                                        .allMatch(it -> Boolean.TRUE.equals(
                                                                                        it.getIsReceivedAtDest())
                                                                                        || it.getId().equals(
                                                                                                        item.getId()));

                                                        Map<String, Object> dispatchMsg = new HashMap<>();
                                                        dispatchMsg.put("type", "DISPATCH_BAG_RECEIVED");
                                                        dispatchMsg.put(FIELD_BAG_CODE, saved.getBagCode());
                                                        dispatchMsg.put(FIELD_SEAL_NUMBER, saved.getSealNumber());
                                                        dispatchMsg.put("dispatchId", dispatch.getId());
                                                        dispatchMsg.put("dispatchCode", dispatch.getDispatchCode());
                                                        dispatchMsg.put("status", dispatch.getStatus());
                                                        dispatchMsg.put("isReceivedAtDest", true);
                                                        dispatchMsg.put("allReceived", allReceived);
                                                        dispatchMsg.put("receiverUserName", operator.getFullName());
                                                        dispatchMsg.put("receivedAt", LocalDateTime.now().toString());
                                                        dispatchMsg.put(FIELD_MESSAGE, String.format(
                                                                        "Kho đích [%s] đã quét tiếp nhận bao tải [%s] của chuyến xe [%s]!",
                                                                        hub.getName(), saved.getBagCode(),
                                                                        dispatch.getDispatchCode()));

                                                        webSocketNotificationService.notifyGeneric(
                                                                        "/topic/dispatch-orders", dispatchMsg);
                                                        webSocketNotificationService.notifyGeneric(TOPIC_MASTER_BAGS,
                                                                        dispatchMsg);
                                                        if (dispatch.getDriver() != null) {
                                                                webSocketNotificationService.notifyGeneric(
                                                                                TOPIC_DRIVER_PREFIX + dispatch.getDriver()
                                                                                                .getId(),
                                                                                dispatchMsg);
                                                        }
                                                }
                                        });
                } catch (Exception ex) {
                        log.warn("Lỗi cập nhật DispatchOrderItem hoặc gửi WebSocket trong hubScanInbound: {}",
                                        ex.getMessage());
                }

                log.info("Kho Hub {} ({}) đã quét tiếp nhận bao tải {} từ tài xế {}",
                                hub.getName(), operator.getFullName(), saved.getBagCode(),
                                saved.getAssignedDriverName());

                return mapToResponse(saved);
        }

        private MasterBagResponse mapToResponse(MasterBag bag) {
                List<BagItem> items = bagItemRepository.findByMasterBagIdOrderByScannedAtDesc(bag.getId());
                List<BagItemResponse> itemDtos = items.stream().map(it -> BagItemResponse.builder()
                                .id(it.getId())
                                .trackingCode(it.getTrackingCode())
                                .weightGram(it.getWeightGram())
                                .itemName(it.getItemName())
                                .receiverAddress(it.getReceiverAddress())
                                .routingCode(it.getRoutingCode())
                                .scannedAt(it.getScannedAt())
                                .build()).toList();

                String sealedName = null;
                if (bag.getSealedByUserId() != null) {
                        sealedName = userRepository.findById(bag.getSealedByUserId())
                                        .map(User::getFullName)
                                        .orElse("ID: " + bag.getSealedByUserId());
                }

                String manifestCode = bag.getManifestId() != null ? ("MNF-" + bag.getManifestId()) : null;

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
                                .originWarehouseId(bag.getOriginWarehouse() != null ? bag.getOriginWarehouse().getId()
                                                : null)
                                .originWarehouseName(
                                                bag.getOriginWarehouse() != null ? bag.getOriginWarehouse().getName()
                                                                : "")
                                .destWarehouseId(bag.getDestWarehouse() != null ? bag.getDestWarehouse().getId() : null)
                                .destWarehouseName(
                                                bag.getDestWarehouse() != null ? bag.getDestWarehouse().getName() : "")
                                .sealNumber(bag.getSealNumber())
                                .status(bag.getStatus())
                                .statusDescription(statusDesc)
                                .assignedDriverId(bag.getAssignedDriverId())
                                .assignedDriverName(bag.getAssignedDriverName())
                                .assignedDriverPhone(bag.getAssignedDriverPhone())
                                .assignedTruckId(bag.getAssignedTruckId())
                                .assignedTruckPlate(bag.getAssignedTruckPlate())
                                .dispatchedAt(bag.getDispatchedAt())
                                .arrivedAtHubAt(bag.getArrivedAtHubAt())
                                .totalItems(bag.getTotalItems())
                                .totalWeightKg(bag.getTotalWeightKg())
                                .sealedByUserId(bag.getSealedByUserId())
                                .sealedByUserName(sealedName)
                                .sealedAt(bag.getSealedAt())
                                .manifestId(bag.getManifestId())
                                .manifestCode(manifestCode)
                                .notes(bag.getNotes())
                                .createdAt(bag.getCreatedAt())
                                .items(itemDtos)
                                .build();
        }

        private void validateActorCanUnsealBag(User actor, MasterBag bag) {
                boolean isAdmin = hasRole(actor, "ROLE_ADMIN");
                boolean isBranchManager = hasRole(actor, "ROLE_BRANCH_MANAGER");
                Long destWhId = bag.getDestWarehouse() != null ? bag.getDestWarehouse().getId() : null;
                Long originWhId = bag.getOriginWarehouse() != null ? bag.getOriginWarehouse().getId() : null;
                if (!isAdmin && !isBranchManager) {
                        if (actor.getAssignedPostOfficeId() == null) {
                                throw new IllegalStateException(
                                                "Tài khoản của bạn chưa được gán bưu cục/kho làm việc nên không thể cắt chì mở bao!");
                        }
                        boolean matchesDest = actor.getAssignedPostOfficeId().equals(destWhId);
                        boolean matchesOriginWhenSealed = STATUS_SEALED.equalsIgnoreCase(bag.getStatus())
                                        && actor.getAssignedPostOfficeId().equals(originWhId);
                        if (!matchesDest && !matchesOriginWhenSealed) {
                                throw new AccessDeniedException(
                                                "Bạn không có quyền cắt chì mở bao tải không thuộc kho/bưu cục được phân công!");
                        }
                        return;
                }
                if (isBranchManager && !isAdmin && actor.getManagedProvinceId() != null) {
                        Integer destProv = bag.getDestWarehouse() != null ? bag.getDestWarehouse().getProvinceId() : null;
                        Integer originProv = bag.getOriginWarehouse() != null ? bag.getOriginWarehouse().getProvinceId() : null;
                        boolean matchesDestProv = actor.getManagedProvinceId().equals(destProv);
                        boolean matchesOriginProvWhenSealed = STATUS_SEALED.equalsIgnoreCase(bag.getStatus())
                                        && actor.getManagedProvinceId().equals(originProv);
                        if (destProv != null && !matchesDestProv && !matchesOriginProvWhenSealed) {
                                throw new AccessDeniedException(
                                                "Bạn chỉ được phép cắt chì mở bao tải thuộc chi nhánh tỉnh quản lý!");
                        }
                }
        }

        private synchronized String generateUniqueBagCode() {
                String datePrefix = "BAG" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyMMdd"));
                String code;
                do {
                        int seq = RandomCodeUtil.nextInt(1000, 10000);
                        code = datePrefix + seq;
                } while (masterBagRepository.existsByBagCode(code));
                return code;
        }
}
