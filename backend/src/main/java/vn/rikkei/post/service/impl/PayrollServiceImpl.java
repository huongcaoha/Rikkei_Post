package vn.rikkei.post.service.impl;

import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.rikkei.post.config.RedisConfig;
import vn.rikkei.post.dto.payroll.*;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.BillingService;
import vn.rikkei.post.service.NotificationService;
import vn.rikkei.post.service.PayrollService;
import vn.rikkei.post.service.RedisService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class PayrollServiceImpl implements PayrollService {

    private static final int DEFAULT_STANDARD_WORK_DAYS = 26;
    private static final Set<String> VALID_ATTENDANCE_STATUSES = Set.of("CHECKED_IN", "COMPLETED", "LATE", "EARLY_LEAVE");
    private static final String ACTOR_SYSTEM = "System";
    private static final String ERR_PAYROLL_NOT_FOUND = "Không tìm thấy bảng lương ID: ";
    private static final String DIR_DEDUCTION = "DEDUCTION";
    private static final String ROLE_SHIPPER = "ROLE_SHIPPER";

    private final PayrollRecordRepository payrollRepository;
    private final AttendanceRecordRepository attendanceRepository;
    private final OrderRepository orderRepository;
    private final MasterBagRepository masterBagRepository;
    private final OrderTrackingLogRepository orderTrackingLogRepository;
    private final DispatchOrderRepository dispatchOrderRepository;
    private final PaymentVoucherRepository voucherRepository;
    private final UserRepository userRepository;
    private final WarehouseRepository warehouseRepository;
    private final NotificationService notificationService;
    private final MerchantWalletRepository merchantWalletRepository;
    private final ReconciliationSheetRepository reconciliationSheetRepository;
    private final BillingService billingService;
    private final RedisService redisService;

    @Override
    @Transactional
    public List<PayrollRecordResponse> generateMonthlyPayroll(GeneratePayrollRequest request, CustomUserDetails currentUser) {
        int month = request.getMonth();
        int year = request.getYear();

        List<User> targetUsers = userRepository.findAll().stream()
                .filter(u -> Boolean.TRUE.equals(u.getIsActive()))
                .filter(u -> u.getRoles().stream().anyMatch(r ->
                        !"ROLE_MERCHANT".equalsIgnoreCase(r.getRoleName())
                        && !"ROLE_INSTANT_DRIVER".equalsIgnoreCase(r.getRoleName())
                ))
                .filter(u -> request.getWarehouseId() == null || request.getWarehouseId().equals(u.getAssignedPostOfficeId()))
                .toList();

        List<PayrollRecordResponse> results = new ArrayList<>();

        for (User user : targetUsers) {
            Optional<PayrollRecord> existingOpt = payrollRepository.findByUserIdAndMonthAndYear(user.getId(), month, year);
            if (existingOpt.isPresent() && "PAID".equalsIgnoreCase(existingOpt.get().getStatus())) {
                // Không ghi đè bảng lương đã được Kế toán duyệt chi trả
                results.add(mapToResponse(existingOpt.get()));
                continue;
            }

            PayrollRecord payrollRecord = computeAndBuildPayrollRecord(user, month, year, existingOpt.orElse(null));
            PayrollRecord saved = payrollRepository.save(payrollRecord);
            results.add(mapToResponse(saved));
        }

        log.info("Kế toán {} đã chạy tính lương 3P tháng {}/{} cho {} nhân viên (kho ID: {}).",
                currentUser != null ? currentUser.getFullName() : ACTOR_SYSTEM,
                month, year, results.size(), request.getWarehouseId());

        return results;
    }

    @Override
    @Transactional
    public PayrollRecordResponse recalculateSinglePayroll(Long payrollId, CustomUserDetails currentUser) {
        PayrollRecord existing = payrollRepository.findById(payrollId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_PAYROLL_NOT_FOUND + payrollId));

        if ("PAID".equalsIgnoreCase(existing.getStatus())) {
            throw new IllegalStateException("Bảng lương này đã được Kế toán duyệt chi trả (PAID), không thể chấm lại lương!");
        }

        User user = userRepository.findById(existing.getUserId())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy hồ sơ nhân viên ID: " + existing.getUserId()));

        PayrollRecord updated = computeAndBuildPayrollRecord(user, existing.getMonth(), existing.getYear(), existing);
        PayrollRecord saved = payrollRepository.save(updated);

        log.info("Kế toán {} đã chấm lại lương tháng {}/{} cho nhân viên {} [{}], Thực lĩnh mới: {}",
                currentUser != null ? currentUser.getFullName() : ACTOR_SYSTEM,
                saved.getMonth(), saved.getYear(), saved.getEmployeeName(), saved.getPayrollCode(), saved.getNetSalary());

        return mapToResponse(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public PayrollRecordResponse getPayrollById(Long payrollId) {
        PayrollRecord payrollRecord = payrollRepository.findById(payrollId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_PAYROLL_NOT_FOUND + payrollId));
        return mapToResponse(payrollRecord);
    }

    @Override
    @Transactional
    public PayrollRecordResponse updatePayrollRecord(Long payrollId, UpdatePayrollRequest request, CustomUserDetails currentUser) {
        PayrollRecord payrollRecord = payrollRepository.findById(payrollId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_PAYROLL_NOT_FOUND + payrollId));

        if ("PAID".equalsIgnoreCase(payrollRecord.getStatus())) {
            throw new IllegalStateException("Bảng lương này đã được Kế toán duyệt chi trả (PAID), không thể chỉnh sửa!");
        }

        applyAttendanceAndProductionUpdates(payrollRecord, request);
        applySalaryAndDeductionUpdates(payrollRecord, request);
        replaceAdjustmentItems(payrollRecord, request.getAdjustmentItems());

        recomputeTotalsAndExplanation(payrollRecord, 0, 0, BigDecimal.ZERO, 0, 0);
        PayrollRecord saved = payrollRepository.save(payrollRecord);

        log.info("Kế toán {} đã chỉnh sửa bảng lương [{}] của {}, Thực lĩnh mới: {}",
                currentUser != null ? currentUser.getFullName() : ACTOR_SYSTEM,
                saved.getPayrollCode(), saved.getEmployeeName(), saved.getNetSalary());

        return mapToResponse(saved);
    }

    private void applyAttendanceAndProductionUpdates(PayrollRecord payrollRecord, UpdatePayrollRequest request) {
        if (request.getStandardWorkDays() != null) payrollRecord.setStandardWorkDays(request.getStandardWorkDays());
        if (request.getActualWorkDays() != null) payrollRecord.setActualWorkDays(request.getActualWorkDays());
        if (request.getTotalWorkHours() != null) payrollRecord.setTotalWorkHours(request.getTotalWorkHours());
        if (request.getOvertimeHours() != null) payrollRecord.setOvertimeHours(request.getOvertimeHours());
        if (request.getDeliveredOrdersCount() != null) payrollRecord.setDeliveredOrdersCount(request.getDeliveredOrdersCount());
        if (request.getPickedOrdersCount() != null) payrollRecord.setPickedOrdersCount(request.getPickedOrdersCount());
        if (request.getTotalTripKm() != null) payrollRecord.setTotalTripKm(request.getTotalTripKm());
        if (request.getSortedPackagesCount() != null) payrollRecord.setSortedPackagesCount(request.getSortedPackagesCount());
    }

    private void applySalaryAndDeductionUpdates(PayrollRecord payrollRecord, UpdatePayrollRequest request) {
        if (request.getBaseSalaryP1() != null) payrollRecord.setBaseSalaryP1(nonNegative(request.getBaseSalaryP1()));
        if (request.getProductionSalaryP2() != null) payrollRecord.setProductionSalaryP2(nonNegative(request.getProductionSalaryP2()));
        if (request.getBonusKpiP3() != null) payrollRecord.setBonusKpiP3(nonNegative(request.getBonusKpiP3()));
        if (request.getFuelAllowance() != null) payrollRecord.setFuelAllowance(nonNegative(request.getFuelAllowance()));
        if (request.getPhoneAllowance() != null) payrollRecord.setPhoneAllowance(nonNegative(request.getPhoneAllowance()));
        if (request.getOtherAllowances() != null) payrollRecord.setOtherAllowances(nonNegative(request.getOtherAllowances()));
        if (request.getViolationDeductions() != null) payrollRecord.setViolationDeductions(nonNegative(request.getViolationDeductions()));
        if (request.getCodPendingHolding() != null) payrollRecord.setCodPendingHolding(nonNegative(request.getCodPendingHolding()));
    }

    private void replaceAdjustmentItems(PayrollRecord payrollRecord, List<PayrollAdjustmentItemDto> adjustmentItems) {
        if (adjustmentItems == null) {
            return;
        }
        if (payrollRecord.getAdjustmentItems() == null) {
            payrollRecord.setAdjustmentItems(new ArrayList<>());
        } else {
            payrollRecord.getAdjustmentItems().clear();
        }
        for (PayrollAdjustmentItemDto itemDto : adjustmentItems) {
            PayrollAdjustmentItem entity = buildAdjustmentItemEntity(payrollRecord, itemDto);
            if (entity != null) {
                payrollRecord.getAdjustmentItems().add(entity);
            }
        }
    }

    private PayrollAdjustmentItem buildAdjustmentItemEntity(PayrollRecord payrollRecord, PayrollAdjustmentItemDto itemDto) {
        if (itemDto == null || itemDto.getTitle() == null || itemDto.getTitle().isBlank()) {
            return null;
        }
        String direction = DIR_DEDUCTION.equalsIgnoreCase(itemDto.getDirection()) ? DIR_DEDUCTION : "ADDITION";
        String defaultType = DIR_DEDUCTION.equals(direction) ? "OTHER_DEDUCTION" : "OTHER_ADDITION";
        String itemType = (itemDto.getItemType() != null && !itemDto.getItemType().isBlank())
                ? itemDto.getItemType().trim().toUpperCase()
                : defaultType;
        return PayrollAdjustmentItem.builder()
                .payrollRecord(payrollRecord)
                .itemType(itemType)
                .direction(direction)
                .title(itemDto.getTitle().trim())
                .amount(nonNegative(itemDto.getAmount()))
                .notes(itemDto.getNotes() != null ? itemDto.getNotes().trim() : null)
                .build();
    }

    private PayrollRecord computeAndBuildPayrollRecord(User user, int month, int year, PayrollRecord existingRecord) {
        LocalDate startMonth = LocalDate.of(year, month, 1);
        LocalDate endMonth = startMonth.plusMonths(1).minusDays(1);
        LocalDateTime startDateTime = startMonth.atStartOfDay();
        LocalDateTime endDateTime = endMonth.atTime(23, 59, 59);

        String roleName = user.getRoles().stream()
                .map(Role::getRoleName)
                .filter(r -> !r.equals("ROLE_MERCHANT"))
                .findFirst().orElse(ROLE_SHIPPER);

        Warehouse wh = user.getAssignedPostOfficeId() != null
                ? warehouseRepository.findById(user.getAssignedPostOfficeId()).orElse(null)
                : null;
        String whName = wh != null ? wh.getName() : "Văn phòng điều hành";
        Long whId = wh != null ? wh.getId() : null;

        // 1. Dữ liệu chấm công HỢP LỆ thực tế trong tháng (loại bỏ INVALID_LOCATION / INVALID_FACE)
        List<AttendanceRecord> attendanceList = attendanceRepository
                .findByUserIdAndWorkDateBetweenOrderByWorkDateAsc(user.getId(), startMonth, endMonth);

        List<AttendanceRecord> validAttendance = attendanceList.stream()
                .filter(this::isValidAttendance)
                .toList();

        int invalidAttendanceCount = attendanceList.size() - validAttendance.size();
        int lateAttendanceCount = (int) validAttendance.stream()
                .filter(a -> "LATE".equalsIgnoreCase(a.getStatus()))
                .count();

        double actualWorkDays = validAttendance.stream()
                .map(AttendanceRecord::getWorkDate)
                .filter(Objects::nonNull)
                .distinct()
                .count();

        double totalWorkHours = validAttendance.stream()
                .mapToDouble(a -> a.getWorkHours() != null && a.getWorkHours() > 0 ? a.getWorkHours() : 0.0)
                .sum();
        totalWorkHours = BigDecimal.valueOf(totalWorkHours).setScale(2, RoundingMode.HALF_UP).doubleValue();

        double overtimeHours = validAttendance.stream()
                .mapToDouble(a -> {
                    double whHours = a.getWorkHours() != null && a.getWorkHours() > 0 ? a.getWorkHours() : 0.0;
                    return Math.max(0.0, whHours - 8.0);
                })
                .sum();
        overtimeHours = BigDecimal.valueOf(overtimeHours).setScale(2, RoundingMode.HALF_UP).doubleValue();

        // 2. Dữ liệu sản lượng Logistics thực tế từ DB
        long deliveredOrders = orderRepository.countShipperDeliveredInPeriod(user.getId(), startDateTime, endDateTime);
        long pickedOrders = orderRepository.countShipperPickedInPeriod(user.getId(), startDateTime, endDateTime);
        long failedOrders = orderRepository.countShipperFailedInPeriod(user.getId(), startDateTime, endDateTime);

        // 3. Tính toán theo công thức lương 3P từ dữ liệu thật (không fix cứng)
        double workRatio = Math.min(1.0, actualWorkDays / DEFAULT_STANDARD_WORK_DAYS);
        BigDecimal ratioBd = BigDecimal.valueOf(workRatio);
        PayrollPeriodMetrics metrics = new PayrollPeriodMetrics(
                startDateTime, endDateTime, actualWorkDays, overtimeHours,
                deliveredOrders, pickedOrders, failedOrders, ratioBd);
        RoleCompensation comp = computeRoleCompensation(roleName, user, whId, metrics);

        String payrollCode = String.format("PR-%02d%02d-%04d", year % 100, month, user.getId());
        PayrollRecord payrollRecord = existingRecord != null ? existingRecord : PayrollRecord.builder()
                .payrollCode(payrollCode)
                .month(month)
                .year(year)
                .userId(user.getId())
                .build();

        payrollRecord.setEmployeeName(user.getFullName());
        payrollRecord.setEmployeePhone(user.getPhoneNumber());
        payrollRecord.setRoleName(roleName);
        payrollRecord.setWarehouseId(whId);
        payrollRecord.setWarehouseName(whName);
        payrollRecord.setStandardWorkDays(DEFAULT_STANDARD_WORK_DAYS);
        payrollRecord.setActualWorkDays(actualWorkDays);
        payrollRecord.setTotalWorkHours(totalWorkHours);
        payrollRecord.setOvertimeHours(overtimeHours);
        payrollRecord.setDeliveredOrdersCount((int) deliveredOrders);
        payrollRecord.setPickedOrdersCount((int) pickedOrders);
        payrollRecord.setTotalTripKm(comp.totalTripKm);
        payrollRecord.setSortedPackagesCount(comp.sortedPackages);

        payrollRecord.setBaseSalaryP1(comp.baseSalaryP1);
        payrollRecord.setProductionSalaryP2(comp.productionSalaryP2);
        payrollRecord.setBonusKpiP3(comp.bonusKpiP3);
        payrollRecord.setFuelAllowance(comp.fuelAllowance);
        payrollRecord.setPhoneAllowance(comp.phoneAllowance);
        payrollRecord.setOtherAllowances(comp.otherAllowances);
        payrollRecord.setViolationDeductions(comp.violationDeductions);
        if (payrollRecord.getCodPendingHolding() == null) {
            payrollRecord.setCodPendingHolding(BigDecimal.ZERO);
        }
        payrollRecord.setStatus("GENERATED");
        payrollRecord.setManagerApprovedBy(null);
        payrollRecord.setManagerApprovedByName(null);
        payrollRecord.setManagerApprovedAt(null);

        recomputeTotalsAndExplanation(payrollRecord, failedOrders, lateAttendanceCount, comp.revenueBase, invalidAttendanceCount, validAttendance.size());
        return payrollRecord;
    }

    private static final class RoleCompensation {
        BigDecimal baseSalaryP1 = BigDecimal.ZERO;
        BigDecimal productionSalaryP2 = BigDecimal.ZERO;
        BigDecimal bonusKpiP3 = BigDecimal.ZERO;
        BigDecimal fuelAllowance = BigDecimal.ZERO;
        BigDecimal phoneAllowance = BigDecimal.ZERO;
        BigDecimal otherAllowances = BigDecimal.ZERO;
        BigDecimal violationDeductions = BigDecimal.ZERO;
        BigDecimal revenueBase = BigDecimal.ZERO;
        double totalTripKm = 0.0;
        int sortedPackages = 0;
    }

    private record PayrollPeriodMetrics(
            LocalDateTime startDateTime, LocalDateTime endDateTime,
            double actualWorkDays, double overtimeHours,
            long deliveredOrders, long pickedOrders, long failedOrders,
            BigDecimal ratioBd
    ) {}

    private RoleCompensation computeRoleCompensation(String roleName, User user, Long whId, PayrollPeriodMetrics m) {
        return switch (roleName) {
            case ROLE_SHIPPER -> computeShipperComp(m.actualWorkDays(), m.deliveredOrders(), m.pickedOrders(), m.failedOrders(), m.ratioBd());
            case "ROLE_TRUCK_DRIVER" -> computeDriverComp(user.getId(), m.startDateTime(), m.endDateTime(), m.actualWorkDays(), m.ratioBd());
            case "ROLE_WAREHOUSE_STAFF" -> computeWarehouseStaffComp(user.getId(), m.startDateTime(), m.endDateTime(), m.actualWorkDays(), m.overtimeHours(), m.ratioBd());
            case "ROLE_POST_OFFICE_MANAGER" -> computeManagerComp(
                    whId != null ? orderRepository.sumPostOfficeRevenueInPeriod(whId, m.startDateTime(), m.endDateTime()) : BigDecimal.ZERO,
                    10000000, 0.015, 500000, 2000000, m.actualWorkDays(), m.ratioBd());
            case "ROLE_BRANCH_MANAGER" -> computeManagerComp(
                    user.getManagedProvinceId() != null ? orderRepository.sumProvinceRevenueInPeriod(user.getManagedProvinceId(), m.startDateTime(), m.endDateTime()) : BigDecimal.ZERO,
                    15000000, 0.005, 800000, 3500000, m.actualWorkDays(), m.ratioBd());
            case "ROLE_ACCOUNTANT" -> computeFixedComp(8500000, 1500000, 1000000, 0, 800000, m.actualWorkDays(), m.ratioBd());
            default -> computeFixedComp(7000000, 1000000, 500000, 300000, 0, m.actualWorkDays(), m.ratioBd());
        };
    }

    private RoleCompensation computeShipperComp(double actualWorkDays, long deliveredOrders, long pickedOrders, long failedOrders, BigDecimal ratioBd) {
        RoleCompensation comp = new RoleCompensation();
        comp.baseSalaryP1 = prorate(4500000, ratioBd);
        long baseDelivered = Math.min(500, deliveredOrders);
        long extraDelivered = Math.max(0, deliveredOrders - 500);
        comp.productionSalaryP2 = BigDecimal.valueOf((baseDelivered * 4000) + (extraDelivered * 5000) + (pickedOrders * 2500));

        if (actualWorkDays > 0) {
            comp.fuelAllowance = prorate(500000, ratioBd);
            comp.phoneAllowance = prorate(300000, ratioBd);
            long totalAttempts = deliveredOrders + failedOrders;
            if (totalAttempts > 0) {
                double slaRate = (double) deliveredOrders / totalAttempts * 100.0;
                if (slaRate >= 95.0) comp.bonusKpiP3 = BigDecimal.valueOf(1000000);
                else if (slaRate >= 90.0) comp.bonusKpiP3 = BigDecimal.valueOf(500000);
            }
        }
        comp.violationDeductions = BigDecimal.valueOf(failedOrders * 30000);
        return comp;
    }

    private RoleCompensation computeDriverComp(Long userId, LocalDateTime startDateTime, LocalDateTime endDateTime, double actualWorkDays, BigDecimal ratioBd) {
        RoleCompensation comp = new RoleCompensation();
        comp.baseSalaryP1 = prorate(6000000, ratioBd);
        List<DispatchOrder> completedTrips = dispatchOrderRepository.findCompletedByDriverInPeriod(userId, startDateTime, endDateTime);
        comp.totalTripKm = calculateTotalDispatchKm(completedTrips);
        comp.productionSalaryP2 = BigDecimal.valueOf(comp.totalTripKm).multiply(BigDecimal.valueOf(3500)).setScale(0, RoundingMode.HALF_UP);

        if (actualWorkDays > 0) {
            comp.phoneAllowance = prorate(300000, ratioBd);
            if (!completedTrips.isEmpty()) {
                comp.bonusKpiP3 = prorate(1500000, ratioBd);
                comp.otherAllowances = prorate(800000, ratioBd);
            }
        }
        return comp;
    }

    private RoleCompensation computeWarehouseStaffComp(Long userId, LocalDateTime startDateTime, LocalDateTime endDateTime,
                                                       double actualWorkDays, double overtimeHours, BigDecimal ratioBd) {
        RoleCompensation comp = new RoleCompensation();
        comp.baseSalaryP1 = prorate(6500000, ratioBd);
        Integer sealedCount = masterBagRepository.sumSortedPackagesByUserInPeriod(userId, startDateTime, endDateTime);
        long handledLogsCount = orderTrackingLogRepository.countDistinctOrdersHandledByActorInPeriod(userId, startDateTime, endDateTime);
        comp.sortedPackages = (sealedCount != null ? sealedCount : 0) + (int) handledLogsCount;

        comp.productionSalaryP2 = BigDecimal.valueOf(comp.sortedPackages * 1500L);
        BigDecimal overtimePay = BigDecimal.valueOf(overtimeHours * 50000).setScale(0, RoundingMode.HALF_UP);
        comp.otherAllowances = actualWorkDays > 0 ? overtimePay.add(prorate(500000, ratioBd)) : BigDecimal.ZERO;
        if (actualWorkDays > 0 && comp.sortedPackages > 0) {
            comp.bonusKpiP3 = prorate(800000, ratioBd);
        }
        return comp;
    }

    private RoleCompensation computeManagerComp(BigDecimal rawRevenue, long baseP1, double revRate, long phone, long bonusKpi,
                                                double actualWorkDays, BigDecimal ratioBd) {
        RoleCompensation comp = new RoleCompensation();
        comp.baseSalaryP1 = prorate(baseP1, ratioBd);
        comp.revenueBase = rawRevenue != null ? rawRevenue : BigDecimal.ZERO;
        if (actualWorkDays > 0) {
            comp.productionSalaryP2 = comp.revenueBase.multiply(BigDecimal.valueOf(revRate)).setScale(0, RoundingMode.HALF_UP);
            comp.phoneAllowance = prorate(phone, ratioBd);
            if (comp.revenueBase.compareTo(BigDecimal.ZERO) > 0) {
                comp.bonusKpiP3 = prorate(bonusKpi, ratioBd);
            }
        }
        return comp;
    }

    private RoleCompensation computeFixedComp(long p1, long p2, long kpi, long phone, long other, double actualWorkDays, BigDecimal ratioBd) {
        RoleCompensation comp = new RoleCompensation();
        comp.baseSalaryP1 = prorate(p1, ratioBd);
        if (actualWorkDays > 0) {
            comp.productionSalaryP2 = prorate(p2, ratioBd);
            comp.bonusKpiP3 = prorate(kpi, ratioBd);
            comp.phoneAllowance = phone > 0 ? prorate(phone, ratioBd) : BigDecimal.ZERO;
            comp.otherAllowances = other > 0 ? prorate(other, ratioBd) : BigDecimal.ZERO;
        }
        return comp;
    }

    private void recomputeTotalsAndExplanation(
            PayrollRecord payrollRecord,
            long failedOrders,
            int lateAttendanceCount,
            BigDecimal revenueBase,
            int invalidAttendanceCount,
            int validAttendanceCount
    ) {
        BigDecimal extraAdditions = BigDecimal.ZERO;
        BigDecimal extraDeductions = BigDecimal.ZERO;
        if (payrollRecord.getAdjustmentItems() != null) {
            for (PayrollAdjustmentItem item : payrollRecord.getAdjustmentItems()) {
                BigDecimal amt = nonNegative(item.getAmount());
                if (DIR_DEDUCTION.equalsIgnoreCase(item.getDirection())) {
                    extraDeductions = extraDeductions.add(amt);
                } else {
                    extraAdditions = extraAdditions.add(amt);
                }
            }
        }
        payrollRecord.setExtraAdditions(extraAdditions);
        payrollRecord.setExtraDeductions(extraDeductions);

        BigDecimal p1 = nonNegative(payrollRecord.getBaseSalaryP1());
        BigDecimal p2 = nonNegative(payrollRecord.getProductionSalaryP2());
        BigDecimal p3 = nonNegative(payrollRecord.getBonusKpiP3());
        BigDecimal fuel = nonNegative(payrollRecord.getFuelAllowance());
        BigDecimal phone = nonNegative(payrollRecord.getPhoneAllowance());
        BigDecimal other = nonNegative(payrollRecord.getOtherAllowances());
        BigDecimal violation = nonNegative(payrollRecord.getViolationDeductions());
        BigDecimal codHolding = nonNegative(payrollRecord.getCodPendingHolding());

        BigDecimal totalGross = p1.add(p2).add(p3).add(fuel).add(phone).add(other).add(extraAdditions);
        BigDecimal totalDeductions = violation.add(codHolding).add(extraDeductions);
        BigDecimal netSalary = totalGross.subtract(totalDeductions);
        if (netSalary.compareTo(BigDecimal.ZERO) < 0) {
            netSalary = BigDecimal.ZERO;
        }

        payrollRecord.setTotalGrossSalary(totalGross);
        payrollRecord.setNetSalary(netSalary);
        payrollRecord.setAiExplanation(buildPayrollExplanation(payrollRecord, failedOrders, lateAttendanceCount, revenueBase, invalidAttendanceCount, validAttendanceCount));
    }

    private boolean isValidAttendance(AttendanceRecord a) {
        if (a == null || a.getCheckInTime() == null) {
            return false;
        }
        if (!Boolean.TRUE.equals(a.getIsLocationValid()) || !Boolean.TRUE.equals(a.getIsFaceMatched())) {
            return false;
        }
        String st = a.getStatus() != null ? a.getStatus().trim().toUpperCase() : "";
        return VALID_ATTENDANCE_STATUSES.contains(st);
    }

    private double calculateTotalDispatchKm(List<DispatchOrder> trips) {
        if (trips == null || trips.isEmpty()) return 0.0;
        double sum = 0.0;
        for (DispatchOrder trip : trips) {
            Warehouse orig = trip.getOriginWarehouse();
            Warehouse dest = trip.getDestWarehouse();
            if (orig != null && dest != null
                    && orig.getLatitude() != null && orig.getLongitude() != null
                    && dest.getLatitude() != null && dest.getLongitude() != null) {
                double dist = haversineKm(orig.getLatitude(), orig.getLongitude(), dest.getLatitude(), dest.getLongitude());
                sum += Math.max(15.0, dist);
            } else {
                sum += 15.0;
            }
        }
        return BigDecimal.valueOf(sum).setScale(1, RoundingMode.HALF_UP).doubleValue();
    }

    private double haversineKm(double lat1, double lon1, double lat2, double lon2) {
        final int earthRadiusKm = 6371;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    private BigDecimal prorate(long fullAmount, BigDecimal workRatio) {
        if (workRatio == null || workRatio.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO;
        }
        return BigDecimal.valueOf(fullAmount).multiply(workRatio).setScale(0, RoundingMode.HALF_UP);
    }

    private BigDecimal nonNegative(BigDecimal value) {
        return value != null && value.compareTo(BigDecimal.ZERO) > 0 ? value : BigDecimal.ZERO;
    }

    @Override
    @Transactional
    public PayrollRecordResponse managerApprovePayroll(Long payrollId, CustomUserDetails currentUser) {
        PayrollRecord payrollRecord = payrollRepository.findById(payrollId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_PAYROLL_NOT_FOUND + payrollId));

        String currentStatus = payrollRecord.getStatus() != null ? payrollRecord.getStatus().trim().toUpperCase() : "";
        if (!"GENERATED".equals(currentStatus) && !"PENDING_MANAGER_APPROVAL".equals(currentStatus)) {
            throw new IllegalStateException("Bảng lương [" + payrollRecord.getPayrollCode()
                    + "] đang ở trạng thái [" + payrollRecord.getStatus()
                    + "], chỉ có thể duyệt ở trạng thái GENERATED hoặc PENDING_MANAGER_APPROVAL!");
        }

        validatePayrollManagerApproveScope(payrollRecord, currentUser);

        payrollRecord.setStatus("PENDING_ACCOUNTANT_APPROVAL");
        if (currentUser != null) {
            payrollRecord.setManagerApprovedBy(currentUser.getId());
            payrollRecord.setManagerApprovedByName(currentUser.getFullName());
        }
        payrollRecord.setManagerApprovedAt(LocalDateTime.now());

        PayrollRecord saved = payrollRepository.save(payrollRecord);
        return mapToResponse(saved);
    }

    private void validatePayrollManagerApproveScope(PayrollRecord payrollRecord, CustomUserDetails currentUser) {
        if (currentUser == null) {
            return;
        }
        boolean isFullAccess = hasRole(currentUser, "ROLE_ADMIN") || hasRole(currentUser, "ROLE_ACCOUNTANT");
        if (isFullAccess) {
            return;
        }
        if (hasRole(currentUser, "ROLE_BRANCH_MANAGER")) {
            Integer managedProvinceId = currentUser.getManagedProvinceId();
            if (managedProvinceId == null || payrollRecord.getWarehouseId() == null) {
                throw new AccessDeniedException("Bạn chỉ có quyền duyệt bảng lương cho nhân sự thuộc chi nhánh tỉnh quản lý!");
            }
            Warehouse wh = warehouseRepository.findById(payrollRecord.getWarehouseId()).orElse(null);
            if (wh == null || !managedProvinceId.equals(wh.getProvinceId())) {
                throw new AccessDeniedException("Bạn chỉ có quyền duyệt bảng lương cho nhân sự thuộc chi nhánh tỉnh quản lý!");
            }
            return;
        }
        if (hasRole(currentUser, "ROLE_POST_OFFICE_MANAGER")) {
            Long assignedPoId = currentUser.getAssignedPostOfficeId();
            if (assignedPoId == null || !assignedPoId.equals(payrollRecord.getWarehouseId())) {
                throw new AccessDeniedException("Bạn chỉ có quyền duyệt bảng lương cho nhân sự thuộc bưu cục của bạn!");
            }
            return;
        }
        throw new AccessDeniedException("Bạn không có quyền duyệt bảng lương ở bước quản lý!");
    }

    private boolean hasRole(CustomUserDetails user, String roleName) {
        return user != null && user.getAuthorities() != null && user.getAuthorities().stream()
                .anyMatch(a -> roleName.equalsIgnoreCase(a.getAuthority()));
    }

    @Override
    @Transactional
    public PayrollRecordResponse accountantApproveAndDisburse(Long payrollId, CustomUserDetails currentUser) {
        PayrollRecord payrollRecord = payrollRepository.findById(payrollId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_PAYROLL_NOT_FOUND + payrollId));

        if ("PAID".equalsIgnoreCase(payrollRecord.getStatus())) {
            throw new IllegalStateException("Bảng lương này đã được chi trả trước đó!");
        }

        payrollRecord.setStatus("PAID");
        payrollRecord.setAccountantApprovedBy(currentUser.getId());
        payrollRecord.setAccountantApprovedByName(currentUser.getFullName());
        payrollRecord.setAccountantApprovedAt(LocalDateTime.now());
        payrollRecord.setPaidAt(LocalDateTime.now());

        PayrollRecord saved = payrollRepository.save(payrollRecord);
        redisService.evictAccountantDashboardCache();
        log.info("Kế toán {} đã duyệt chi trả lương cho nhân viên {} [{}], số tiền: {}",
                currentUser.getFullName(), saved.getEmployeeName(), saved.getPayrollCode(), saved.getNetSalary());

        String salaryVoucherCode = "PC-SALARY-" + saved.getPayrollCode();
        if (voucherRepository.findByVoucherCode(salaryVoucherCode).isEmpty()) {
            PaymentVoucher salaryVoucher = PaymentVoucher.builder()
                    .voucherCode(salaryVoucherCode)
                    .voucherType("PAYMENT")
                    .category("SALARY_ADVANCE")
                    .amount(saved.getNetSalary())
                    .title("Chi trả lương tháng " + saved.getMonth() + "/" + saved.getYear() + " - " + saved.getEmployeeName())
                    .description("Thực chi tiền lương tháng theo quyết định phê duyệt của Kế toán " + currentUser.getFullName())
                    .createdByUserId(currentUser.getId())
                    .createdByUserName(currentUser.getFullName())
                    .createdByUserRole("ROLE_ACCOUNTANT")
                    .warehouseId(saved.getWarehouseId())
                    .warehouseName(saved.getWarehouseName())
                    .status("APPROVED")
                    .approvedByUserId(currentUser.getId())
                    .approvedByUserName(currentUser.getFullName())
                    .approvedAt(LocalDateTime.now())
                    .disbursementMethod("INTERNAL_WALLET")
                    .build();
            voucherRepository.save(salaryVoucher);
        }

        // Tự động cộng tiền thực lĩnh vào ví của nhân viên được duyệt lương
        String txDesc = String.format("Nhận lương 3P tháng %02d/%d (%s) - Kế toán %s đã duyệt chi trả",
                saved.getMonth(), saved.getYear(), saved.getPayrollCode(), currentUser.getFullName());
        billingService.creditWallet(
                saved.getUserId(),
                saved.getNetSalary(),
                "SALARY_PAYOUT",
                saved.getPayrollCode(),
                txDesc
        );

        String msg = String.format("🎉 Lương tháng %02d/%d của bạn đã được Kế toán duyệt chi trả thành công. Thực lĩnh: %,d đ đã được cộng trực tiếp vào Ví cá nhân của bạn.",
                saved.getMonth(), saved.getYear(), saved.getNetSalary().longValue());
        notificationService.createNotification(saved.getUserId(), "Thông báo nhận lương tháng " + saved.getMonth() + "/" + saved.getYear(), msg, "PAYROLL", "/billing/reconciliation");

        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public List<PayrollRecordResponse> batchAccountantApprove(List<Long> payrollIds, CustomUserDetails currentUser) {
        List<PayrollRecordResponse> list = new ArrayList<>();
        for (Long id : payrollIds) {
            try {
                list.add(accountantApproveAndDisburse(id, currentUser));
            } catch (Exception e) {
                log.warn("Lỗi khi duyệt bảng lương #{}: {}", id, e.getMessage());
            }
        }
        return list;
    }

    @Override
    @Transactional(readOnly = true)
    public List<PayrollRecordResponse> getPayrollList(Integer month, Integer year, Long warehouseId, String status, CustomUserDetails currentUser) {
        Long enforcedWarehouseId = warehouseId;
        List<Long> allowedProvinceWarehouseIds = null;

        if (currentUser != null) {
            boolean isFullAccess = hasRole(currentUser, "ROLE_ADMIN") || hasRole(currentUser, "ROLE_ACCOUNTANT");
            if (!isFullAccess) {
                if (hasRole(currentUser, "ROLE_BRANCH_MANAGER")) {
                    if (currentUser.getManagedProvinceId() == null) {
                        return List.of();
                    }
                    allowedProvinceWarehouseIds = warehouseRepository.findByProvinceId(currentUser.getManagedProvinceId())
                            .stream()
                            .map(Warehouse::getId)
                            .toList();
                    if (allowedProvinceWarehouseIds.isEmpty()) {
                        return List.of();
                    }
                    if (warehouseId != null && !allowedProvinceWarehouseIds.contains(warehouseId)) {
                        return List.of();
                    }
                } else if (hasRole(currentUser, "ROLE_POST_OFFICE_MANAGER")) {
                    if (currentUser.getAssignedPostOfficeId() == null) {
                        return List.of();
                    }
                    if (warehouseId != null && !currentUser.getAssignedPostOfficeId().equals(warehouseId)) {
                        return List.of();
                    }
                    enforcedWarehouseId = currentUser.getAssignedPostOfficeId();
                } else {
                    return List.of();
                }
            }
        }

        final Long finalWarehouseId = enforcedWarehouseId;
        final List<Long> finalAllowedWarehouseIds = allowedProvinceWarehouseIds;

        Specification<PayrollRecord> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (month != null) {
                predicates.add(cb.equal(root.get("month"), month));
            }
            if (year != null) {
                predicates.add(cb.equal(root.get("year"), year));
            }
            if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)) {
                predicates.add(cb.equal(root.get("status"), status.trim().toUpperCase()));
            }
            if (finalWarehouseId != null) {
                predicates.add(cb.equal(root.get("warehouseId"), finalWarehouseId));
            } else if (finalAllowedWarehouseIds != null) {
                predicates.add(root.get("warehouseId").in(finalAllowedWarehouseIds));
            }

            if (query != null) {
                query.orderBy(cb.desc(root.get("year")), cb.desc(root.get("month")), cb.asc(root.get("roleName")), cb.asc(root.get("employeeName")));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        return payrollRepository.findAll(spec).stream().map(this::mapToResponse).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public PayrollRecordResponse getMyPayroll(Integer month, Integer year, Long userId) {
        int m = month != null ? month : LocalDate.now().getMonthValue();
        int y = year != null ? year : LocalDate.now().getYear();

        // Nhân viên chỉ xem được bảng lương của mình SAU KHI Kế toán đã duyệt chi trả (PAID)
        return payrollRepository.findByUserIdAndMonthAndYearAndStatus(userId, m, y, "PAID")
                .map(this::mapToResponse)
                .orElse(null);
    }

    @Override
    @Transactional(readOnly = true)
    public List<PayrollRecordResponse> getMyPayrollList(Integer month, Integer year, Long userId) {
        List<PayrollRecord> paidRecords = payrollRepository.findByUserIdAndStatusOrderByYearDescMonthDesc(userId, "PAID");
        return paidRecords.stream()
                .filter(p -> month == null || Objects.equals(p.getMonth(), month))
                .filter(p -> year == null || Objects.equals(p.getYear(), year))
                .map(this::mapToResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    @Cacheable(value = RedisConfig.CACHE_PAYROLL_ACCOUNTANT_DASHBOARD, key = "(#startDate != null ? #startDate.toString() : 'curr_month') + ':' + (#endDate != null ? #endDate.toString() : 'today')")
    public AccountantDashboardResponse getAccountantDashboard(LocalDate startDate, LocalDate endDate, CustomUserDetails currentUser) {
        LocalDateTime startDateTime = startDate != null ? startDate.atStartOfDay() : LocalDate.now().withDayOfMonth(1).atStartOfDay();
        LocalDateTime endDateTime = endDate != null ? endDate.atTime(23, 59, 59) : LocalDateTime.now();

        BigDecimal totalCod = orderRepository.sumCompletedCodInPeriod(startDateTime, endDateTime);
        BigDecimal totalShipping = orderRepository.sumCompletedOrdersRevenueInPeriod(startDateTime, endDateTime);
        BigDecimal totalMerchantPayable = orderRepository.sumDeliveredMerchantPayableInPeriod(startDateTime, endDateTime);

        BigDecimal approvedOperationalPayments = voucherRepository.sumApprovedOperationalPayments(startDateTime, endDateTime);
        BigDecimal approvedReceipts = voucherRepository.sumApprovedReceipts(startDateTime, endDateTime);
        BigDecimal paidSalaries = payrollRepository.sumPaidSalariesInPeriod(
                startDateTime.getMonthValue(), startDateTime.getYear(),
                endDateTime.getMonthValue(), endDateTime.getYear()
        );
        BigDecimal totalExpenses = approvedOperationalPayments.add(paidSalaries);

        BigDecimal totalRevenues = totalShipping.add(approvedReceipts);
        BigDecimal netProfit = totalRevenues.subtract(totalExpenses);

        long pendingVouchers = voucherRepository.countByStatus("PENDING");
        long pendingPayroll = payrollRepository.countByStatus("PENDING_ACCOUNTANT_APPROVAL");

        Map<String, BigDecimal> breakdown = buildExpenseBreakdown(paidSalaries, approvedOperationalPayments, startDateTime, endDateTime);

        BigDecimal allTimeShipping = orderRepository.sumAllTimeCompletedRevenue();
        BigDecimal allTimeCod = orderRepository.sumAllTimeDeliveredCod();
        BigDecimal allTimePaidReconcil = reconciliationSheetRepository.sumAllTimePaidReconciliations();
        BigDecimal allTimeCodHolding = merchantWalletRepository.sumAllHoldingCod().add(merchantWalletRepository.sumMerchantCodAvailableBalance());
        if (allTimeCodHolding.compareTo(BigDecimal.ZERO) == 0 && allTimeCod.compareTo(allTimePaidReconcil) > 0) {
            allTimeCodHolding = allTimeCod.subtract(allTimePaidReconcil);
        }
        BigDecimal allTimeOperationalExpenses = voucherRepository.sumAllTimeApprovedOperationalPayments();
        BigDecimal allTimeApprovedReceipts = voucherRepository.sumAllTimeApprovedReceipts();
        BigDecimal allTimePaidSalaries = payrollRepository.sumAllTimePaidSalaries();
        BigDecimal allTimeExpenses = allTimeOperationalExpenses.add(allTimePaidSalaries);

        BigDecimal allTimeCompanyCash = allTimeCod
                .add(allTimeShipping)
                .add(allTimeApprovedReceipts)
                .subtract(allTimePaidReconcil)
                .subtract(allTimeOperationalExpenses)
                .subtract(allTimePaidSalaries);

        BigDecimal companyEquityCash = allTimeCompanyCash.subtract(allTimeCodHolding);

        long allTimeDeliveredCount = orderRepository.countAllTimeDelivered();
        long allTimeReturnedCount = orderRepository.countAllTimeReturned();
        long periodDeliveredCount = orderRepository.countDeliveredInPeriod(startDateTime, endDateTime);
        long periodReturnedCount = orderRepository.countReturnedInPeriod(startDateTime, endDateTime);

        return AccountantDashboardResponse.builder()
                .totalCodCollected(totalCod)
                .totalMerchantPayable(totalMerchantPayable)
                .totalShippingRevenue(totalShipping)
                .totalExpenses(totalExpenses)
                .operationalExpensesAmount(approvedOperationalPayments)
                .paidSalariesAmount(paidSalaries)
                .netProfit(netProfit)
                .isProfitable(netProfit.compareTo(BigDecimal.ZERO) >= 0)
                .pendingVouchersCount(pendingVouchers)
                .pendingPayrollCount(pendingPayroll)
                .approvedReceiptsAmount(approvedReceipts)
                .approvedPaymentsAmount(approvedOperationalPayments.add(paidSalaries))
                .expenseBreakdownByCategory(breakdown)
                .allTimeCompanyCash(allTimeCompanyCash)
                .companyEquityCash(companyEquityCash)
                .allTimeShippingRevenue(allTimeShipping)
                .allTimeCodCollected(allTimeCod)
                .allTimeCodPaidToMerchants(allTimePaidReconcil)
                .allTimeCodHoldingForMerchants(allTimeCodHolding)
                .allTimeExpenses(allTimeExpenses)
                .allTimeOperationalExpenses(allTimeOperationalExpenses)
                .allTimePaidSalaries(allTimePaidSalaries)
                .allTimeDeliveredOrdersCount(allTimeDeliveredCount)
                .allTimeReturnedOrdersCount(allTimeReturnedCount)
                .periodDeliveredOrdersCount(periodDeliveredCount)
                .periodReturnedOrdersCount(periodReturnedCount)
                .build();
    }

    private Map<String, BigDecimal> buildExpenseBreakdown(
            BigDecimal paidSalaries,
            BigDecimal approvedOperationalPayments,
            LocalDateTime startDateTime,
            LocalDateTime endDateTime
    ) {
        Map<String, BigDecimal> breakdown = new LinkedHashMap<>();
        if (paidSalaries.compareTo(BigDecimal.ZERO) > 0) {
            breakdown.put("Lương & Thưởng nhân sự (3P)", paidSalaries);
        }
        for (Object[] row : voucherRepository.sumApprovedPaymentsGroupByCategory(startDateTime, endDateTime)) {
            String cat = row[0] != null ? row[0].toString() : "OTHER";
            breakdown.put(resolveCategoryLabel(cat), (BigDecimal) row[1]);
        }
        if (breakdown.isEmpty()) {
            breakdown.put("Chi phí hoạt động vận hành", approvedOperationalPayments);
            if (paidSalaries.compareTo(BigDecimal.ZERO) > 0) {
                breakdown.put("Lương & Thưởng nhân sự (3P)", paidSalaries);
            }
        }
        return breakdown;
    }

    private String resolveCategoryLabel(String cat) {
        return switch (cat.toUpperCase()) {
            case "FUEL" -> "Xăng dầu & Cầu đường";
            case "VEHICLE_MAINTENANCE" -> "Sửa chữa xe & Thiết bị";
            case "OFFICE_RENT" -> "Mặt bằng & Chi phí kho bưu cục";
            case "SUPPLIES" -> "Vật tư bưu chính (Bao tải, seal, tem nhãn)";
            case "UTILITIES" -> "Điện thoại, mạng & Tiện ích";
            default -> "Chi phí hoạt động khác (" + cat + ")";
        };
    }

    private String buildPayrollExplanation(
            PayrollRecord r,
            long failedOrders,
            int lateAttendanceCount,
            BigDecimal revenueBase,
            int invalidAttendanceCount,
            int validAttendanceCount
    ) {
        StringBuilder sb = new StringBuilder();
        sb.append("### 🤖 Báo cáo giải trình tính lương thực tế (Chuẩn 3P Logistics)\n\n");
        sb.append(String.format("- **Họ tên**: %s | **Vị trí**: `%s`%n", r.getEmployeeName(), r.getRoleName()));
        appendAttendanceSummary(sb, r, validAttendanceCount, lateAttendanceCount, invalidAttendanceCount);

        sb.append("#### 1. Cấu trúc lương 3P:\n");
        sb.append(String.format("- **P1 (Lương vị trí theo công thực tế)**: %,d đ%n", nonNegative(r.getBaseSalaryP1()).longValue()));
        sb.append(String.format("- **P2 (Lương sản lượng thực tế)**: %,d đ%n", nonNegative(r.getProductionSalaryP2()).longValue()));
        appendRoleProductionDetails(sb, r, failedOrders, revenueBase);
        sb.append(String.format("- **P3 (Thưởng hiệu quả KPI & SLA)**: %,d đ%n%n", nonNegative(r.getBonusKpiP3()).longValue()));

        sb.append("#### 2. Phụ cấp, Khoản thưởng & Khấu trừ:\n");
        long totalAllowance = nonNegative(r.getFuelAllowance()).add(nonNegative(r.getPhoneAllowance())).add(nonNegative(r.getOtherAllowances())).longValue();
        sb.append(String.format("- **Phụ cấp chuẩn**: +%,d đ (Xăng xe: %,d đ, Điện thoại: %,d đ, Khác: %,d đ)%n",
                totalAllowance, nonNegative(r.getFuelAllowance()).longValue(),
                nonNegative(r.getPhoneAllowance()).longValue(), nonNegative(r.getOtherAllowances()).longValue()));

        long baseDeductions = nonNegative(r.getViolationDeductions()).add(nonNegative(r.getCodPendingHolding())).longValue();
        if (baseDeductions > 0) {
            sb.append(String.format("- **Khấu trừ hệ thống (Vi phạm / Tạm giữ COD)**: -%,d đ%n", baseDeductions));
        }

        if (r.getAdjustmentItems() != null && !r.getAdjustmentItems().isEmpty()) {
            sb.append("\n#### 3. Các khoản lương / thưởng / phạt Kế toán điều chỉnh:\n");
            for (PayrollAdjustmentItem item : r.getAdjustmentItems()) {
                String sign = DIR_DEDUCTION.equalsIgnoreCase(item.getDirection()) ? "-" : "+";
                sb.append(String.format("- **%s**: %s%,d đ%s%n",
                        item.getTitle(),
                        sign,
                        nonNegative(item.getAmount()).longValue(),
                        (item.getNotes() != null && !item.getNotes().isBlank()) ? (" *(" + item.getNotes() + ")*") : ""));
            }
        }

        sb.append(String.format("%n💰 **THỰC LĨNH (NET)**: **%,d đ**", nonNegative(r.getNetSalary()).longValue()));
        return sb.toString();
    }

    private void appendAttendanceSummary(StringBuilder sb, PayrollRecord r, int validCount, int lateCount, int invalidCount) {
        sb.append(String.format("- **Ngày công chấm công hợp lệ (FaceID + GPS)**: **%.1f** / %d công chuẩn",
                r.getActualWorkDays(), r.getStandardWorkDays()));
        if (validCount > 0 || invalidCount > 0) {
            sb.append(String.format(" *(Hợp lệ: %d lượt", validCount));
            if (lateCount > 0) {
                sb.append(String.format(", đi muộn: %d", lateCount));
            }
            if (invalidCount > 0) {
                sb.append(String.format(", đã loại %d lượt chấm công sai vị trí/khuôn mặt", invalidCount));
            }
            sb.append(")*");
        }
        sb.append(".\n\n");
    }

    private void appendRoleProductionDetails(StringBuilder sb, PayrollRecord r, long failedOrders, BigDecimal revenueBase) {
        String role = r.getRoleName();
        if (ROLE_SHIPPER.equals(role)) {
            sb.append(String.format("  * Số đơn giao thành công trong kỳ: %d đơn%n", r.getDeliveredOrdersCount()));
            sb.append(String.format("  * Số đơn lấy hàng thành công trong kỳ: %d đơn%n", r.getPickedOrdersCount()));
            if (failedOrders > 0) {
                sb.append(String.format("  * Số đơn giao thất bại phát sinh trong kỳ: %d đơn%n", failedOrders));
            }
        } else if ("ROLE_TRUCK_DRIVER".equals(role)) {
            sb.append(String.format("  * Quãng đường chuyến điều phối hoàn thành: %.1f km%n", r.getTotalTripKm()));
        } else if ("ROLE_WAREHOUSE_STAFF".equals(role)) {
            sb.append(String.format("  * Số kiện đóng bao / thao tác chia chọn thực tế: %d kiện%n", r.getSortedPackagesCount()));
        } else if (("ROLE_POST_OFFICE_MANAGER".equals(role) || "ROLE_BRANCH_MANAGER".equals(role))
                && revenueBase != null && revenueBase.compareTo(BigDecimal.ZERO) > 0) {
            sb.append(String.format("  * Doanh thu đơn hoàn tất đơn vị trong kỳ: %,d đ%n", revenueBase.longValue()));
        }
    }

    private PayrollRecordResponse mapToResponse(PayrollRecord r) {
        List<PayrollAdjustmentItemDto> itemDtos = r.getAdjustmentItems() == null ? List.of()
                : r.getAdjustmentItems().stream()
                .map(i -> PayrollAdjustmentItemDto.builder()
                        .id(i.getId())
                        .itemType(i.getItemType())
                        .direction(i.getDirection())
                        .title(i.getTitle())
                        .amount(i.getAmount())
                        .notes(i.getNotes())
                        .build())
                .toList();

        return PayrollRecordResponse.builder()
                .id(r.getId())
                .payrollCode(r.getPayrollCode())
                .month(r.getMonth())
                .year(r.getYear())
                .userId(r.getUserId())
                .employeeName(r.getEmployeeName())
                .employeePhone(r.getEmployeePhone())
                .roleName(r.getRoleName())
                .warehouseId(r.getWarehouseId())
                .warehouseName(r.getWarehouseName())
                .standardWorkDays(r.getStandardWorkDays())
                .actualWorkDays(r.getActualWorkDays())
                .totalWorkHours(r.getTotalWorkHours())
                .overtimeHours(r.getOvertimeHours())
                .deliveredOrdersCount(r.getDeliveredOrdersCount())
                .pickedOrdersCount(r.getPickedOrdersCount())
                .totalTripKm(r.getTotalTripKm())
                .sortedPackagesCount(r.getSortedPackagesCount())
                .baseSalaryP1(r.getBaseSalaryP1())
                .productionSalaryP2(r.getProductionSalaryP2())
                .bonusKpiP3(r.getBonusKpiP3())
                .fuelAllowance(r.getFuelAllowance())
                .phoneAllowance(r.getPhoneAllowance())
                .otherAllowances(r.getOtherAllowances())
                .violationDeductions(r.getViolationDeductions())
                .codPendingHolding(r.getCodPendingHolding())
                .extraAdditions(nonNegative(r.getExtraAdditions()))
                .extraDeductions(nonNegative(r.getExtraDeductions()))
                .adjustmentItems(itemDtos)
                .totalGrossSalary(r.getTotalGrossSalary())
                .netSalary(r.getNetSalary())
                .status(r.getStatus())
                .aiExplanation(r.getAiExplanation())
                .managerApprovedBy(r.getManagerApprovedBy())
                .managerApprovedByName(r.getManagerApprovedByName())
                .managerApprovedAt(r.getManagerApprovedAt())
                .accountantApprovedBy(r.getAccountantApprovedBy())
                .accountantApprovedByName(r.getAccountantApprovedByName())
                .accountantApprovedAt(r.getAccountantApprovedAt())
                .paidAt(r.getPaidAt())
                .createdAt(r.getCreatedAt())
                .updatedAt(r.getUpdatedAt())
                .build();
    }
}
