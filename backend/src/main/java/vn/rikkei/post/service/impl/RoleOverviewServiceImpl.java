package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.rikkei.post.dto.dashboard.RoleOverviewResponse;
import vn.rikkei.post.dto.dashboard.RoleOverviewResponse.OverdueOrderItem;
import vn.rikkei.post.dto.dashboard.RoleOverviewResponse.OverviewCard;
import vn.rikkei.post.dto.dashboard.RoleOverviewResponse.OverviewItem;
import vn.rikkei.post.dto.dashboard.RoleOverviewResponse.OverviewSection;
import vn.rikkei.post.dto.order.DashboardStatsResponse;
import vn.rikkei.post.dto.payroll.AccountantDashboardResponse;
import vn.rikkei.post.dto.supply.SupplyDto;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.OrderService;
import vn.rikkei.post.service.PayrollService;
import vn.rikkei.post.service.RoleOverviewService;
import vn.rikkei.post.service.SupplyService;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class RoleOverviewServiceImpl implements RoleOverviewService {

    private static final String ROLE_ADMIN = "ROLE_ADMIN";
    private static final String ROLE_BRANCH_MANAGER = "ROLE_BRANCH_MANAGER";
    private static final String ROLE_ACCOUNTANT = "ROLE_ACCOUNTANT";
    private static final String ROLE_POST_OFFICE_MANAGER = "ROLE_POST_OFFICE_MANAGER";
    private static final String ROLE_INVENTORY_MANAGER = "ROLE_INVENTORY_MANAGER";
    private static final String ROLE_DISPATCHER = "ROLE_DISPATCHER";
    private static final String ROLE_WAREHOUSE_STAFF = "ROLE_WAREHOUSE_STAFF";
    private static final String ROLE_TRUCK_DRIVER = "ROLE_TRUCK_DRIVER";
    private static final String ROLE_SHIPPER = "ROLE_SHIPPER";
    private static final String ROLE_SECURITY_GUARD = "ROLE_SECURITY_GUARD";
    private static final String ROLE_SECURITY = "ROLE_SECURITY";
    private static final String ROLE_MERCHANT = "ROLE_MERCHANT";

    private static final String STATUS_AT_WAREHOUSE = "AT_WAREHOUSE";
    private static final String STATUS_IN_TRANSIT = "IN_TRANSIT";
    private static final String STATUS_PICKED_UP = "PICKED_UP";
    private static final String STATUS_SEALED = "SEALED";

    private static final String ROUTE_STAFF = "/admin/staff";
    private static final String ROUTE_ORDERS = "/orders";
    private static final String ROUTE_ACCOUNTANT = "/accountant/dashboard";
    private static final String ROUTE_WAREHOUSES = "/admin/warehouses";
    private static final String ROUTE_TRUCKS = "/wms/trucks";
    private static final String ROUTE_DISPATCH = "/wms/dispatch";
    private static final String ROUTE_PO_ASSETS = "/wms/supplies?tab=POST_OFFICE_ASSETS";
    private static final String ROUTE_BAGS = "/wms/bags";
    private static final String ROUTE_SHIPPER_TASKS = "/shipper/tasks";
    private static final String ROUTE_BILLING = "/billing/reconciliation";
    private static final String ROUTE_DRIVER = "/driver/portal";
    private static final String ROUTE_PAYROLL_MY = "/payroll/my";

    private static final String ICON_USERS = "users";
    private static final String ICON_PACKAGE = "package";
    private static final String ICON_WALLET = "wallet";
    private static final String ICON_BUILDING = "building";
    private static final String ICON_BOXES = "boxes";
    private static final String ICON_TRUCK = "truck";
    private static final String ICON_DOLLAR = "dollar";
    private static final String ICON_ROUTE = "route";
    private static final String ICON_CHECK = "check";
    private static final String ICON_ALERT = "alert";
    private static final String ICON_LAYERS = "layers";

    private static final String TONE_BLUE = "blue";
    private static final String TONE_INDIGO = "indigo";
    private static final String TONE_EMERALD = "emerald";
    private static final String TONE_AMBER = "amber";
    private static final String TONE_PURPLE = "purple";
    private static final String TONE_CYAN = "cyan";

    private static final String UNIT_STAFF = "nhân sự";
    private static final String UNIT_PERSON_SUFFIX = " người";
    private static final String UNIT_SUPPLY = "đơn vị";
    private static final String UNIT_TICKET_SUFFIX = " phiếu";

    private static final List<String> ROLE_PRIORITY = List.of(
            ROLE_ADMIN,
            ROLE_BRANCH_MANAGER,
            ROLE_ACCOUNTANT,
            ROLE_POST_OFFICE_MANAGER,
            ROLE_INVENTORY_MANAGER,
            ROLE_DISPATCHER,
            ROLE_WAREHOUSE_STAFF,
            ROLE_TRUCK_DRIVER,
            ROLE_SHIPPER,
            ROLE_SECURITY_GUARD,
            ROLE_SECURITY,
            ROLE_MERCHANT
    );

    private static final List<String> VALID_ATTENDANCE_STATUSES = List.of("COMPLETED", "CHECKED_IN", "LATE");

    private final OrderService orderService;
    private final PayrollService payrollService;
    private final SupplyService supplyService;
    private final UserRepository userRepository;
    private final WarehouseRepository warehouseRepository;
    private final SupplyWarehouseRepository supplyWarehouseRepository;
    private final PostOfficeSupplyInventoryRepository postOfficeSupplyInventoryRepository;
    private final TruckRepository truckRepository;
    private final MasterBagRepository masterBagRepository;
    private final DispatchOrderRepository dispatchOrderRepository;
    private final CarrierPartnerRepository carrierPartnerRepository;
    private final AttendanceRecordRepository attendanceRecordRepository;
    private final PayrollRecordRepository payrollRecordRepository;
    private final PaymentVoucherRepository paymentVoucherRepository;
    private final ReconciliationSheetRepository reconciliationSheetRepository;
    private final MerchantWalletRepository merchantWalletRepository;
    private final WalletTransactionRepository walletTransactionRepository;
    private final ShipperCashSubmissionRepository shipperCashSubmissionRepository;
    private final PostRepository postRepository;
    private final KnowledgeDocumentRepository knowledgeDocumentRepository;
    private final SupplyTicketRepository supplyTicketRepository;
    private final EquipmentRecallTicketRepository equipmentRecallTicketRepository;
    private final BackupHistoryRepository backupHistoryRepository;

    @Override
    @Transactional(readOnly = true)
    public RoleOverviewResponse getOverview(CustomUserDetails currentUser, LocalDate startDate, LocalDate endDate) {
        User user = resolveUser(currentUser);
        Set<String> roleSet = extractRoles(user, currentUser);
        String primaryRole = resolvePrimaryRole(roleSet);
        DashboardStatsResponse orderStats = safeOrderStats(currentUser, startDate, endDate);

        List<OverviewCard> cards = new ArrayList<>();
        List<OverviewSection> sections = new ArrayList<>();
        List<OverdueOrderItem> overdueOrders = Collections.emptyList();
        String scopeTitle;
        String scopeSubtitle;

        switch (primaryRole) {
            case ROLE_ADMIN -> {
                scopeTitle = "Tổng quan Toàn Hệ thống Rikkei_Post";
                scopeSubtitle = "Nắm bắt toàn diện nhân sự, dòng tiền thực tế công ty, đơn hàng, mạng lưới kho bưu cục, kho vật tư & đội xe";
                buildAdminOverview(orderStats, startDate, endDate, cards, sections);
                overdueOrders = buildOverdueItems(currentUser, "admin_overdue", "Đơn quá hạn dự kiến giao", cards);
            }
            case ROLE_BRANCH_MANAGER -> {
                String prov = user != null && user.getManagedProvinceName() != null ? user.getManagedProvinceName() : "Khu vực";
                scopeTitle = "Tổng quan Chi nhánh " + prov;
                scopeSubtitle = "Giám sát bưu cục trực thuộc, đơn hàng toàn tỉnh, nhân sự, đội xe và vật tư chi nhánh";
                buildBranchManagerOverview(user, orderStats, cards, sections);
                overdueOrders = buildOverdueItems(currentUser, "branch_overdue", "Cảnh báo Đơn quá hạn khu vực", cards);
            }
            case ROLE_POST_OFFICE_MANAGER, ROLE_WAREHOUSE_STAFF -> {
                String poName = user != null && user.getPostOfficeName() != null ? user.getPostOfficeName() : "Bưu cục / Kho";
                scopeTitle = "Tổng quan " + poName;
                scopeSubtitle = "Theo dõi đơn tiếp nhận/giao/thất bại, cảnh báo quá hạn SLA, vật tư được cấp, nhân sự & xe tải tại bưu cục";
                buildPostOfficeOverview(user, orderStats, cards, sections);
                overdueOrders = buildOverdueItems(currentUser, "po_overdue", "Cảnh báo Đơn quá hạn giao", cards);
            }
            case ROLE_ACCOUNTANT -> {
                scopeTitle = "Tổng quan Kế toán & Ngân quỹ Doanh nghiệp";
                scopeSubtitle = "Quản trị dòng tiền thực tế công ty, COD giữ hộ, phiếu thu chi, lương 3P và lịch sử rút tiền";
                buildAccountantOverview(currentUser, orderStats, startDate, endDate, cards, sections);
            }
            case ROLE_INVENTORY_MANAGER -> {
                scopeTitle = "Tổng quan Kho Vật tư & Trang thiết bị";
                scopeSubtitle = "Kiểm soát kho vật tư trung tâm, lượng tồn khả dụng, vật tư cấp cho bưu cục, thu hồi & phế liệu";
                buildInventoryOverview(cards, sections);
            }
            case ROLE_TRUCK_DRIVER -> {
                scopeTitle = "Tổng quan Tài xế Vận tải Đường trục";
                scopeSubtitle = "Theo dõi xe tải phụ trách, lệnh điều vận DO, quãng đường km, chấm công và thu nhập";
                buildDriverOverview(user, cards, sections);
            }
            case ROLE_DISPATCHER -> {
                scopeTitle = "Tổng quan Điều phối Vận tải (TMS)";
                scopeSubtitle = "Giám sát lệnh điều vận DO, đội xe liên tuyến, bao tải sẵn sàng xuất bến và đối tác 3PL";
                buildDispatcherOverview(orderStats, cards, sections);
                overdueOrders = buildOverdueItems(currentUser, "disp_overdue", "Đơn quá hạn dự kiến giao", cards);
            }
            case ROLE_SHIPPER -> {
                scopeTitle = "Tổng quan Bưu tá Giao nhận (Last-Mile)";
                scopeSubtitle = "Theo dõi đơn giao thành công/thất bại, tiền COD thu hộ, lịch sử nộp tiền, công & ví cá nhân";
                buildShipperOverview(user, orderStats, cards, sections);
            }
            case ROLE_SECURITY_GUARD, ROLE_SECURITY -> {
                String poName = user != null && user.getPostOfficeName() != null ? user.getPostOfficeName() : "Bưu cục";
                scopeTitle = "Tổng quan An ninh & Kiểm soát " + poName;
                scopeSubtitle = "Giám sát quân số chấm công hôm nay, xe tải ra vào kho và luồng hàng tại bưu cục";
                buildSecurityOverview(user, orderStats, cards, sections);
            }
            default -> {
                scopeTitle = "Tổng quan Tài khoản Shop / Khách hàng";
                scopeSubtitle = "Theo dõi đơn hàng đã gửi, tỷ lệ giao thành công, số dư ví khả dụng và tiền COD chờ đối soát";
                buildMerchantOverview(user, orderStats, cards, sections);
            }
        }

        return RoleOverviewResponse.builder()
                .primaryRole(primaryRole)
                .scopeTitle(scopeTitle)
                .scopeSubtitle(scopeSubtitle)
                .roleBadges(new ArrayList<>(roleSet))
                .orderStats(orderStats)
                .cards(cards)
                .sections(sections)
                .overdueOrders(overdueOrders)
                .build();
    }

    private void buildAdminOverview(
            DashboardStatsResponse orders,
            LocalDate startDate,
            LocalDate endDate,
            List<OverviewCard> cards,
            List<OverviewSection> sections
    ) {
        List<User> allUsers = userRepository.findAll();
        List<User> internalStaff = allUsers.stream().filter(this::isInternalEmployee).toList();
        long activeStaff = internalStaff.stream().filter(u -> Boolean.TRUE.equals(u.getIsActive())).count();
        long merchantOnly = (long) allUsers.size() - internalStaff.size();

        AccountantDashboardResponse treasury = safeAccountantDashboard(null, startDate, endDate);
        BigDecimal companyCash = safeBigDecimal(treasury != null ? treasury.getAllTimeCompanyCash() : null);
        BigDecimal equityCash = safeBigDecimal(treasury != null ? treasury.getCompanyEquityCash() : null);

        List<Warehouse> warehouses = warehouseRepository.findAll();
        long activeWarehouses = warehouses.stream().filter(w -> Boolean.TRUE.equals(w.getIsActive())).count();
        long hubCount = warehouses.stream().filter(w -> w.getType() != null && w.getType().toUpperCase().contains("HUB")).count();
        long spokeCount = warehouses.size() - hubCount;

        List<SupplyWarehouse> supplyWhs = supplyWarehouseRepository.findAll();
        SupplyDto.DashboardStats supplyStats = safeSupplyStats();
        long inStock = supplyStats != null ? supplyStats.getTotalInStock() : 0L;
        long deployedSupplies = supplyStats != null ? supplyStats.getTotalDeployedAssets() : 0L;

        List<Truck> trucks = truckRepository.findAll();
        long trucksReady = trucks.stream().filter(t -> STATUS_AT_WAREHOUSE.equalsIgnoreCase(t.getStatus())).count();
        long trucksTransit = trucks.stream().filter(t -> STATUS_IN_TRANSIT.equalsIgnoreCase(t.getStatus())).count();

        List<MasterBag> bags = masterBagRepository.findAll();
        List<DispatchOrder> dispatches = dispatchOrderRepository.findAll();
        long activeDispatches = dispatches.stream().filter(d -> STATUS_IN_TRANSIT.equalsIgnoreCase(d.getStatus()) || STATUS_PICKED_UP.equalsIgnoreCase(d.getStatus())).count();

        LocalDateTime startDt = startDate != null ? startDate.atStartOfDay() : LocalDateTime.of(2000, 1, 1, 0, 0);
        LocalDateTime endDt = endDate != null ? endDate.atTime(23, 59, 59) : LocalDateTime.of(2099, 12, 31, 23, 59, 59);
        BigDecimal withdrawn = safeBigDecimal(walletTransactionRepository.sumWithdrawalsBetween(startDt, endDt));

        cards.add(card("employees", "Tổng Nhân viên Công ty", String.valueOf(internalStaff.size()), BigDecimal.valueOf(internalStaff.size()),
                UNIT_STAFF, String.format("Đang hoạt động: %d | Khách Shop: %d", activeStaff, merchantOnly), ICON_USERS, TONE_BLUE, ROUTE_STAFF));
        cards.add(card("orders", "Đơn hàng đã tiếp nhận", String.valueOf(orders.getTotalOrders()), BigDecimal.valueOf(orders.getTotalOrders()),
                "đơn", String.format("Thành công: %d (%.1f%%) | Đang xử lý: %d", orders.getDeliveredOrders(), orders.getSuccessRate(), orders.getInTransitOrders() + orders.getDeliveringOrders()),
                ICON_PACKAGE, TONE_INDIGO, ROUTE_ORDERS));
        cards.add(card("company_cash", "Tiền thực tế Công ty nắm giữ", fmtMoney(companyCash), companyCash,
                "VNĐ", "Tiền thuần công ty (trừ COD Shop): " + fmtMoney(equityCash), ICON_WALLET, TONE_EMERALD, ROUTE_ACCOUNTANT));
        cards.add(card("warehouses", "Kho Bưu cục & Hub", String.valueOf(warehouses.size()), BigDecimal.valueOf(warehouses.size()),
                "bưu cục", String.format("Đang mở: %d | %d Hub · %d Bưu cục", activeWarehouses, hubCount, spokeCount), ICON_BUILDING, TONE_CYAN, ROUTE_WAREHOUSES));
        cards.add(card("supply_warehouses", "Kho Vật tư Trung tâm", String.valueOf(supplyWhs.size()), BigDecimal.valueOf(supplyWhs.size()),
                "kho vật tư", String.format("Tồn kho: %,d | Đã cấp bưu cục: %,d", inStock, deployedSupplies), ICON_BOXES, TONE_AMBER, "/wms/supplies?tab=WAREHOUSES"));
        cards.add(card("trucks", "Đội Xe tải Công ty", String.valueOf(trucks.size()), BigDecimal.valueOf(trucks.size()),
                "xe", String.format("Tại kho: %d | Đang chạy: %d", trucksReady, trucksTransit), ICON_TRUCK, TONE_PURPLE, ROUTE_TRUCKS));
        cards.add(card("cod_withdrawn", "COD đã thu & Rút tiền ví", fmtMoney(orders.getTotalCodCollected()), orders.getTotalCodCollected(),
                "VNĐ", "Tổng rút ví trong kỳ: " + fmtMoney(withdrawn), ICON_DOLLAR, "red", ROUTE_ACCOUNTANT));
        cards.add(card("bags_dispatch", "Bao tải & Chuyến xe DO", String.valueOf(bags.size()), BigDecimal.valueOf(bags.size()),
                "bao tải", String.format("%d lệnh điều vận (%d đang chạy)", dispatches.size(), activeDispatches), ICON_ROUTE, "slate", ROUTE_DISPATCH));

        Map<String, Long> roleCounts = countUsersByRole(allUsers);
        List<OverviewItem> staffItems = List.of(
                item("Quản lý Chi nhánh / Bưu cục", (roleCounts.getOrDefault(ROLE_BRANCH_MANAGER, 0L) + roleCounts.getOrDefault(ROLE_POST_OFFICE_MANAGER, 0L)) + UNIT_PERSON_SUFFIX, "Điều hành tỉnh & bưu cục", "QUẢN LÝ", TONE_BLUE, ROUTE_STAFF),
                item("Bưu tá & Tài xế xe tải", (roleCounts.getOrDefault(ROLE_SHIPPER, 0L) + roleCounts.getOrDefault(ROLE_TRUCK_DRIVER, 0L)) + UNIT_PERSON_SUFFIX, "Lực lượng giao nhận & linehaul", "VẬN TẢI", TONE_PURPLE, ROUTE_STAFF),
                item("Thủ kho, Kế toán & Kho vật tư", (roleCounts.getOrDefault(ROLE_WAREHOUSE_STAFF, 0L) + roleCounts.getOrDefault(ROLE_ACCOUNTANT, 0L) + roleCounts.getOrDefault(ROLE_INVENTORY_MANAGER, 0L)) + UNIT_PERSON_SUFFIX, "Khai thác, tài chính & vật tư", "NGHIỆP VỤ", TONE_EMERALD, ROUTE_STAFF),
                item("Chủ Shop / Khách hàng", roleCounts.getOrDefault(ROLE_MERCHANT, 0L) + " tài khoản", "Tài khoản tạo đơn trên cổng OMS", "KHÁCH HÀNG", TONE_CYAN, ROUTE_STAFF)
        );

        long carriers = carrierPartnerRepository.count();
        long posts = postRepository.count();
        long docs = knowledgeDocumentRepository.count();
        long backups = backupHistoryRepository.count();
        long pendingVouchers = treasury != null ? treasury.getPendingVouchersCount() : 0L;
        long pendingPayrolls = treasury != null ? treasury.getPendingPayrollCount() : 0L;

        List<OverviewItem> systemItems = List.of(
                item("Hồ sơ tài chính chờ kế toán duyệt", (pendingVouchers + pendingPayrolls) + " hồ sơ", String.format("%d phiếu thu/chi · %d bảng lương 3P", pendingVouchers, pendingPayrolls), "KẾ TOÁN", TONE_AMBER, ROUTE_ACCOUNTANT),
                item("Đối tác Vận tải 3PL & Tuyến", carriers + " đối tác", "Kết nối vận tải thuê ngoài & đối soát SLA", "TMS", TONE_INDIGO, "/tms/carriers"),
                item("Nội dung CMS & Kho tri thức RAG", posts + " bài · " + docs + " tài liệu", "CKEditor Cloudinary & Vector Tika/PDFBox", "AI & CMS", TONE_BLUE, "/admin/knowledge-base"),
                item("Sao lưu CSDL Cloudflare R2", backups + " bản sao lưu", "Lịch sử dump nén .sql.gz trên S3 R2", "BACKUP R2", TONE_EMERALD, "/admin/backups")
        );

        sections.add(OverviewSection.builder()
                .key("admin_staff_dist").title("Cơ cấu Nhân sự & Đối tượng Hệ thống")
                .description("Tổng hợp nhân lực nội bộ và tài khoản khách hàng toàn hệ thống").items(staffItems).build());
        sections.add(OverviewSection.builder()
                .key("admin_ops_infra").title("Quản trị Vận hành, Tài chính & Hệ sinh thái AI/R2")
                .description("Tổng hợp các phân hệ cốt lõi thuộc quyền quản trị Admin").items(systemItems).build());
    }

    private void buildBranchManagerOverview(
            User user,
            DashboardStatsResponse orders,
            List<OverviewCard> cards,
            List<OverviewSection> sections
    ) {
        Integer provId = user != null ? user.getManagedProvinceId() : null;
        List<Warehouse> branchWarehouses = provId != null ? warehouseRepository.findByProvinceId(provId) : Collections.emptyList();
        Set<Long> branchWhIds = branchWarehouses.stream().map(Warehouse::getId).collect(Collectors.toSet());
        List<User> branchStaff = provId != null ? userRepository.findByManagedProvinceId(provId) : Collections.emptyList();
        List<Truck> branchTrucks = truckRepository.findAll().stream()
                .filter(t -> t.getCurrentWarehouse() != null && branchWhIds.contains(t.getCurrentWarehouse().getId()))
                .toList();
        List<PostOfficeSupplyInventory> branchSupplies = postOfficeSupplyInventoryRepository.findAll().stream()
                .filter(s -> s.getPostOfficeId() != null && branchWhIds.contains(s.getPostOfficeId()))
                .toList();
        int totalSupplyQty = branchSupplies.stream().mapToInt(s -> s.getQuantity() != null ? s.getQuantity() : 0).sum();
        List<DispatchOrder> branchDispatches = dispatchOrderRepository.findAll().stream()
                .filter(d -> (d.getOriginWarehouse() != null && branchWhIds.contains(d.getOriginWarehouse().getId()))
                        || (d.getDestWarehouse() != null && branchWhIds.contains(d.getDestWarehouse().getId())))
                .toList();

        cards.add(card("branch_orders", "Đơn hàng Chi nhánh", String.valueOf(orders.getTotalOrders()), BigDecimal.valueOf(orders.getTotalOrders()),
                "đơn", String.format("Thành công: %d | Thất bại/Hoàn: %d", orders.getDeliveredOrders(), orders.getFailedOrders()), ICON_PACKAGE, TONE_BLUE, ROUTE_ORDERS));
        cards.add(card("branch_warehouses", "Bưu cục trực thuộc Tỉnh", String.valueOf(branchWarehouses.size()), BigDecimal.valueOf(branchWarehouses.size()),
                "bưu cục", "Số điểm khai thác trong tỉnh quản lý", ICON_BUILDING, TONE_CYAN, ROUTE_WAREHOUSES));
        cards.add(card("branch_staff", "Nhân sự Chi nhánh", String.valueOf(branchStaff.size()), BigDecimal.valueOf(branchStaff.size()),
                UNIT_STAFF, "Shipper, Thủ kho & Quản lý bưu cục", ICON_USERS, TONE_INDIGO, ROUTE_STAFF));
        cards.add(card("branch_trucks", "Đội xe tải Chi nhánh", String.valueOf(branchTrucks.size()), BigDecimal.valueOf(branchTrucks.size()),
                "xe", String.format("%d lệnh điều vận liên quan", branchDispatches.size()), ICON_TRUCK, TONE_PURPLE, ROUTE_TRUCKS));
        cards.add(card("branch_supplies", "Vật tư cấp tại các Bưu cục", String.valueOf(totalSupplyQty), BigDecimal.valueOf(totalSupplyQty),
                UNIT_SUPPLY, branchSupplies.size() + " dòng tồn kho vật tư bưu cục", ICON_BOXES, TONE_AMBER, ROUTE_PO_ASSETS));
        cards.add(card("branch_revenue", "Doanh thu cước Chi nhánh", fmtMoney(orders.getTotalShippingFee()), orders.getTotalShippingFee(),
                "VNĐ", "Tổng COD đã thu: " + fmtMoney(orders.getTotalCodCollected()), ICON_DOLLAR, TONE_EMERALD, ROUTE_ORDERS));

        List<OverviewItem> whItems = branchWarehouses.stream().limit(6)
                .map(w -> item(w.getName(), w.getType(), w.getAddress(), Boolean.TRUE.equals(w.getIsActive()) ? "HOẠT ĐỘNG" : "TẠM DỪNG",
                        Boolean.TRUE.equals(w.getIsActive()) ? TONE_EMERALD : "red", ROUTE_WAREHOUSES))
                .toList();
        sections.add(OverviewSection.builder()
                .key("branch_pos").title("Danh sách Bưu cục & Hub thuộc Chi nhánh")
                .description("Các điểm giao dịch và khai thác trực thuộc chi nhánh quản lý").items(whItems).build());
    }

    private void buildPostOfficeOverview(
            User user,
            DashboardStatsResponse orders,
            List<OverviewCard> cards,
            List<OverviewSection> sections
    ) {
        Long poId = user != null ? user.getAssignedPostOfficeId() : null;
        if (poId == null) {
            appendPostOfficeOverviewData(orders, Collections.emptyList(), Collections.emptyList(),
                    0L, Collections.emptyList(), Collections.emptyList(), 0L, 0L, 0L, cards, sections);
            return;
        }
        List<PostOfficeSupplyInventory> poSupplies = postOfficeSupplyInventoryRepository.findByPostOfficeIdOrderByItemNameAsc(poId);
        List<User> poStaff = userRepository.findByAssignedPostOfficeId(poId);
        long checkedInToday = attendanceRecordRepository.findByWarehouseIdAndWorkDateOrderByCheckInTimeDesc(poId, LocalDate.now()).size();
        List<Truck> poTrucks = truckRepository.findByCurrentWarehouseIdOrderByCreatedAtDesc(poId);
        List<MasterBag> poBags = masterBagRepository.findByOriginWarehouseIdOrderByCreatedAtDesc(poId);
        long outgoingDo = dispatchOrderRepository.findByOriginWarehouseIdOrderByCreatedAtDesc(poId).size();
        long incomingDo = dispatchOrderRepository.findByDestWarehouseIdOrderByCreatedAtDesc(poId).size();
        long poTickets = supplyTicketRepository.findByWarehouseIdOrderByCreatedAtDesc(poId).size();
        appendPostOfficeOverviewData(orders, poSupplies, poStaff, checkedInToday, poTrucks, poBags,
                outgoingDo, incomingDo, poTickets, cards, sections);
    }

    private void appendPostOfficeOverviewData(
            DashboardStatsResponse orders,
            List<PostOfficeSupplyInventory> poSupplies,
            List<User> poStaff,
            long checkedInToday,
            List<Truck> poTrucks,
            List<MasterBag> poBags,
            long outgoingDo,
            long incomingDo,
            long poTickets,
            List<OverviewCard> cards,
            List<OverviewSection> sections
    ) {
        long totalSuppliesQty = poSupplies.stream().mapToLong(s -> s.getQuantity() != null ? s.getQuantity() : 0).sum();
        long readyTrucks = poTrucks.stream().filter(t -> STATUS_AT_WAREHOUSE.equalsIgnoreCase(t.getStatus())).count();
        long sealedBags = poBags.stream().filter(b -> STATUS_SEALED.equalsIgnoreCase(b.getStatus())).count();

        cards.add(card("po_orders", "Đơn bưu cục đã tiếp nhận", String.valueOf(orders.getTotalOrders()), BigDecimal.valueOf(orders.getTotalOrders()),
                "đơn", String.format("Chờ lấy/tồn kho: %d | Đang luân chuyển: %d", orders.getCreatedOrders(), orders.getInTransitOrders()),
                ICON_PACKAGE, TONE_BLUE, ROUTE_ORDERS));
        cards.add(card("po_delivered", "Đơn giao thành công", String.valueOf(orders.getDeliveredOrders()), BigDecimal.valueOf(orders.getDeliveredOrders()),
                "đơn", String.format("Tỷ lệ phát thành công: %.1f%%", orders.getSuccessRate()), ICON_CHECK, TONE_EMERALD, ROUTE_ORDERS));
        cards.add(card("po_failed", "Giao thất bại & Chuyển hoàn", String.valueOf(orders.getFailedOrders()), BigDecimal.valueOf(orders.getFailedOrders()),
                "đơn", "Cần xử lý phát lại hoặc hoàn Shop", ICON_ALERT, "red", ROUTE_ORDERS));
        cards.add(card("po_supplies", "Vật tư được cấp cho Bưu cục", String.valueOf(totalSuppliesQty), BigDecimal.valueOf(totalSuppliesQty),
                UNIT_SUPPLY, String.format("%d loại vật tư | %d phiếu cấp/thu hồi", poSupplies.size(), poTickets), ICON_BOXES, TONE_AMBER, ROUTE_PO_ASSETS));
        cards.add(card("po_staff", "Nhân viên thuộc Bưu cục", String.valueOf(poStaff.size()), BigDecimal.valueOf(poStaff.size()),
                UNIT_STAFF, String.format("Chấm công hôm nay: %d người", checkedInToday), ICON_USERS, TONE_INDIGO, ROUTE_STAFF));
        cards.add(card("po_trucks", "Xe tải tại Bưu cục", String.valueOf(poTrucks.size()), BigDecimal.valueOf(poTrucks.size()),
                "xe", String.format("Sẵn sàng tại kho: %d | DO đi/đến: %d/%d", readyTrucks, outgoingDo, incomingDo), ICON_TRUCK, TONE_PURPLE, ROUTE_TRUCKS));
        cards.add(card("po_bags", "Bao tải Master Bag (Gốc)", String.valueOf(poBags.size()), BigDecimal.valueOf(poBags.size()),
                "bao", String.format("Đang kẹp seal chờ xe: %d bao", sealedBags), ICON_LAYERS, TONE_CYAN, ROUTE_BAGS));
        cards.add(card("po_cod", "Tiền COD đã thu tại Bưu cục", fmtMoney(orders.getTotalCodCollected()), orders.getTotalCodCollected(),
                "VNĐ", "Doanh thu cước: " + fmtMoney(orders.getTotalShippingFee()), ICON_DOLLAR, TONE_EMERALD, ROUTE_SHIPPER_TASKS));

        List<OverviewItem> supplyItems = poSupplies.isEmpty()
                ? List.of(item("Chưa có vật tư cấp phát", "0", "Liên hệ Kho vật tư trung tâm để tạo phiếu xuất", "TRỐNG", TONE_AMBER, ROUTE_PO_ASSETS))
                : poSupplies.stream().limit(8).map(this::mapSupplyAssetItem).toList();

        Map<String, Long> poRoleCounts = countUsersByRole(poStaff);
        List<OverviewItem> poStaffAndTruckItems = List.of(
                item("Bưu tá (Shipper) bưu cục", poRoleCounts.getOrDefault(ROLE_SHIPPER, 0L) + UNIT_PERSON_SUFFIX, "Phụ trách lấy & phát hàng Last-Mile", "SHIPPER", TONE_BLUE, ROUTE_STAFF),
                item("Nhân viên kho & Quản lý bưu cục", (poRoleCounts.getOrDefault(ROLE_WAREHOUSE_STAFF, 0L) + poRoleCounts.getOrDefault(ROLE_POST_OFFICE_MANAGER, 0L)) + UNIT_PERSON_SUFFIX, "Chia chọn, đóng bao & kiểm soát bưu cục", "KHO/QL", TONE_INDIGO, ROUTE_STAFF),
                item("Lệnh điều vận xe tải đi / đến bưu cục", outgoingDo + " đi / " + incomingDo + " đến", "Theo dõi bàn giao bao tải giữa các bưu cục", "TMS DO", TONE_PURPLE, ROUTE_DISPATCH),
                item("Đội xe đóng tại bưu cục", poTrucks.size() + " xe tải", poTrucks.stream().limit(3).map(Truck::getLicensePlate).collect(Collectors.joining(", ")), "ĐỘI XE", TONE_CYAN, ROUTE_TRUCKS)
        );

        sections.add(OverviewSection.builder()
                .key("po_supply_list").title("Chi tiết Vật tư được cấp tại Bưu cục")
                .description("Số lượng tem nhiệt, seal kẹp chì, bao tải và vật tư đóng gói hiện có tại bưu cục").items(supplyItems).build());
        sections.add(OverviewSection.builder()
                .key("po_staff_trucks").title("Cơ cấu Nhân sự, Xe tải & Điều vận Bưu cục")
                .description("Nhân lực và phương tiện trực thuộc bưu cục đang quản lý").items(poStaffAndTruckItems).build());
    }

    private void buildAccountantOverview(
            CustomUserDetails currentUser,
            DashboardStatsResponse orders,
            LocalDate startDate,
            LocalDate endDate,
            List<OverviewCard> cards,
            List<OverviewSection> sections
    ) {
        AccountantDashboardResponse treasury = safeAccountantDashboard(currentUser, startDate, endDate);
        BigDecimal cash = safeBigDecimal(treasury != null ? treasury.getAllTimeCompanyCash() : null);
        BigDecimal equity = safeBigDecimal(treasury != null ? treasury.getCompanyEquityCash() : null);
        BigDecimal codHolding = safeBigDecimal(treasury != null ? treasury.getAllTimeCodHoldingForMerchants() : null);
        long pendingVouchers = treasury != null ? treasury.getPendingVouchersCount() : paymentVoucherRepository.countByStatus("PENDING");
        long pendingPayrolls = treasury != null ? treasury.getPendingPayrollCount() : payrollRecordRepository.countByStatus("PENDING_ACCOUNTANT_APPROVAL");
        BigDecimal totalWithdrawn = safeBigDecimal(walletTransactionRepository.sumWithdrawalsBetween(
                LocalDateTime.of(2000, 1, 1, 0, 0),
                LocalDateTime.of(2099, 12, 31, 23, 59, 59)
        ));
        long withdrawalCount = walletTransactionRepository.findByTransactionTypeOrderByCreatedAtDesc("WITHDRAWAL").size();
        BigDecimal pendingReconcil = safeBigDecimal(reconciliationSheetRepository.sumPendingReconciliations());

        cards.add(card("acc_cash", "Tiền thực tế Công ty nắm giữ", fmtMoney(cash), cash, "VNĐ",
                "Tiền thuần của công ty: " + fmtMoney(equity), ICON_WALLET, TONE_EMERALD, ROUTE_ACCOUNTANT));
        cards.add(card("acc_cod_hold", "COD đang giữ hộ trả Shop", fmtMoney(codHolding), codHolding, "VNĐ",
                "Đối soát chờ thanh toán: " + fmtMoney(pendingReconcil), ICON_DOLLAR, TONE_AMBER, ROUTE_BILLING));
        cards.add(card("acc_withdrawals", "Tổng Lịch sử Rút tiền Ví", fmtMoney(totalWithdrawn), totalWithdrawn, "VNĐ",
                withdrawalCount + " giao dịch rút về ngân hàng", ICON_CHECK, TONE_BLUE, ROUTE_ACCOUNTANT));
        cards.add(card("acc_pending", "Hồ sơ Kế toán chờ duyệt", String.valueOf(pendingVouchers + pendingPayrolls),
                BigDecimal.valueOf(pendingVouchers + pendingPayrolls), "hồ sơ",
                pendingVouchers + " phiếu thu/chi · " + pendingPayrolls + " bảng lương 3P", ICON_ALERT, "red", ROUTE_ACCOUNTANT));
        cards.add(card("acc_orders", "Tổng đơn & Doanh thu cước", fmtMoney(orders.getTotalShippingFee()), orders.getTotalShippingFee(),
                "VNĐ", orders.getDeliveredOrders() + "/" + orders.getTotalOrders() + " đơn thành công", ICON_PACKAGE, TONE_INDIGO, ROUTE_ORDERS));

        sections.add(OverviewSection.builder()
                .key("acc_summary").title("Phân hệ Kế toán Đang Quản lý")
                .description("Truy cập nhanh các nghiệp vụ ngân quỹ, phiếu thu chi, lương 3P và rút tiền")
                .items(List.of(
                        item("Ngân quỹ & Thống kê Thu Chi Real DB", fmtMoney(cash), "Theo dõi lãi/lỗ kỳ và dòng tiền toàn thời gian", "TÀI CHÍNH", TONE_EMERALD, ROUTE_ACCOUNTANT),
                        item("Quản lý Lịch sử Rút tiền (Ngày/Tháng/Năm)", withdrawalCount + " lượt rút", "Tổng tiền rút: " + fmtMoney(totalWithdrawn), "RÚT TIỀN", TONE_BLUE, ROUTE_ACCOUNTANT),
                        item("Bảng kê Lương 3P chờ duyệt chi", pendingPayrolls + " bảng lương", "Duyệt tự động trừ quỹ & cộng thẳng ví nhân viên", "LƯƠNG 3P", TONE_PURPLE, "/payroll/hub-approval"),
                        item("Phiếu Thu - Chi nội bộ chờ xử lý", pendingVouchers + UNIT_TICKET_SUFFIX, "Chờ kế toán phê duyệt giải ngân", "VOUCHER", TONE_AMBER, "/vouchers/management")
                )).build());
    }

    private void buildInventoryOverview(List<OverviewCard> cards, List<OverviewSection> sections) {
        SupplyDto.DashboardStats stats = safeSupplyStats();
        long whCount = stats != null ? stats.getTotalWarehouses() : supplyWarehouseRepository.count();
        long itemsCount = stats != null ? stats.getTotalItems() : 0L;
        long inStock = stats != null ? stats.getTotalInStock() : 0L;
        long deployed = stats != null ? stats.getTotalDeployedAssets() : 0L;
        long damaged = stats != null ? stats.getTotalDamaged() : 0L;
        long pendingRecalls = stats != null ? stats.getPendingRecallTickets() : equipmentRecallTicketRepository.countByStatus("CHO_THU_HOI");
        BigDecimal scrapRev = safeBigDecimal(stats != null ? stats.getTotalScrapRevenue() : null);

        cards.add(card("inv_wh", "Kho Vật tư Quản lý", String.valueOf(whCount), BigDecimal.valueOf(whCount),
                "kho", itemsCount + " mã danh mục vật tư bưu chính", ICON_BUILDING, TONE_BLUE, "/wms/supplies?tab=WAREHOUSES"));
        cards.add(card("inv_stock", "Tồn kho Vật tư Khả dụng", String.valueOf(inStock), BigDecimal.valueOf(inStock),
                UNIT_SUPPLY, "Sẵn sàng cấp phát xuống các bưu cục", ICON_BOXES, TONE_EMERALD, "/wms/supplies?tab=INVENTORY"));
        cards.add(card("inv_deployed", "Vật tư đang cấp cho Bưu cục", String.valueOf(deployed), BigDecimal.valueOf(deployed),
                UNIT_SUPPLY, "Đang lưu hành tại hệ thống bưu cục/Hub", "shield", TONE_CYAN, ROUTE_PO_ASSETS));
        cards.add(card("inv_damaged", "Vật tư hỏng & Phiếu thu hồi", String.valueOf(damaged), BigDecimal.valueOf(damaged),
                UNIT_SUPPLY, pendingRecalls + " phiếu thu hồi đồ hỏng | Phế liệu: " + fmtMoney(scrapRev), ICON_ALERT, "red", "/wms/supplies?tab=DAMAGED_SUPPLIES"));

        sections.add(OverviewSection.builder()
                .key("inv_ops").title("Tác nghiệp Kho Vật tư & Thiết bị")
                .description("Các luồng xuất nhập, cấp phát bưu cục và thu hồi vật tư hỏng")
                .items(List.of(
                        item("Phiếu Xuất / Nhập Kho Vật tư", (stats != null ? stats.getTotalImportTickets() + stats.getTotalExportTickets() : 0) + UNIT_TICKET_SUFFIX, "Nhập từ NCC & xuất cấp bưu cục", "PHIẾU KHO", TONE_BLUE, "/wms/supplies?tab=TICKETS"),
                        item("Phiếu Thu hồi Đồ hỏng chờ xử lý", pendingRecalls + UNIT_TICKET_SUFFIX, "Thu hồi thiết bị hỏng từ các bưu cục", "THU HỒI", TONE_AMBER, "/wms/supplies?tab=RECALL_TICKETS"),
                        item("Doanh thu Thanh lý Phế liệu", fmtMoney(scrapRev), "Gửi kế toán duyệt thu tiền vào ngân quỹ", "PHẾ LIỆU", TONE_EMERALD, "/wms/supplies?tab=SCRAP_SALES")
                )).build());
    }

    private void buildDriverOverview(User user, List<OverviewCard> cards, List<OverviewSection> sections) {
        Long driverId = user != null ? user.getId() : -1L;
        List<Truck> myTrucks = truckRepository.findByCurrentDriverId(driverId);
        List<DispatchOrder> myDispatches = dispatchOrderRepository.findByDriverIdOrderByCreatedAtDesc(driverId);
        long activeDo = myDispatches.stream().filter(d -> STATUS_IN_TRANSIT.equalsIgnoreCase(d.getStatus()) || STATUS_PICKED_UP.equalsIgnoreCase(d.getStatus())).count();
        long completedDo = myDispatches.stream().filter(d -> "COMPLETED".equalsIgnoreCase(d.getStatus())).count();
        long totalBags = myDispatches.stream().mapToLong(d -> d.getTotalBags() != null ? d.getTotalBags() : 0).sum();
        BigDecimal walletBal = merchantWalletRepository.findByMerchantId(driverId).map(MerchantWallet::getAvailableBalance).orElse(BigDecimal.ZERO);
        LocalDate startOfMonth = LocalDate.now().withDayOfMonth(1);
        long validAttendance = attendanceRecordRepository.countByUserIdAndWorkDateBetweenAndStatusIn(driverId, startOfMonth, LocalDate.now(), VALID_ATTENDANCE_STATUSES);

        String plateText = myTrucks.isEmpty() ? "Chưa gán xe" : myTrucks.get(0).getLicensePlate();
        cards.add(card("drv_truck", "Xe tải đang phụ trách", plateText, BigDecimal.valueOf(myTrucks.size()),
                "xe", myTrucks.isEmpty() ? "Liên hệ điều phối để nhận xe" : myTrucks.get(0).getTruckType(), ICON_TRUCK, TONE_BLUE, ROUTE_DRIVER));
        cards.add(card("drv_dispatches", "Lệnh điều vận xe (DO)", String.valueOf(myDispatches.size()), BigDecimal.valueOf(myDispatches.size()),
                "chuyến", String.format("Đang chạy: %d | Hoàn thành: %d", activeDo, completedDo), ICON_ROUTE, TONE_PURPLE, ROUTE_DRIVER));
        cards.add(card("drv_bags", "Tổng bao tải đã vận chuyển", String.valueOf(totalBags), BigDecimal.valueOf(totalBags),
                "bao tải", "Luân chuyển giữa các Hub & Bưu cục", ICON_LAYERS, TONE_AMBER, ROUTE_DISPATCH));
        cards.add(card("drv_wallet", "Số dư Ví & Công tháng này", fmtMoney(walletBal), walletBal,
                "VNĐ", "Ngày công hợp lệ tháng này: " + validAttendance + " ngày", ICON_WALLET, TONE_EMERALD, ROUTE_PAYROLL_MY));

        sections.add(OverviewSection.builder()
                .key("drv_tasks").title("Lệnh điều vận gần đây của Tài xế")
                .description("Theo dõi hành trình nạp bao và bàn giao kho đích")
                .items(myDispatches.stream().limit(5).map(d -> item(
                        d.getDispatchCode(),
                        (d.getOriginWarehouse() != null ? d.getOriginWarehouse().getName() : "Kho đi") + " → " + (d.getDestWarehouse() != null ? d.getDestWarehouse().getName() : "Kho đích"),
                        (d.getTotalBags() != null ? d.getTotalBags() : 0) + " bao tải",
                        d.getStatus(), TONE_BLUE, ROUTE_DRIVER
                )).toList()).build());
    }

    private void buildDispatcherOverview(DashboardStatsResponse orders, List<OverviewCard> cards, List<OverviewSection> sections) {
        List<Truck> trucks = truckRepository.findAll();
        long atWh = trucks.stream().filter(t -> STATUS_AT_WAREHOUSE.equalsIgnoreCase(t.getStatus())).count();
        long inTransitTrucks = trucks.stream().filter(t -> STATUS_IN_TRANSIT.equalsIgnoreCase(t.getStatus())).count();
        List<DispatchOrder> dispatches = dispatchOrderRepository.findAll();
        long activeDo = dispatches.stream().filter(d -> STATUS_IN_TRANSIT.equalsIgnoreCase(d.getStatus()) || STATUS_PICKED_UP.equalsIgnoreCase(d.getStatus())).count();
        long sealedBags = masterBagRepository.findByStatus(STATUS_SEALED).size();
        long carriers = carrierPartnerRepository.count();

        cards.add(card("disp_do", "Lệnh điều vận Xe tải (DO)", String.valueOf(dispatches.size()), BigDecimal.valueOf(dispatches.size()),
                "chuyến", activeDo + " chuyến đang chạy trên tuyến", ICON_ROUTE, TONE_BLUE, ROUTE_DISPATCH));
        cards.add(card("disp_trucks", "Đội Xe tải Mạng lưới", String.valueOf(trucks.size()), BigDecimal.valueOf(trucks.size()),
                "xe", String.format("Sẵn sàng: %d | Đang chạy: %d", atWh, inTransitTrucks), ICON_TRUCK, TONE_PURPLE, ROUTE_TRUCKS));
        cards.add(card("disp_bags", "Bao tải SEALED chờ xuất bến", String.valueOf(sealedBags), BigDecimal.valueOf(sealedBags),
                "bao", "Sẵn sàng nạp lên xe tải trung chuyển", ICON_LAYERS, TONE_AMBER, ROUTE_BAGS));
        cards.add(card("disp_carriers", "Đối tác 3PL & Đơn luân chuyển", String.valueOf(carriers), BigDecimal.valueOf(carriers),
                "đối tác", orders.getInTransitOrders() + " đơn đang luân chuyển liên kho", ICON_BUILDING, TONE_EMERALD, "/tms/carriers"));

        sections.add(OverviewSection.builder()
                .key("disp_quick").title("Điều phối Trung chuyển (Middle-Mile)")
                .description("Theo dõi điều hành tuyến trục và đối tác vận tải").items(List.of(
                        item("Lập & Giám sát Lệnh điều vận DO", dispatches.size() + " lệnh", activeDo + " lệnh đang chạy thực tế", "TMS", TONE_BLUE, ROUTE_DISPATCH),
                        item("Tối ưu Tuyến đường VRP", "AI Route Solver", "Sắp xếp điểm giao tiết kiệm quãng đường", "VRP", TONE_PURPLE, "/tms/route-optimizer")
                )).build());
    }

    private void buildShipperOverview(User user, DashboardStatsResponse orders, List<OverviewCard> cards, List<OverviewSection> sections) {
        Long shipperId = user != null ? user.getId() : -1L;
        List<ShipperCashSubmission> submissions = shipperCashSubmissionRepository.findByShipperIdOrderByCreatedAtDesc(shipperId);
        BigDecimal submittedCash = submissions.stream()
                .filter(s -> "CONFIRMED".equalsIgnoreCase(s.getStatus()) || "APPROVED".equalsIgnoreCase(s.getStatus()))
                .map(s -> safeBigDecimal(s.getTotalAmount()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal walletBal = merchantWalletRepository.findByMerchantId(shipperId).map(MerchantWallet::getAvailableBalance).orElse(BigDecimal.ZERO);
        long validAttendance = attendanceRecordRepository.countByUserIdAndWorkDateBetweenAndStatusIn(shipperId, LocalDate.now().withDayOfMonth(1), LocalDate.now(), VALID_ATTENDANCE_STATUSES);

        cards.add(card("shipper_orders", "Tổng đơn được phân công", String.valueOf(orders.getTotalOrders()), BigDecimal.valueOf(orders.getTotalOrders()),
                "đơn", String.format("Đang giao/lấy: %d", orders.getDeliveringOrders() + orders.getCreatedOrders()), ICON_PACKAGE, TONE_BLUE, ROUTE_SHIPPER_TASKS));
        cards.add(card("shipper_delivered", "Đơn giao thành công", String.valueOf(orders.getDeliveredOrders()), BigDecimal.valueOf(orders.getDeliveredOrders()),
                "đơn", String.format("Tỷ lệ thành công: %.1f%% | Thất bại/Hoàn: %d", orders.getSuccessRate(), orders.getFailedOrders()), ICON_CHECK, TONE_EMERALD, ROUTE_SHIPPER_TASKS));
        cards.add(card("shipper_cod", "COD đã thu & Quyết toán ca", fmtMoney(orders.getTotalCodCollected()), orders.getTotalCodCollected(),
                "VNĐ", "Đã nộp bưu cục: " + fmtMoney(submittedCash), ICON_DOLLAR, TONE_AMBER, ROUTE_SHIPPER_TASKS));
        cards.add(card("shipper_wallet", "Ví Cá nhân & Ngày công", fmtMoney(walletBal), walletBal,
                "VNĐ", "Công chấm tháng này: " + validAttendance + " ngày", ICON_WALLET, TONE_PURPLE, ROUTE_PAYROLL_MY));

        sections.add(OverviewSection.builder()
                .key("shipper_quick").title("Tác nghiệp Bưu tá Last-Mile")
                .description("Truy cập nhanh tác vụ giao/hoàn hàng, VRP và bảng lương 3P cá nhân").items(List.of(
                        item("Cổng Tác nghiệp Bưu tá (POD / VietQR / Hoàn hàng)", (orders.getDeliveringOrders() + orders.getCreatedOrders()) + " đơn chờ xử lý", "Chụp POD GPS, thu COD VietQR & hoàn đơn 3 lần thất bại", "LAST-MILE", TONE_BLUE, ROUTE_SHIPPER_TASKS),
                        item("Phiếu lương 3P & Ví thu nhập cá nhân", fmtMoney(walletBal), "Tiền lương được kế toán duyệt sẽ tự động cộng vào ví", "LƯƠNG 3P", TONE_EMERALD, ROUTE_PAYROLL_MY)
                )).build());
    }

    private void buildSecurityOverview(User user, DashboardStatsResponse orders, List<OverviewCard> cards, List<OverviewSection> sections) {
        Long poId = user != null ? user.getAssignedPostOfficeId() : null;
        long todayAttendance = poId != null
                ? attendanceRecordRepository.findByWarehouseIdAndWorkDateOrderByCheckInTimeDesc(poId, LocalDate.now()).size()
                : 0L;
        long poStaffCount = poId != null ? userRepository.findByAssignedPostOfficeId(poId).size() : 0L;
        List<Truck> poTrucks = poId != null ? truckRepository.findByCurrentWarehouseIdOrderByCreatedAtDesc(poId) : Collections.emptyList();
        long bagCount = poId != null ? masterBagRepository.findByOriginWarehouseIdOrderByCreatedAtDesc(poId).size() : 0L;

        cards.add(card("sec_att", "Chấm công tại Bưu cục hôm nay", String.valueOf(todayAttendance), BigDecimal.valueOf(todayAttendance),
                "lượt", "Trên tổng số " + poStaffCount + " nhân sự thuộc bưu cục", ICON_USERS, TONE_BLUE, "/profile"));
        cards.add(card("sec_trucks", "Xe tải tại Cổng / Bãi kho", String.valueOf(poTrucks.size()), BigDecimal.valueOf(poTrucks.size()),
                "xe", "Kiểm soát ra vào phương tiện trung chuyển", ICON_TRUCK, TONE_PURPLE, ROUTE_DISPATCH));
        cards.add(card("sec_bags", "Bao tải niêm phong xuất kho", String.valueOf(bagCount), BigDecimal.valueOf(bagCount),
                "bao", "Đơn hàng phạm vi bưu cục: " + orders.getTotalOrders(), "shield", TONE_EMERALD, ROUTE_BAGS));

        sections.add(OverviewSection.builder()
                .key("sec_log").title("Nhật ký An ninh Bưu cục hôm nay")
                .description("Theo dõi nhân sự ra vào ca trực và niêm phong vận chuyển").items(List.of(
                        item("Quân số đã điểm danh FaceID/GPS hôm nay", todayAttendance + " / " + poStaffCount + " nhân sự", "Dữ liệu chấm công thời gian thực tại kho", "AN NINH", TONE_EMERALD, "/profile"),
                        item("Kiểm soát phương tiện & bao kẹp chì", poTrucks.size() + " xe · " + bagCount + " bao tải", "Đối chiếu seal niêm phong khi xe xuất bến", "NIÊM PHONG", TONE_BLUE, ROUTE_DISPATCH)
                )).build());
    }

    private void buildMerchantOverview(User user, DashboardStatsResponse orders, List<OverviewCard> cards, List<OverviewSection> sections) {
        Long merchantId = user != null ? user.getId() : -1L;
        MerchantWallet wallet = merchantWalletRepository.findByMerchantId(merchantId).orElse(null);
        BigDecimal avail = wallet != null ? safeBigDecimal(wallet.getAvailableBalance()) : BigDecimal.ZERO;
        BigDecimal holding = wallet != null ? safeBigDecimal(wallet.getHoldingCodBalance()) : BigDecimal.ZERO;
        BigDecimal withdrawn = wallet != null ? safeBigDecimal(wallet.getTotalWithdrawn()) : BigDecimal.ZERO;
        var sheetsPage = reconciliationSheetRepository.findByMerchantIdOrderByCreatedAtDesc(merchantId, org.springframework.data.domain.PageRequest.of(0, 1));
        long sheetsCount = sheetsPage != null ? sheetsPage.getTotalElements() : 0L;

        cards.add(card("merchant_orders", "Tổng Đơn hàng của Shop", String.valueOf(orders.getTotalOrders()), BigDecimal.valueOf(orders.getTotalOrders()),
                "đơn", String.format("Thành công: %d (%.1f%%) | Đang giao: %d", orders.getDeliveredOrders(), orders.getSuccessRate(), orders.getDeliveringOrders() + orders.getInTransitOrders()),
                ICON_PACKAGE, TONE_BLUE, ROUTE_ORDERS));
        cards.add(card("merchant_wallet", "Số dư Ví khả dụng (Rút ngay)", fmtMoney(avail), avail,
                "VNĐ", "Sẵn sàng rút về tài khoản ngân hàng", ICON_WALLET, TONE_EMERALD, ROUTE_BILLING));
        cards.add(card("merchant_holding", "Tiền COD đang chờ Đối soát", fmtMoney(holding), holding,
                "VNĐ", sheetsCount + " bảng kê đối soát COD", ICON_DOLLAR, TONE_AMBER, ROUTE_BILLING));
        cards.add(card("merchant_withdrawn", "Tổng tiền đã rút từ Ví", fmtMoney(withdrawn), withdrawn,
                "VNĐ", "Tổng cước vận chuyển: " + fmtMoney(orders.getTotalShippingFee()), ICON_CHECK, TONE_PURPLE, ROUTE_BILLING));

        sections.add(OverviewSection.builder()
                .key("merchant_summary").title("Tài chính & Vận đơn Chủ Shop")
                .description("Quản lý tạo đơn, đối soát tiền thu hộ COD và rút tiền ví Shop").items(List.of(
                        item("Đơn hoàn / Giao thất bại cần chú ý", orders.getFailedOrders() + " đơn", "Kiểm tra lý do giao thất bại hoặc nhận hàng hoàn", "CẢNH BÁO", orders.getFailedOrders() > 0 ? "red" : TONE_EMERALD, ROUTE_ORDERS),
                        item("Đối soát COD & Rút tiền về Ngân hàng", fmtMoney(avail) + " khả dụng", "Đã rút lũy kế: " + fmtMoney(withdrawn), "VÍ SHOP", TONE_EMERALD, ROUTE_BILLING)
                )).build());
    }

    private User resolveUser(CustomUserDetails currentUser) {
        if (currentUser == null || currentUser.getId() == null) return null;
        return userRepository.findById(currentUser.getId()).orElse(currentUser.getUser());
    }

    private Set<String> extractRoles(User user, CustomUserDetails currentUser) {
        LinkedHashSet<String> roles = new LinkedHashSet<>();
        if (user != null && user.getRoles() != null) {
            user.getRoles().forEach(r -> roles.add(r.getRoleName().toUpperCase()));
        } else if (currentUser != null && currentUser.getAuthorities() != null) {
            currentUser.getAuthorities().forEach(a -> roles.add(a.getAuthority().toUpperCase()));
        }
        if (roles.isEmpty()) roles.add(ROLE_MERCHANT);
        return roles;
    }

    private String resolvePrimaryRole(Set<String> roleSet) {
        for (String role : ROLE_PRIORITY) {
            if (roleSet.contains(role)) {
                return role;
            }
        }
        return ROLE_MERCHANT;
    }

    private boolean isInternalEmployee(User u) {
        if (u.getRoles() == null || u.getRoles().isEmpty()) return false;
        return u.getRoles().stream().anyMatch(r -> !ROLE_MERCHANT.equalsIgnoreCase(r.getRoleName()));
    }

    private Map<String, Long> countUsersByRole(List<User> users) {
        Map<String, Long> counts = new HashMap<>();
        for (User u : users) {
            if (u.getRoles() == null) continue;
            for (Role r : u.getRoles()) {
                counts.merge(r.getRoleName().toUpperCase(), 1L, Long::sum);
            }
        }
        return counts;
    }

    private List<OverdueOrderItem> buildOverdueItems(
            CustomUserDetails currentUser,
            String cardKey,
            String cardTitle,
            List<OverviewCard> cards
    ) {
        List<Order> rawOverdue;
        try {
            rawOverdue = orderService.getOverdueOrdersForScope(currentUser);
            if (rawOverdue == null) {
                rawOverdue = Collections.emptyList();
            }
        } catch (Exception e) {
            log.warn("Không lấy được danh sách đơn quá hạn: {}", e.getMessage());
            rawOverdue = Collections.emptyList();
        }

        LocalDateTime now = LocalDateTime.now();
        Map<Long, String> poNames = new HashMap<>();
        List<OverdueOrderItem> items = rawOverdue.stream().map(o -> {
            long totalMinutes = o.getEstimatedDeliveryAt() != null
                    ? Math.max(1L, Duration.between(o.getEstimatedDeliveryAt(), now).toMinutes())
                    : 0L;
            String poName = null;
            if (o.getAssignedPostOfficeId() != null) {
                poName = poNames.computeIfAbsent(o.getAssignedPostOfficeId(),
                        id -> warehouseRepository.findById(id).map(Warehouse::getName).orElse("Bưu cục #" + id));
            }
            return OverdueOrderItem.builder()
                    .trackingCode(o.getTrackingCode())
                    .currentStatus(o.getCurrentStatus())
                    .receiverName(o.getReceiverName())
                    .receiverPhone(o.getReceiverPhone())
                    .receiverAddress(o.getReceiverAddress())
                    .assignedShipperName(o.getAssignedShipperName())
                    .assignedShipperPhone(o.getAssignedShipperPhone())
                    .postOfficeName(poName)
                    .estimatedDeliveryAt(o.getEstimatedDeliveryAt())
                    .overdueHours(totalMinutes / 60)
                    .overdueMinutes(totalMinutes % 60)
                    .codAmount(safeBigDecimal(o.getCodAmount()))
                    .build();
        }).toList();

        String subtitle = items.isEmpty()
                ? "Tất cả đơn đang vận chuyển đều đúng hạn SLA"
                : String.format("%d đơn quá hạn cần đôn đốc giao ngay", items.size());
        cards.add(card(cardKey, cardTitle, String.valueOf(items.size()), BigDecimal.valueOf(items.size()),
                "đơn", subtitle, ICON_ALERT, items.isEmpty() ? TONE_EMERALD : "red", "#overdue-alerts"));
        return items;
    }

    private DashboardStatsResponse safeOrderStats(CustomUserDetails currentUser, LocalDate startDate, LocalDate endDate) {
        try {
            DashboardStatsResponse res = orderService.getDashboardStats(currentUser, startDate, endDate);
            if (res != null) return res;
        } catch (Exception e) {
            log.warn("Không lấy được orderStats cho role overview: {}", e.getMessage());
        }
        return DashboardStatsResponse.builder()
                .totalCodCollected(BigDecimal.ZERO).totalShippingFee(BigDecimal.ZERO).build();
    }

    private AccountantDashboardResponse safeAccountantDashboard(CustomUserDetails currentUser, LocalDate startDate, LocalDate endDate) {
        try {
            return payrollService.getAccountantDashboard(startDate, endDate, currentUser);
        } catch (Exception e) {
            log.warn("Không lấy được treasury stats: {}", e.getMessage());
            return null;
        }
    }

    private SupplyDto.DashboardStats safeSupplyStats() {
        try {
            return supplyService.getDashboardStats();
        } catch (Exception e) {
            log.warn("Không lấy được supply stats: {}", e.getMessage());
            return null;
        }
    }

    private OverviewCard card(String key, String title, String value, BigDecimal num, String unit, String subtitle, String icon, String tone, String route) {
        return OverviewCard.builder()
                .key(key).title(title).value(value).numericValue(num != null ? num : BigDecimal.ZERO)
                .unit(unit).subtitle(subtitle).icon(icon).tone(tone).route(route)
                .build();
    }

    private OverviewItem item(String label, String value, String subtext, String badge, String tone, String route) {
        return OverviewItem.builder()
                .label(label).value(value).subtext(subtext).badge(badge).tone(tone).route(route)
                .build();
    }

    private OverviewItem mapSupplyAssetItem(PostOfficeSupplyInventory s) {
        int qty = s.getQuantity() != null ? s.getQuantity() : 0;
        String unit = s.getUnit() != null ? s.getUnit() : "cái";
        String badge = qty > 0 ? "SẴN SÀNG" : "HẾT";
        String tone = qty > 10 ? TONE_EMERALD : TONE_AMBER;
        return item(
                s.getItemName(),
                qty + " " + unit,
                "Mã: " + s.getItemCode() + " · Nhóm: " + s.getCategory(),
                badge,
                tone,
                ROUTE_PO_ASSETS
        );
    }

    private BigDecimal safeBigDecimal(BigDecimal val) {
        return val != null ? val : BigDecimal.ZERO;
    }

    private String fmtMoney(BigDecimal val) {
        BigDecimal safe = safeBigDecimal(val);
        NumberFormat nf = NumberFormat.getNumberInstance(Locale.forLanguageTag("vi-VN"));
        nf.setMaximumFractionDigits(0);
        return nf.format(safe) + " đ";
    }
}
