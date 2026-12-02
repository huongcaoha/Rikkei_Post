package vn.rikkei.post.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.rikkei.post.dto.payroll.*;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.impl.PayrollServiceImpl;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PayrollRealCalculationAndAdjustmentTest {

    @Mock private PayrollRecordRepository payrollRepository;
    @Mock private AttendanceRecordRepository attendanceRepository;
    @Mock private OrderRepository orderRepository;
    @Mock private MasterBagRepository masterBagRepository;
    @Mock private OrderTrackingLogRepository orderTrackingLogRepository;
    @Mock private DispatchOrderRepository dispatchOrderRepository;
    @Mock private PaymentVoucherRepository voucherRepository;
    @Mock private UserRepository userRepository;
    @Mock private WarehouseRepository warehouseRepository;
    @Mock private NotificationService notificationService;
    @Mock private MerchantWalletRepository merchantWalletRepository;
    @Mock private ReconciliationSheetRepository reconciliationSheetRepository;
    @Mock private BillingService billingService;
    @Mock private RedisService redisService;

    @InjectMocks
    private PayrollServiceImpl payrollService;

    @Test
    @DisplayName("Không fix cứng 24 ngày công và loại bỏ bản ghi chấm công INVALID_LOCATION/INVALID_FACE")
    void generatePayroll_ShouldUseRealValidAttendanceAndShipperOrders() {
        Role shipperRole = Role.builder().id(1L).roleName("ROLE_SHIPPER").build();
        User shipper = User.builder()
                .id(9L)
                .fullName("Bưu tá Nguyễn Văn Ship")
                .phoneNumber("0912345678")
                .isActive(true)
                .assignedPostOfficeId(4L)
                .roles(Set.of(shipperRole))
                .build();

        Warehouse wh = Warehouse.builder().id(4L).name("Bưu cục Cầu Giấy").build();

        // 1 ngày hợp lệ + 1 ngày INVALID_LOCATION + 1 ngày INVALID_FACE -> chỉ tính 1 ngày hợp lệ!
        AttendanceRecord validDay = AttendanceRecord.builder()
                .userId(9L).workDate(LocalDate.of(2026, 12, 1))
                .checkInTime(LocalDateTime.of(2026, 12, 1, 8, 5))
                .isLocationValid(true).isFaceMatched(true).workHours(9.5).status("COMPLETED").build();
        AttendanceRecord invalidLoc = AttendanceRecord.builder()
                .userId(9L).workDate(LocalDate.of(2026, 12, 2))
                .checkInTime(LocalDateTime.of(2026, 12, 2, 8, 10))
                .isLocationValid(false).isFaceMatched(true).workHours(8.0).status("INVALID_LOCATION").build();
        AttendanceRecord invalidFace = AttendanceRecord.builder()
                .userId(9L).workDate(LocalDate.of(2026, 12, 3))
                .checkInTime(LocalDateTime.of(2026, 12, 3, 8, 10))
                .isLocationValid(true).isFaceMatched(false).workHours(8.0).status("INVALID_FACE").build();

        when(userRepository.findAll()).thenReturn(List.of(shipper));
        when(payrollRepository.findByUserIdAndMonthAndYear(9L, 12, 2026)).thenReturn(Optional.empty());
        when(warehouseRepository.findById(4L)).thenReturn(Optional.of(wh));
        when(attendanceRepository.findByUserIdAndWorkDateBetweenOrderByWorkDateAsc(eq(9L), any(), any()))
                .thenReturn(List.of(validDay, invalidLoc, invalidFace));
        when(orderRepository.countShipperDeliveredInPeriod(eq(9L), any(), any())).thenReturn(10L);
        when(orderRepository.countShipperPickedInPeriod(eq(9L), any(), any())).thenReturn(2L);
        when(orderRepository.countShipperFailedInPeriod(eq(9L), any(), any())).thenReturn(0L);
        when(payrollRepository.save(any(PayrollRecord.class))).thenAnswer(inv -> {
            PayrollRecord r = inv.getArgument(0);
            r.setId(100L);
            return r;
        });

        List<PayrollRecordResponse> res = payrollService.generateMonthlyPayroll(
                GeneratePayrollRequest.builder().month(12).year(2026).build(), null);

        assertEquals(1, res.size());
        PayrollRecordResponse pr = res.get(0);
        assertEquals(1.0, pr.getActualWorkDays());
        assertEquals(9.5, pr.getTotalWorkHours());
        assertEquals(1.5, pr.getOvertimeHours());
        assertEquals(10, pr.getDeliveredOrdersCount());
        assertEquals(2, pr.getPickedOrdersCount());
        // P2 = 10*4000 + 2*2500 = 45,000
        assertEquals(0, BigDecimal.valueOf(45000).compareTo(pr.getProductionSalaryP2()));
    }

    @Test
    @DisplayName("Nhân viên không có ngày công hợp lệ và không có sản lượng thì lương tính bằng 0 thay vì fix cứng 24 ngày")
    void generatePayroll_ShouldBeZero_WhenNoAttendanceAndNoProduction() {
        Role managerRole = Role.builder().id(2L).roleName("ROLE_BRANCH_MANAGER").build();
        User manager = User.builder()
                .id(7L).fullName("Trần Văn Quản Lý").isActive(true)
                .roles(Set.of(managerRole)).build();

        when(userRepository.findAll()).thenReturn(List.of(manager));
        when(payrollRepository.findByUserIdAndMonthAndYear(7L, 12, 2026)).thenReturn(Optional.empty());
        when(attendanceRepository.findByUserIdAndWorkDateBetweenOrderByWorkDateAsc(eq(7L), any(), any()))
                .thenReturn(List.of());
        when(payrollRepository.save(any(PayrollRecord.class))).thenAnswer(inv -> inv.getArgument(0));

        List<PayrollRecordResponse> res = payrollService.generateMonthlyPayroll(
                GeneratePayrollRequest.builder().month(12).year(2026).build(), null);

        assertEquals(1, res.size());
        assertEquals(0.0, res.get(0).getActualWorkDays());
        assertEquals(0, BigDecimal.ZERO.compareTo(res.get(0).getBaseSalaryP1()));
        assertEquals(0, BigDecimal.ZERO.compareTo(res.get(0).getNetSalary()));
    }

    @Test
    @DisplayName("Chỉnh sửa bảng lương với nhiều khoản thưởng/tăng ca/phạt và chấm lại lương vẫn giữ khoản điều chỉnh")
    void updateAndRecalculatePayroll_ShouldManageCustomAdjustmentsAccurately() {
        PayrollRecord record = PayrollRecord.builder()
                .id(55L).payrollCode("PR-2612-0009").month(12).year(2026)
                .userId(9L).employeeName("Bưu tá A").roleName("ROLE_SHIPPER")
                .standardWorkDays(26).actualWorkDays(20.0)
                .baseSalaryP1(BigDecimal.valueOf(3461538))
                .productionSalaryP2(BigDecimal.valueOf(100000))
                .bonusKpiP3(BigDecimal.valueOf(500000))
                .fuelAllowance(BigDecimal.valueOf(384615))
                .phoneAllowance(BigDecimal.valueOf(230769))
                .otherAllowances(BigDecimal.ZERO)
                .violationDeductions(BigDecimal.ZERO)
                .codPendingHolding(BigDecimal.ZERO)
                .status("GENERATED")
                .adjustmentItems(new ArrayList<>())
                .build();

        when(payrollRepository.findById(55L)).thenReturn(Optional.of(record));
        when(payrollRepository.save(any(PayrollRecord.class))).thenAnswer(inv -> inv.getArgument(0));

        UpdatePayrollRequest updateReq = UpdatePayrollRequest.builder()
                .baseSalaryP1(BigDecimal.valueOf(4000000))
                .productionSalaryP2(BigDecimal.valueOf(500000))
                .bonusKpiP3(BigDecimal.valueOf(500000))
                .fuelAllowance(BigDecimal.valueOf(500000))
                .phoneAllowance(BigDecimal.valueOf(300000))
                .otherAllowances(BigDecimal.ZERO)
                .violationDeductions(BigDecimal.ZERO)
                .codPendingHolding(BigDecimal.ZERO)
                .adjustmentItems(List.of(
                        PayrollAdjustmentItemDto.builder().itemType("OVERTIME").direction("ADDITION").title("Tăng ca").amount(BigDecimal.valueOf(400000)).build(),
                        PayrollAdjustmentItemDto.builder().itemType("TET_BONUS").direction("ADDITION").title("Thưởng Tết").amount(BigDecimal.valueOf(1000000)).build(),
                        PayrollAdjustmentItemDto.builder().itemType("LATE_PENALTY").direction("DEDUCTION").title("Phạt đi muộn").amount(BigDecimal.valueOf(150000)).build(),
                        PayrollAdjustmentItemDto.builder().itemType("EQUIPMENT_DAMAGE_PENALTY").direction("DEDUCTION").title("Phạt làm hỏng thiết bị").amount(BigDecimal.valueOf(250000)).build()
                ))
                .build();

        CustomUserDetails accountant = new CustomUserDetails(User.builder()
                .id(21L).username("kt").fullName("Kế toán").password("pw").isActive(true)
                .roles(Set.of(Role.builder().roleName("ROLE_ACCOUNTANT").build()))
                .build());
        PayrollRecordResponse updated = payrollService.updatePayrollRecord(55L, updateReq, accountant);

        assertEquals(4, updated.getAdjustmentItems().size());
        assertEquals(0, BigDecimal.valueOf(1400000).compareTo(updated.getExtraAdditions()));
        assertEquals(0, BigDecimal.valueOf(400000).compareTo(updated.getExtraDeductions()));
        // 4,000,000 + 500,000 + 500,000 + 500,000 + 300,000 + 1,400,000 - 400,000 = 6,800,000
        assertEquals(0, BigDecimal.valueOf(6800000).compareTo(updated.getNetSalary()));

        // Recalculate single employee keeping adjustmentItems
        Role shipperRole = Role.builder().id(1L).roleName("ROLE_SHIPPER").build();
        User shipper = User.builder().id(9L).fullName("Bưu tá A").roles(Set.of(shipperRole)).build();
        when(userRepository.findById(9L)).thenReturn(Optional.of(shipper));
        when(attendanceRepository.findByUserIdAndWorkDateBetweenOrderByWorkDateAsc(eq(9L), any(), any())).thenReturn(List.of());
        when(orderRepository.countShipperDeliveredInPeriod(eq(9L), any(), any())).thenReturn(5L); // P2 = 20,000
        when(orderRepository.countShipperPickedInPeriod(eq(9L), any(), any())).thenReturn(0L);
        when(orderRepository.countShipperFailedInPeriod(eq(9L), any(), any())).thenReturn(0L);

        PayrollRecordResponse recalc = payrollService.recalculateSinglePayroll(55L, accountant);
        assertEquals(4, recalc.getAdjustmentItems().size());
        // 20,000 (5 delivered) + 1,400,000 (extra add) - 400,000 (extra ded) = 1,020,000
        assertEquals(0, BigDecimal.valueOf(1020000).compareTo(recalc.getNetSalary()));
    }

    @Test
    @DisplayName("Nhân viên chỉ xem được phiếu lương sau khi Kế toán duyệt (PAID)")
    void getMyPayroll_ShouldOnlyReturnPaidRecords() {
        when(payrollRepository.findByUserIdAndMonthAndYearAndStatus(9L, 12, 2026, "PAID"))
                .thenReturn(Optional.empty());

        PayrollRecordResponse res = payrollService.getMyPayroll(12, 2026, 9L);
        assertNull(res);
        verify(payrollRepository).findByUserIdAndMonthAndYearAndStatus(9L, 12, 2026, "PAID");
    }

    @Test
    @DisplayName("Khi Kế toán duyệt bảng lương thì tự động tạo phiếu chi và cộng tiền thực lĩnh vào ví nhân viên")
    void accountantApproveAndDisburse_ShouldCreateVoucherAndCreditEmployeeWallet() {
        PayrollRecord record = PayrollRecord.builder()
                .id(36L)
                .payrollCode("PR-2612-0021")
                .month(12)
                .year(2026)
                .userId(21L)
                .employeeName("Lê Thị Thu Thủy")
                .roleName("ROLE_ACCOUNTANT")
                .warehouseId(1L)
                .warehouseName("Văn phòng điều hành")
                .netSalary(BigDecimal.valueOf(10792308))
                .status("GENERATED")
                .build();

        CustomUserDetails accountant = new CustomUserDetails(User.builder()
                .id(21L).username("kt").fullName("Lê Thị Thu Thủy").password("pw").isActive(true)
                .roles(Set.of(Role.builder().roleName("ROLE_ACCOUNTANT").build()))
                .build());

        when(payrollRepository.findById(36L)).thenReturn(Optional.of(record));
        when(payrollRepository.save(any(PayrollRecord.class))).thenAnswer(inv -> inv.getArgument(0));
        when(voucherRepository.findByVoucherCode("PC-SALARY-PR-2612-0021")).thenReturn(Optional.empty());

        PayrollRecordResponse approved = payrollService.accountantApproveAndDisburse(36L, accountant);

        assertEquals("PAID", approved.getStatus());
        verify(voucherRepository).save(argThat(v ->
                "PC-SALARY-PR-2612-0021".equals(v.getVoucherCode())
                        && "PAYMENT".equals(v.getVoucherType())
                        && "SALARY_ADVANCE".equals(v.getCategory())
                        && BigDecimal.valueOf(10792308).compareTo(v.getAmount()) == 0));
        verify(billingService).creditWallet(
                eq(21L),
                argThat(amt -> BigDecimal.valueOf(10792308).compareTo(amt) == 0),
                eq("SALARY_PAYOUT"),
                eq("PR-2612-0021"),
                contains("12/2026")
        );
        verify(redisService).evictAccountantDashboardCache();
    }
}
