package vn.rikkei.post.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.rikkei.post.dto.pricing.InstantQuoteRequest;
import vn.rikkei.post.dto.pricing.InstantQuoteResponse;
import vn.rikkei.post.entity.InstantPricingConfig;
import vn.rikkei.post.entity.PricingSurgeRule;
import vn.rikkei.post.repository.InstantPricingConfigRepository;
import vn.rikkei.post.repository.PricingSurgeRuleRepository;
import vn.rikkei.post.service.impl.InstantPricingServiceImpl;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class InstantPricingServiceTest {

    @Mock
    private InstantPricingConfigRepository configRepository;

    @Mock
    private PricingSurgeRuleRepository surgeRuleRepository;

    @InjectMocks
    private InstantPricingServiceImpl instantPricingService;

    private InstantPricingConfig defaultConfig;

    @BeforeEach
    void setUp() {
        defaultConfig = InstantPricingConfig.builder()
                .id(1L)
                .baseFare(BigDecimal.valueOf(10000))
                .baseDistanceKm(2.0)
                .pricePerKm(BigDecimal.valueOf(5000))
                .minFare(BigDecimal.valueOf(20000))
                .driverCommissionRate(new BigDecimal("0.2000"))
                .isActive(true)
                .build();
        lenient().when(configRepository.findFirstByIsActiveTrueOrderByIdAsc()).thenReturn(Optional.of(defaultConfig));
        lenient().when(surgeRuleRepository.findByIsActiveTrueOrderByIdAsc()).thenReturn(List.of());
    }

    @Test
    @DisplayName("Tính giá cơ bản Hỏa tốc: min tối thiểu 20,000đ; 6km = 30,000đ (20% chiết khấu, 80% tài xế)")
    void calculateInstantQuote_BaseAndPerKmFare() {
        InstantQuoteResponse shortTrip = instantPricingService.calculateInstantQuote(
                InstantQuoteRequest.builder().distanceKm(1.5).build());
        assertEquals(0, BigDecimal.valueOf(20000).compareTo(shortTrip.getBaseAmount()));
        assertEquals(0, BigDecimal.valueOf(20000).compareTo(shortTrip.getShippingFee()));
        assertEquals(0, BigDecimal.valueOf(4000).compareTo(shortTrip.getDriverCommissionAmount()));
        assertEquals(0, BigDecimal.valueOf(16000).compareTo(shortTrip.getDriverNetAmount()));
        assertEquals(0, BigDecimal.valueOf(4000).compareTo(shortTrip.getRequiredDriverWalletBalance()));

        InstantQuoteResponse threeKmTrip = instantPricingService.calculateInstantQuote(
                InstantQuoteRequest.builder().distanceKm(3.0).build());
        assertEquals(0, BigDecimal.valueOf(20000).compareTo(threeKmTrip.getBaseAmount()));
        assertEquals(0, BigDecimal.valueOf(20000).compareTo(threeKmTrip.getShippingFee()));

        // Ngay cả khi bản ghi DB cũ lưu minFare = 17,000đ thì hệ thống vẫn áp sàn tối thiểu 20,000đ
        defaultConfig.setMinFare(BigDecimal.valueOf(17000));
        InstantQuoteResponse floorEnforcedTrip = instantPricingService.calculateInstantQuote(
                InstantQuoteRequest.builder().distanceKm(1.0).build());
        assertEquals(0, BigDecimal.valueOf(20000).compareTo(floorEnforcedTrip.getShippingFee()));

        InstantQuoteResponse sixKmTrip = instantPricingService.calculateInstantQuote(
                InstantQuoteRequest.builder().distanceKm(6.0).build());
        assertEquals(0, BigDecimal.valueOf(30000).compareTo(sixKmTrip.getBaseAmount()));
        assertEquals(0, BigDecimal.valueOf(30000).compareTo(sixKmTrip.getShippingFee()));
        assertEquals(0, BigDecimal.valueOf(6000).compareTo(sixKmTrip.getDriverCommissionAmount()));
        assertEquals(0, BigDecimal.valueOf(24000).compareTo(sixKmTrip.getDriverNetAmount()));
    }

    @Test
    @DisplayName("Áp dụng phụ thu theo đúng thứ tự: MULTIPLIER trước rồi mới cộng FIXED_ADD")
    void calculateInstantQuote_AppliesMultiplierBeforeFixedAdd() {
        LocalDateTime now = LocalDateTime.of(2026, 12, 23, 18, 0);
        PricingSurgeRule fixedRule = PricingSurgeRule.builder()
                .id(1L).name("Phụ thu giờ cao điểm").ruleType("PEAK_HOUR")
                .adjustmentMode("FIXED_ADD").value(BigDecimal.valueOf(5000))
                .isActive(true).build();
        PricingSurgeRule multiplierRule = PricingSurgeRule.builder()
                .id(2L).name("Mưa bão").ruleType("WEATHER")
                .adjustmentMode("MULTIPLIER").value(new BigDecimal("1.50"))
                .isActive(true).build();

        when(surgeRuleRepository.findByIsActiveTrueOrderByIdAsc()).thenReturn(List.of(fixedRule, multiplierRule));

        // 4km => base = 10,000 + 2*5,000 = 20,000
        // MULTIPLIER x1.5 => 30,000; FIXED_ADD +5,000 => 35,000 (surge = 15,000)
        // Commission 20% = 7,000; Driver Net = 28,000
        InstantQuoteResponse quote = instantPricingService.calculateInstantQuote(
                InstantQuoteRequest.builder().distanceKm(4.0).build(), now);

        assertEquals(0, BigDecimal.valueOf(20000).compareTo(quote.getBaseAmount()));
        assertEquals(0, BigDecimal.valueOf(15000).compareTo(quote.getSurgeAmount()));
        assertEquals(0, BigDecimal.valueOf(35000).compareTo(quote.getShippingFee()));
        assertEquals(0, BigDecimal.valueOf(7000).compareTo(quote.getDriverCommissionAmount()));
        assertEquals(0, BigDecimal.valueOf(28000).compareTo(quote.getDriverNetAmount()));
        assertEquals(2, quote.getAppliedRules().size());
        assertEquals("MULTIPLIER", quote.getAppliedRules().get(0).getAdjustmentMode());
        assertEquals("FIXED_ADD", quote.getAppliedRules().get(1).getAdjustmentMode());
    }

    @Test
    @DisplayName("Lọc quy tắc phụ thu theo isActive, khung thời gian startAt/endAt và provinceName")
    void calculateInstantQuote_FiltersByActiveDateAndProvince() {
        LocalDateTime now = LocalDateTime.of(2026, 12, 23, 12, 0);

        PricingSurgeRule expiredRule = PricingSurgeRule.builder()
                .id(1L).name("Hết hạn").ruleType("HOLIDAY").adjustmentMode("FIXED_ADD")
                .value(BigDecimal.valueOf(20000)).startAt(now.minusDays(2)).endAt(now.minusHours(1)).isActive(true).build();
        PricingSurgeRule futureRule = PricingSurgeRule.builder()
                .id(2L).name("Chưa bắt đầu").ruleType("HOLIDAY").adjustmentMode("FIXED_ADD")
                .value(BigDecimal.valueOf(20000)).startAt(now.plusHours(1)).endAt(now.plusDays(1)).isActive(true).build();
        PricingSurgeRule wrongProvinceRule = PricingSurgeRule.builder()
                .id(3L).name("Mưa TP.HCM").ruleType("WEATHER").adjustmentMode("FIXED_ADD")
                .value(BigDecimal.valueOf(15000)).provinceName("Thành phố Hồ Chí Minh").isActive(true).build();
        PricingSurgeRule matchingProvinceRule = PricingSurgeRule.builder()
                .id(4L).name("Mưa Hà Nội").ruleType("WEATHER").adjustmentMode("FIXED_ADD")
                .value(BigDecimal.valueOf(8000)).provinceName("Thành phố Hà Nội")
                .startAt(now.minusHours(2)).endAt(now.plusHours(2)).isActive(true).build();
        PricingSurgeRule nationwideRule = PricingSurgeRule.builder()
                .id(5L).name("Toàn quốc").ruleType("CUSTOM").adjustmentMode("FIXED_ADD")
                .value(BigDecimal.valueOf(2000)).provinceName("").isActive(true).build();
        PricingSurgeRule inactiveRule = PricingSurgeRule.builder()
                .id(6L).name("Đã tắt").ruleType("CUSTOM").adjustmentMode("FIXED_ADD")
                .value(BigDecimal.valueOf(50000)).isActive(false).build();

        when(surgeRuleRepository.findByIsActiveTrueOrderByIdAsc()).thenReturn(
                List.of(expiredRule, futureRule, wrongProvinceRule, matchingProvinceRule, nationwideRule, inactiveRule));

        InstantQuoteResponse quote = instantPricingService.calculateInstantQuote(
                InstantQuoteRequest.builder().distanceKm(2.0).provinceName("Thành phố Hà Nội").build(), now);

        // base = max(10,000, minFare 20,000) = 20,000 + matchingProvince (8,000) + nationwide (2,000) = 30,000
        assertEquals(0, BigDecimal.valueOf(20000).compareTo(quote.getBaseAmount()));
        assertEquals(0, BigDecimal.valueOf(10000).compareTo(quote.getSurgeAmount()));
        assertEquals(0, BigDecimal.valueOf(30000).compareTo(quote.getShippingFee()));
        assertEquals(2, quote.getAppliedRules().size());
    }

    @Test
    @DisplayName("Fallback Haversine x 1.3 khi không truyền distanceKm")
    void calculateInstantQuote_HaversineFallbackWhenDistanceMissing() {
        InstantQuoteResponse quote = instantPricingService.calculateInstantQuote(
                InstantQuoteRequest.builder()
                        .senderLat(21.0285).senderLng(105.8542)
                        .receiverLat(21.0500).receiverLng(105.8000)
                        .build());

        assertNotNull(quote.getDistanceKm());
        assertTrue(quote.getDistanceKm() > 5.0);
        assertTrue(quote.getShippingFee().compareTo(BigDecimal.valueOf(10000)) > 0);
    }

    @Test
    @DisplayName("Từ chối tọa độ khi một trong hai đầu là (0,0), gần (0,0) hoặc NaN/Infinity")
    void hasValidCoordinates_RejectsSingleZeroNearZeroOrNonFiniteEndpoint() {
        assertFalse(InstantPricingServiceImpl.hasValidCoordinates(21.0285, 105.8542, 0.0, 0.0));
        assertFalse(InstantPricingServiceImpl.hasValidCoordinates(0.0, 0.0, 21.0285, 105.8542));
        assertFalse(InstantPricingServiceImpl.hasValidCoordinates(21.0285, 105.8542, 0.00005, -0.00005));
        assertFalse(InstantPricingServiceImpl.hasValidCoordinates(Double.NaN, 105.8542, 21.05, 105.80));
        assertFalse(InstantPricingServiceImpl.hasValidCoordinates(21.0285, Double.POSITIVE_INFINITY, 21.05, 105.80));
        assertTrue(InstantPricingServiceImpl.hasValidCoordinates(0.0, 105.8542, 10.7769, 106.7009));

        InstantQuoteResponse quote = instantPricingService.calculateInstantQuote(
                InstantQuoteRequest.builder()
                        .senderLat(21.0285).senderLng(105.8542)
                        .receiverLat(0.0).receiverLng(0.0)
                        .build());

        assertEquals(0.0, quote.getDistanceKm());
        assertEquals(0, BigDecimal.valueOf(20000).compareTo(quote.getShippingFee()));
    }
}
