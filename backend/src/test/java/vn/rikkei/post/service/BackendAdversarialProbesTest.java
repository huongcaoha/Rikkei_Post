package vn.rikkei.post.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.IncorrectResultSizeDataAccessException;
import org.springframework.security.access.AccessDeniedException;
import vn.rikkei.post.controller.ShipmentManifestController;
import vn.rikkei.post.dto.dispatch.CreateDispatchOrderRequest;
import vn.rikkei.post.dto.tms.ManifestResponse;
import vn.rikkei.post.dto.wms.AddBagItemRequest;
import vn.rikkei.post.dto.wms.CreateMasterBagRequest;
import vn.rikkei.post.dto.wms.MasterBagResponse;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.kafka.MasterBagKafkaProducer;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.impl.DispatchServiceImpl;
import vn.rikkei.post.service.impl.MasterBagServiceImpl;

import java.math.BigDecimal;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BackendAdversarialProbesTest {

    @Mock private MasterBagRepository masterBagRepository;
    @Mock private BagItemRepository bagItemRepository;
    @Mock private WarehouseRepository warehouseRepository;
    @Mock private OrderRepository orderRepository;
    @Mock private OrderTrackingLogRepository trackingLogRepository;
    @Mock private UserRepository userRepository;
    @Mock private ShipmentManifestRepository manifestRepository;
    @Mock private WebSocketNotificationService webSocketNotificationService;
    @Mock private TruckRepository truckRepository;
    @Mock private MasterBagKafkaProducer kafkaProducer;
    @Mock private RedisService redisService;
    @Mock private DispatchOrderItemRepository dispatchOrderItemRepository;
    @Mock private DispatchOrderRepository dispatchOrderRepository;
    @Mock private ShipmentManifestService manifestService;

    private MasterBagServiceImpl masterBagService;
    private DispatchServiceImpl dispatchService;

    private Warehouse prideWh;
    private Warehouse hcmWh;
    private Warehouse hubHnWh;
    private User prideStaff;
    private User hanoiBranchMgr;
    private User unassignedStaff;

    @BeforeEach
    void setUp() {
        masterBagService = new MasterBagServiceImpl(
                masterBagRepository, bagItemRepository, warehouseRepository, orderRepository,
                trackingLogRepository, userRepository, manifestRepository, webSocketNotificationService,
                truckRepository, kafkaProducer, redisService, dispatchOrderItemRepository
        );
        dispatchService = new DispatchServiceImpl(
                dispatchOrderRepository, dispatchOrderItemRepository, masterBagRepository, bagItemRepository,
                warehouseRepository, userRepository, truckRepository, orderRepository,
                trackingLogRepository, webSocketNotificationService, redisService
        );

        prideWh = Warehouse.builder().id(2L).name("Bưu cục The Pride").code("WH_PRIDE").provinceId(1).type("SPOKE_POST_OFFICE").build();
        hcmWh = Warehouse.builder().id(5L).name("Bưu cục Tân Bình").code("WH_TB").provinceId(79).type("SPOKE_POST_OFFICE").build();
        hubHnWh = Warehouse.builder().id(10L).name("Kho Hub Hà Nội").code("WH_HUB_HN").provinceId(1).type("HUB").build();

        prideStaff = userWithRole(20L, "staff_pride", "ROLE_WAREHOUSE_STAFF", 2L, 1);
        hanoiBranchMgr = userWithRole(22L, "branch_hn", "ROLE_BRANCH_MANAGER", null, 1);
        unassignedStaff = userWithRole(23L, "staff_unassigned", "ROLE_WAREHOUSE_STAFF", null, 1);
    }

    private User userWithRole(Long id, String username, String roleName, Long poId, Integer provinceId) {
        return User.builder()
                .id(id)
                .username(username)
                .fullName(username)
                .phoneNumber("09000000" + id)
                .isActive(true)
                .assignedPostOfficeId(poId)
                .managedProvinceId(provinceId)
                .roles(Set.of(Role.builder().roleName(roleName).build()))
                .build();
    }

    private MasterBag openPrideBag() {
        return MasterBag.builder()
                .id(50L)
                .bagCode("BAG26121701")
                .sealNumber("SEAL-50")
                .originWarehouse(prideWh)
                .destWarehouse(hubHnWh)
                .status("OPEN")
                .totalItems(0)
                .totalWeightKg(BigDecimal.ZERO)
                .build();
    }

    // ==================== PASSING BOUNDARY PROBES ====================

    @Test
    @DisplayName("Probe PASS: createBag từ chối trùng lặp chữ thường + khoảng trắng")
    void probe_createBag_RejectsLowercaseWhitespaceDuplicates() {
        CreateMasterBagRequest req = CreateMasterBagRequest.builder()
                .originWarehouseId(2L)
                .destWarehouseId(10L)
                .trackingCodes(List.of("RKP2612170001", "  rkp2612170001  "))
                .build();

        Order ok = Order.builder().id(1L).trackingCode("RKP2612170001").assignedPostOfficeId(2L)
                .currentStatus("IN_WAREHOUSE").billableWeightGram(500).build();

        when(warehouseRepository.findById(2L)).thenReturn(Optional.of(prideWh));
        when(warehouseRepository.findById(10L)).thenReturn(Optional.of(hubHnWh));
        when(masterBagRepository.existsByBagCode(anyString())).thenReturn(false);
        when(userRepository.findById(20L)).thenReturn(Optional.of(prideStaff));
        when(masterBagRepository.save(any(MasterBag.class))).thenAnswer(inv -> {
            MasterBag b = inv.getArgument(0);
            b.setId(50L);
            return b;
        });
        when(orderRepository.findByTrackingCode("RKP2612170001")).thenReturn(Optional.of(ok));

        assertThrows(IllegalArgumentException.class, () -> masterBagService.createBag(req, 20L));
    }

    @Test
    @DisplayName("Probe PASS: addItemToBag chặn BRANCH_MANAGER khác tỉnh, DISPATCHER sai bưu cục, và order assignedPostOfficeId=0")
    void probe_addItemToBag_EnforcesCrossProvinceDispatcherAndZeroPostOffice() {
        MasterBag prideBag = openPrideBag();
        Order prideOrder = Order.builder().id(1L).trackingCode("RKP2612170010").assignedPostOfficeId(2L)
                .currentStatus("IN_WAREHOUSE").billableWeightGram(500).build();
        Order zeroPoOrder = Order.builder().id(2L).trackingCode("RKP2612170011").assignedPostOfficeId(0L)
                .currentStatus("IN_WAREHOUSE").billableWeightGram(500).build();

        User hcmBranchMgr = userWithRole(30L, "branch_hcm", "ROLE_BRANCH_MANAGER", null, 79);
        User wrongDispatcher = userWithRole(31L, "disp_hcm", "ROLE_DISPATCHER", 5L, 79);

        when(masterBagRepository.findById(50L)).thenReturn(Optional.of(prideBag));
        when(bagItemRepository.existsByMasterBagIdAndTrackingCode(eq(50L), anyString())).thenReturn(false);
        when(orderRepository.findByTrackingCode("RKP2612170010")).thenReturn(Optional.of(prideOrder));
        when(orderRepository.findByTrackingCode("RKP2612170011")).thenReturn(Optional.of(zeroPoOrder));
        when(userRepository.findById(30L)).thenReturn(Optional.of(hcmBranchMgr));
        when(userRepository.findById(31L)).thenReturn(Optional.of(wrongDispatcher));
        when(userRepository.findById(20L)).thenReturn(Optional.of(prideStaff));

        assertThrows(AccessDeniedException.class,
                () -> masterBagService.addItemToBag(50L, new AddBagItemRequest("RKP2612170010"), 30L));
        assertThrows(AccessDeniedException.class,
                () -> masterBagService.addItemToBag(50L, new AddBagItemRequest("RKP2612170010"), 31L));
        assertThrows(IllegalArgumentException.class,
                () -> masterBagService.addItemToBag(50L, new AddBagItemRequest("RKP2612170011"), 20L));
    }

    @Test
    @DisplayName("Probe PASS: ShipmentManifestController lọc chỉ manifest của tài xế khi là ROLE_TRUCK_DRIVER")
    void probe_shipmentManifest_FiltersForDriverOnly() {
        ShipmentManifestController ctrl = new ShipmentManifestController(manifestService);
        User driver = userWithRole(90L, "driver_demo", "ROLE_TRUCK_DRIVER", 2L, 1);
        driver.setPhoneNumber("0988112233");
        driver.setFullName("Tài xế A");
        CustomUserDetails details = new CustomUserDetails(driver);

        ManifestResponse mine = ManifestResponse.builder().id(1L).driverPhone("0988112233").driverName("Tài xế A").build();
        ManifestResponse other = ManifestResponse.builder().id(2L).driverPhone("0911000000").driverName("Tài xế B").build();
        when(manifestService.getAllManifests()).thenReturn(List.of(mine, other));

        var resp = ctrl.getAllManifests(details);
        assertEquals(1, resp.getBody().getData().size());
        assertEquals(1L, resp.getBody().getData().get(0).getId());
        when(manifestService.getManifestById(2L)).thenReturn(other);
        assertThrows(AccessDeniedException.class, () -> ctrl.getManifestById(2L, details));
    }

    // ==================== FAILING REGRESSION BUG PROBES ====================

    @Test
    @DisplayName("BUG-1 (R1/R2): removeItemFromBag không cô lập theo masterBagId khi đơn đã từng nằm trong bao UNSEALED trước đó")
    void bug_removeItemFromBag_MustQueryByBagIdAndTrackingCodeForRebaggedOrders() {
        MasterBag newOpenBag = openPrideBag();
        when(masterBagRepository.findById(50L)).thenReturn(Optional.of(newOpenBag));
        // Nếu DB có 2 dòng BagItem cho cùng trackingCode (1 từ bao cũ UNSEALED, 1 ở bao 50),
        // findByTrackingCode() trong Spring Data JPA sẽ ném IncorrectResultSizeDataAccessException!
        lenient().when(bagItemRepository.findByTrackingCode("RKP2612170099"))
                .thenThrow(new IncorrectResultSizeDataAccessException(1, 2));

        assertThrows(IllegalArgumentException.class,
                () -> masterBagService.removeItemFromBag(50L, "RKP2612170099"),
                "removeItemFromBag phải truy vấn theo (masterBagId, trackingCode) thay vì findByTrackingCode() toàn bảng");
    }

    @Test
    @DisplayName("BUG-4b (R3): DispatchServiceImpl.driverLoadBag không chuẩn hóa QR URL mã bao")
    void bug_driverLoadBag_ShouldNormalizeQrUrl() {
        User driver = userWithRole(10L, "driver_hn", "ROLE_TRUCK_DRIVER", 2L, 1);
        DispatchOrder dispatch = DispatchOrder.builder()
                .id(1L).dispatchCode("DO261217-1001")
                .originWarehouse(prideWh).destWarehouse(hubHnWh)
                .driver(driver).driverName(driver.getFullName()).driverPhone(driver.getPhoneNumber())
                .status("PICKED_UP").items(new ArrayList<>())
                .build();
        MasterBag sealedBag = MasterBag.builder()
                .id(50L).bagCode("BAG26121701").sealNumber("SEAL-50")
                .originWarehouse(prideWh).destWarehouse(hubHnWh)
                .status("SEALED").totalItems(1).totalWeightKg(BigDecimal.ONE)
                .build();

        when(dispatchOrderRepository.findById(1L)).thenReturn(Optional.of(dispatch));
        lenient().when(masterBagRepository.findByBagCode("BAG26121701")).thenReturn(Optional.of(sealedBag));
        lenient().when(dispatchOrderRepository.save(any(DispatchOrder.class))).thenAnswer(inv -> inv.getArgument(0));
        lenient().when(bagItemRepository.findByMasterBagIdOrderByScannedAtDesc(50L)).thenReturn(Collections.emptyList());

        var res = dispatchService.driverLoadBag(
                1L, "https://rikkeipost.vn/bag/BAG26121701?src=qr", 10L, List.of("ROLE_TRUCK_DRIVER"));
        assertEquals(1, res.getTotalBags());
    }

    @Test
    @DisplayName("BUG-2 (R2): hubScanInbound cho phép nhân viên kho/bưu cục không có assignedPostOfficeId quét nhập kho bất kỳ")
    void bug_hubScanInbound_ShouldRejectNonAdminStaffWithoutAssignedPostOffice() {
        MasterBag transitBag = openPrideBag();
        transitBag.setStatus("IN_TRANSIT");

        when(masterBagRepository.findByBagCode("BAG26121701")).thenReturn(Optional.of(transitBag));
        when(userRepository.findById(23L)).thenReturn(Optional.of(unassignedStaff));
        when(warehouseRepository.findById(10L)).thenReturn(Optional.of(hubHnWh));

        assertThrows(RuntimeException.class,
                () -> masterBagService.hubScanInbound("BAG26121701", 10L, 23L),
                "Nhân viên kho chưa được gán bưu cục (assignedPostOfficeId == null) không được phép quét nhập kho Hub bất kỳ");
    }

    @Test
    @DisplayName("BUG-3 (R1): createBag với danh sách trackingCodes toàn chuỗi trắng sẽ niêm phong bao rỗng 0 kiện")
    void bug_createBag_BlankOnlyTrackingCodesShouldNotSealEmptyBag() {
        CreateMasterBagRequest req = CreateMasterBagRequest.builder()
                .originWarehouseId(2L)
                .destWarehouseId(10L)
                .trackingCodes(List.of("   ", ""))
                .build();

        when(warehouseRepository.findById(2L)).thenReturn(Optional.of(prideWh));
        when(warehouseRepository.findById(10L)).thenReturn(Optional.of(hubHnWh));
        when(masterBagRepository.existsByBagCode(anyString())).thenReturn(false);
        when(userRepository.findById(20L)).thenReturn(Optional.of(prideStaff));
        when(masterBagRepository.save(any(MasterBag.class))).thenAnswer(inv -> {
            MasterBag b = inv.getArgument(0);
            b.setId(50L);
            return b;
        });

        MasterBagResponse res = masterBagService.createBag(req, 20L);
        assertEquals("OPEN", res.getStatus(),
                "Không được phép chuyển bao tải rỗng (0 kiện) sang SEALED khi trackingCodes chỉ chứa chuỗi trắng");
    }

    @Test
    @DisplayName("BUG-4 (R3): DispatchServiceImpl cho phép BRANCH_MANAGER Hà Nội tạo lệnh điều vận tại kho TP.HCM")
    void bug_createDispatchOrder_ShouldEnforceBranchManagerProvinceScope() {
        User driver = userWithRole(10L, "driver_hcm", "ROLE_TRUCK_DRIVER", 5L, 79);
        CreateDispatchOrderRequest req = CreateDispatchOrderRequest.builder()
                .originWarehouseId(5L) // HCM provinceId=79
                .destWarehouseId(10L)
                .driverId(10L)
                .build();

        when(warehouseRepository.findById(5L)).thenReturn(Optional.of(hcmWh));
        when(warehouseRepository.findById(10L)).thenReturn(Optional.of(hubHnWh));
        when(userRepository.findById(10L)).thenReturn(Optional.of(driver));
        when(userRepository.findById(22L)).thenReturn(Optional.of(hanoiBranchMgr));

        assertThrows(RuntimeException.class,
                () -> dispatchService.createDispatchOrder(req, 22L, List.of("ROLE_BRANCH_MANAGER")),
                "Branch Manager tỉnh Hà Nội (provinceId=1) không được phép tạo lệnh điều vận xuất phát từ kho TP.HCM (provinceId=79)");
    }

    @Test
    @DisplayName("BUG-5 (Hibernate orphanRemoval): createDispatchOrder giữ nguyên tham chiếu collection items của DispatchOrder")
    void bug_createDispatchOrder_PreservesPersistentItemsReference() {
        User driver = userWithRole(10L, "driver_hn", "ROLE_TRUCK_DRIVER", 2L, 1);
        CreateDispatchOrderRequest req = CreateDispatchOrderRequest.builder()
                .originWarehouseId(2L)
                .destWarehouseId(10L)
                .driverId(10L)
                .bagCodes(List.of("BAG26121701"))
                .build();
        MasterBag sealedBag = MasterBag.builder()
                .id(50L).bagCode("BAG26121701").sealNumber("SEAL-50")
                .originWarehouse(prideWh).destWarehouse(hubHnWh)
                .status("SEALED").totalItems(2).totalWeightKg(BigDecimal.ONE).build();

        List<DispatchOrderItem> managedItems = new ArrayList<>();
        when(warehouseRepository.findById(2L)).thenReturn(Optional.of(prideWh));
        when(warehouseRepository.findById(10L)).thenReturn(Optional.of(hubHnWh));
        when(userRepository.findById(10L)).thenReturn(Optional.of(driver));
        when(userRepository.findById(20L)).thenReturn(Optional.of(prideStaff));
        when(dispatchOrderRepository.existsByDispatchCode(anyString())).thenReturn(false);
        when(dispatchOrderRepository.save(any(DispatchOrder.class))).thenAnswer(inv -> {
            DispatchOrder d = inv.getArgument(0);
            if (d.getId() == null) {
                d.setId(500L);
                d.setItems(managedItems);
            }
            assertSame(managedItems, d.getItems(),
                    "Không được thay thế tham chiếu collection items khi orphanRemoval=true");
            return d;
        });
        when(masterBagRepository.findByBagCode("BAG26121701")).thenReturn(Optional.of(sealedBag));
        when(dispatchOrderItemRepository.save(any(DispatchOrderItem.class))).thenAnswer(inv -> inv.getArgument(0));
        when(masterBagRepository.save(any(MasterBag.class))).thenAnswer(inv -> inv.getArgument(0));

        var res = dispatchService.createDispatchOrder(req, 20L, List.of("ROLE_POST_OFFICE_MANAGER"));
        assertEquals(1, res.getTotalBags());
        assertEquals(1, managedItems.size());
    }
}
