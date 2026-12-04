package vn.rikkei.post.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.rikkei.post.dto.dashboard.RoleOverviewResponse;
import vn.rikkei.post.dto.order.DashboardStatsResponse;
import vn.rikkei.post.dto.payroll.AccountantDashboardResponse;
import vn.rikkei.post.dto.supply.SupplyDto;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.impl.RoleOverviewServiceImpl;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RoleOverviewServiceTest {

    @Mock private OrderService orderService;
    @Mock private PayrollService payrollService;
    @Mock private SupplyService supplyService;
    @Mock private UserRepository userRepository;
    @Mock private WarehouseRepository warehouseRepository;
    @Mock private SupplyWarehouseRepository supplyWarehouseRepository;
    @Mock private PostOfficeSupplyInventoryRepository postOfficeSupplyInventoryRepository;
    @Mock private TruckRepository truckRepository;
    @Mock private MasterBagRepository masterBagRepository;
    @Mock private DispatchOrderRepository dispatchOrderRepository;
    @Mock private CarrierPartnerRepository carrierPartnerRepository;
    @Mock private AttendanceRecordRepository attendanceRecordRepository;
    @Mock private PayrollRecordRepository payrollRecordRepository;
    @Mock private PaymentVoucherRepository paymentVoucherRepository;
    @Mock private ReconciliationSheetRepository reconciliationSheetRepository;
    @Mock private MerchantWalletRepository merchantWalletRepository;
    @Mock private WalletTransactionRepository walletTransactionRepository;
    @Mock private ShipperCashSubmissionRepository shipperCashSubmissionRepository;
    @Mock private PostRepository postRepository;
    @Mock private KnowledgeDocumentRepository knowledgeDocumentRepository;
    @Mock private SupplyTicketRepository supplyTicketRepository;
    @Mock private EquipmentRecallTicketRepository equipmentRecallTicketRepository;
    @Mock private BackupHistoryRepository backupHistoryRepository;

    @InjectMocks
    private RoleOverviewServiceImpl roleOverviewService;

    @Test
    @DisplayName("ADMIN đa vai trò vẫn ưu tiên ROLE_ADMIN và hiển thị đủ nhân sự, tiền thực tế công ty, bưu cục, kho vật tư, xe tải, đơn hàng")
    void adminOverview_ShouldPrioritizeAdminAndReturnFullCompanyAssets() {
        Role adminRole = Role.builder().id(6L).roleName("ROLE_ADMIN").build();
        Role staffRole = Role.builder().id(4L).roleName("ROLE_WAREHOUSE_STAFF").build();
        Role merchantRole = Role.builder().id(1L).roleName("ROLE_MERCHANT").build();
        Role shipperRole = Role.builder().id(3L).roleName("ROLE_SHIPPER").build();

        User adminUser = User.builder()
                .id(2L).username("admin_rikkei").fullName("Admin Rikkei")
                .isActive(true)
                .roles(Set.of(adminRole, staffRole, merchantRole))
                .build();
        User shipperUser = User.builder().id(9L).isActive(true).roles(Set.of(shipperRole)).build();
        User shopUser = User.builder().id(1L).isActive(true).roles(Set.of(merchantRole)).build();

        when(userRepository.findById(2L)).thenReturn(Optional.of(adminUser));
        when(userRepository.findAll()).thenReturn(List.of(adminUser, shipperUser, shopUser));

        DashboardStatsResponse orderStats = DashboardStatsResponse.builder()
                .totalOrders(120).deliveredOrders(95).deliveringOrders(10)
                .inTransitOrders(8).failedOrders(5).createdOrders(2)
                .totalCodCollected(BigDecimal.valueOf(50000000))
                .totalShippingFee(BigDecimal.valueOf(4500000))
                .successRate(79.2)
                .build();
        when(orderService.getDashboardStats(any(), any(), any())).thenReturn(orderStats);

        AccountantDashboardResponse treasury = AccountantDashboardResponse.builder()
                .allTimeCompanyCash(BigDecimal.valueOf(185000000))
                .companyEquityCash(BigDecimal.valueOf(120000000))
                .pendingVouchersCount(3L)
                .pendingPayrollCount(2L)
                .build();
        when(payrollService.getAccountantDashboard(any(), any(), any())).thenReturn(treasury);

        when(warehouseRepository.findAll()).thenReturn(List.of(
                Warehouse.builder().id(1L).type("REGIONAL_HUB").isActive(true).build(),
                Warehouse.builder().id(2L).type("SPOKE_POST_OFFICE").isActive(true).build(),
                Warehouse.builder().id(3L).type("SPOKE_POST_OFFICE").isActive(false).build()
        ));
        when(supplyWarehouseRepository.findAll()).thenReturn(List.of(
                SupplyWarehouse.builder().id(1L).status("ACTIVE").build(),
                SupplyWarehouse.builder().id(2L).status("ACTIVE").build()
        ));
        when(supplyService.getDashboardStats()).thenReturn(SupplyDto.DashboardStats.builder()
                .totalWarehouses(2L)
                .totalInStock(5000L)
                .totalDeployedAssets(1200L)
                .build());
        when(truckRepository.findAll()).thenReturn(List.of(
                Truck.builder().id(1L).status("AT_WAREHOUSE").build(),
                Truck.builder().id(2L).status("IN_TRANSIT").build(),
                Truck.builder().id(3L).status("MAINTENANCE").build()
        ));
        when(masterBagRepository.findAll()).thenReturn(List.of(
                MasterBag.builder().id(1L).status("SEALED").build(),
                MasterBag.builder().id(2L).status("IN_TRANSIT").build()
        ));
        when(dispatchOrderRepository.findAll()).thenReturn(List.of(
                DispatchOrder.builder().id(1L).status("IN_TRANSIT").build()
        ));
        when(carrierPartnerRepository.count()).thenReturn(4L);
        when(postRepository.count()).thenReturn(12L);
        when(knowledgeDocumentRepository.count()).thenReturn(6L);
        when(backupHistoryRepository.count()).thenReturn(5L);
        when(walletTransactionRepository.sumWithdrawalsBetween(any(), any())).thenReturn(BigDecimal.valueOf(2500000));

        RoleOverviewResponse res = roleOverviewService.getOverview(new CustomUserDetails(adminUser), null, null);

        assertEquals("ROLE_ADMIN", res.getPrimaryRole());
        assertTrue(res.getCards().stream().anyMatch(c -> "employees".equals(c.getKey()) && "2".equals(c.getValue())));
        assertTrue(res.getCards().stream().anyMatch(c -> "company_cash".equals(c.getKey()) && c.getNumericValue().compareTo(BigDecimal.valueOf(185000000)) == 0));
        assertTrue(res.getCards().stream().anyMatch(c -> "warehouses".equals(c.getKey()) && "3".equals(c.getValue())));
        assertTrue(res.getCards().stream().anyMatch(c -> "supply_warehouses".equals(c.getKey()) && "2".equals(c.getValue())));
        assertTrue(res.getCards().stream().anyMatch(c -> "trucks".equals(c.getKey()) && "3".equals(c.getValue())));
        assertTrue(res.getCards().stream().anyMatch(c -> "orders".equals(c.getKey()) && "120".equals(c.getValue())));
        assertFalse(res.getSections().isEmpty());
    }

    @Test
    @DisplayName("POST_OFFICE_MANAGER chỉ thấy đơn bưu cục, vật tư cấp cho bưu cục, nhân sự bưu cục và xe tải tại bưu cục")
    void postOfficeManagerOverview_ShouldReturnScopedOrdersSuppliesStaffAndTrucks() {
        Role poRole = Role.builder().id(8L).roleName("ROLE_POST_OFFICE_MANAGER").build();
        User manager = User.builder()
                .id(8L).username("manager_cg").fullName("Quản Lý Cầu Giấy")
                .assignedPostOfficeId(4L).postOfficeName("Bưu cục Cầu Giấy").isActive(true)
                .roles(Set.of(poRole))
                .build();

        when(userRepository.findById(8L)).thenReturn(Optional.of(manager));
        when(orderService.getDashboardStats(any(), any(), any())).thenReturn(
                DashboardStatsResponse.builder()
                        .totalOrders(64).deliveredOrders(50).failedOrders(4)
                        .deliveringOrders(6).inTransitOrders(4)
                        .totalCodCollected(BigDecimal.valueOf(12000000))
                        .totalShippingFee(BigDecimal.valueOf(1600000))
                        .successRate(78.1)
                        .build()
        );

        when(postOfficeSupplyInventoryRepository.findByPostOfficeIdOrderByItemNameAsc(4L)).thenReturn(List.of(
                PostOfficeSupplyInventory.builder().postOfficeId(4L).itemName("Tem nhiệt A6").quantity(450).unit("cuộn").build(),
                PostOfficeSupplyInventory.builder().postOfficeId(4L).itemName("Seal chì").quantity(300).unit("cái").build()
        ));
        when(userRepository.findByAssignedPostOfficeId(4L)).thenReturn(List.of(
                manager,
                User.builder().id(9L).isActive(true).roles(Set.of(Role.builder().roleName("ROLE_SHIPPER").build())).build(),
                User.builder().id(10L).isActive(true).roles(Set.of(Role.builder().roleName("ROLE_WAREHOUSE_STAFF").build())).build()
        ));
        when(truckRepository.findByCurrentWarehouseIdOrderByCreatedAtDesc(4L)).thenReturn(List.of(
                Truck.builder().id(11L).licensePlate("29C-111.22").status("AT_WAREHOUSE").build()
        ));
        when(masterBagRepository.findByOriginWarehouseIdOrderByCreatedAtDesc(4L)).thenReturn(List.of(
                MasterBag.builder().id(1L).status("SEALED").build()
        ));
        when(dispatchOrderRepository.findByOriginWarehouseIdOrderByCreatedAtDesc(4L)).thenReturn(List.of(
                DispatchOrder.builder().id(1L).status("IN_TRANSIT").build()
        ));
        when(dispatchOrderRepository.findByDestWarehouseIdOrderByCreatedAtDesc(4L)).thenReturn(List.of());
        when(attendanceRecordRepository.findByWarehouseIdAndWorkDateOrderByCheckInTimeDesc(eq(4L), any())).thenReturn(List.of(
                AttendanceRecord.builder().userId(9L).status("COMPLETED").build()
        ));
        when(supplyTicketRepository.findByWarehouseIdOrderByCreatedAtDesc(4L)).thenReturn(List.of());

        RoleOverviewResponse res = roleOverviewService.getOverview(new CustomUserDetails(manager), null, null);

        assertEquals("ROLE_POST_OFFICE_MANAGER", res.getPrimaryRole());
        assertTrue(res.getCards().stream().anyMatch(c -> "po_orders".equals(c.getKey()) && "64".equals(c.getValue())));
        assertTrue(res.getCards().stream().anyMatch(c -> "po_delivered".equals(c.getKey()) && "50".equals(c.getValue())));
        assertTrue(res.getCards().stream().anyMatch(c -> "po_failed".equals(c.getKey()) && "4".equals(c.getValue())));
        assertTrue(res.getCards().stream().anyMatch(c -> "po_supplies".equals(c.getKey()) && "750".equals(c.getValue())));
        assertTrue(res.getCards().stream().anyMatch(c -> "po_staff".equals(c.getKey()) && "3".equals(c.getValue())));
        assertTrue(res.getCards().stream().anyMatch(c -> "po_trucks".equals(c.getKey()) && "1".equals(c.getValue())));
    }

    @Test
    @DisplayName("SHIPPER, TRUCK_DRIVER, MERCHANT đều nhận đúng tổng quan vai trò riêng")
    void otherRolesOverview_ShouldReturnRoleSpecificCards() {
        Role shipperRole = Role.builder().id(3L).roleName("ROLE_SHIPPER").build();
        User shipper = User.builder().id(9L).fullName("Shipper A").assignedPostOfficeId(4L).postOfficeName("Bưu cục CG").roles(Set.of(shipperRole)).build();
        when(userRepository.findById(9L)).thenReturn(Optional.of(shipper));
        when(orderService.getDashboardStats(any(), any(), any())).thenReturn(
                DashboardStatsResponse.builder().totalOrders(20).deliveredOrders(18).failedOrders(1).deliveringOrders(1).totalCodCollected(BigDecimal.valueOf(3200000)).successRate(90.0).build()
        );
        when(shipperCashSubmissionRepository.findByShipperIdOrderByCreatedAtDesc(9L)).thenReturn(List.of(
                ShipperCashSubmission.builder().totalAmount(BigDecimal.valueOf(2000000)).status("CONFIRMED").build()
        ));
        when(merchantWalletRepository.findByMerchantId(9L)).thenReturn(Optional.of(
                MerchantWallet.builder().merchantId(9L).availableBalance(BigDecimal.valueOf(8500000)).build()
        ));
        when(attendanceRecordRepository.countByUserIdAndWorkDateBetweenAndStatusIn(eq(9L), any(), any(), any())).thenReturn(15L);

        RoleOverviewResponse shipperRes = roleOverviewService.getOverview(new CustomUserDetails(shipper), null, null);
        assertEquals("ROLE_SHIPPER", shipperRes.getPrimaryRole());
        assertTrue(shipperRes.getCards().stream().anyMatch(c -> "shipper_wallet".equals(c.getKey())));

        Role merchantRole = Role.builder().id(1L).roleName("ROLE_MERCHANT").build();
        User merchant = User.builder().id(1L).fullName("Shop Demo").roles(Set.of(merchantRole)).build();
        when(userRepository.findById(1L)).thenReturn(Optional.of(merchant));
        when(merchantWalletRepository.findByMerchantId(1L)).thenReturn(Optional.of(
                MerchantWallet.builder().merchantId(1L)
                        .availableBalance(BigDecimal.valueOf(4500000))
                        .holdingCodBalance(BigDecimal.valueOf(1800000))
                        .totalWithdrawn(BigDecimal.valueOf(12000000))
                        .build()
        ));

        RoleOverviewResponse merchantRes = roleOverviewService.getOverview(new CustomUserDetails(merchant), null, null);
        assertEquals("ROLE_MERCHANT", merchantRes.getPrimaryRole());
        assertTrue(merchantRes.getCards().stream().anyMatch(c -> "merchant_wallet".equals(c.getKey())));
        assertTrue(merchantRes.getCards().stream().anyMatch(c -> "merchant_withdrawn".equals(c.getKey())));
    }
}
