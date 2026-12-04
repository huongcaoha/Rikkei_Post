package vn.rikkei.post.service.impl;

import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.rikkei.post.config.RedisConfig;
import vn.rikkei.post.dto.supply.SupplyDto;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.service.RedisService;
import vn.rikkei.post.service.SupplyService;
import vn.rikkei.post.util.RandomCodeUtil;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class SupplyServiceImpl implements SupplyService {

    private static final String FIELD_CREATED_AT = "createdAt";
    private static final String STATUS_HOAN_THANH = "HOAN_THANH";
    private static final String ERR_TICKET_NOT_FOUND = "Không tìm thấy phiếu xuất/nhập ID: ";
    private static final String TYPE_EXPORT = "EXPORT";
    private static final String TYPE_IMPORT = "IMPORT";
    private static final String DATE_PATTERN_YYMMDD = "yyMMdd";
    private static final String STATUS_CHO_XAC_NHAN = "CHO_XAC_NHAN";
    private static final String ERR_QTY_GT_ZERO = "] phải lớn hơn 0!";
    private static final String ERR_LOW_STOCK_PREFIX = "] trong kho chỉ còn ";
    private static final String URL_WMS_SUPPLIES = "/wms/supplies";
    private static final String ROLE_INVENTORY_MANAGER = "ROLE_INVENTORY_MANAGER";
    private static final String STATUS_CHO_DUYET = "CHO_DUYET";
    private static final String FMT_VND = "%,d đ";
    private static final String NOTIF_SCRAP_SALE = "SCRAP_SALE";
    private static final String ROLE_ACCOUNTANT = "ROLE_ACCOUNTANT";
    private static final String ROLE_ADMIN = "ROLE_ADMIN";
    private static final String ERR_SCRAP_NOT_FOUND = "Không tìm thấy phiếu bán phế liệu ID: ";
    private static final String MSG_SCRAP_PREFIX = "Phiếu bán phế liệu [";
    private static final String STATUS_DA_DUYET = "DA_DUYET";
    private static final String NAME_DEFAULT_ACCOUNTANT = "Kế toán viên";
    private static final String STATUS_COMPLETED = "COMPLETED";
    private static final String ERR_ALREADY_EXISTS = "] đã tồn tại!";
    private static final String STATUS_DA_THU_HOI = "DA_THU_HOI";
    private static final String STATUS_CHO_THU_HOI = "CHO_THU_HOI";

    private final SupplyWarehouseRepository warehouseRepository;
    private final SupplyItemRepository itemRepository;
    private final SupplyInventoryRepository inventoryRepository;
    private final SupplyTicketRepository ticketRepository;
    private final EquipmentRecallTicketRepository recallRepository;
    private final UserRepository userRepository;
    private final WarehouseRepository postOfficeRepository;
    private final vn.rikkei.post.service.NotificationService notificationService;
    private final EquipmentRecallItemRepository recallItemRepository;
    private final ScrapSaleRepository scrapSaleRepository;
    private final ScrapSaleItemRepository scrapSaleItemRepository;
    private final vn.rikkei.post.scheduler.SupplyAlertScheduler alertScheduler;
    private final PostOfficeSupplyInventoryRepository postOfficeAssetRepository;
    private final PaymentVoucherRepository paymentVoucherRepository;
    private final vn.rikkei.post.service.WebSocketNotificationService webSocketNotificationService;
    private final RedisService redisService;

    // ================= KHO VẬT TƯ =================

    @Override
    @Transactional(readOnly = true)
    @Cacheable(value = RedisConfig.CACHE_SUPPLIES_WAREHOUSES, key = "'all'")
    public List<SupplyWarehouse> getAllWarehouses() {
        return warehouseRepository.findAllByOrderByCreatedAtDesc();
    }

    @Override
    @Transactional(readOnly = true)
    public SupplyWarehouse getWarehouseById(Long id) {
        return warehouseRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy kho vật tư ID: " + id));
    }

    @Override
    @Transactional
    public SupplyWarehouse createWarehouse(SupplyDto.CreateWarehouseRequest req, Long userId) {
        String cleanCode = req.getCode().trim().toUpperCase();
        if (warehouseRepository.existsByCode(cleanCode)) {
            throw new IllegalArgumentException("Mã kho vật tư [" + cleanCode + ERR_ALREADY_EXISTS);
        }

        SupplyWarehouse wh = SupplyWarehouse.builder()
                .code(cleanCode)
                .name(req.getName().trim())
                .address(req.getAddress().trim())
                .googleMapsUrl(req.getGoogleMapsUrl())
                .latitude(req.getLatitude())
                .longitude(req.getLongitude())
                .managerId(req.getManagerId())
                .managerName(req.getManagerName())
                .managerPhone(req.getManagerPhone())
                .status(req.getStatus() != null && !req.getStatus().isBlank() ? req.getStatus().trim().toUpperCase()
                        : "ACTIVE")
                .notes(req.getNotes())
                .build();

        SupplyWarehouse saved = warehouseRepository.save(wh);
        redisService.evictSupplyCache();
        log.info("Đã tạo mới kho vật tư: {} ({})", saved.getName(), saved.getCode());
        return saved;
    }

    @Override
    @Transactional
    public SupplyWarehouse updateWarehouse(Long id, SupplyDto.CreateWarehouseRequest req, Long userId) {
        SupplyWarehouse wh = getWarehouseById(id);

        if (req.getCode() != null && !req.getCode().isBlank()) {
            String cleanCode = req.getCode().trim().toUpperCase();
            if (!cleanCode.equalsIgnoreCase(wh.getCode()) && warehouseRepository.existsByCode(cleanCode)) {
                throw new IllegalArgumentException("Mã kho vật tư [" + cleanCode + ERR_ALREADY_EXISTS);
            }
            wh.setCode(cleanCode);
        }

        applyWarehouseOptionalFields(wh, req);

        SupplyWarehouse saved = warehouseRepository.save(wh);
        redisService.evictSupplyCache();
        return saved;
    }

    private void applyWarehouseOptionalFields(SupplyWarehouse wh, SupplyDto.CreateWarehouseRequest req) {
        if (req.getName() != null && !req.getName().isBlank()) wh.setName(req.getName().trim());
        if (req.getAddress() != null && !req.getAddress().isBlank()) wh.setAddress(req.getAddress().trim());
        if (req.getGoogleMapsUrl() != null) wh.setGoogleMapsUrl(req.getGoogleMapsUrl());
        if (req.getLatitude() != null) wh.setLatitude(req.getLatitude());
        if (req.getLongitude() != null) wh.setLongitude(req.getLongitude());
        if (req.getManagerId() != null) wh.setManagerId(req.getManagerId());
        if (req.getManagerName() != null) wh.setManagerName(req.getManagerName());
        if (req.getManagerPhone() != null) wh.setManagerPhone(req.getManagerPhone());
        if (req.getStatus() != null && !req.getStatus().isBlank()) wh.setStatus(req.getStatus().trim().toUpperCase());
        if (req.getNotes() != null) wh.setNotes(req.getNotes());
    }

    @Override
    @Transactional
    public void deleteWarehouse(Long id) {
        SupplyWarehouse wh = getWarehouseById(id);
        List<SupplyInventory> invList = inventoryRepository.findByWarehouseId(id);
        int totalStock = invList.stream().mapToInt(SupplyInventory::getQuantity).sum();
        if (totalStock > 0) {
            throw new IllegalStateException(
                    "Kho vật tư [" + wh.getName() + "] hiện còn tồn kho " + totalStock + " vật tư, không thể xóa!");
        }
        warehouseRepository.delete(wh);
        redisService.evictSupplyCache();
    }

    // ================= DANH MỤC VẬT TƯ =================

    @Override
    @Transactional(readOnly = true)
    @Cacheable(value = RedisConfig.CACHE_SUPPLIES_ITEMS, key = "#category != null ? #category : 'all'")
    public List<SupplyItem> getAllItems(String category) {
        if (category != null && !category.isBlank() && !"ALL".equalsIgnoreCase(category)) {
            return itemRepository.findByCategoryOrderByItemNameAsc(category.trim().toUpperCase());
        }
        return itemRepository.findAllByOrderByCreatedAtDesc();
    }

    @Override
    @Transactional(readOnly = true)
    public SupplyItem getItemById(Long id) {
        return itemRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy vật tư ID: " + id));
    }

    @Override
    @Transactional
    public SupplyItem createItem(SupplyDto.CreateItemRequest req, Long userId) {
        String cleanCode = req.getItemCode().trim().toUpperCase();
        if (itemRepository.existsByItemCode(cleanCode)) {
            throw new IllegalArgumentException("Mã vật tư [" + cleanCode + ERR_ALREADY_EXISTS);
        }

        SupplyItem item = SupplyItem.builder()
                .itemCode(cleanCode)
                .itemName(req.getItemName().trim())
                .category(req.getCategory().trim().toUpperCase())
                .unit(req.getUnit().trim())
                .specifications(req.getSpecifications())
                .standardPrice(req.getStandardPrice() != null ? req.getStandardPrice() : BigDecimal.ZERO)
                .minStockAlert(req.getMinStockAlert() != null ? req.getMinStockAlert() : 5)
                .isActive(!Boolean.FALSE.equals(req.getIsActive()))
                .build();

        SupplyItem saved = itemRepository.save(item);
        redisService.evictSupplyCache();
        return saved;
    }

    @Override
    @Transactional
    public SupplyItem updateItem(Long id, SupplyDto.CreateItemRequest req, Long userId) {
        SupplyItem item = getItemById(id);

        if (req.getItemCode() != null && !req.getItemCode().isBlank()) {
            String cleanCode = req.getItemCode().trim().toUpperCase();
            if (!cleanCode.equalsIgnoreCase(item.getItemCode()) && itemRepository.existsByItemCode(cleanCode)) {
                throw new IllegalArgumentException("Mã vật tư [" + cleanCode + ERR_ALREADY_EXISTS);
            }
            item.setItemCode(cleanCode);
        }

        applyItemOptionalFields(item, req);

        SupplyItem saved = itemRepository.save(item);
        redisService.evictSupplyCache();
        return saved;
    }

    private void applyItemOptionalFields(SupplyItem item, SupplyDto.CreateItemRequest req) {
        if (req.getItemName() != null && !req.getItemName().isBlank()) item.setItemName(req.getItemName().trim());
        if (req.getCategory() != null && !req.getCategory().isBlank()) item.setCategory(req.getCategory().trim().toUpperCase());
        if (req.getUnit() != null && !req.getUnit().isBlank()) item.setUnit(req.getUnit().trim());
        if (req.getSpecifications() != null) item.setSpecifications(req.getSpecifications());
        if (req.getStandardPrice() != null) item.setStandardPrice(req.getStandardPrice());
        if (req.getMinStockAlert() != null) item.setMinStockAlert(req.getMinStockAlert());
        if (req.getIsActive() != null) item.setIsActive(req.getIsActive());
    }

    // ================= TỒN KHO =================

    @Override
    @Transactional(readOnly = true)
    public List<SupplyDto.InventoryDetailDto> getInventories(Long warehouseId, String category) {
        List<SupplyInventory> list;
        if (warehouseId != null) {
            list = inventoryRepository.findByWarehouseId(warehouseId);
        } else {
            list = inventoryRepository.findAll();
        }

        if (category != null && !category.isBlank() && !"ALL".equalsIgnoreCase(category)) {
            String cleanCat = category.trim().toUpperCase();
            list = list.stream()
                    .filter(inv -> inv.getItem() != null && cleanCat.equalsIgnoreCase(inv.getItem().getCategory()))
                    .toList();
        }

        return list.stream()
                .map(inv -> toInventoryDetailDto(inv, null))
                .toList();
    }

    private SupplyDto.InventoryDetailDto toInventoryDetailDto(SupplyInventory inv, Boolean lowStockOverride) {
        SupplyItem item = inv.getItem();
        SupplyWarehouse wh = inv.getWarehouse();
        int minAlert = (item != null && item.getMinStockAlert() != null) ? item.getMinStockAlert() : 5;
        boolean isLow = lowStockOverride != null ? lowStockOverride : (inv.getQuantity() <= minAlert);

        return SupplyDto.InventoryDetailDto.builder()
                .id(inv.getId())
                .warehouseId(wh != null ? wh.getId() : null)
                .warehouseName(wh != null ? wh.getName() : null)
                .itemId(item != null ? item.getId() : null)
                .itemCode(item != null ? item.getItemCode() : null)
                .itemName(item != null ? item.getItemName() : null)
                .category(item != null ? item.getCategory() : null)
                .unit(item != null ? item.getUnit() : null)
                .quantity(inv.getQuantity())
                .damagedQuantity(inv.getDamagedQuantity())
                .minStockAlert(minAlert)
                .isLowStock(isLow)
                .updatedAt(inv.getUpdatedAt())
                .build();
    }

    @Override
    @Transactional
    public SupplyInventory updateInventoryQuantity(Long warehouseId, Long itemId, int quantity, int damagedQuantity) {
        throw new UnsupportedOperationException(
                "Chức năng cập nhật tồn kho thủ công đã bị vô hiệu hóa! Tồn kho chỉ được sửa đổi thông qua phiếu nhập và xuất kho có trạng thái thành công.");
    }

    // ================= PHIẾU XUẤT NHẬP KHO =================

    @Override
    @Transactional(readOnly = true)
    public List<SupplyDto.SupplyTicketResponse> getTickets(String ticketType, Long warehouseId) {
        return getTickets(ticketType, warehouseId, null, null);
    }

    @Override
    @Transactional(readOnly = true)
    public List<SupplyDto.SupplyTicketResponse> getTickets(String ticketType, Long warehouseId, LocalDate startDate,
            LocalDate endDate) {
        if (startDate != null && endDate != null && startDate.isAfter(endDate)) {
            throw new IllegalArgumentException("Từ ngày không được lớn hơn Đến ngày!");
        }

        Specification<SupplyTicket> spec = buildTicketSpec(ticketType, warehouseId, startDate, endDate);
        return ticketRepository.findAll(spec).stream().map(this::mapToTicketResponse).toList();
    }

    private Specification<SupplyTicket> buildTicketSpec(String ticketType, Long warehouseId, LocalDate startDate,
            LocalDate endDate) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (warehouseId != null) {
                predicates.add(cb.equal(root.get("warehouse").get("id"), warehouseId));
            }
            if (ticketType != null && !ticketType.isBlank() && !"ALL".equalsIgnoreCase(ticketType)) {
                predicates.add(cb.equal(root.get("ticketType"), ticketType.trim().toUpperCase()));
            }
            if (startDate != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get(FIELD_CREATED_AT), startDate.atStartOfDay()));
            }
            if (endDate != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get(FIELD_CREATED_AT), endDate.atTime(LocalTime.MAX)));
            }
            query.orderBy(cb.desc(root.get(FIELD_CREATED_AT)));
            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    @Override
    @Transactional(readOnly = true)
    public SupplyDto.SupplyTicketResponse getTicketById(Long id) {
        SupplyTicket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_TICKET_NOT_FOUND + id));
        return mapToTicketResponse(ticket);
    }

    @Override
    @Transactional
    public SupplyDto.SupplyTicketResponse createTicket(SupplyDto.CreateTicketRequest req, Long userId) {
        SupplyWarehouse warehouse = getWarehouseById(req.getWarehouseId());
        String type = req.getTicketType().trim().toUpperCase();
        if (!List.of(TYPE_IMPORT, TYPE_EXPORT).contains(type)) {
            throw new IllegalArgumentException("Loại phiếu không hợp lệ (chỉ chấp nhận IMPORT hoặc EXPORT)");
        }

        User creator = userId != null ? userRepository.findById(userId).orElse(null) : null;
        String prefix = TYPE_IMPORT.equalsIgnoreCase(type) ? "PN_VT_" : "PX_VT_";
        String datePart = LocalDateTime.now().format(DateTimeFormatter.ofPattern(DATE_PATTERN_YYMMDD));
        String ticketCode = prefix + datePart + "_" + RandomCodeUtil.nextInt(1000, 10000);
        String initialStatus = TYPE_EXPORT.equalsIgnoreCase(type) ? STATUS_CHO_XAC_NHAN : STATUS_COMPLETED;

        Warehouse targetPo = req.getTargetPostOfficeId() != null
                ? postOfficeRepository.findById(req.getTargetPostOfficeId()).orElse(null)
                : null;
        String resolvedPoName = targetPo != null ? targetPo.getName() : req.getTargetPostOfficeName();

        SupplyTicket ticket = SupplyTicket.builder()
                .ticketCode(ticketCode)
                .ticketType(type)
                .warehouse(warehouse)
                .targetPostOfficeId(targetPo != null ? targetPo.getId() : req.getTargetPostOfficeId())
                .targetPostOfficeName(resolvedPoName)
                .partnerOrSupplier(req.getPartnerOrSupplier())
                .reason(req.getReason())
                .status(initialStatus)
                .creatorId(userId)
                .creatorName(creator != null ? creator.getFullName() : "Quản lý kho")
                .notes(req.getNotes())
                .build();

        int totalQty = populateTicketItemsAndUpdateStock(ticket, warehouse, type, req.getItems());
        ticket.setTotalQuantity(totalQty);
        SupplyTicket saved = ticketRepository.save(ticket);
        redisService.evictSupplyCache();
        log.info("Đã tạo phiếu {} mã: {} tổng số lượng: {}", type, saved.getTicketCode(), totalQty);

        if (TYPE_EXPORT.equalsIgnoreCase(type) && req.getTargetPostOfficeId() != null) {
            notifyExportTicketToPostOffice(saved, warehouse, req.getTargetPostOfficeId(), totalQty);
        }

        return mapToTicketResponse(saved);
    }

    private int populateTicketItemsAndUpdateStock(SupplyTicket ticket, SupplyWarehouse warehouse, String type,
            List<SupplyDto.TicketItemRequest> itemReqs) {
        int totalQty = 0;
        List<SupplyTicketItem> ticketItems = new ArrayList<>();
        for (SupplyDto.TicketItemRequest itemReq : itemReqs) {
            SupplyItem item = getItemById(itemReq.getItemId());
            int qty = itemReq.getQuantity();
            if (qty <= 0) {
                throw new IllegalArgumentException("Số lượng cho vật tư [" + item.getItemName() + ERR_QTY_GT_ZERO);
            }
            applyCreateTicketInventoryChange(warehouse, item, type, qty);
            ticketItems.add(buildTicketItemEntity(ticket, item, itemReq, qty));
            totalQty += qty;
        }
        ticket.setItems(ticketItems);
        return totalQty;
    }

    private void applyCreateTicketInventoryChange(SupplyWarehouse warehouse, SupplyItem item, String type, int qty) {
        SupplyInventory inv = inventoryRepository.findByWarehouseIdAndItemId(warehouse.getId(), item.getId())
                .orElse(SupplyInventory.builder()
                        .warehouse(warehouse)
                        .item(item)
                        .quantity(0)
                        .damagedQuantity(0)
                        .build());

        if (TYPE_EXPORT.equalsIgnoreCase(type)) {
            if (inv.getQuantity() < qty) {
                throw new IllegalArgumentException("Vật tư [" + item.getItemName() + ERR_LOW_STOCK_PREFIX
                        + inv.getQuantity() + " " + item.getUnit() + ", không đủ số lượng xuất " + qty + "!");
            }
        } else {
            inv.setQuantity(inv.getQuantity() + qty);
            inv.setLastRestockedAt(LocalDateTime.now());
            inventoryRepository.save(inv);
        }
    }

    private SupplyTicketItem buildTicketItemEntity(SupplyTicket ticket, SupplyItem item,
            SupplyDto.TicketItemRequest itemReq, int qty) {
        return SupplyTicketItem.builder()
                .ticket(ticket)
                .item(item)
                .itemCode(item.getItemCode())
                .itemName(item.getItemName())
                .unit(item.getUnit())
                .quantity(qty)
                .unitPrice(itemReq.getUnitPrice() != null ? itemReq.getUnitPrice() : item.getStandardPrice())
                .notes(itemReq.getNotes())
                .build();
    }

    private void notifyExportTicketToPostOffice(SupplyTicket saved, SupplyWarehouse warehouse,
            Long targetPostOfficeId, int totalQty) {
        String title = "📦 Phiếu xuất vật tư mới: " + saved.getTicketCode();
        String content = "Kho [" + warehouse.getName() + "] vừa xuất cấp phát " + totalQty
                + " vật tư, thiết bị cho bưu cục của bạn. Vui lòng kiểm đếm và bấm xác nhận nhận đủ đồ.";
        List<User> targetStaff = userRepository.findAll().stream()
                .filter(u -> targetPostOfficeId.equals(u.getAssignedPostOfficeId()))
                .toList();
        if (!targetStaff.isEmpty()) {
            for (User u : targetStaff) {
                notificationService.createNotification(u.getId(), title, content, "SUPPLY_EXPORT", URL_WMS_SUPPLIES);
            }
        } else {
            notificationService.notifyUsersByRole("ROLE_POST_OFFICE_MANAGER", title, content, "SUPPLY_EXPORT",
                    URL_WMS_SUPPLIES);
        }
    }

    @Override
    @Transactional
    public SupplyDto.SupplyTicketResponse updateTicket(Long id, SupplyDto.UpdateTicketRequest req, Long userId) {
        SupplyTicket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_TICKET_NOT_FOUND + id));

        if (!STATUS_CHO_XAC_NHAN.equalsIgnoreCase(ticket.getStatus())) {
            throw new IllegalStateException(
                    "Chỉ được sửa thông tin phiếu xuất kho khi phiếu đang ở trạng thái Chờ xác nhận (chưa nhận đủ hàng)!");
        }

        applyUpdateTicketMetadata(ticket, req);
        replaceTicketItems(ticket, req.getItems());

        SupplyTicket saved = ticketRepository.save(ticket);
        redisService.evictSupplyCache();
        log.info("Quản lý kho đã sửa phiếu xuất kho: {}", saved.getTicketCode());
        return mapToTicketResponse(saved);
    }

    private void applyUpdateTicketMetadata(SupplyTicket ticket, SupplyDto.UpdateTicketRequest req) {
        if (req.getWarehouseId() != null) {
            ticket.setWarehouse(getWarehouseById(req.getWarehouseId()));
        }
        if (req.getTargetPostOfficeId() != null) {
            Warehouse targetPo = postOfficeRepository.findById(req.getTargetPostOfficeId()).orElse(null);
            ticket.setTargetPostOfficeId(targetPo != null ? targetPo.getId() : req.getTargetPostOfficeId());
            ticket.setTargetPostOfficeName(targetPo != null ? targetPo.getName() : req.getTargetPostOfficeName());
        }
        if (req.getPartnerOrSupplier() != null) ticket.setPartnerOrSupplier(req.getPartnerOrSupplier());
        if (req.getReason() != null) ticket.setReason(req.getReason());
        if (req.getNotes() != null) ticket.setNotes(req.getNotes());
    }

    private void replaceTicketItems(SupplyTicket ticket, List<SupplyDto.TicketItemRequest> itemReqs) {
        if (itemReqs == null || itemReqs.isEmpty()) {
            return;
        }
        ticket.getItems().clear();
        int totalQty = 0;
        for (SupplyDto.TicketItemRequest itemReq : itemReqs) {
            SupplyItem item = getItemById(itemReq.getItemId());
            int qty = itemReq.getQuantity();
            if (qty <= 0) {
                throw new IllegalArgumentException("Số lượng cho vật tư [" + item.getItemName() + ERR_QTY_GT_ZERO);
            }
            applyCreateTicketInventoryChange(ticket.getWarehouse(), item, TYPE_EXPORT, qty);
            ticket.getItems().add(buildTicketItemEntity(ticket, item, itemReq, qty));
            totalQty += qty;
        }
        ticket.setTotalQuantity(totalQty);
    }

    @Override
    @Transactional
    public SupplyDto.SupplyTicketResponse cancelTicket(Long id, Long userId, String reason) {
        SupplyTicket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_TICKET_NOT_FOUND + id));

        if (!STATUS_CHO_XAC_NHAN.equalsIgnoreCase(ticket.getStatus())) {
            throw new IllegalStateException(
                    "Chỉ được hủy phiếu xuất kho khi phiếu đang ở trạng thái Chờ xác nhận (chưa nhận đủ hàng)!");
        }

        ticket.setStatus("CANCELLED");
        String cancelNote = "[ĐÃ HỦY PHIẾU" + (reason != null && !reason.isBlank() ? ": " + reason : "") + "]";
        ticket.setNotes(ticket.getNotes() != null ? ticket.getNotes() + "\n" + cancelNote : cancelNote);

        SupplyTicket saved = ticketRepository.save(ticket);
        redisService.evictSupplyCache();
        log.info("Quản lý kho đã hủy phiếu xuất kho: {}", saved.getTicketCode());
        return mapToTicketResponse(saved);
    }

    @Override
    @Transactional
    public SupplyDto.SupplyTicketResponse confirmReceivedTicket(Long id, SupplyDto.ConfirmReceivedTicketRequest req,
            Long userId) {
        SupplyTicket ticket = ticketRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_TICKET_NOT_FOUND + id));

        if (STATUS_COMPLETED.equalsIgnoreCase(ticket.getStatus())) {
            throw new IllegalStateException(
                    "Phiếu [" + ticket.getTicketCode() + "] đã ở trạng thái Hoàn thành, không thể thao tác lại!");
        }
        if ("CANCELLED".equalsIgnoreCase(ticket.getStatus())) {
            throw new IllegalStateException("Phiếu [" + ticket.getTicketCode() + "] đã bị hủy trước đó!");
        }

        if (TYPE_EXPORT.equalsIgnoreCase(ticket.getTicketType())) {
            processExportTicketConfirmation(ticket);
        }

        User receiver = userId != null ? userRepository.findById(userId).orElse(null) : null;
        String receiverName = receiver != null ? receiver.getFullName() : "Quản lý bưu cục";

        ticket.setStatus(STATUS_COMPLETED);
        ticket.setReceivedByUserId(userId);
        ticket.setReceivedByName(receiverName);
        ticket.setReceivedAt(LocalDateTime.now());
        if (req != null && req.getNotes() != null && !req.getNotes().isBlank()) {
            ticket.setReceivedNotes(req.getNotes().trim());
        }

        SupplyTicket saved = ticketRepository.save(ticket);
        redisService.evictSupplyCache();
        log.info("Phiếu {} đã được xác nhận nhận đủ đồ bởi {}, tồn kho đã được trừ tương ứng", saved.getTicketCode(),
                receiverName);

        notifyTicketConfirmed(saved);
        return mapToTicketResponse(saved);
    }

    private void processExportTicketConfirmation(SupplyTicket ticket) {
        Warehouse po = ticket.getTargetPostOfficeId() != null
                ? postOfficeRepository.findById(ticket.getTargetPostOfficeId()).orElse(null)
                : null;
        String poName = po != null ? po.getName() : ticket.getTargetPostOfficeName();
        if (po != null) {
            ticket.setTargetPostOfficeName(po.getName());
        }
        String poCode = po != null ? po.getCode() : null;
        String poType = po != null ? po.getType() : null;

        for (SupplyTicketItem ti : ticket.getItems()) {
            deductWarehouseStockForTicketItem(ticket.getWarehouse().getId(), ti);
            if (ticket.getTargetPostOfficeId() != null) {
                creditPostOfficeAsset(ticket.getTargetPostOfficeId(), poCode, poName, poType, ti);
            }
        }
    }

    private void deductWarehouseStockForTicketItem(Long warehouseId, SupplyTicketItem ti) {
        SupplyInventory inv = inventoryRepository
                .findByWarehouseIdAndItemId(warehouseId, ti.getItem().getId())
                .orElseThrow(() -> new IllegalStateException("Không tìm thấy tồn kho vật tư: " + ti.getItemName()));
        if (inv.getQuantity() < ti.getQuantity()) {
            throw new IllegalStateException(
                    "Không thể xác nhận nhận hàng: Vật tư [" + ti.getItemName() + "] tại kho chỉ còn "
                            + inv.getQuantity() + " " + ti.getUnit() + ", không đủ " + ti.getQuantity() + "!");
        }
        inv.setQuantity(inv.getQuantity() - ti.getQuantity());
        inventoryRepository.save(inv);
    }

    private void creditPostOfficeAsset(Long targetPoId, String poCode, String poName, String poType,
            SupplyTicketItem ti) {
        PostOfficeSupplyInventory poAsset = postOfficeAssetRepository
                .findByPostOfficeIdAndSupplyItemId(targetPoId, ti.getItem().getId())
                .orElse(PostOfficeSupplyInventory.builder()
                        .postOfficeId(targetPoId)
                        .postOfficeCode(poCode)
                        .postOfficeName(poName != null ? poName : "Kho / Bưu cục " + targetPoId)
                        .postOfficeType(poType)
                        .supplyItem(ti.getItem())
                        .itemCode(ti.getItemCode())
                        .itemName(ti.getItemName())
                        .category(ti.getItem() != null ? ti.getItem().getCategory() : null)
                        .unit(ti.getUnit())
                        .quantity(0)
                        .build());

        poAsset.setQuantity((poAsset.getQuantity() != null ? poAsset.getQuantity() : 0) + ti.getQuantity());
        poAsset.setLastReceivedAt(LocalDateTime.now());
        if (poName != null) poAsset.setPostOfficeName(poName);
        if (poCode != null) poAsset.setPostOfficeCode(poCode);
        if (poType != null) poAsset.setPostOfficeType(poType);
        postOfficeAssetRepository.save(poAsset);
        log.info("Đã cộng thêm {} {} vào danh mục tài sản quản lý của kho/bưu cục [{}]",
                ti.getQuantity(), ti.getItemName(), poName);
    }

    private void notifyTicketConfirmed(SupplyTicket saved) {
        String title = "✅ Đã nhận đủ vật tư: " + saved.getTicketCode();
        String content = "Bưu cục ["
                + (saved.getTargetPostOfficeName() != null ? saved.getTargetPostOfficeName() : "Đích")
                + "] đã kiểm đếm và bấm xác nhận nhận đủ toàn bộ " + saved.getTotalQuantity()
                + " vật tư, thiết bị. Tồn kho đã được trừ thành công.";
        if (saved.getCreatorId() != null) {
            notificationService.createNotification(saved.getCreatorId(), title, content, "SUPPLY_CONFIRMED",
                    URL_WMS_SUPPLIES);
        }
        notificationService.notifyUsersByRole(ROLE_INVENTORY_MANAGER, title, content, "SUPPLY_CONFIRMED",
                URL_WMS_SUPPLIES);
    }

    private SupplyDto.SupplyTicketResponse mapToTicketResponse(SupplyTicket ticket) {
        if (ticket == null) {
            return null;
        }
        SupplyWarehouse wh = ticket.getWarehouse();
        List<SupplyDto.SupplyTicketItemResponse> itemResponses = ticket.getItems() == null
                ? List.of()
                : ticket.getItems().stream().map(this::mapTicketItemResponse).toList();

        return SupplyDto.SupplyTicketResponse.builder()
                .id(ticket.getId())
                .ticketCode(ticket.getTicketCode())
                .ticketType(ticket.getTicketType())
                .warehouseId(wh != null ? wh.getId() : null)
                .warehouseCode(wh != null ? wh.getCode() : null)
                .warehouseName(wh != null ? wh.getName() : null)
                .targetPostOfficeId(ticket.getTargetPostOfficeId())
                .targetPostOfficeName(ticket.getTargetPostOfficeName())
                .partnerOrSupplier(ticket.getPartnerOrSupplier())
                .reason(ticket.getReason())
                .status(ticket.getStatus())
                .creatorId(ticket.getCreatorId())
                .creatorName(ticket.getCreatorName())
                .receivedByUserId(ticket.getReceivedByUserId())
                .receivedByName(ticket.getReceivedByName())
                .receivedAt(ticket.getReceivedAt())
                .receivedNotes(ticket.getReceivedNotes())
                .totalQuantity(ticket.getTotalQuantity())
                .notes(ticket.getNotes())
                .items(itemResponses)
                .createdAt(ticket.getCreatedAt())
                .updatedAt(ticket.getUpdatedAt())
                .build();
    }

    private String resolveStr(String primary, String fallback) {
        return primary != null ? primary : fallback;
    }

    private SupplyDto.SupplyTicketItemResponse mapTicketItemResponse(SupplyTicketItem ti) {
        SupplyItem item = ti.getItem();
        return SupplyDto.SupplyTicketItemResponse.builder()
                .id(ti.getId())
                .itemId(item != null ? item.getId() : null)
                .itemCode(resolveStr(ti.getItemCode(), item != null ? item.getItemCode() : null))
                .itemName(resolveStr(ti.getItemName(), item != null ? item.getItemName() : null))
                .unit(resolveStr(ti.getUnit(), item != null ? item.getUnit() : null))
                .quantity(ti.getQuantity())
                .unitPrice(ti.getUnitPrice())
                .notes(ti.getNotes())
                .build();
    }

    // ================= PHIẾU THU HỒI ĐỒ HỎNG =================

    @Override
    @Transactional(readOnly = true)
    public List<SupplyDto.RecallTicketResponse> getRecallTickets(String status, Long postOfficeId) {
        List<EquipmentRecallTicket> list;
        if (postOfficeId != null) {
            list = recallRepository.findByPostOfficeIdOrderByCreatedAtDesc(postOfficeId);
        } else if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)) {
            list = recallRepository.findByStatusOrderByCreatedAtDesc(status.trim().toUpperCase());
        } else {
            list = recallRepository.findAllByOrderByCreatedAtDesc();
        }
        return list.stream().map(this::mapToRecallResponse).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public SupplyDto.RecallTicketResponse getRecallTicketById(Long id) {
        EquipmentRecallTicket ticket = recallRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy phiếu thu hồi ID: " + id));
        return mapToRecallResponse(ticket);
    }

    @Override
    @Transactional
    public SupplyDto.RecallTicketResponse createRecallTicket(SupplyDto.CreateRecallRequest req, Long userId) {
        User requester = userId != null ? userRepository.findById(userId).orElse(null) : null;

        String poName = resolveRecallPostOfficeName(req, requester);
        String datePart = LocalDateTime.now().format(DateTimeFormatter.ofPattern(DATE_PATTERN_YYMMDD));
        String ticketCode = "TH_" + datePart + "_" + RandomCodeUtil.nextInt(1000, 10000);
        String damageDesc = req.getDamageDescription() != null ? req.getDamageDescription().trim() : "Báo hỏng vật tư";

        SupplyWarehouse targetWh = resolveRecallTargetWarehouse(req.getTargetWarehouseId());
        String requesterPhone = req.getRequesterPhone();
        if (requesterPhone == null && requester != null) {
            requesterPhone = requester.getPhoneNumber();
        }
        EquipmentRecallTicket ticket = EquipmentRecallTicket.builder()
                .ticketCode(ticketCode)
                .postOfficeId(req.getPostOfficeId())
                .postOfficeName(poName)
                .targetWarehouseId(targetWh != null ? targetWh.getId() : null)
                .targetWarehouseName(targetWh != null ? targetWh.getName() : null)
                .status(STATUS_CHO_THU_HOI)
                .requesterId(userId)
                .requesterName(requester != null ? requester.getFullName() : "Quản lý bưu cục")
                .requesterPhone(requesterPhone)
                .build();

        populateRecallItems(ticket, req, poName, damageDesc);

        EquipmentRecallTicket saved = recallRepository.save(ticket);
        redisService.evictSupplyCache();
        log.info("Bưu cục {} đã tạo phiếu thu hồi đồ hỏng mã: {} - {} (Trạng thái: {})",
                poName, saved.getTicketCode(), saved.getEquipmentName(), STATUS_CHO_THU_HOI);
        return mapToRecallResponse(saved);
    }

    private String resolveRecallPostOfficeName(SupplyDto.CreateRecallRequest req, User requester) {
        Warehouse po = req.getPostOfficeId() != null
                ? postOfficeRepository.findById(req.getPostOfficeId()).orElse(null)
                : null;
        if (po != null) return po.getName();
        if (req.getPostOfficeName() != null && !req.getPostOfficeName().isBlank()) return req.getPostOfficeName();
        if (requester != null && requester.getPostOfficeName() != null) return requester.getPostOfficeName();
        return "Bưu cục ID " + req.getPostOfficeId();
    }

    private SupplyWarehouse resolveRecallTargetWarehouse(Long requestedWarehouseId) {
        if (requestedWarehouseId != null) {
            return warehouseRepository.findById(requestedWarehouseId).orElse(null);
        }
        List<SupplyWarehouse> whList = warehouseRepository.findAll();
        return whList.isEmpty() ? null : whList.get(0);
    }

    private void populateRecallItems(EquipmentRecallTicket ticket, SupplyDto.CreateRecallRequest req,
            String poName, String defaultDamageDesc) {
        String eqName = req.getEquipmentName();
        int totalQty = (req.getQuantity() != null && req.getQuantity() > 0) ? req.getQuantity() : 1;
        String damageDesc = defaultDamageDesc;
        List<EquipmentRecallItem> recallItems = new ArrayList<>();

        if (req.getItems() != null && !req.getItems().isEmpty()) {
            validateRecallItemsQuota(req.getPostOfficeId(), poName, req.getItems());
            RecallBuildResult built = buildMultipleRecallItems(ticket, req.getItems(), defaultDamageDesc);
            recallItems.addAll(built.items);
            totalQty = built.totalQty;
            eqName = built.eqName;
            damageDesc = built.damageDesc;
            ticket.setSupplyItemId(req.getItems().get(0).getSupplyItemId());
        } else if (req.getSupplyItemId() != null) {
            validatePostOfficeAssetForRecall(req.getPostOfficeId(), poName, req.getSupplyItemId(), totalQty);
            SupplyItem sItem = getItemById(req.getSupplyItemId());
            recallItems.add(EquipmentRecallItem.builder()
                    .recallTicket(ticket)
                    .supplyItem(sItem)
                    .itemCode(sItem.getItemCode())
                    .itemName(sItem.getItemName())
                    .unit(sItem.getUnit())
                    .quantity(totalQty)
                    .serialNumber(req.getSerialNumber())
                    .damageDescription(defaultDamageDesc)
                    .build());
            ticket.setSupplyItemId(req.getSupplyItemId());
        }

        ticket.setEquipmentName(eqName != null && !eqName.isBlank() ? eqName : "Vật tư hỏng cần thu hồi");
        ticket.setQuantity(totalQty);
        ticket.setSerialNumber(req.getSerialNumber());
        ticket.setDamageDescription(damageDesc);
        ticket.setItems(recallItems);
    }

    private record RecallBuildResult(List<EquipmentRecallItem> items, int totalQty, String eqName, String damageDesc) {}

    private RecallBuildResult buildMultipleRecallItems(EquipmentRecallTicket ticket,
            List<SupplyDto.RecallItemRequest> itemReqs, String defaultDamageDesc) {
        int totalQty = 0;
        List<EquipmentRecallItem> recallItems = new ArrayList<>();
        StringBuilder nameSummary = new StringBuilder();
        StringBuilder descSummary = new StringBuilder();

        for (SupplyDto.RecallItemRequest itemReq : itemReqs) {
            SupplyItem sItem = getItemById(itemReq.getSupplyItemId());
            int itemQty = (itemReq.getQuantity() != null && itemReq.getQuantity() > 0) ? itemReq.getQuantity() : 1;
            String itemDesc = (itemReq.getDamageDescription() != null && !itemReq.getDamageDescription().isBlank())
                    ? itemReq.getDamageDescription().trim()
                    : defaultDamageDesc;

            recallItems.add(EquipmentRecallItem.builder()
                    .recallTicket(ticket)
                    .supplyItem(sItem)
                    .itemCode(sItem.getItemCode())
                    .itemName(sItem.getItemName())
                    .unit(sItem.getUnit())
                    .quantity(itemQty)
                    .serialNumber(itemReq.getSerialNumber())
                    .damageDescription(itemDesc)
                    .build());
            totalQty += itemQty;
            if (!nameSummary.isEmpty()) nameSummary.append(", ");
            nameSummary.append(sItem.getItemName()).append(" (x").append(itemQty).append(")");
            if (!descSummary.isEmpty()) descSummary.append("; ");
            descSummary.append(sItem.getItemName()).append(": ").append(itemDesc);
        }

        String eqName = nameSummary.toString();
        if (eqName.length() > 150) {
            eqName = eqName.substring(0, 147) + "...";
        }
        return new RecallBuildResult(recallItems, totalQty, eqName, descSummary.toString());
    }

    private void validateRecallItemsQuota(Long postOfficeId, String poName, List<SupplyDto.RecallItemRequest> items) {
        Map<Long, Integer> requestedQtyByItem = new java.util.HashMap<>();
        for (SupplyDto.RecallItemRequest itemReq : items) {
            int itemQty = itemReq.getQuantity() != null && itemReq.getQuantity() > 0 ? itemReq.getQuantity() : 1;
            requestedQtyByItem.merge(itemReq.getSupplyItemId(), itemQty, Integer::sum);
        }
        for (Map.Entry<Long, Integer> entry : requestedQtyByItem.entrySet()) {
            validatePostOfficeAssetForRecall(postOfficeId, poName, entry.getKey(), entry.getValue());
        }
    }

    @Override
    @Transactional
    public SupplyDto.RecallTicketResponse resolveRecallTicket(Long id, SupplyDto.ResolveRecallRequest req,
            Long userId) {
        EquipmentRecallTicket ticket = recallRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy phiếu thu hồi ID: " + id));
        if (STATUS_DA_THU_HOI.equalsIgnoreCase(ticket.getStatus())) {
            throw new IllegalStateException(
                    "Phiếu thu hồi [" + ticket.getTicketCode() + "] đã ở trạng thái ĐÃ THU HỒI trước đó!");
        }

        User resolver = userId != null ? userRepository.findById(userId).orElse(null) : null;
        ticket.setStatus(STATUS_DA_THU_HOI);
        ticket.setResolvedById(userId);
        ticket.setResolvedByName(resolver != null ? resolver.getFullName() : "Quản lý kho vật tư");
        ticket.setResolvedAt(LocalDateTime.now());
        ticket.setResolutionNotes(req.getResolutionNotes().trim());

        Long requestedWhId = req.getTargetWarehouseId() != null ? req.getTargetWarehouseId() : ticket.getTargetWarehouseId();
        SupplyWarehouse wh = resolveRecallTargetWarehouse(requestedWhId);
        if (wh != null) {
            SupplyWarehouse persistedWh = getWarehouseById(wh.getId());
            ticket.setTargetWarehouseId(persistedWh.getId());
            ticket.setTargetWarehouseName(persistedWh.getName());
            creditDamagedInventoryFromRecall(ticket, persistedWh);
        }

        EquipmentRecallTicket saved = recallRepository.save(ticket);
        redisService.evictSupplyCache();
        log.info("Quản lý kho đã thu hồi thành công tài sản hỏng phiếu: {} (Trạng thái: {})",
                saved.getTicketCode(), STATUS_DA_THU_HOI);
        return mapToRecallResponse(saved);
    }

    private void creditDamagedInventoryFromRecall(EquipmentRecallTicket ticket, SupplyWarehouse wh) {
        if (ticket.getItems() != null && !ticket.getItems().isEmpty()) {
            for (EquipmentRecallItem ri : ticket.getItems()) {
                creditSingleDamagedItem(wh, ri.getSupplyItem(), ri.getQuantity(), ri.getUnit(), ri.getItemName());
                if (ticket.getPostOfficeId() != null && ri.getSupplyItem() != null) {
                    deductPostOfficeAssetOnRecall(ticket.getPostOfficeId(), ticket.getPostOfficeName(),
                            ri.getSupplyItem().getId(), ri.getQuantity(), ri.getItemName());
                }
            }
        } else if (ticket.getSupplyItemId() != null) {
            SupplyItem sItem = getItemById(ticket.getSupplyItemId());
            int qty = ticket.getQuantity() != null ? ticket.getQuantity() : 1;
            creditSingleDamagedItem(wh, sItem, qty, sItem.getUnit(), sItem.getItemName());
            if (ticket.getPostOfficeId() != null) {
                deductPostOfficeAssetOnRecall(ticket.getPostOfficeId(), ticket.getPostOfficeName(),
                        sItem.getId(), qty, sItem.getItemName());
            }
        }
    }

    private void creditSingleDamagedItem(SupplyWarehouse wh, SupplyItem item, int qty, String unit, String itemName) {
        SupplyInventory inv = inventoryRepository
                .findByWarehouseIdAndItemId(wh.getId(), item.getId())
                .orElse(SupplyInventory.builder()
                        .warehouse(wh)
                        .item(item)
                        .quantity(0)
                        .damagedQuantity(0)
                        .build());
        inv.setDamagedQuantity(inv.getDamagedQuantity() + qty);
        inventoryRepository.save(inv);
        log.info("Kho [{}] đã cộng dồn {} {} hỏng cho vật tư [{}]", wh.getName(), qty, unit, itemName);
    }

    private void validatePostOfficeAssetForRecall(Long postOfficeId, String postOfficeName, Long supplyItemId,
            int requestedQty) {
        if (postOfficeId == null || supplyItemId == null) {
            throw new IllegalArgumentException("Thiếu thông tin bưu cục hoặc loại thiết bị báo hỏng!");
        }
        SupplyItem sItem = getItemById(supplyItemId);
        PostOfficeSupplyInventory poAsset = postOfficeAssetRepository
                .findByPostOfficeIdAndSupplyItemId(postOfficeId, supplyItemId)
                .orElse(null);
        int availableQty = (poAsset != null && poAsset.getQuantity() != null) ? poAsset.getQuantity() : 0;
        if (availableQty <= 0) {
            throw new IllegalArgumentException(String.format(
                    "Bưu cục/Kho [%s] không có thiết bị [%s] được cấp phát (số lượng hiện có = 0)!",
                    postOfficeName, sItem.getItemName()));
        }
        if (requestedQty > availableQty) {
            throw new IllegalArgumentException(String.format(
                    "Thiết bị [%s] tại [%s] hiện chỉ được cấp phát %d %s, không thể thu hồi %d!",
                    sItem.getItemName(), postOfficeName, availableQty, sItem.getUnit(), requestedQty));
        }
    }

    private void deductPostOfficeAssetOnRecall(Long postOfficeId, String postOfficeName, Long supplyItemId,
            int recallQty, String itemName) {
        PostOfficeSupplyInventory poAsset = postOfficeAssetRepository
                .findByPostOfficeIdAndSupplyItemId(postOfficeId, supplyItemId)
                .orElseThrow(() -> new IllegalStateException(String.format(
                        "Không tìm thấy dữ liệu tài sản [%s] đã cấp phát cho [%s] để trừ tồn kho!",
                        itemName, postOfficeName != null ? postOfficeName : ("ID " + postOfficeId))));
        int curQty = poAsset.getQuantity() != null ? poAsset.getQuantity() : 0;
        if (curQty < recallQty) {
            throw new IllegalStateException(String.format(
                    "Tài sản [%s] tại [%s] hiện chỉ còn %d, không đủ để trừ %d khi xác nhận thu hồi!",
                    itemName, poAsset.getPostOfficeName(), curQty, recallQty));
        }
        poAsset.setQuantity(curQty - recallQty);
        poAsset.setLastRecalledAt(LocalDateTime.now());
        postOfficeAssetRepository.save(poAsset);
        log.info("Kho/Bưu cục [{}] đã bị trừ {} {} (Còn lại: {}) do xác nhận thu hồi hỏng",
                poAsset.getPostOfficeName(), recallQty, itemName, poAsset.getQuantity());
    }

    // ================= VẬT TƯ & TÀI SẢN CẤP CHO KHO HUB / BƯU CỤC
    // =================

    @Override
    @Transactional(readOnly = true)
    public List<SupplyDto.PostOfficeAssetResponse> getPostOfficeAssets(Long postOfficeId) {
        List<PostOfficeSupplyInventory> list = postOfficeId != null
                ? postOfficeAssetRepository.findByPostOfficeIdOrderByItemNameAsc(postOfficeId)
                : postOfficeAssetRepository.findAllByOrderByPostOfficeNameAscItemNameAsc();
        return list.stream().map(this::mapToPostOfficeAssetResponse).toList();
    }

    private SupplyDto.RecallTicketResponse mapToRecallResponse(EquipmentRecallTicket ticket) {
        if (ticket == null) {
            return null;
        }
        List<SupplyDto.RecallItemResponse> itemResponses = ticket.getItems() == null
                ? List.of()
                : ticket.getItems().stream().map(this::mapRecallItemResponse).toList();

        return SupplyDto.RecallTicketResponse.builder()
                .id(ticket.getId())
                .ticketCode(ticket.getTicketCode())
                .postOfficeId(ticket.getPostOfficeId())
                .postOfficeName(ticket.getPostOfficeName())
                .equipmentName(ticket.getEquipmentName())
                .supplyItemId(ticket.getSupplyItemId())
                .quantity(ticket.getQuantity())
                .serialNumber(ticket.getSerialNumber())
                .damageDescription(ticket.getDamageDescription())
                .status(ticket.getStatus())
                .requesterId(ticket.getRequesterId())
                .requesterName(ticket.getRequesterName())
                .requesterPhone(ticket.getRequesterPhone())
                .resolvedById(ticket.getResolvedById())
                .resolvedByName(ticket.getResolvedByName())
                .resolvedAt(ticket.getResolvedAt())
                .resolutionNotes(ticket.getResolutionNotes())
                .targetWarehouseId(ticket.getTargetWarehouseId())
                .targetWarehouseName(ticket.getTargetWarehouseName())
                .items(itemResponses)
                .createdAt(ticket.getCreatedAt())
                .updatedAt(ticket.getUpdatedAt())
                .build();
    }

    private SupplyDto.RecallItemResponse mapRecallItemResponse(EquipmentRecallItem ri) {
        SupplyItem item = ri.getSupplyItem();
        return SupplyDto.RecallItemResponse.builder()
                .id(ri.getId())
                .supplyItemId(item != null ? item.getId() : null)
                .itemCode(resolveStr(ri.getItemCode(), item != null ? item.getItemCode() : null))
                .itemName(resolveStr(ri.getItemName(), item != null ? item.getItemName() : null))
                .unit(resolveStr(ri.getUnit(), item != null ? item.getUnit() : null))
                .quantity(ri.getQuantity())
                .serialNumber(ri.getSerialNumber())
                .damageDescription(ri.getDamageDescription())
                .build();
    }

    private SupplyDto.PostOfficeAssetResponse mapToPostOfficeAssetResponse(PostOfficeSupplyInventory asset) {
        if (asset == null)
            return null;
        return SupplyDto.PostOfficeAssetResponse.builder()
                .id(asset.getId())
                .postOfficeId(asset.getPostOfficeId())
                .postOfficeCode(asset.getPostOfficeCode())
                .postOfficeName(asset.getPostOfficeName())
                .postOfficeType(asset.getPostOfficeType())
                .supplyItemId(asset.getSupplyItem() != null ? asset.getSupplyItem().getId() : null)
                .itemCode(asset.getItemCode())
                .itemName(asset.getItemName())
                .category(asset.getCategory())
                .unit(asset.getUnit())
                .quantity(asset.getQuantity())
                .lastReceivedAt(asset.getLastReceivedAt())
                .lastRecalledAt(asset.getLastRecalledAt())
                .notes(asset.getNotes())
                .updatedAt(asset.getUpdatedAt())
                .build();
    }

    // ================= QUẢN LÝ VẬT TƯ HỎNG & BÁN PHẾ LIỆU =================

    @Override
    @Transactional(readOnly = true)
    public List<SupplyDto.InventoryDetailDto> getDamagedInventories(Long warehouseId) {
        List<SupplyInventory> all = inventoryRepository.findAll();
        return all.stream()
                .filter(inv -> warehouseId == null
                        || (inv.getWarehouse() != null && warehouseId.equals(inv.getWarehouse().getId())))
                .filter(inv -> inv.getDamagedQuantity() != null && inv.getDamagedQuantity() > 0)
                .map(inv -> toInventoryDetailDto(inv, false))
                .toList();
    }

    @Override
    @Transactional
    public SupplyDto.ScrapSaleResponse createScrapSale(SupplyDto.CreateScrapSaleRequest req, Long userId) {
        SupplyWarehouse wh = getWarehouseById(req.getWarehouseId());
        User creator = userId != null ? userRepository.findById(userId).orElse(null) : null;

        if (req.getItems() == null || req.getItems().isEmpty()) {
            throw new IllegalArgumentException("Danh sách vật tư phế liệu xuất bán không được để trống!");
        }
        validateNoDuplicateScrapItems(req.getItems());

        String datePart = LocalDateTime.now().format(DateTimeFormatter.ofPattern(DATE_PATTERN_YYMMDD));
        String saleCode = "PL_" + datePart + "_" + RandomCodeUtil.nextInt(1000, 10000);

        ScrapSale sale = ScrapSale.builder()
                .saleCode(saleCode)
                .warehouse(wh)
                .warehouseName(wh.getName())
                .buyerName(req.getBuyerName().trim())
                .buyerPhone(req.getBuyerPhone())
                .creatorId(userId)
                .creatorName(creator != null ? creator.getFullName() : "Quản lý kho")
                .notes(req.getNotes())
                .status(STATUS_CHO_DUYET)
                .build();

        BigDecimal totalAmount = populateScrapSaleItems(sale, wh, req.getItems());
        sale.setTotalAmount(totalAmount);

        ScrapSale saved = scrapSaleRepository.save(sale);
        redisService.evictSupplyCache();
        log.info("Quản lý kho đã tạo phiếu xuất bán phế liệu mã: {} tổng tiền dự kiến: {} đ (Trạng thái: {})",
                saved.getSaleCode(), totalAmount, STATUS_CHO_DUYET);
        notifyScrapSaleCreated(saved, wh, creator, totalAmount);

        return mapToScrapSaleResponse(saved);
    }

    private void validateNoDuplicateScrapItems(List<SupplyDto.ScrapSaleItemRequest> items) {
        Set<Long> seenItemIds = new HashSet<>();
        for (SupplyDto.ScrapSaleItemRequest itemReq : items) {
            if (!seenItemIds.add(itemReq.getSupplyItemId())) {
                SupplyItem sItem = getItemById(itemReq.getSupplyItemId());
                throw new IllegalArgumentException("Không được chọn trùng lặp loại vật tư [" + sItem.getItemName()
                        + "] trong cùng một phiếu xuất bán!");
            }
        }
    }

    private BigDecimal populateScrapSaleItems(ScrapSale sale, SupplyWarehouse wh,
            List<SupplyDto.ScrapSaleItemRequest> itemReqs) {
        BigDecimal totalAmount = BigDecimal.ZERO;
        List<ScrapSaleItem> saleItems = new ArrayList<>();
        for (SupplyDto.ScrapSaleItemRequest itemReq : itemReqs) {
            SupplyItem sItem = getItemById(itemReq.getSupplyItemId());
            int qty = itemReq.getQuantity();
            if (qty <= 0) {
                throw new IllegalArgumentException("Số lượng xuất bán vật tư [" + sItem.getItemName() + ERR_QTY_GT_ZERO);
            }
            if (itemReq.getUnitPrice() == null || itemReq.getUnitPrice().compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Đơn giá thu hồi cho [" + sItem.getItemName() + "] không hợp lệ!");
            }
            SupplyInventory inv = inventoryRepository.findByWarehouseIdAndItemId(wh.getId(), sItem.getId())
                    .orElseThrow(() -> new IllegalArgumentException(
                            "Kho không có tồn kho cho vật tư: " + sItem.getItemName()));
            if (inv.getDamagedQuantity() < qty) {
                throw new IllegalArgumentException("Vật tư hỏng [" + sItem.getItemName() + ERR_LOW_STOCK_PREFIX
                        + inv.getDamagedQuantity() + " " + sItem.getUnit() + ", không đủ số lượng xuất bán " + qty + "!");
            }

            BigDecimal itemTotal = itemReq.getUnitPrice().multiply(BigDecimal.valueOf(qty));
            totalAmount = totalAmount.add(itemTotal);
            saleItems.add(ScrapSaleItem.builder()
                    .scrapSale(sale)
                    .supplyItem(sItem)
                    .itemCode(sItem.getItemCode())
                    .itemName(sItem.getItemName())
                    .unit(sItem.getUnit())
                    .quantity(qty)
                    .unitPrice(itemReq.getUnitPrice())
                    .totalPrice(itemTotal)
                    .notes(itemReq.getNotes())
                    .build());
        }
        sale.setItems(saleItems);
        return totalAmount;
    }

    private void notifyScrapSaleCreated(ScrapSale saved, SupplyWarehouse wh, User creator, BigDecimal totalAmount) {
        String title = "🔔 Phiếu xuất bán phế liệu mới cần duyệt: " + saved.getSaleCode();
        String content = "Quản lý kho " + (creator != null ? creator.getFullName() : "")
                + " đã lập phiếu bán phế liệu mã ["
                + saved.getSaleCode() + "] tại " + wh.getName() + " với tổng số tiền "
                + String.format(FMT_VND, totalAmount.longValue()) + ". Vui lòng phê duyệt giá & số lượng xuất bán!";
        notificationService.notifyUsersByRole(ROLE_ACCOUNTANT, title, content, NOTIF_SCRAP_SALE, URL_WMS_SUPPLIES);
        notificationService.notifyUsersByRole(ROLE_ADMIN, title, content, NOTIF_SCRAP_SALE, URL_WMS_SUPPLIES);
    }

    @Override
    @Transactional(readOnly = true)
    public SupplyDto.ScrapSaleResponse getScrapSaleById(Long id) {
        ScrapSale sale = scrapSaleRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_SCRAP_NOT_FOUND + id));
        return mapToScrapSaleResponse(sale);
    }

    @Override
    @Transactional(readOnly = true)
    public List<SupplyDto.ScrapSaleResponse> getScrapSales(Long warehouseId) {
        List<ScrapSale> list = warehouseId != null
                ? scrapSaleRepository.findByWarehouseIdOrderByCreatedAtDesc(warehouseId)
                : scrapSaleRepository.findAllByOrderByCreatedAtDesc();
        return list.stream().map(this::mapToScrapSaleResponse).toList();
    }

    @Override
    @Transactional
    public SupplyDto.ScrapSaleResponse approveScrapSale(Long id, SupplyDto.ApproveScrapSaleRequest req, Long userId) {
        ScrapSale sale = scrapSaleRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_SCRAP_NOT_FOUND + id));

        if (!STATUS_CHO_DUYET.equalsIgnoreCase(sale.getStatus())) {
            throw new IllegalStateException(MSG_SCRAP_PREFIX + sale.getSaleCode() + "] đang ở trạng thái ["
                    + sale.getStatus() + "], không thể phê duyệt!");
        }

        User accountant = userId != null ? userRepository.findById(userId).orElse(null) : null;
        deductDamagedInventoryForScrapSale(sale);

        sale.setStatus(STATUS_DA_DUYET);
        sale.setApprovedByUserId(userId);
        sale.setApprovedByUserName(accountant != null ? accountant.getFullName() : NAME_DEFAULT_ACCOUNTANT);
        sale.setApprovedAt(LocalDateTime.now());
        if (req != null && req.getNotes() != null && !req.getNotes().isBlank()) {
            String noteApp = "[Kế toán duyệt: " + req.getNotes().trim() + "]";
            sale.setNotes(sale.getNotes() != null ? sale.getNotes() + "\n" + noteApp : noteApp);
        }

        ScrapSale saved = scrapSaleRepository.save(sale);
        log.info("Kế toán {} đã phê duyệt phiếu bán phế liệu: {}", sale.getApprovedByUserName(), saved.getSaleCode());

        String title = "✅ Kế toán đã phê duyệt phiếu xuất bán phế liệu: " + saved.getSaleCode();
        String content = MSG_SCRAP_PREFIX + saved.getSaleCode() + "] tổng tiền "
                + String.format(FMT_VND, saved.getTotalAmount().longValue())
                + " đã được kế toán phê duyệt. Quản lý kho hãy xuất kho bàn giao đồ cho bên thu mua và chuyển tiền cho kế toán!";
        if (saved.getCreatorId() != null) {
            notificationService.createNotification(saved.getCreatorId(), title, content, NOTIF_SCRAP_SALE, URL_WMS_SUPPLIES);
        }
        notificationService.notifyUsersByRole(ROLE_INVENTORY_MANAGER, title, content, NOTIF_SCRAP_SALE, URL_WMS_SUPPLIES);

        return mapToScrapSaleResponse(saved);
    }

    private void deductDamagedInventoryForScrapSale(ScrapSale sale) {
        SupplyWarehouse wh = sale.getWarehouse();
        for (ScrapSaleItem si : sale.getItems()) {
            SupplyInventory inv = inventoryRepository.findByWarehouseIdAndItemId(wh.getId(), si.getSupplyItem().getId())
                    .orElseThrow(() -> new IllegalStateException("Không tìm thấy tồn kho cho: " + si.getItemName()));
            if (inv.getDamagedQuantity() < si.getQuantity()) {
                throw new IllegalStateException("Không thể duyệt bán: Vật tư hỏng [" + si.getItemName() + "] chỉ còn "
                        + inv.getDamagedQuantity() + " " + si.getUnit() + ", không đủ số lượng " + si.getQuantity() + "!");
            }
            inv.setDamagedQuantity(inv.getDamagedQuantity() - si.getQuantity());
            inventoryRepository.save(inv);
            log.info("Kế toán đã duyệt bán phế liệu: trừ {} {} hỏng của vật tư [{}] tại kho [{}]",
                    si.getQuantity(), si.getUnit(), si.getItemName(), wh.getName());
        }
    }

    @Override
    @Transactional
    public SupplyDto.ScrapSaleResponse rejectScrapSale(Long id, SupplyDto.RejectScrapSaleRequest req, Long userId) {
        ScrapSale sale = scrapSaleRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_SCRAP_NOT_FOUND + id));

        if (!STATUS_CHO_DUYET.equalsIgnoreCase(sale.getStatus())) {
            throw new IllegalStateException("Chỉ được từ chối khi phiếu đang ở trạng thái Chờ duyệt!");
        }

        User accountant = userId != null ? userRepository.findById(userId).orElse(null) : null;
        sale.setStatus("TU_CHOI");
        sale.setRejectionReason(
                req != null && req.getReason() != null ? req.getReason().trim() : "Kế toán từ chối phê duyệt");
        sale.setApprovedByUserId(userId);
        sale.setApprovedByUserName(accountant != null ? accountant.getFullName() : NAME_DEFAULT_ACCOUNTANT);
        sale.setApprovedAt(LocalDateTime.now());

        ScrapSale saved = scrapSaleRepository.save(sale);
        log.info("Kế toán {} đã từ chối phiếu bán phế liệu: {}, lý do: {}",
                sale.getApprovedByUserName(), saved.getSaleCode(), saved.getRejectionReason());

        if (saved.getCreatorId() != null) {
            notificationService.createNotification(saved.getCreatorId(),
                    "❌ Phiếu bán phế liệu bị từ chối: " + saved.getSaleCode(),
                    "Lý do: " + saved.getRejectionReason(), NOTIF_SCRAP_SALE, URL_WMS_SUPPLIES);
        }

        return mapToScrapSaleResponse(saved);
    }

    @Override
    @Transactional
    public SupplyDto.ScrapSaleResponse transferScrapSaleMoney(Long id, SupplyDto.TransferScrapSaleMoneyRequest req,
            Long userId) {
        ScrapSale sale = scrapSaleRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_SCRAP_NOT_FOUND + id));

        if (!STATUS_DA_DUYET.equalsIgnoreCase(sale.getStatus())) {
            throw new IllegalStateException(
                    "Chỉ được bàn giao tiền cho kế toán khi phiếu đã được Kế toán duyệt bán (Trạng thái hiện tại: "
                            + sale.getStatus() + ")!");
        }

        sale.setStatus("CHO_XAC_NHAN_TIEN");
        sale.setMoneyTransferredAt(LocalDateTime.now());
        if (req != null && req.getNotes() != null && !req.getNotes().isBlank()) {
            sale.setMoneyTransferNotes(req.getNotes().trim());
        }

        ScrapSale saved = scrapSaleRepository.save(sale);
        log.info("Quản lý kho đã chuyển số tiền bán {} đ của phiếu {} cho Kế toán", saved.getTotalAmount(),
                saved.getSaleCode());

        String title = "💵 Bàn giao tiền bán phế liệu: " + saved.getSaleCode();
        String content = "Quản lý kho đã bán xong và bàn giao số tiền "
                + String.format(FMT_VND, saved.getTotalAmount().longValue())
                + " của phiếu [" + saved.getSaleCode() + "] cho kế toán. Vui lòng bấm xác nhận nhận tiền!";
        notificationService.notifyUsersByRole(ROLE_ACCOUNTANT, title, content, NOTIF_SCRAP_SALE, URL_WMS_SUPPLIES);
        notificationService.notifyUsersByRole(ROLE_ADMIN, title, content, NOTIF_SCRAP_SALE, URL_WMS_SUPPLIES);

        return mapToScrapSaleResponse(saved);
    }

    @Override
    @Transactional
    public SupplyDto.ScrapSaleResponse confirmScrapSalePayment(Long id, SupplyDto.ConfirmScrapSalePaymentRequest req,
            Long userId) {
        ScrapSale sale = scrapSaleRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_SCRAP_NOT_FOUND + id));

        if (STATUS_HOAN_THANH.equalsIgnoreCase(sale.getStatus())) {
            throw new IllegalStateException(MSG_SCRAP_PREFIX + sale.getSaleCode()
                    + "] đã hoàn tất và đã tạo phiếu thu, không thể thao tác lại!");
        }
        if (!"CHO_XAC_NHAN_TIEN".equalsIgnoreCase(sale.getStatus()) && !STATUS_DA_DUYET.equalsIgnoreCase(sale.getStatus())) {
            throw new IllegalStateException(
                    "Chỉ được xác nhận nhận tiền khi phiếu ở trạng thái Đã duyệt hoặc Đã bàn giao tiền (Trạng thái hiện tại: "
                            + sale.getStatus() + ")!");
        }

        User accountant = userId != null ? userRepository.findById(userId).orElse(null) : null;
        String accountantName = accountant != null ? accountant.getFullName() : NAME_DEFAULT_ACCOUNTANT;

        sale.setStatus(STATUS_HOAN_THANH);
        sale.setMoneyReceivedByUserId(userId);
        sale.setMoneyReceivedByName(accountantName);
        sale.setMoneyReceivedAt(LocalDateTime.now());

        PaymentVoucher savedPv = createScrapReceiptVoucher(sale, req, userId, accountantName);
        sale.setReceiptVoucherId(savedPv.getId());
        sale.setReceiptVoucherCode(savedPv.getVoucherCode());

        ScrapSale saved = scrapSaleRepository.save(sale);
        redisService.evictSupplyCache();
        redisService.evictAccountantDashboardCache();
        log.info("Kế toán {} đã xác nhận nhận đủ {} đ từ phiếu bán phế liệu {}. Đã tự động tạo Phiếu Thu mã: {}",
                accountantName, saved.getTotalAmount(), saved.getSaleCode(), savedPv.getVoucherCode());

        broadcastScrapReceiptVoucher(savedPv);
        notifyScrapPaymentConfirmed(saved, savedPv, accountantName);

        return mapToScrapSaleResponse(saved);
    }

    private PaymentVoucher createScrapReceiptVoucher(ScrapSale sale, SupplyDto.ConfirmScrapSalePaymentRequest req,
            Long userId, String accountantName) {
        String voucherCode = generateUniqueReceiptVoucherCode();
        String itemSummary = buildScrapItemsSummary(sale);
        String paymentMethod = (req != null && req.getPaymentMethod() != null && !req.getPaymentMethod().isBlank())
                ? req.getPaymentMethod().trim().toUpperCase()
                : "CASH";
        String buyerPhoneSuffix = sale.getBuyerPhone() != null ? " (SĐT: " + sale.getBuyerPhone() + ")" : "";
        String accountantNoteSuffix = (req != null && req.getNotes() != null && !req.getNotes().isBlank())
                ? " | Ghi chú kế toán: " + req.getNotes().trim()
                : "";

        PaymentVoucher pv = PaymentVoucher.builder()
                .voucherCode(voucherCode)
                .voucherType("RECEIPT")
                .category("OTHER")
                .amount(sale.getTotalAmount())
                .title("Thu tiền bán phế liệu vật tư hỏng mã " + sale.getSaleCode())
                .description("Thu tiền bán thanh lý phế liệu từ bên mua: " + sale.getBuyerName()
                        + buyerPhoneSuffix
                        + " theo phiếu xuất bán " + sale.getSaleCode()
                        + ". Kho xuất: " + sale.getWarehouseName()
                        + ". Chi tiết hàng bán: " + itemSummary
                        + accountantNoteSuffix)
                .createdByUserId(userId)
                .createdByUserName(accountantName)
                .createdByUserRole(ROLE_ACCOUNTANT)
                .warehouseId(sale.getWarehouse() != null ? sale.getWarehouse().getId() : null)
                .warehouseName(sale.getWarehouseName())
                .status("APPROVED")
                .approvedByUserId(userId)
                .approvedByUserName(accountantName)
                .approvedAt(LocalDateTime.now())
                .disbursementMethod(paymentMethod)
                .isExpenseProposal(false)
                .build();
        return paymentVoucherRepository.save(pv);
    }

    private String buildScrapItemsSummary(ScrapSale sale) {
        if (sale.getItems() == null) {
            return "";
        }
        StringBuilder itemSummary = new StringBuilder();
        for (ScrapSaleItem si : sale.getItems()) {
            if (itemSummary.length() > 0) {
                itemSummary.append(", ");
            }
            itemSummary.append(si.getItemName()).append(" (x").append(si.getQuantity()).append(" ")
                    .append(si.getUnit()).append(")");
        }
        return itemSummary.toString();
    }

    private void broadcastScrapReceiptVoucher(PaymentVoucher savedPv) {
        try {
            webSocketNotificationService.notifyGeneric("/topic/vouchers", savedPv);
            webSocketNotificationService.notifyGeneric("/topic/accountant/vouchers", savedPv);
        } catch (Exception ex) {
            log.warn("Không thể gửi thông báo WebSocket phiếu thu tự động: {}", ex.getMessage());
        }
    }

    private void notifyScrapPaymentConfirmed(ScrapSale saved, PaymentVoucher savedPv, String accountantName) {
        String title = "💰 Đã thu tiền bán phế liệu & Tự động tạo Phiếu Thu: " + savedPv.getVoucherCode();
        String content = "Kế toán " + accountantName + " đã nhận đủ "
                + String.format(FMT_VND, saved.getTotalAmount().longValue())
                + " từ phiếu bán [" + saved.getSaleCode() + "] và đã tự động lập Phiếu Thu [" + savedPv.getVoucherCode()
                + "] ghi nhận vào quỹ công ty.";
        if (saved.getCreatorId() != null) {
            notificationService.createNotification(saved.getCreatorId(), title, content, "VOUCHER",
                    "/accountant/vouchers");
        }
        notificationService.notifyUsersByRole(ROLE_INVENTORY_MANAGER, title, content, NOTIF_SCRAP_SALE, URL_WMS_SUPPLIES);
        notificationService.notifyUsersByRole(ROLE_ADMIN, title, content, "VOUCHER", "/accountant/vouchers");
    }

    private String generateUniqueReceiptVoucherCode() {
        String monthStr = LocalDate.now().format(DateTimeFormatter.ofPattern("yyMM"));
        String code;
        int maxAttempts = 100;
        do {
            int rand = RandomCodeUtil.nextInt(1000, 10000);
            code = "PT-" + monthStr + "-" + rand;
            maxAttempts--;
        } while (paymentVoucherRepository.findByVoucherCode(code).isPresent() && maxAttempts > 0);
        return code;
    }

    private SupplyDto.ScrapSaleResponse mapToScrapSaleResponse(ScrapSale sale) {
        List<SupplyDto.ScrapSaleItemResponse> items = new ArrayList<>();
        if (sale.getItems() != null) {
            for (ScrapSaleItem si : sale.getItems()) {
                items.add(SupplyDto.ScrapSaleItemResponse.builder()
                        .id(si.getId())
                        .supplyItemId(si.getSupplyItem() != null ? si.getSupplyItem().getId() : null)
                        .itemCode(si.getItemCode())
                        .itemName(si.getItemName())
                        .unit(si.getUnit())
                        .quantity(si.getQuantity())
                        .unitPrice(si.getUnitPrice())
                        .totalPrice(si.getTotalPrice())
                        .notes(si.getNotes())
                        .build());
            }
        }

        return SupplyDto.ScrapSaleResponse.builder()
                .id(sale.getId())
                .saleCode(sale.getSaleCode())
                .warehouseId(sale.getWarehouse() != null ? sale.getWarehouse().getId() : null)
                .warehouseName(resolveStr(sale.getWarehouseName(), sale.getWarehouse() != null ? sale.getWarehouse().getName() : null))
                .buyerName(sale.getBuyerName())
                .buyerPhone(sale.getBuyerPhone())
                .totalAmount(sale.getTotalAmount())
                .status(sale.getStatus())
                .creatorId(sale.getCreatorId())
                .creatorName(sale.getCreatorName())
                .notes(sale.getNotes())
                .approvedByUserId(sale.getApprovedByUserId())
                .approvedByUserName(sale.getApprovedByUserName())
                .approvedAt(sale.getApprovedAt())
                .rejectionReason(sale.getRejectionReason())
                .moneyTransferredAt(sale.getMoneyTransferredAt())
                .moneyTransferNotes(sale.getMoneyTransferNotes())
                .moneyReceivedByUserId(sale.getMoneyReceivedByUserId())
                .moneyReceivedByName(sale.getMoneyReceivedByName())
                .moneyReceivedAt(sale.getMoneyReceivedAt())
                .receiptVoucherId(sale.getReceiptVoucherId())
                .receiptVoucherCode(sale.getReceiptVoucherCode())
                .items(items)
                .createdAt(sale.getCreatedAt())
                .updatedAt(sale.getUpdatedAt())
                .build();
    }

    // ================= DASHBOARD KPI =================

    @Override
    @Transactional(readOnly = true)
    @Cacheable(value = RedisConfig.CACHE_SUPPLIES_STATS, key = "'overview'")
    public SupplyDto.DashboardStats getDashboardStats() {
        long totalWarehouses = warehouseRepository.count();
        long totalItems = itemRepository.count();

        List<SupplyInventory> allInv = inventoryRepository.findAll();
        long totalInStock = allInv.stream().mapToLong(SupplyInventory::getQuantity).sum();
        long totalDamaged = allInv.stream().mapToLong(SupplyInventory::getDamagedQuantity).sum();

        long pendingRecalls = recallRepository.countByStatus(STATUS_CHO_THU_HOI);
        long resolvedRecalls = recallRepository.countByStatus(STATUS_DA_THU_HOI);

        List<SupplyTicket> allTickets = ticketRepository.findAll();
        long importTickets = allTickets.stream()
                .filter(t -> TYPE_IMPORT.equalsIgnoreCase(t.getTicketType())).count();
        long exportTickets = allTickets.stream()
                .filter(t -> TYPE_EXPORT.equalsIgnoreCase(t.getTicketType())).count();

        List<SupplyDto.InventoryDetailDto> lowStockAlerts = buildLowStockAlerts(allInv);

        List<ScrapSale> allSales = scrapSaleRepository.findAll();
        long totalScrapSales = allSales.size();
        BigDecimal totalScrapRevenue = allSales.stream()
                .filter(s -> STATUS_HOAN_THANH.equalsIgnoreCase(s.getStatus()) && s.getTotalAmount() != null)
                .map(ScrapSale::getTotalAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        long totalDeployedAssets = postOfficeAssetRepository.findAll().stream()
                .mapToLong(a -> a.getQuantity() != null ? a.getQuantity() : 0)
                .sum();

        double stockHealthRate = totalItems > 0
                ? Math.max(0.0, Math.min(100.0, ((totalItems - (double) lowStockAlerts.size()) * 100.0 / totalItems)))
                : 100.0;

        List<SupplyDto.CategoryStatDto> categoryStats = buildCategoryStats(allInv);

        return SupplyDto.DashboardStats.builder()
                .totalWarehouses(totalWarehouses)
                .totalItems(totalItems)
                .totalInStock(totalInStock)
                .totalDamaged(totalDamaged)
                .pendingRecallTickets(pendingRecalls)
                .resolvedRecallTickets(resolvedRecalls)
                .totalImportTickets(importTickets)
                .totalExportTickets(exportTickets)
                .totalScrapSales(totalScrapSales)
                .totalScrapRevenue(totalScrapRevenue)
                .totalDeployedAssets(totalDeployedAssets)
                .stockHealthRate(stockHealthRate)
                .categoryStats(categoryStats)
                .lowStockAlerts(lowStockAlerts)
                .build();
    }

    private List<SupplyDto.InventoryDetailDto> buildLowStockAlerts(List<SupplyInventory> allInv) {
        return allInv.stream()
                .filter(this::isInventoryLowStock)
                .map(inv -> toInventoryDetailDto(inv, true))
                .toList();
    }

    private boolean isInventoryLowStock(SupplyInventory inv) {
        SupplyItem item = inv.getItem();
        int min = (item != null && item.getMinStockAlert() != null) ? item.getMinStockAlert() : 5;
        return inv.getQuantity() <= min;
    }

    private List<SupplyDto.CategoryStatDto> buildCategoryStats(List<SupplyInventory> allInv) {
        Map<String, String> categoryNames = Map.of(
                "THIET_BI_MAY_MOC", "Thiết bị máy móc & CNTT",
                "DUNG_CU_KHO", "Dụng cụ kho bãi & vận chuyển",
                "VAT_TU_DONG_GOI", "Vật tư đóng gói & niêm phong",
                "DONG_PHUC", "Đồng phục & bảo hộ lao động");

        Map<String, List<SupplyInventory>> byCategory = allInv.stream()
                .filter(i -> i.getItem() != null && i.getItem().getCategory() != null)
                .collect(Collectors.groupingBy(i -> i.getItem().getCategory()));

        return categoryNames.entrySet().stream()
                .map(entry -> {
                    String catKey = entry.getKey();
                    List<SupplyInventory> invs = byCategory.getOrDefault(catKey, List.of());
                    long count = invs.stream().map(i -> i.getItem().getId()).distinct().count();
                    long inStock = invs.stream().mapToLong(SupplyInventory::getQuantity).sum();
                    long damaged = invs.stream().mapToLong(SupplyInventory::getDamagedQuantity).sum();
                    return SupplyDto.CategoryStatDto.builder()
                            .category(catKey)
                            .categoryName(entry.getValue())
                            .itemCount(count)
                            .inStockQuantity(inStock)
                            .damagedQuantity(damaged)
                            .build();
                })
                .toList();
    }

    @Override
    public int triggerLowStockAlert() {
        return alertScheduler.checkAndSendLowStockAlerts();
    }
}
