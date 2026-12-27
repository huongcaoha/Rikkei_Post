package vn.rikkei.post.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import vn.rikkei.post.entity.DeliveryRoute;
import vn.rikkei.post.entity.InstantPricingConfig;
import vn.rikkei.post.entity.PricingMatrix;
import vn.rikkei.post.entity.Province;
import vn.rikkei.post.entity.Role;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.entity.Ward;
import vn.rikkei.post.entity.Warehouse;
import vn.rikkei.post.entity.Post;
import vn.rikkei.post.repository.DeliveryRouteRepository;
import vn.rikkei.post.repository.InstantPricingConfigRepository;
import vn.rikkei.post.repository.PricingMatrixRepository;
import vn.rikkei.post.repository.PricingPolicyRepository;
import vn.rikkei.post.repository.ProvinceRepository;
import vn.rikkei.post.repository.RoleRepository;
import vn.rikkei.post.repository.UserRepository;
import vn.rikkei.post.repository.WardRepository;
import vn.rikkei.post.repository.WarehouseRepository;
import vn.rikkei.post.repository.PostRepository;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.core.io.ClassPathResource;

import java.io.InputStream;
import java.math.BigDecimal;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/**
 * Khởi tạo dữ liệu mẫu mặc định khi ứng dụng khởi chạy
 * Tự động tạo Roles, User demo, Bảng cước & Kho
 * Tác giả: Nguyễn Công Hưởng
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class DataInitializer implements CommandLineRunner {

        private static final String PROVINCE_HANOI = "Thành phố Hà Nội";
        private static final String PO_CAU_GIAY_NAME = "Bưu cục Cầu Giấy";
        private static final String STATUS_AT_WAREHOUSE = "AT_WAREHOUSE";
        private static final String STATUS_PUBLISHED = "PUBLISHED";
        private static final String WH_TYPE_HUB = "HUB";
        private static final String WH_TYPE_SPOKE = "SPOKE_POST_OFFICE";
        private static final String WH_TYPE_REGIONAL_HUB = "REGIONAL_HUB";
        private static final String WH_CODE_HUB_DN = "HUB_DN_CENTRAL";
        private static final String WH_CODE_HUB_SGN = "HUB_SGN_SOUTH";
        private static final String WH_CODE_SPOKE_CG = "SPOKE_HN_CG";
        private static final String WH_CODE_SPOKE_SGN_TB = "SPOKE_SGN_TB";
        private static final String CAT_EQUIPMENT = "THIET_BI_MAY_MOC";
        private static final String UNIT_PIECE = "Chiếc";
        private static final String USERNAME_SHIPPER_DUYTAN = "shipper_duytan";
        private static final String SERVICE_STANDARD = "STANDARD";
        private static final String ITEM_CODE_PRINTER = "VT_PRINT_420";

        @Value("${app.seed.demo-password:}")
        private String configuredDemoPassword;

        private final RoleRepository roleRepository;
        private final UserRepository userRepository;
        private final PricingMatrixRepository pricingMatrixRepository;
        private final PricingPolicyRepository pricingPolicyRepository;
        private final WarehouseRepository warehouseRepository;
        private final ProvinceRepository provinceRepository;
        private final WardRepository wardRepository;
        private final DeliveryRouteRepository routeRepository;
        private final PasswordEncoder passwordEncoder;
        private final JdbcTemplate jdbcTemplate;
        private final vn.rikkei.post.repository.TruckRepository truckRepository;
        private final vn.rikkei.post.repository.SupplyWarehouseRepository supplyWarehouseRepository;
        private final vn.rikkei.post.repository.SupplyItemRepository supplyItemRepository;
        private final vn.rikkei.post.repository.SupplyInventoryRepository supplyInventoryRepository;
        private final vn.rikkei.post.repository.EquipmentRecallTicketRepository recallTicketRepository;
        private final PostRepository postRepository;

        @org.springframework.beans.factory.annotation.Autowired(required = false)
        private InstantPricingConfigRepository instantPricingConfigRepository;

        @Override
        @Transactional
        public void run(String... args) {
                log.info("Bắt đầu kiểm tra và khởi tạo dữ liệu mẫu cho Rikkei_Post...");

                try {
                        jdbcTemplate.execute(
                                        "ALTER TABLE IF EXISTS master_bags ALTER COLUMN seal_number DROP NOT NULL;");
                        jdbcTemplate.execute(
                                        "ALTER TABLE IF EXISTS attendance_records ALTER COLUMN warehouse_id DROP NOT NULL;");
                        jdbcTemplate.execute(
                                        "ALTER TABLE IF EXISTS orders ADD COLUMN IF NOT EXISTS settled_cash_amount NUMERIC(12, 2) DEFAULT 0.00;");
                        jdbcTemplate.execute(
                                        "ALTER TABLE IF EXISTS master_bags ADD COLUMN IF NOT EXISTS assigned_driver_id BIGINT;");
                        jdbcTemplate.execute(
                                        "ALTER TABLE IF EXISTS master_bags ADD COLUMN IF NOT EXISTS assigned_driver_name VARCHAR(100);");
                        jdbcTemplate.execute(
                                        "ALTER TABLE IF EXISTS master_bags ADD COLUMN IF NOT EXISTS assigned_driver_phone VARCHAR(20);");
                        jdbcTemplate.execute(
                                        "ALTER TABLE IF EXISTS master_bags ADD COLUMN IF NOT EXISTS assigned_truck_id BIGINT;");
                        jdbcTemplate.execute(
                                        "ALTER TABLE IF EXISTS master_bags ADD COLUMN IF NOT EXISTS assigned_truck_plate VARCHAR(30);");
                        jdbcTemplate.execute(
                                        "ALTER TABLE IF EXISTS master_bags ADD COLUMN IF NOT EXISTS dispatched_at TIMESTAMP;");
                        jdbcTemplate.execute(
                                        "ALTER TABLE IF EXISTS master_bags ADD COLUMN IF NOT EXISTS arrived_at_hub_at TIMESTAMP;");
                        jdbcTemplate.execute(
                                        "ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS approval_status VARCHAR(30) DEFAULT 'APPROVED';");
                        jdbcTemplate.execute(
                                        "UPDATE users SET approval_status = 'APPROVED' WHERE approval_status IS NULL;");
                        jdbcTemplate.execute(
                                        "UPDATE instant_pricing_configs SET min_fare = 17000 WHERE min_fare IS NULL OR min_fare < 17000;");
                } catch (Exception e) {
                        log.warn("Migration warning: {}", e.getMessage());
                }

                // 1. Khởi tạo danh mục Roles chuẩn
                Role roleMerchant = initRole("ROLE_MERCHANT", "Khách hàng / Chủ Shop tạo đơn bưu chính");
                Role roleShipper = initRole("ROLE_SHIPPER", "Bưu tá giao nhận hàng chặng cuối");
                initRole("ROLE_INSTANT_DRIVER", "Tài xế giao hàng Hỏa tốc (Instant Delivery)");
                Role roleWarehouse = initRole("ROLE_WAREHOUSE_STAFF", "Nhân viên kho và trung tâm khai thác chia chọn");
                initRole("ROLE_DISPATCHER", "Điều phối viên vận tải đường trục");
                Role roleAccountant = initRole("ROLE_ACCOUNTANT", "Kế toán đối soát công nợ & tiền COD");
                Role roleBranchManager = initRole("ROLE_BRANCH_MANAGER", "Quản lý chi nhánh Tỉnh / Thành phố");
                Role rolePostOfficeManager = initRole("ROLE_POST_OFFICE_MANAGER", "Quản lý bưu cục kho vận");
                Role roleTruckDriver = initRole("ROLE_TRUCK_DRIVER",
                                "Tài xế lái xe tải trung chuyển liên bưu cục và Hub");
                Role roleInventoryManager = initRole("ROLE_INVENTORY_MANAGER",
                                "Quản lý kho vật tư & trang thiết bị doanh nghiệp");
                initRole("ROLE_SUPPORT", "Nhân viên hỗ trợ & trực tổng đài xử lý khiếu nại");
                initRole("ROLE_SECURITY_GUARD", "Bảo vệ / Kiểm soát an ninh cổng kho bưu cục");
                Role roleAdmin = initRole("ROLE_ADMIN", "Quản trị viên toàn quyền hệ thống");

                String encodedSeedPwd = resolveEncodedSeedPassword();

                // 2. Khởi tạo tài khoản Demo cho Chủ shop (merchant_demo)
                if (!userRepository.existsByUsername("merchant_demo")) {
                        User demoMerchant = User.builder()
                                        .username("merchant_demo")
                                        .password(encodedSeedPwd)
                                        .fullName("Chủ Shop Thời Trang Demo")
                                        .phoneNumber("0912345678")
                                        .email("shop_demo@rikkeipost.vn")
                                        .isActive(true)
                                        .roles(new HashSet<>(Set.of(roleMerchant)))
                                        .build();
                        userRepository.save(demoMerchant);
                        log.info("Đã tạo tài khoản demo: merchant_demo");
                }

                // 3. Khởi tạo tài khoản Quản trị viên (admin_rikkei) có NHIỀU VAI TRÒ
                if (!userRepository.existsByUsername("admin_rikkei")) {
                        User admin = User.builder()
                                        .username("admin_rikkei")
                                        .password(encodedSeedPwd)
                                        .fullName("Nguyễn Công Hưởng (Admin)")
                                        .phoneNumber("0900000000")
                                        .email("admin@rikkeipost.vn")
                                        .isActive(true)
                                        .roles(new HashSet<>(Set.of(roleAdmin, roleMerchant, roleWarehouse)))
                                        .build();
                        userRepository.save(admin);
                        log.info("Đã tạo tài khoản quản trị: admin_rikkei (Đa vai trò)");
                }

                // 4. Khởi tạo tài khoản Quản lý chi nhánh Hà Nội (branch_hn)
                if (!userRepository.existsByUsername("branch_hn")) {
                        User branchManager = User.builder()
                                        .username("branch_hn")
                                        .password(encodedSeedPwd)
                                        .fullName("Trần Văn Quản Lý (Chi Nhánh HN)")
                                        .phoneNumber("0911223344")
                                        .email("branch_hn@rikkeipost.vn")
                                        .managedProvinceId(1)
                                        .managedProvinceName(PROVINCE_HANOI)
                                        .isActive(true)
                                        .roles(new HashSet<>(Set.of(roleBranchManager)))
                                        .build();
                        userRepository.save(branchManager);
                        log.info("Đã tạo tài khoản demo: branch_hn (ROLE_BRANCH_MANAGER)");
                }

                // 4.1. Khởi tạo tài khoản Kế toán trưởng hệ thống (accountant_rikkei)
                if (!userRepository.existsByUsername("accountant_rikkei")) {
                        User accountant = User.builder()
                                        .username("accountant_rikkei")
                                        .password(encodedSeedPwd)
                                        .fullName("Lê Thị Thu Thủy (Kế Toán Trưởng)")
                                        .phoneNumber("0909999999")
                                        .email("accountant@rikkeipost.vn")
                                        .isActive(true)
                                        .roles(new HashSet<>(Set.of(roleAccountant)))
                                        .build();
                        userRepository.save(accountant);
                        log.info("Đã tạo tài khoản demo: accountant_rikkei (ROLE_ACCOUNTANT)");
                }

                // 5. Khởi tạo Hub & Bưu cục trước khi gán bưu cục cho nhân sự và xe tải mẫu
                initWarehousesAndHubs();

                // 5.1. Khởi tạo tài khoản Quản lý bưu cục Cầu Giấy (manager_cg)
                Warehouse spokeCgWh = warehouseRepository.findByCode(WH_CODE_SPOKE_CG).orElse(null);
                Long cgWarehouseId = spokeCgWh != null ? spokeCgWh.getId() : 4L;
                if (!userRepository.existsByUsername("manager_cg")) {
                        User postManager = User.builder()
                                        .username("manager_cg")
                                        .password(encodedSeedPwd)
                                        .fullName("Phạm Trưởng Bưu Cục Cầu Giấy")
                                        .phoneNumber("0933445566")
                                        .email("manager_cg@rikkeipost.vn")
                                        .managedProvinceId(1)
                                        .managedProvinceName(PROVINCE_HANOI)
                                        .assignedPostOfficeId(cgWarehouseId)
                                        .postOfficeName(PO_CAU_GIAY_NAME)
                                        .isActive(true)
                                        .roles(new HashSet<>(Set.of(rolePostOfficeManager)))
                                        .build();
                        userRepository.save(postManager);
                        log.info("Đã tạo tài khoản demo: manager_cg (ROLE_POST_OFFICE_MANAGER)");
                }

                // 6. Khởi tạo tài khoản Shipper Cầu Giấy (shipper_duytan)
                User shipperDuyTan = userRepository.findByUsername(USERNAME_SHIPPER_DUYTAN).orElse(null);
                if (shipperDuyTan == null) {
                        shipperDuyTan = User.builder()
                                        .username(USERNAME_SHIPPER_DUYTAN)
                                        .password(encodedSeedPwd)
                                        .fullName("Bưu tá Nguyễn Văn Ship")
                                        .phoneNumber("0987111222")
                                        .email("shipper_duytan@rikkeipost.vn")
                                        .assignedPostOfficeId(cgWarehouseId)
                                        .postOfficeName(PO_CAU_GIAY_NAME)
                                        .isActive(true)
                                        .roles(new HashSet<>(Set.of(roleShipper)))
                                        .build();
                        userRepository.save(shipperDuyTan);
                        log.info("Đã tạo tài khoản demo: shipper_duytan (ROLE_SHIPPER)");
                }

                // 7. Khởi tạo tài khoản Nhân viên kho Cầu Giấy (staff_cg)
                if (!userRepository.existsByUsername("staff_cg")) {
                        User staffCg = User.builder()
                                        .username("staff_cg")
                                        .password(encodedSeedPwd)
                                        .fullName("Nguyễn Văn Kho (Bưu Cục Cầu Giấy)")
                                        .phoneNumber("0944556677")
                                        .email("staff_cg@rikkeipost.vn")
                                        .managedProvinceId(1)
                                        .managedProvinceName(PROVINCE_HANOI)
                                        .assignedPostOfficeId(cgWarehouseId)
                                        .postOfficeName(PO_CAU_GIAY_NAME)
                                        .isActive(true)
                                        .roles(new HashSet<>(Set.of(roleWarehouse)))
                                        .build();
                        userRepository.save(staffCg);
                        log.info("Đã tạo tài khoản demo: staff_cg (ROLE_WAREHOUSE_STAFF)");
                }

                // 8. Khởi tạo tài khoản Tài xế xe tải (driver_demo)
                User driverDemo = userRepository.findByUsername("driver_demo").orElse(null);
                if (driverDemo == null) {
                        driverDemo = User.builder()
                                        .username("driver_demo")
                                        .password(encodedSeedPwd)
                                        .fullName("Tài xế Nguyễn Văn Tải")
                                        .phoneNumber("0988112233")
                                        .email("driver_demo@rikkeipost.vn")
                                        .assignedPostOfficeId(cgWarehouseId)
                                        .postOfficeName(PO_CAU_GIAY_NAME)
                                        .isActive(true)
                                        .roles(new HashSet<>(Set.of(roleTruckDriver)))
                                        .build();
                        driverDemo = userRepository.save(driverDemo);
                        log.info("Đã tạo tài khoản demo: driver_demo (ROLE_TRUCK_DRIVER)");
                }

                initSampleTrucks(spokeCgWh, driverDemo);
                initPricingData();

                // 6. Khởi tạo danh mục 34 Tỉnh/Thành phố & 3321 Xã/Phường Việt Nam (quy chuẩn
                // hành chính mới)
                if (provinceRepository.count() != 34 || wardRepository.count() != 3321) {
                        initProvincesAndWards();
                }

                // 7. Khởi tạo danh mục Tuyến đường và phân bổ Shipper phụ trách
                if (routeRepository.count() == 0) {
                        initDeliveryRoutes();
                }

                // 8. Khởi tạo Hệ thống Quản lý Vật tư & Trang thiết bị công ty
                initSupplyData(roleInventoryManager);

                log.info("Khởi tạo dữ liệu mẫu hoàn tất!");
        }

        private void initSampleTrucks(Warehouse spokeCgWh, User driverDemo) {
                if (truckRepository.count() == 0) {
                        Warehouse hubHn = warehouseRepository.findByCode("HUB_HN_NORTH").orElse(spokeCgWh);
                        Warehouse hubHd = warehouseRepository.findByCode("SPOKE_HN_HOAIDUC").orElse(spokeCgWh);

                        List<vn.rikkei.post.entity.Truck> sampleTrucks = List.of(
                                        vn.rikkei.post.entity.Truck.builder()
                                                        .truckType("Xe tải 2.5 tấn thùng kín")
                                                        .payloadKg(2500.0)
                                                        .licensePlate("29C-888.88")
                                                        .currentWarehouse(spokeCgWh != null ? spokeCgWh : hubHn)
                                                        .status(STATUS_AT_WAREHOUSE)
                                                        .currentDriverId(driverDemo.getId())
                                                        .currentDriverName(driverDemo.getFullName())
                                                        .currentDriverPhone(driverDemo.getPhoneNumber())
                                                        .notes("Xe trung chuyển tuyến Cầu Giấy - Hub Bắc Hà Nội")
                                                        .build(),
                                        vn.rikkei.post.entity.Truck.builder()
                                                        .truckType("Xe tải 5 tấn thùng bạt")
                                                        .payloadKg(5000.0)
                                                        .licensePlate("29C-999.99")
                                                        .currentWarehouse(hubHn != null ? hubHn : spokeCgWh)
                                                        .status(STATUS_AT_WAREHOUSE)
                                                        .notes("Xe tải đường trục chuyên tuyến Hub liên tỉnh")
                                                        .build(),
                                        vn.rikkei.post.entity.Truck.builder()
                                                        .truckType("Xe tải 1.25 tấn gọn nhẹ")
                                                        .payloadKg(1250.0)
                                                        .licensePlate("29D-123.45")
                                                        .currentWarehouse(hubHd != null ? hubHd : spokeCgWh)
                                                        .status(STATUS_AT_WAREHOUSE)
                                                        .notes("Xe trung chuyển bưu cục Hoài Đức - Cầu Giấy")
                                                        .build());
                        truckRepository.saveAll(sampleTrucks);
                        log.info("Đã khởi tạo danh sách 3 xe tải mẫu thành công!");
                }

                if (!truckRepository.existsByLicensePlate("43C-777.77")) {
                        warehouseRepository.findByCode(WH_CODE_HUB_DN)
                                        .ifPresent(hubDn -> truckRepository.save(vn.rikkei.post.entity.Truck.builder()
                                                        .truckType("Xe tải 5 tấn đường trục")
                                                        .payloadKg(5000.0)
                                                        .licensePlate("43C-777.77")
                                                        .currentWarehouse(hubDn)
                                                        .status(STATUS_AT_WAREHOUSE)
                                                        .notes("Xe trung chuyển tuyến Hub Đà Nẵng - Miền Trung")
                                                        .build()));
                }
                if (!truckRepository.existsByLicensePlate("51D-666.66")) {
                        warehouseRepository.findByCode(WH_CODE_HUB_SGN)
                                        .ifPresent(hubSgn -> truckRepository.save(vn.rikkei.post.entity.Truck.builder()
                                                        .truckType("Xe tải 8 tấn đường trục Bắc Nam")
                                                        .payloadKg(8000.0)
                                                        .licensePlate("51D-666.66")
                                                        .currentWarehouse(hubSgn)
                                                        .status("IN_TRANSIT")
                                                        .notes("Xe trung chuyển tuyến Mega Hub Nam Sài Gòn")
                                                        .build()));
                }
        }

        private void initPricingData() {
                List<PricingMatrix> standardSpecs = List.of(
                                buildProgressiveMatrix(SERVICE_STANDARD, "INTRA_PROVINCE", 17000, 17000, 21000, 25000,
                                                27000, 2500, 12, 24),
                                buildProgressiveMatrix(SERVICE_STANDARD, "INTRA_REGION", 30000, 31000, 43000, 52000,
                                                64000, 5000, 24, 48),
                                buildProgressiveMatrix(SERVICE_STANDARD, "INTER_REGION_NEAR", 33000, 37000, 53000,
                                                68000, 83000, 12000, 24, 48),
                                buildProgressiveMatrix(SERVICE_STANDARD, "INTER_REGION_FAR", 35000, 38000, 56000, 72000,
                                                87000, 12500, 48, 72),
                                buildProgressiveMatrix("EXPRESS", "INTRA_PROVINCE", 25500, 25500, 31500, 37500, 40500,
                                                3750, 6, 12),
                                buildProgressiveMatrix("EXPRESS", "INTRA_REGION", 45000, 46500, 64500, 78000, 96000,
                                                7500, 12, 24),
                                buildProgressiveMatrix("EXPRESS", "INTER_REGION_NEAR", 49500, 55500, 79500, 102000,
                                                124500, 18000, 12, 24),
                                buildProgressiveMatrix("EXPRESS", "INTER_REGION_FAR", 52500, 57000, 84000, 108000,
                                                130500, 18750, 24, 36));
                for (PricingMatrix spec : standardSpecs) {
                        seedOrUpgradePricingMatrix(spec);
                }
                log.info("Đã đồng bộ ma trận giá cước 6 nấc chuẩn & thời gian giao hàng dự kiến (Standard & Express)");

                if (pricingPolicyRepository.count() == 0) {
                        vn.rikkei.post.entity.PricingPolicy defaultPolicy = vn.rikkei.post.entity.PricingPolicy
                                        .builder()
                                        .doorPickupBaseFee(BigDecimal.valueOf(15000))
                                        .freePickupOrderThreshold(5)
                                        .bulkyWeightThresholdGram(2000)
                                        .bulkyMaxDimensionCm(40)
                                        .bulkySumDimensionsCm(80)
                                        .bulkyExtraPricePerKg(BigDecimal.valueOf(5000))
                                        .oversizeDimensionFee(BigDecimal.valueOf(10000))
                                        .insuranceValueThreshold(BigDecimal.valueOf(1000000))
                                        .insurancePercentRate(BigDecimal.valueOf(0.005))
                                        .codFeePercentRate(BigDecimal.valueOf(0.01))
                                        .build();
                        pricingPolicyRepository.save(defaultPolicy);
                        log.info("Đã khởi tạo chính sách phụ phí vận hành tiêu chuẩn (PricingPolicy)");
                } else {
                        pricingPolicyRepository.findFirstByOrderByIdAsc().ifPresent(policy -> {
                                if (policy.getCodFeePercentRate() == null) {
                                        policy.setCodFeePercentRate(BigDecimal.valueOf(0.01));
                                        pricingPolicyRepository.save(policy);
                                }
                        });
                }

                if (instantPricingConfigRepository != null && instantPricingConfigRepository.count() == 0) {
                        instantPricingConfigRepository.save(InstantPricingConfig.builder()
                                        .baseFare(BigDecimal.valueOf(10000))
                                        .baseDistanceKm(2.0)
                                        .pricePerKm(BigDecimal.valueOf(5000))
                                        .minFare(BigDecimal.valueOf(17000))
                                        .driverCommissionRate(new BigDecimal("0.2000"))
                                        .isActive(true)
                                        .build());
                        log.info("Đã khởi tạo cấu hình giá Giao hàng Hỏa tốc mặc định (tối thiểu 17,000 VNĐ, 5,000 VNĐ/km, chiết khấu 20%)");
                }
        }

        private PricingMatrix buildProgressiveMatrix(
                        String serviceType, String zoneType,
                        long p250, long p500, long p1000, long p1500, long p2000, long step500,
                        int minHours, int maxHours) {
                return PricingMatrix.builder()
                                .serviceType(serviceType)
                                .zoneType(zoneType)
                                .baseWeightGram(500)
                                .priceUpTo250g(BigDecimal.valueOf(p250))
                                .basePrice(BigDecimal.valueOf(p500))
                                .priceUpTo1000g(BigDecimal.valueOf(p1000))
                                .priceUpTo1500g(BigDecimal.valueOf(p1500))
                                .priceUpTo2000g(BigDecimal.valueOf(p2000))
                                .stepWeightGram(500)
                                .stepPrice(BigDecimal.valueOf(step500))
                                .estimatedDeliveryMinHours(minHours)
                                .estimatedDeliveryHours(maxHours)
                                .isActive(true)
                                .build();
        }

        private void seedOrUpgradePricingMatrix(PricingMatrix spec) {
                pricingMatrixRepository.findByServiceTypeAndZoneType(spec.getServiceType(), spec.getZoneType())
                                .ifPresentOrElse(existing -> {
                                        if (existing.getPriceUpTo250g() == null) {
                                                existing.setBaseWeightGram(spec.getBaseWeightGram());
                                                existing.setPriceUpTo250g(spec.getPriceUpTo250g());
                                                existing.setBasePrice(spec.getBasePrice());
                                                existing.setPriceUpTo1000g(spec.getPriceUpTo1000g());
                                                existing.setPriceUpTo1500g(spec.getPriceUpTo1500g());
                                                existing.setPriceUpTo2000g(spec.getPriceUpTo2000g());
                                                existing.setStepWeightGram(spec.getStepWeightGram());
                                                existing.setStepPrice(spec.getStepPrice());
                                                existing.setEstimatedDeliveryMinHours(
                                                                spec.getEstimatedDeliveryMinHours());
                                                existing.setEstimatedDeliveryHours(spec.getEstimatedDeliveryHours());
                                                pricingMatrixRepository.save(existing);
                                        }
                                }, () -> pricingMatrixRepository.save(spec));
        }

        private void initWarehousesAndHubs() {
                if (warehouseRepository.count() == 0) {
                        List<Warehouse> hubs = List.of(
                                        Warehouse.builder().code("HUB_HN_NORTH")
                                                        .name("Trung tâm Khai thác Hub Bắc Hà Nội").type(WH_TYPE_HUB)
                                                        .provinceId(1).districtId(1)
                                                        .address("Khu công nghiệp Quang Minh, Mê Linh, Hà Nội")
                                                        .latitude(21.1833).longitude(105.7500).capacityPackages(100000)
                                                        .isActive(true).build(),
                                        Warehouse.builder().code(WH_CODE_HUB_SGN)
                                                        .name("Trung tâm Khai thác Hub Nam Sài Gòn").type(WH_TYPE_HUB)
                                                        .provinceId(79).districtId(760)
                                                        .address("Khu công nghiệp Tân Bình, Tân Phú, TP.HCM")
                                                        .latitude(10.8010).longitude(106.6320).capacityPackages(100000)
                                                        .isActive(true).build(),
                                        Warehouse.builder().code("SPOKE_HN_HBT").name("Bưu cục Hai Bà Trưng")
                                                        .type(WH_TYPE_SPOKE)
                                                        .provinceId(1).districtId(5)
                                                        .address("Số 15 Phố Đại Cồ Việt, Hai Bà Trưng, Hà Nội")
                                                        .latitude(21.0068).longitude(105.8432).capacityPackages(10000)
                                                        .isActive(true).build(),
                                        Warehouse.builder().code(WH_CODE_SPOKE_CG).name(PO_CAU_GIAY_NAME)
                                                        .type(WH_TYPE_SPOKE)
                                                        .provinceId(1).districtId(3)
                                                        .address("Số 21 Phố Duy Tân, Cầu Giấy, Hà Nội")
                                                        .latitude(21.0313).longitude(105.7831).capacityPackages(10000)
                                                        .isActive(true).build(),
                                        Warehouse.builder().code(WH_CODE_SPOKE_SGN_TB).name("Bưu cục Tân Bình")
                                                        .type(WH_TYPE_SPOKE)
                                                        .provinceId(79).districtId(760)
                                                        .address("Số 150 Cộng Hòa, Phường 12, Tân Bình, TP.HCM")
                                                        .latitude(10.8015).longitude(106.6521).capacityPackages(15000)
                                                        .isActive(true).build(),
                                        Warehouse.builder().code(WH_CODE_HUB_DN)
                                                        .name("Trung tâm Khai thác Hub Miền Trung Đà Nẵng")
                                                        .type(WH_TYPE_HUB)
                                                        .provinceId(48).districtId(490)
                                                        .address("Khu công nghiệp Hòa Khánh, Liên Chiểu, Đà Nẵng")
                                                        .latitude(16.0680).longitude(108.1500).capacityPackages(80000)
                                                        .isActive(true).build());
                        warehouseRepository.saveAll(hubs);
                        log.info("Đã khởi tạo danh sách Hub và Bưu cục mẫu");
                }

                seedWarehouseIfMissing(Warehouse.builder().code("REGIONAL_HUB_NORTH")
                                .name("Tổng kho Trung chuyển Liên miền Miền Bắc (Mega Regional Hub)")
                                .type(WH_TYPE_REGIONAL_HUB)
                                .provinceId(1).districtId(1)
                                .address("Trung tâm Khai thác Logistics Sóc Sơn - Liên miền Bắc, Hà Nội")
                                .latitude(21.2500).longitude(105.8000).capacityPackages(300000).isActive(true).build());
                seedWarehouseIfMissing(Warehouse.builder().code("REGIONAL_HUB_CENTRAL")
                                .name("Tổng kho Trung chuyển Liên miền Miền Trung (Mega Regional Hub)")
                                .type(WH_TYPE_REGIONAL_HUB)
                                .provinceId(48).districtId(490)
                                .address("Trung tâm Khai thác Logistics Hòa Khánh - Liên miền Trung, Đà Nẵng")
                                .latitude(16.0300).longitude(108.1800).capacityPackages(200000).isActive(true).build());
                seedWarehouseIfMissing(Warehouse.builder().code("REGIONAL_HUB_SOUTH")
                                .name("Tổng kho Trung chuyển Liên miền Miền Nam (Mega Regional Hub)")
                                .type(WH_TYPE_REGIONAL_HUB)
                                .provinceId(79).districtId(760)
                                .address("Trung tâm Khai thác Logistics Liên miền Sóng Thần - Dĩ An / TP.HCM")
                                .latitude(10.8900).longitude(106.7500).capacityPackages(350000).isActive(true).build());
                seedWarehouseIfMissing(Warehouse.builder().code(WH_CODE_HUB_DN)
                                .name("Trung tâm Khai thác Hub Miền Trung Đà Nẵng").type(WH_TYPE_HUB)
                                .provinceId(48).districtId(490).address("Khu công nghiệp Hòa Cầm, Cẩm Lệ, Đà Nẵng")
                                .latitude(16.0180).longitude(108.1900).capacityPackages(80000).isActive(true).build());
                seedWarehouseIfMissing(Warehouse.builder().code("SPOKE_DN_HC")
                                .name("Bưu cục Hải Châu - Đà Nẵng").type(WH_TYPE_SPOKE)
                                .provinceId(48).districtId(492)
                                .address("Số 04 Bạch Đằng, Thạch Thang, Hải Châu, Đà Nẵng")
                                .latitude(16.0750).longitude(108.2230).capacityPackages(12000).isActive(true).build());
                seedWarehouseIfMissing(Warehouse.builder().code("SPOKE_SGN_Q1")
                                .name("Bưu cục Bến Nghé - Quận 1").type(WH_TYPE_SPOKE)
                                .provinceId(79).districtId(760).address("Số 02 Công xã Paris, Bến Nghé, Quận 1, TP.HCM")
                                .latitude(10.7798).longitude(106.6999).capacityPackages(20000).isActive(true).build());
                seedWarehouseIfMissing(Warehouse.builder().code(WH_CODE_SPOKE_SGN_TB)
                                .name("Bưu cục Tân Bình").type(WH_TYPE_SPOKE)
                                .provinceId(79).districtId(766).address("Số 150 Cộng Hòa, Phường 12, Tân Bình, TP.HCM")
                                .latitude(10.8015).longitude(106.6521).capacityPackages(15000).isActive(true).build());
                seedWarehouseIfMissing(Warehouse.builder().code("HUB_CANTHO_MEKONG")
                                .name("Trung tâm Khai thác Hub Tây Nam Bộ - Cần Thơ").type(WH_TYPE_HUB)
                                .provinceId(92).districtId(916).address("Khu công nghiệp Trà Nóc, Bình Thủy, Cần Thơ")
                                .latitude(10.0850).longitude(105.7200).capacityPackages(60000).isActive(true).build());
                seedWarehouseIfMissing(Warehouse.builder().code("SPOKE_CT_NK")
                                .name("Bưu cục Ninh Kiều - Cần Thơ").type(WH_TYPE_SPOKE)
                                .provinceId(92).districtId(916).address("Số 02 Hòa Bình, Tân An, Ninh Kiều, Cần Thơ")
                                .latitude(10.0340).longitude(105.7830).capacityPackages(10000).isActive(true).build());
        }

        private void seedWarehouseIfMissing(Warehouse template) {
                if (!warehouseRepository.existsByCode(template.getCode())) {
                        warehouseRepository.save(template);
                }
        }

        private void initDeliveryRoutes() {
                Warehouse spokeCgWh = warehouseRepository.findByCode(WH_CODE_SPOKE_CG).orElse(null);
                Warehouse spokeHbtWh = warehouseRepository.findByCode("SPOKE_HN_HBT").orElse(null);
                Warehouse hubSgnWh = warehouseRepository.findByCode(WH_CODE_HUB_SGN).orElse(null);
                User shipperDuyTan = userRepository.findByUsername(USERNAME_SHIPPER_DUYTAN).orElse(null);

                List<DeliveryRoute> routes = List.of(
                                DeliveryRoute.builder()
                                                .routeCode("ROUTE_HN_CG_DUYTAN")
                                                .routeName("Tuyến Cầu Giấy - Duy Tân - Cầu Giấy")
                                                .provinceId(1)
                                                .provinceName(PROVINCE_HANOI)
                                                .districtName("Cầu Giấy")
                                                .wardName("Phường Cầu Giấy")
                                                .postOfficeId(spokeCgWh != null ? spokeCgWh.getId() : 4L)
                                                .postOfficeName(spokeCgWh != null ? spokeCgWh.getName()
                                                                : PO_CAU_GIAY_NAME)
                                                .assignedShipperId(shipperDuyTan != null ? shipperDuyTan.getId() : null)
                                                .assignedShipperName(shipperDuyTan != null ? shipperDuyTan.getFullName()
                                                                : "Bưu tá Nguyễn Văn Ship")
                                                .assignedShipperPhone(
                                                                shipperDuyTan != null ? shipperDuyTan.getPhoneNumber()
                                                                                : "0987111222")
                                                .streetKeywords("Duy Tân, Trần Thái Tông, Tôn Thất Thuyết, Cầu Giấy, Xuân Thủy")
                                                .description("Tuyến phục vụ khu vực văn phòng và chung cư đường Duy Tân, Cầu Giấy")
                                                .isActive(true)
                                                .build(),
                                DeliveryRoute.builder()
                                                .routeCode("ROUTE_HN_HBT_DACOVIET")
                                                .routeName("Tuyến Hai Bà Trưng - Đại Cồ Việt - Bạch Mai")
                                                .provinceId(1)
                                                .provinceName(PROVINCE_HANOI)
                                                .districtName("Hai Bà Trưng")
                                                .wardName("Phường Hai Bà Trưng")
                                                .postOfficeId(spokeHbtWh != null ? spokeHbtWh.getId() : 3L)
                                                .postOfficeName(spokeHbtWh != null ? spokeHbtWh.getName()
                                                                : "Bưu cục Hai Bà Trưng")
                                                .streetKeywords("Đại Cồ Việt, Bạch Mai, Giải Phóng, Phố Huế, Lê Thanh Nghị")
                                                .description("Tuyến trường đại học Bách Khoa, Xây Dựng, Kinh Tế và phố Đại Cồ Việt")
                                                .isActive(true)
                                                .build(),
                                DeliveryRoute.builder()
                                                .routeCode("ROUTE_SGN_TB_CONGHOA")
                                                .routeName("Tuyến Tân Bình - Cộng Hòa - Trường Chinh")
                                                .provinceId(79)
                                                .provinceName("Thành phố Hồ Chí Minh")
                                                .districtName("Tân Bình")
                                                .wardName("Phường Tân Sơn Hòa")
                                                .postOfficeId(hubSgnWh != null ? hubSgnWh.getId() : 2L)
                                                .postOfficeName(hubSgnWh != null ? hubSgnWh.getName()
                                                                : "Trung tâm Khai thác Hub Nam Sài Gòn")
                                                .streetKeywords("Cộng Hòa, Trường Chinh, Hoàng Hoa Thám, Tân Bình")
                                                .description("Tuyến giao nhận trục đường Cộng Hòa, Tân Bình")
                                                .isActive(true)
                                                .build());
                routeRepository.saveAll(routes);
                log.info("Đã khởi tạo thành công {} tuyến đường mẫu kèm phân bổ bưu tá phụ trách!", routes.size());
        }

        private void initProvincesAndWards() {
                log.info("Bắt đầu nạp danh mục 34 Tỉnh/Thành phố và 3321 Xã/Phường chuẩn hành chính từ dữ liệu chuẩn...");
                try {
                        wardRepository.deleteAllInBatch();
                        provinceRepository.deleteAllInBatch();

                        ObjectMapper mapper = new ObjectMapper();

                        ClassPathResource provResource = new ClassPathResource("data/provinces_34.json");
                        try (InputStream is = provResource.getInputStream()) {
                                List<Province> provinces = mapper.readValue(is, new TypeReference<List<Province>>() {
                                });
                                provinceRepository.saveAll(provinces);
                                log.info("Đã nạp thành công {} Tỉnh/Thành phố vào cơ sở dữ liệu!", provinces.size());
                        }

                        ClassPathResource wardResource = new ClassPathResource("data/wards_3321.json");
                        try (InputStream is = wardResource.getInputStream()) {
                                List<Ward> wards = mapper.readValue(is, new TypeReference<List<Ward>>() {
                                });
                                wardRepository.saveAll(wards);
                                log.info("Đã nạp thành công {} Xã/Phường trên toàn quốc vào cơ sở dữ liệu!",
                                                wards.size());
                        }
                } catch (Exception e) {
                        log.error("Lỗi khi nạp dữ liệu Tỉnh/Thành và Xã/Phường: {}", e.getMessage(), e);
                }
        }

        private String resolveEncodedSeedPassword() {
                String raw = (configuredDemoPassword != null && !configuredDemoPassword.isBlank())
                                ? configuredDemoPassword
                                : java.util.UUID.randomUUID().toString();
                return passwordEncoder.encode(raw);
        }

        private Role initRole(String roleName, String desc) {
                return roleRepository.findByRoleName(roleName)
                                .orElseGet(() -> roleRepository.save(Role.builder()
                                                .roleName(roleName)
                                                .description(desc)
                                                .build()));
        }

        private void initSupplyData(Role roleInventoryManager) {
                // Tài khoản Quản lý kho vật tư
                User inventoryUser = userRepository.findByUsername("inventory_hn").orElse(null);
                if (inventoryUser == null) {
                        inventoryUser = User.builder()
                                        .username("inventory_hn")
                                        .password(resolveEncodedSeedPassword())
                                        .fullName("Trần Văn Quản Kho Vật Tư")
                                        .phoneNumber("0988776655")
                                        .email("inventory_hn@rikkeipost.vn")
                                        .isActive(true)
                                        .roles(new HashSet<>(Set.of(roleInventoryManager)))
                                        .build();
                        inventoryUser = userRepository.save(inventoryUser);
                        log.info("Đã tạo tài khoản demo: inventory_hn (ROLE_INVENTORY_MANAGER)");
                }

                // Khởi tạo kho vật tư
                vn.rikkei.post.entity.SupplyWarehouse wh1 = supplyWarehouseRepository.findByCode("KVT_HN_01")
                                .orElse(null);
                if (wh1 == null) {
                        wh1 = vn.rikkei.post.entity.SupplyWarehouse.builder()
                                        .code("KVT_HN_01")
                                        .name("Kho Vật Tư & Trang Thiết Bị Tổng Miền Bắc")
                                        .address("Lô B2 Cụm Công nghiệp Cầu Giấy, Phường Dịch Vọng Hậu, Cầu Giấy, Hà Nội")
                                        .googleMapsUrl("https://maps.google.com/?q=21.0313,105.7831")
                                        .latitude(21.0313)
                                        .longitude(105.7831)
                                        .managerId(inventoryUser.getId())
                                        .managerName(inventoryUser.getFullName())
                                        .managerPhone(inventoryUser.getPhoneNumber())
                                        .status("ACTIVE")
                                        .notes("Kho tổng trung tâm điều phối toàn bộ trang thiết bị máy móc, bao tải, cân điện tử và đồng phục khu vực phía Bắc.")
                                        .build();
                        wh1 = supplyWarehouseRepository.save(wh1);

                        vn.rikkei.post.entity.SupplyWarehouse wh2 = vn.rikkei.post.entity.SupplyWarehouse.builder()
                                        .code("KVT_SGN_01")
                                        .name("Kho Vật Tư & Thiết Bị Khu Vực Nam Sài Gòn")
                                        .address("Kho A3 KCN Tân Bình, Phường Tây Thạnh, Tân Phú, TP. Hồ Chí Minh")
                                        .googleMapsUrl("https://maps.google.com/?q=10.8010,106.6320")
                                        .latitude(10.8010)
                                        .longitude(106.6320)
                                        .managerId(inventoryUser.getId())
                                        .managerName(inventoryUser.getFullName())
                                        .managerPhone(inventoryUser.getPhoneNumber())
                                        .status("ACTIVE")
                                        .notes("Kho vật tư phục vụ các bưu cục và Hub phía Nam.")
                                        .build();
                        supplyWarehouseRepository.save(wh2);
                        log.info("Đã khởi tạo danh sách Kho Vật Tư mẫu (KVT_HN_01, KVT_SGN_01)");
                }

                // Khởi tạo danh mục vật tư
                if (supplyItemRepository.count() == 0) {
                        List<vn.rikkei.post.entity.SupplyItem> sampleItems = List.of(
                                        vn.rikkei.post.entity.SupplyItem.builder()
                                                        .itemCode(ITEM_CODE_PRINTER)
                                                        .itemName("Máy in đơn nhiệt Xprinter XP-420B")
                                                        .category(CAT_EQUIPMENT)
                                                        .unit(UNIT_PIECE)
                                                        .specifications("Khổ in 108mm, cổng kết nối USB + LAN, tốc độ 152mm/giây")
                                                        .standardPrice(BigDecimal.valueOf(1850000))
                                                        .minStockAlert(5)
                                                        .isActive(true)
                                                        .build(),
                                        vn.rikkei.post.entity.SupplyItem.builder()
                                                        .itemCode("VT_SCAN_2D")
                                                        .itemName("Máy quét mã vạch 2D không dây Datalogic")
                                                        .category(CAT_EQUIPMENT)
                                                        .unit(UNIT_PIECE)
                                                        .specifications("Quét mã QR và barcode 1D/2D, kết nối Bluetooth/Wireless 2.4Ghz")
                                                        .standardPrice(BigDecimal.valueOf(2450000))
                                                        .minStockAlert(5)
                                                        .isActive(true)
                                                        .build(),
                                        vn.rikkei.post.entity.SupplyItem.builder()
                                                        .itemCode("VT_CAN_100")
                                                        .itemName("Cân điện tử công nghiệp 100kg tải trọng cao")
                                                        .category(CAT_EQUIPMENT)
                                                        .unit(UNIT_PIECE)
                                                        .specifications("Độ chính xác 10g, mặt sàn inox 40x50cm, màn hình LED hiển thị rõ nét")
                                                        .standardPrice(BigDecimal.valueOf(1200000))
                                                        .minStockAlert(3)
                                                        .isActive(true)
                                                        .build(),
                                        vn.rikkei.post.entity.SupplyItem.builder()
                                                        .itemCode("VT_BAO_50")
                                                        .itemName("Bao tải dứa dệt dày Rikkei Express (50kg)")
                                                        .category("VAT_TU_DONG_GOI")
                                                        .unit("Bao")
                                                        .specifications("Kích thước 80x120cm, dệt sợi PP dày dặn chống rách khi trung chuyển")
                                                        .standardPrice(BigDecimal.valueOf(18000))
                                                        .minStockAlert(100)
                                                        .isActive(true)
                                                        .build(),
                                        vn.rikkei.post.entity.SupplyItem.builder()
                                                        .itemCode("VT_BANGDINH")
                                                        .itemName("Cuộn băng dính in logo Rikkei Post 100m")
                                                        .category("VAT_TU_DONG_GOI")
                                                        .unit("Cuộn")
                                                        .specifications("Bản rộng 5cm, dài 100m, độ dính cao 50 mic")
                                                        .standardPrice(BigDecimal.valueOf(22000))
                                                        .minStockAlert(50)
                                                        .isActive(true)
                                                        .build(),
                                        vn.rikkei.post.entity.SupplyItem.builder()
                                                        .itemCode("VT_AOKHOAC")
                                                        .itemName("Áo khoác gió đồng phục bưu tá Rikkei (Size L)")
                                                        .category("DONG_PHUC")
                                                        .unit(UNIT_PIECE)
                                                        .specifications("Chất liệu vải dù 2 lớp chống gió nước, viền phản quang ban đêm")
                                                        .standardPrice(BigDecimal.valueOf(280000))
                                                        .minStockAlert(20)
                                                        .isActive(true)
                                                        .build(),
                                        vn.rikkei.post.entity.SupplyItem.builder()
                                                        .itemCode("VT_XE_DAY")
                                                        .itemName("Xe đẩy hàng 4 bánh sàn thép gấp gọn 300kg")
                                                        .category("DUNG_CU_KHO")
                                                        .unit(UNIT_PIECE)
                                                        .specifications("Tải trọng 300kg, bánh xe bọc cao su giảm tiếng ồn, tay gập")
                                                        .standardPrice(BigDecimal.valueOf(950000))
                                                        .minStockAlert(4)
                                                        .isActive(true)
                                                        .build());
                        List<vn.rikkei.post.entity.SupplyItem> savedItems = supplyItemRepository.saveAll(sampleItems);

                        // Nạp tồn kho cho Kho Tổng KVT_HN_01
                        for (vn.rikkei.post.entity.SupplyItem it : savedItems) {
                                int initialQty = switch (it.getItemCode()) {
                                        case ITEM_CODE_PRINTER -> 25;
                                        case "VT_SCAN_2D" -> 35;
                                        case "VT_CAN_100" -> 12;
                                        case "VT_BAO_50" -> 600;
                                        case "VT_BANGDINH" -> 320;
                                        case "VT_AOKHOAC" -> 80;
                                        default -> 15;
                                };
                                int damagedQty = ITEM_CODE_PRINTER.equals(it.getItemCode()) ? 2 : 0;

                                supplyInventoryRepository.save(vn.rikkei.post.entity.SupplyInventory.builder()
                                                .warehouse(wh1)
                                                .item(it)
                                                .quantity(initialQty)
                                                .damagedQuantity(damagedQty)
                                                .build());
                        }
                        log.info("Đã khởi tạo {} loại vật tư thiết bị và tồn kho mẫu tại {}", savedItems.size(),
                                        wh1.getName());
                }

                // Khởi tạo phiếu thu hồi đồ hỏng mẫu
                if (recallTicketRepository.count() == 0) {
                        recallTicketRepository.save(vn.rikkei.post.entity.EquipmentRecallTicket.builder()
                                        .ticketCode("TH_241126_1001")
                                        .postOfficeId(4L)
                                        .postOfficeName(PO_CAU_GIAY_NAME)
                                        .equipmentName("Máy in đơn nhiệt Xprinter XP-420B (Cháy adapter nguồn)")
                                        .quantity(1)
                                        .serialNumber("XP420B-CG-9988")
                                        .damageDescription(
                                                        "Máy in bị sập nguồn sau sự cố chập điện tại bàn phân loại, cắm sạc không lên nguồn.")
                                        .status("CHO_THU_HOI")
                                        .requesterName("Nguyễn Văn Quản Lý CG")
                                        .requesterPhone("0987654321")
                                        .build());
                        log.info("Đã khởi tạo phiếu thu hồi đồ hỏng mẫu trạng thái CHO_THU_HOI");
                }

                // Đồng bộ trạng thái đơn mẫu RKP261126926314 sẵn sàng cho bưu tá bưu cục đích
                // quét phát
                try {
                        jdbcTemplate.update(
                                        "UPDATE orders SET current_status = 'AT_SORTING_HUB', assigned_shipper_id = NULL, assigned_shipper_name = NULL, assigned_shipper_phone = NULL WHERE tracking_code = 'RKP261126926314'");
                } catch (Exception ex) {
                        log.warn("Lỗi cập nhật đơn RKP261126926314 trong DataInitializer: {}", ex.getMessage());
                }
                // Khởi tạo bài viết mẫu cho trang Home và Tin tức công ty
                if (postRepository.count() == 0) {
                        postRepository.save(Post.builder()
                                        .title("Rikkei Post mở rộng mạng lưới 63 tỉnh thành & Tối ưu hóa vận chuyển đa phương thức")
                                        .slug("rikkei-post-mo-rong-mang-luoi-63-tinh-thanh")
                                        .summary("Rikkei Post chính thức hoàn tất phủ sóng mạng lưới bưu cục và trung tâm chia chọn tự động tại 63 tỉnh thành toàn quốc, ứng dụng AI dự báo lộ trình thông minh.")
                                        .content("<h3>1. Khẳng định vị thế chuyển phát công nghệ cao</h3><p>Rikkei Post tự hào là đơn vị tiên phong ứng dụng công nghệ trí tuệ nhân tạo (AI) và hệ thống phân loại bưu gửi tự động hóa tại các Hub trung chuyển lớn miền Bắc, miền Trung và miền Nam.</p><h3>2. Mạng lưới 500+ bưu cục thông minh</h3><p>Với hơn 500 bưu cục trải dài từ thành thị đến nông thôn, đội ngũ 3.000 bưu tá chuyên nghiệp và hệ thống xe tải chuyên dụng kết nối liên tục 24/7, Rikkei Post cam kết thời gian giao nhận tối ưu, đáp ứng mọi nhu cầu gửi hàng hỏa tốc và thương mại điện tử.</p>")
                                        .category("NEWS")
                                        .status(STATUS_PUBLISHED)
                                        .isFeatured(true)
                                        .authorName("Ban Truyền Thông Rikkei Post")
                                        .viewCount(1250L)
                                        .publishedAt(java.time.LocalDateTime.now().minusDays(2))
                                        .thumbnailUrl("https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=800&q=80")
                                        .build());

                        postRepository.save(Post.builder()
                                        .title("Chính sách bồi thường thiệt hại và bảo hiểm hàng hóa chuyển phát Rikkei Post")
                                        .slug("chinh-sach-boi-thuong-thiet-hai-va-bao-hiem-hang-hoa")
                                        .summary("Quy định rõ ràng, minh bạch về quyền lợi của khách hàng và chủ shop khi gửi hàng tại Rikkei Post. Bồi thường lên đến 100% giá trị bưu gửi có khai giá.")
                                        .content("<h3>Chính Sách Bồi Thường & Bảo Hiểm Toàn Diện</h3><p>Nhằm đảm bảo tối đa quyền lợi cho quý đối tác kinh doanh và khách hàng, Rikkei Post ban hành quy chế bồi thường chi tiết:</p><ul><li><b>Bưu gửi mất mát/hư hỏng hoàn toàn có sử dụng dịch vụ khai giá:</b> Bồi thường 100% giá trị khai báo của bưu gửi.</li><li><b>Bưu gửi không sử dụng khai giá:</b> Bồi thường tối đa 04 lần cước chuyển phát bưu gửi tương ứng.</li><li><b>Thời gian xử lý khiếu nại:</b> Cam kết phản hồi và giải quyết bồi thường trong vòng 03 ngày làm việc kể từ khi xác minh nguyên nhân.</li></ul>")
                                        .category("POLICY")
                                        .status(STATUS_PUBLISHED)
                                        .isFeatured(true)
                                        .authorName("Phòng Pháp Chế & Dịch Vụ Khách Hàng")
                                        .viewCount(2840L)
                                        .publishedAt(java.time.LocalDateTime.now().minusDays(5))
                                        .thumbnailUrl("https://images.unsplash.com/photo-1450133064473-71024230f91b?auto=format&fit=crop&w=800&q=80")
                                        .build());

                        postRepository.save(Post.builder()
                                        .title("Quy định danh mục hàng cấm gửi và điều kiện an toàn bưu chính hàng không")
                                        .slug("quy-dinh-danh-muc-hang-cam-gui-va-an-toan-hang-khong")
                                        .summary("Danh mục chi tiết các mặt hàng cấm lưu thông, hàng dễ cháy nổ, pin lithium và hóa chất độc hại theo quy định của Bộ Thông tin & Truyền thông và Cục Hàng không Việt Nam.")
                                        .content("<h3>Quy Định Về An Toàn Bưu Chính & Hàng Hóa Cấm Gửi</h3><p>Rikkei Post tuân thủ nghiêm ngặt Luật Bưu chính Việt Nam và các tiêu chuẩn an toàn hàng không IATA:</p><ol><li>Chất ma túy, chất kích thích thần kinh, vũ khí quân dụng, trang thiết bị quân sự.</li><li>Vật hoặc chất dễ nổ, dễ cháy và các chất gây nguy hiểm hoặc làm mất vệ sinh, gây ô nhiễm môi trường.</li><li>Các loại tài liệu, ấn phẩm phản động, đồi trụy nhằm phá hoại an ninh trật tự.</li><li>Sinh vật sống, tiền Việt Nam, tiền nước ngoài và các giấy tờ có giá trị như tiền.</li></ol>")
                                        .category("POLICY")
                                        .status(STATUS_PUBLISHED)
                                        .isFeatured(false)
                                        .authorName("Ban An Ninh Mạng Lưới Rikkei Post")
                                        .viewCount(1520L)
                                        .publishedAt(java.time.LocalDateTime.now().minusDays(7))
                                        .thumbnailUrl("https://images.unsplash.com/photo-1578575437130-527eed3abbec?auto=format&fit=crop&w=800&q=80")
                                        .build());

                        postRepository.save(Post.builder()
                                        .title("Ưu đãi Tết 2026: Giảm ngay 20% cước chuyển phát hỏa tốc toàn quốc")
                                        .slug("uu-dai-tet-2026-giam-20-phan-tram-cuoc-hoa-toc")
                                        .summary("Chương trình tri ân quý khách hàng và các chủ shop online đồng hành cùng Rikkei Post trong năm 2026 với gói cước siêu tiết kiệm và cam kết giao đúng hẹn.")
                                        .content("<h3>Đón Xuân Bính Ngọ 2026 - Gửi Trọn Niềm Tin Cùng Rikkei Post</h3><p>Từ ngày 01/12 đến hết 28 Tết, tất cả các đơn hàng tạo qua cổng thông tin Rikkei Post hoặc kết nối API sàn TMĐT đều được áp dụng mức chiết khấu 20% cho dịch vụ Chuyển phát Hỏa tốc liên tỉnh.</p>")
                                        .category("PROMOTION")
                                        .status(STATUS_PUBLISHED)
                                        .isFeatured(true)
                                        .authorName("Phòng Phát Triển Kinh Doanh")
                                        .viewCount(3410L)
                                        .publishedAt(java.time.LocalDateTime.now().minusDays(1))
                                        .thumbnailUrl("https://images.unsplash.com/photo-1513151233558-d860c5398176?auto=format&fit=crop&w=800&q=80")
                                        .build());

                        postRepository.save(Post.builder()
                                        .title("Cẩm nang đóng gói hàng dễ vỡ & Hướng dẫn tra cứu hành trình tự động qua AI")
                                        .slug("cam-nang-dong-goi-hang-de-vo-va-tra-cuu-ai")
                                        .summary("Bí quyết đóng gói đồ gốm sứ, đồ điện tử công nghệ và mỹ phẩm an toàn khi gửi bưu chính cùng cách tương tác với Trợ lý ảo AI CSKH 24/7.")
                                        .content("<h3>1. Nguyên tắc đóng gói 3 lớp bảo vệ</h3><p>Đối với các mặt hàng chai lọ thủy tinh, nước hoa hoặc đồ điện tử: Cần sử dụng tối thiểu 2-3 lớp xốp bóng khí (bubble wrap), cố định các góc cạnh bằng mút xốp định hình và chèn chặt khoảng trống trong thùng carton bằng giấy hạt nở.</p><h3>2. Tra cứu tức thời qua Trợ lý AI</h3><p>Khách hàng chỉ cần nhập mã vận đơn hoặc hỏi trực tiếp Trợ lý AI ngay tại góc dưới màn hình, hệ thống sẽ phân tích dữ liệu GPS thực tế của xe tải và bưu tá để cung cấp thời gian giao hàng dự kiến (ETA) chính xác từng phút.</p>")
                                        .category("GUIDE")
                                        .status(STATUS_PUBLISHED)
                                        .isFeatured(false)
                                        .authorName("Ban Đào Tạo & Tiêu Chuẩn Vận Hành")
                                        .viewCount(980L)
                                        .publishedAt(java.time.LocalDateTime.now().minusDays(3))
                                        .thumbnailUrl("https://images.unsplash.com/photo-1549465220-1a8b9238cd48?auto=format&fit=crop&w=800&q=80")
                                        .build());
                        log.info("✅ Đã khởi tạo 5 bài viết mẫu cho trang Home và Tin tức chính sách");
                }
        }
}
