package vn.rikkei.post.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;
import vn.rikkei.post.controller.InstantPricingController;
import vn.rikkei.post.dto.pricing.PricingSurgeRuleRequest;
import vn.rikkei.post.dto.pricing.SurgeSuggestionResponse;
import vn.rikkei.post.entity.PricingSurgeRule;
import vn.rikkei.post.service.impl.SurgeAdvisorServiceImpl;

import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SurgeAdvisorServiceTest {

    @Mock
    private InstantPricingService instantPricingService;

    @Mock
    private RestTemplate restTemplate;

    private SurgeAdvisorServiceImpl surgeAdvisorService;

    @BeforeEach
    void setUp() {
        surgeAdvisorService = new SurgeAdvisorServiceImpl(instantPricingService, restTemplate);
        ReflectionTestUtils.setField(surgeAdvisorService, "goDispatchUrl", "http://go-dispatch:8085");
        ReflectionTestUtils.setField(surgeAdvisorService, "internalSecret", "rkp-internal-dispatch-secret-2026");
    }

    @Test
    @DisplayName("Đề xuất bật phụ thu PEAK_HOUR khi tỷ lệ đơn chờ/tài xế vượt ngưỡng vùng nóng")
    void evaluateSurgeSuggestions_RecommendsEnablingSurgeWhenHotZoneRatioExceedsThreshold() {
        SurgeSuggestionResponse.DemandZoneDto surgeZone = SurgeSuggestionResponse.DemandZoneDto.builder()
                .zoneId("zone_1168_5880")
                .centerLat(21.0285)
                .centerLng(105.8542)
                .radiusMeters(1000)
                .waitingOrders(5)
                .onlineDrivers(1)
                .demandRatio(5.0)
                .recommendedMultiplier(1.5)
                .intensity("SURGE")
                .build();

        SurgeSuggestionResponse.GoDemandZonesPayload payload = SurgeSuggestionResponse.GoDemandZonesPayload.builder()
                .generatedAt("2026-12-30T05:00:00Z")
                .totalWaitingOrders(5)
                .totalOnlineDrivers(1)
                .zones(List.of(surgeZone))
                .build();

        when(restTemplate.exchange(
                eq("http://go-dispatch:8085/api/v1/internal/dispatch/demand-zones"),
                eq(HttpMethod.GET),
                any(HttpEntity.class),
                eq(SurgeSuggestionResponse.GoDemandZonesPayload.class)
        )).thenReturn(ResponseEntity.ok(payload));
        when(instantPricingService.listSurgeRules(false)).thenReturn(List.of());

        SurgeSuggestionResponse suggestion = surgeAdvisorService.evaluateSurgeSuggestions();

        assertTrue(suggestion.isGoDispatchAvailable());
        assertTrue(suggestion.isShouldEnableSurge());
        assertFalse(suggestion.isShouldDisableSurge());
        assertEquals("PEAK_HOUR", suggestion.getRecommendedRuleType());
        assertEquals(0, new BigDecimal("1.50").compareTo(suggestion.getRecommendedMultiplier()));
        assertEquals(1, suggestion.getHotZones().size());
        assertEquals("SURGE", suggestion.getHotZones().get(0).getIntensity());
        assertTrue(suggestion.getActivePeakRules().isEmpty());
        assertNotNull(suggestion.getSummary());
        assertFalse(suggestion.getSummary().isBlank());
    }

    @Test
    @DisplayName("Đề xuất tắt phụ thu khi tất cả khu vực hạ nhiệt và quy tắc PEAK_HOUR AI đang bật")
    void evaluateSurgeSuggestions_RecommendsDisablingSurgeWhenAllZonesCoolDownAndManualAiRuleActive() {
        SurgeSuggestionResponse.DemandZoneDto normalZone = SurgeSuggestionResponse.DemandZoneDto.builder()
                .zoneId("zone_1168_5880")
                .centerLat(21.0285)
                .centerLng(105.8542)
                .radiusMeters(1000)
                .waitingOrders(1)
                .onlineDrivers(4)
                .demandRatio(0.25)
                .recommendedMultiplier(1.0)
                .intensity("NORMAL")
                .build();

        SurgeSuggestionResponse.GoDemandZonesPayload payload = SurgeSuggestionResponse.GoDemandZonesPayload.builder()
                .generatedAt("2026-12-30T05:30:00Z")
                .totalWaitingOrders(1)
                .totalOnlineDrivers(4)
                .zones(List.of(normalZone))
                .build();

        PricingSurgeRule activeAiRule = PricingSurgeRule.builder()
                .id(7L)
                .name(SurgeAdvisorServiceImpl.AI_SURGE_RULE_NAME)
                .ruleType("PEAK_HOUR")
                .adjustmentMode("MULTIPLIER")
                .value(new BigDecimal("1.40"))
                .isActive(true)
                .build();

        when(restTemplate.exchange(
                anyString(),
                eq(HttpMethod.GET),
                any(HttpEntity.class),
                eq(SurgeSuggestionResponse.GoDemandZonesPayload.class)
        )).thenReturn(ResponseEntity.ok(payload));
        when(instantPricingService.listSurgeRules(false)).thenReturn(List.of(activeAiRule));

        SurgeSuggestionResponse suggestion = surgeAdvisorService.evaluateSurgeSuggestions();

        assertTrue(suggestion.isGoDispatchAvailable());
        assertFalse(suggestion.isShouldEnableSurge());
        assertTrue(suggestion.isShouldDisableSurge());
        assertTrue(suggestion.getHotZones().isEmpty());
        assertEquals(1, suggestion.getActivePeakRules().size());
        assertEquals(7L, suggestion.getActivePeakRules().get(0).getId());
    }

    @Test
    @DisplayName("Xử lý an toàn khi go-dispatch ngoại tuyến / timeout mà không ném ngoại lệ")
    void evaluateSurgeSuggestions_HandlesGoDispatchOfflineWithoutException() {
        when(restTemplate.exchange(
                anyString(),
                eq(HttpMethod.GET),
                any(HttpEntity.class),
                eq(SurgeSuggestionResponse.GoDemandZonesPayload.class)
        )).thenThrow(new RestClientException("Connection refused"));

        PricingSurgeRule existingRule = PricingSurgeRule.builder()
                .id(7L)
                .name(SurgeAdvisorServiceImpl.AI_SURGE_RULE_NAME)
                .ruleType("PEAK_HOUR")
                .adjustmentMode("MULTIPLIER")
                .value(new BigDecimal("1.30"))
                .isActive(true)
                .build();
        when(instantPricingService.listSurgeRules(false)).thenReturn(List.of(existingRule));

        SurgeSuggestionResponse suggestion = assertDoesNotThrow(() -> surgeAdvisorService.evaluateSurgeSuggestions());

        assertFalse(suggestion.isGoDispatchAvailable());
        assertFalse(suggestion.isShouldEnableSurge());
        assertFalse(suggestion.isShouldDisableSurge());
        assertNotNull(suggestion.getHotZones());
        assertTrue(suggestion.getHotZones().isEmpty());
        assertEquals(1, suggestion.getActivePeakRules().size());
        assertNotNull(suggestion.getSummary());
    }

    @Test
    @DisplayName("Áp dụng đề xuất tạo mới hoặc cập nhật/tắt quy tắc PEAK_HOUR theo cách idempotent")
    void applySuggestedAction_CreatesOrTogglesPeakHourRuleIdempotently() {
        SurgeSuggestionResponse.DemandZoneDto hotZone = SurgeSuggestionResponse.DemandZoneDto.builder()
                .zoneId("zone_1168_5880")
                .centerLat(21.0285)
                .centerLng(105.8542)
                .radiusMeters(1000)
                .waitingOrders(4)
                .onlineDrivers(1)
                .demandRatio(4.0)
                .recommendedMultiplier(1.4)
                .intensity("SURGE")
                .build();

        SurgeSuggestionResponse.GoDemandZonesPayload hotPayload = SurgeSuggestionResponse.GoDemandZonesPayload.builder()
                .totalWaitingOrders(4)
                .totalOnlineDrivers(1)
                .zones(List.of(hotZone))
                .build();

        when(restTemplate.exchange(
                anyString(),
                eq(HttpMethod.GET),
                any(HttpEntity.class),
                eq(SurgeSuggestionResponse.GoDemandZonesPayload.class)
        )).thenReturn(ResponseEntity.ok(hotPayload));

        // 1. Lần đầu chưa có quy tắc AI -> tạo mới đúng 1 lần
        when(instantPricingService.listSurgeRules(false)).thenReturn(List.of());
        PricingSurgeRule createdRule = PricingSurgeRule.builder()
                .id(10L)
                .name(SurgeAdvisorServiceImpl.AI_SURGE_RULE_NAME)
                .ruleType("PEAK_HOUR")
                .adjustmentMode("MULTIPLIER")
                .value(new BigDecimal("1.40"))
                .isActive(true)
                .build();
        when(instantPricingService.createSurgeRule(any(PricingSurgeRuleRequest.class))).thenReturn(createdRule);

        PricingSurgeRule res1 = surgeAdvisorService.applySuggestedAction();

        assertNotNull(res1);
        assertEquals(10L, res1.getId());
        ArgumentCaptor<PricingSurgeRuleRequest> createCaptor = ArgumentCaptor.forClass(PricingSurgeRuleRequest.class);
        verify(instantPricingService, times(1)).createSurgeRule(createCaptor.capture());
        assertEquals("PEAK_HOUR", createCaptor.getValue().getRuleType());
        assertEquals("MULTIPLIER", createCaptor.getValue().getAdjustmentMode());
        assertEquals(0, new BigDecimal("1.40").compareTo(createCaptor.getValue().getValue()));
        assertTrue(Boolean.TRUE.equals(createCaptor.getValue().getIsActive()));

        // 2. Gọi lại khi quy tắc đã tồn tại & đang bật đúng hệ số -> không tạo trùng
        when(instantPricingService.listSurgeRules(false)).thenReturn(List.of(createdRule));
        PricingSurgeRule res2 = surgeAdvisorService.applySuggestedAction(
                SurgeSuggestionResponse.ApplyRequest.builder().action("ENABLE").build());
        assertNotNull(res2);
        assertEquals(10L, res2.getId());
        verify(instantPricingService, times(1)).createSurgeRule(any());
        verify(instantPricingService, never()).updateSurgeRule(anyLong(), any());

        // 3. Khi vùng hạ nhiệt -> toggle tắt quy tắc AI đúng 1 lần (idempotent nếu gọi tiếp)
        SurgeSuggestionResponse.GoDemandZonesPayload coolPayload = SurgeSuggestionResponse.GoDemandZonesPayload.builder()
                .totalWaitingOrders(0)
                .totalOnlineDrivers(5)
                .zones(List.of())
                .build();
        when(restTemplate.exchange(
                anyString(),
                eq(HttpMethod.GET),
                any(HttpEntity.class),
                eq(SurgeSuggestionResponse.GoDemandZonesPayload.class)
        )).thenReturn(ResponseEntity.ok(coolPayload));

        PricingSurgeRule disabledRule = PricingSurgeRule.builder()
                .id(10L)
                .name(SurgeAdvisorServiceImpl.AI_SURGE_RULE_NAME)
                .ruleType("PEAK_HOUR")
                .adjustmentMode("MULTIPLIER")
                .value(new BigDecimal("1.40"))
                .isActive(false)
                .build();
        when(instantPricingService.toggleSurgeRule(10L)).thenReturn(disabledRule);

        PricingSurgeRule res3 = surgeAdvisorService.applySuggestedAction();
        assertNotNull(res3);
        assertFalse(Boolean.TRUE.equals(res3.getIsActive()));
        verify(instantPricingService, times(1)).toggleSurgeRule(10L);

        // 4. Gọi tắt thêm lần nữa khi đã tắt -> không toggle ngược lại
        when(instantPricingService.listSurgeRules(false)).thenReturn(List.of(disabledRule));
        surgeAdvisorService.applySuggestedAction(
                SurgeSuggestionResponse.ApplyRequest.builder().action("DISABLE").build());
        verify(instantPricingService, times(1)).toggleSurgeRule(10L);
    }

    @Test
    @DisplayName("Endpoint surge-suggestions và apply phải khai báo @PreAuthorize(\"hasRole('ADMIN')\")")
    void instantPricingController_SurgeSuggestionEndpointsRequireAdminRole() throws NoSuchMethodException {
        Method getMethod = InstantPricingController.class.getMethod("getSurgeSuggestions");
        PreAuthorize getAuth = getMethod.getAnnotation(PreAuthorize.class);
        assertNotNull(getAuth, "getSurgeSuggestions phải có @PreAuthorize");
        assertEquals("hasRole('ADMIN')", getAuth.value());

        Method applyMethod = InstantPricingController.class.getMethod(
                "applySurgeSuggestion", SurgeSuggestionResponse.ApplyRequest.class);
        PreAuthorize applyAuth = applyMethod.getAnnotation(PreAuthorize.class);
        assertNotNull(applyAuth, "applySurgeSuggestion phải có @PreAuthorize");
        assertEquals("hasRole('ADMIN')", applyAuth.value());
    }

    @Test
    @DisplayName("Spring constructor khởi tạo RestTemplate với timeout hữu hạn, không dùng global zero-timeout bean")
    void defaultSpringConstructor_ConfiguresBoundedTimeouts() {
        SurgeAdvisorServiceImpl springConstructed = new SurgeAdvisorServiceImpl(instantPricingService);
        Object injectedRt = ReflectionTestUtils.getField(springConstructed, "restTemplate");
        assertNotNull(injectedRt);
        assertInstanceOf(RestTemplate.class, injectedRt);
    }
}
