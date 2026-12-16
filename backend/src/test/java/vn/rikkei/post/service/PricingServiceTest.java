package vn.rikkei.post.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.rikkei.post.dto.pricing.CalculatePriceRequest;
import vn.rikkei.post.dto.pricing.PriceEstimateResponse;
import vn.rikkei.post.entity.PricingPolicy;
import vn.rikkei.post.repository.OrderRepository;
import vn.rikkei.post.repository.PricingMatrixRepository;
import vn.rikkei.post.repository.PricingPolicyRepository;
import vn.rikkei.post.service.impl.PricingServiceImpl;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;

@ExtendWith(MockitoExtension.class)
class PricingServiceTest {

    @Mock
    private PricingMatrixRepository pricingMatrixRepository;

    @Mock
    private PricingPolicyRepository pricingPolicyRepository;

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private RedisService redisService;

    private PricingService pricingService;

    @BeforeEach
    void setUp() {
        pricingService = new PricingServiceImpl(pricingMatrixRepository, pricingPolicyRepository, orderRepository, redisService);
        lenient().when(pricingPolicyRepository.findFirstByOrderByIdAsc())
                .thenReturn(Optional.of(PricingPolicy.builder().build()));
        lenient().when(pricingMatrixRepository.findByServiceTypeAndZoneTypeAndIsActiveTrue(anyString(), anyString()))
                .thenReturn(Optional.empty());
    }

    @Test
    @DisplayName("Xác định 4 tuyến cước chuẩn: Nội tỉnh, Nội miền, Liên miền Trục chính (HN-ĐN-HCM), Liên miền Tỉnh khác")
    void testDetermineZone_AllFourRoutes() {
        assertEquals("INTRA_PROVINCE", pricingService.determineZone(1, 1));     // Hà Nội -> Hà Nội
        assertEquals("INTRA_REGION", pricingService.determineZone(1, 31));      // Hà Nội -> Hải Phòng (Cùng Miền Bắc)
        assertEquals("INTER_REGION_NEAR", pricingService.determineZone(1, 79)); // Hà Nội -> TP.HCM (Trục chính)
        assertEquals("INTER_REGION_NEAR", pricingService.determineZone(1, 48)); // Hà Nội -> Đà Nẵng (Trục chính)
        assertEquals("INTER_REGION_NEAR", pricingService.determineZone(48, 79));// Đà Nẵng -> TP.HCM (Trục chính)
        assertEquals("INTER_REGION_FAR", pricingService.determineZone(1, 92));  // Hà Nội -> Cần Thơ (Các tỉnh khác)
        assertEquals("INTER_REGION_FAR", pricingService.determineZone(31, 79)); // Hải Phòng -> TP.HCM (Các tỉnh khác)
    }

    @Test
    @DisplayName("Bảng giá Ảnh 1 - Tuyến Nội tỉnh qua đủ 6 nấc khối lượng & thời gian 12-24h")
    void testPricingImage1_IntraProvince() {
        assertFeeAndEta(1, 1, 200, 17000, 12, 24, "12 – 24 giờ");
        assertFeeAndEta(1, 1, 500, 17000, 12, 24, "12 – 24 giờ");
        assertFeeAndEta(1, 1, 1000, 21000, 12, 24, "12 – 24 giờ");
        assertFeeAndEta(1, 1, 1500, 25000, 12, 24, "12 – 24 giờ");
        assertFeeAndEta(1, 1, 2000, 27000, 12, 24, "12 – 24 giờ");
        assertFeeAndEta(1, 1, 2500, 29500, 12, 24, "12 – 24 giờ"); // 27000 + 2500
        assertFeeAndEta(1, 1, 2600, 32000, 12, 24, "12 – 24 giờ"); // 27000 + 2*2500
    }

    @Test
    @DisplayName("Bảng giá Ảnh 1 - Tuyến Nội miền (Cùng miền) qua 6 nấc & thời gian 24-48h")
    void testPricingImage1_IntraRegion() {
        assertFeeAndEta(1, 31, 250, 30000, 24, 48, "24 – 48 giờ");
        assertFeeAndEta(1, 31, 500, 31000, 24, 48, "24 – 48 giờ");
        assertFeeAndEta(1, 31, 1000, 43000, 24, 48, "24 – 48 giờ");
        assertFeeAndEta(1, 31, 1500, 52000, 24, 48, "24 – 48 giờ");
        assertFeeAndEta(1, 31, 2000, 64000, 24, 48, "24 – 48 giờ");
        assertFeeAndEta(1, 31, 2500, 69000, 24, 48, "24 – 48 giờ"); // 64000 + 5000
    }

    @Test
    @DisplayName("Bảng giá Ảnh 1 - Liên miền Trục chính (HN - ĐN - HCM) qua 6 nấc & thời gian 24-48h")
    void testPricingImage1_InterRegionMainTrunk() {
        assertFeeAndEta(1, 79, 250, 33000, 24, 48, "24 – 48 giờ");
        assertFeeAndEta(1, 79, 500, 37000, 24, 48, "24 – 48 giờ");
        assertFeeAndEta(1, 79, 1000, 53000, 24, 48, "24 – 48 giờ");
        assertFeeAndEta(1, 79, 1500, 68000, 24, 48, "24 – 48 giờ");
        assertFeeAndEta(1, 79, 2000, 83000, 24, 48, "24 – 48 giờ");
        assertFeeAndEta(1, 79, 2500, 95000, 24, 48, "24 – 48 giờ"); // 83000 + 12000
    }

    @Test
    @DisplayName("Bảng giá Ảnh 1 - Liên miền Các tỉnh khác qua 6 nấc & thời gian 2-3 ngày")
    void testPricingImage1_InterRegionOther() {
        assertFeeAndEta(1, 92, 250, 35000, 48, 72, "2 – 3 ngày");
        assertFeeAndEta(1, 92, 500, 38000, 48, 72, "2 – 3 ngày");
        assertFeeAndEta(1, 92, 1000, 56000, 48, 72, "2 – 3 ngày");
        assertFeeAndEta(1, 92, 1500, 72000, 48, 72, "2 – 3 ngày");
        assertFeeAndEta(1, 92, 2000, 87000, 48, 72, "2 – 3 ngày");
        assertFeeAndEta(1, 92, 2500, 99500, 48, 72, "2 – 3 ngày"); // 87000 + 12500
    }

    @Test
    @DisplayName("Kiểm tra tính trọng lượng quy đổi thể tích (DxRxC / 6000) & phí thu hộ COD 1%")
    void testVolumetricWeightAndOnePercentCodFee() {
        // 30x20x10 = 6000 cm3 -> 1000g (Nội tỉnh: 21,000đ)
        // COD 450,000đ -> 1% = 4,500đ
        CalculatePriceRequest request = CalculatePriceRequest.builder()
                .senderProvinceId(1)
                .receiverProvinceId(1)
                .actualWeightGram(300)
                .lengthCm(30)
                .widthCm(20)
                .heightCm(10)
                .itemValue(BigDecimal.valueOf(200000))
                .codAmount(BigDecimal.valueOf(450000))
                .serviceType("STANDARD")
                .build();

        PriceEstimateResponse response = pricingService.calculatePrice(request);

        assertEquals(300, response.getActualWeightGram());
        assertEquals(1000, response.getVolumetricWeightGram());
        assertEquals(1000, response.getBillableWeightGram());
        assertEquals(0, BigDecimal.valueOf(21000).compareTo(response.getShippingFee()));
        assertEquals(0, BigDecimal.valueOf(4500).compareTo(response.getCodFee()));
        assertEquals(0, BigDecimal.ZERO.compareTo(response.getInsuranceFee()));
        assertEquals(0, BigDecimal.valueOf(25500).compareTo(response.getTotalFee()));
    }

    @Test
    @DisplayName("Kiểm tra phí bảo hiểm khai giá 0.5% khi giá trị > 1,000,000đ và không thu COD = 0đ phí COD")
    void testInsuranceFeeAndZeroCodFee() {
        CalculatePriceRequest request = CalculatePriceRequest.builder()
                .senderProvinceId(1)
                .receiverProvinceId(1)
                .actualWeightGram(500)
                .lengthCm(10)
                .widthCm(10)
                .heightCm(10)
                .itemValue(BigDecimal.valueOf(2000000))
                .codAmount(BigDecimal.ZERO)
                .serviceType("STANDARD")
                .build();

        PriceEstimateResponse response = pricingService.calculatePrice(request);

        assertEquals(0, BigDecimal.valueOf(17000).compareTo(response.getShippingFee()));
        assertEquals(0, BigDecimal.valueOf(10000).compareTo(response.getInsuranceFee()));
        assertEquals(0, BigDecimal.ZERO.compareTo(response.getCodFee()));
        assertEquals(0, BigDecimal.valueOf(27000).compareTo(response.getTotalFee()));
    }

    private void assertFeeAndEta(
            int senderProv, int receiverProv, int weightGram,
            long expectedShipping, int expectedMinHours, int expectedMaxHours, String expectedEtaText
    ) {
        CalculatePriceRequest req = CalculatePriceRequest.builder()
                .senderProvinceId(senderProv)
                .receiverProvinceId(receiverProv)
                .actualWeightGram(weightGram)
                .lengthCm(5)
                .widthCm(5)
                .heightCm(5)
                .itemValue(BigDecimal.ZERO)
                .codAmount(BigDecimal.ZERO)
                .serviceType("STANDARD")
                .build();
        PriceEstimateResponse res = pricingService.calculatePrice(req);
        assertEquals(0, BigDecimal.valueOf(expectedShipping).compareTo(res.getShippingFee()),
                () -> String.format("Sai cước %d->%d (%dg): expected %d, actual %s",
                        senderProv, receiverProv, weightGram, expectedShipping, res.getShippingFee()));
        assertEquals(expectedMinHours, res.getEstimatedDeliveryMinHours());
        assertEquals(expectedMaxHours, res.getEstimatedDeliveryHours());
        assertTrue(res.getEstimatedDeliveryText().contains(expectedEtaText),
                "Expected text containing '" + expectedEtaText + "' but got '" + res.getEstimatedDeliveryText() + "'");
    }
}
