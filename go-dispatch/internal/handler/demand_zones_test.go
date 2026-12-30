package handler

import (
	"context"
	"encoding/json"
	"math"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/alicebob/miniredis/v2"
	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"

	"rkp-go-dispatch/internal/auth"
	"rkp-go-dispatch/internal/client"
	"rkp-go-dispatch/internal/geo"
	"rkp-go-dispatch/internal/routing"
	"rkp-go-dispatch/internal/ws"
)

func setupDemandZoneTestServer(t *testing.T) (*miniredis.Miniredis, *redis.Client, *geo.RedisGeoStore, *gin.Engine) {
	t.Helper()
	gin.SetMode(gin.TestMode)
	mr := miniredis.RunT(t)
	rdb := redis.NewClient(&redis.Options{Addr: mr.Addr()})
	t.Cleanup(func() {
		_ = rdb.Close()
	})

	store := geo.NewRedisGeoStore(rdb)
	jwtValidator := auth.NewJWTValidator(testJWTSecret)
	hub := ws.NewHub(store, jwtValidator)
	srv := NewServer(
		testInternalSecret,
		jwtValidator,
		routing.NewOSRMClient(""),
		&stubBackend{},
		&stubDispatcher{},
		&stubPublisher{},
		hub,
	)
	srv.SetGeoStore(store)
	return mr, rdb, store, srv.SetupRouter()
}

func TestDemandZones_InternalSecretAuthAndGeoClustering(t *testing.T) {
	_, rdb, store, r := setupDemandZoneTestServer(t)
	ctx := context.Background()

	// 1. Missing / invalid X-Internal-Secret -> 401
	reqMissing := httptest.NewRequest(http.MethodGet, "/api/v1/internal/dispatch/demand-zones", nil)
	wMissing := httptest.NewRecorder()
	r.ServeHTTP(wMissing, reqMissing)
	if wMissing.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 when X-Internal-Secret missing, got %d", wMissing.Code)
	}

	reqBad := httptest.NewRequest(http.MethodGet, "/api/v1/internal/dispatch/demand-zones", nil)
	reqBad.Header.Set("X-Internal-Secret", "wrong-secret")
	wBad := httptest.NewRecorder()
	r.ServeHTTP(wBad, reqBad)
	if wBad.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 when X-Internal-Secret invalid, got %d", wBad.Code)
	}

	// 2. Seed 4 waiting orders around (21.0285, 105.8542) with valid dispatch:waiting:order:* keys
	orderCoords := [][2]float64{
		{21.0285, 105.8542},
		{21.0290, 105.8548},
		{21.0295, 105.8551},
		{21.0300, 105.8555},
	}
	for i, c := range orderCoords {
		if err := store.AddWaitingOrder(ctx, client.InternalOrderDto{
			OrderID:   int64(100 + i),
			SenderLat: c[0],
			SenderLng: c[1],
		}); err != nil {
			t.Fatalf("AddWaitingOrder %d failed: %v", i, err)
		}
	}

	// 1 online driver with valid heartbeat
	if err := store.UpdateDriverLocation(ctx, 1, 21.0288, 105.8545); err != nil {
		t.Fatalf("UpdateDriverLocation failed: %v", err)
	}

	// 1 stale driver in drivers:online:geo WITHOUT driver:heartbeat:* key
	if err := rdb.GeoAdd(ctx, geo.OnlineDriversGeoKey, &redis.GeoLocation{
		Name:      "99",
		Latitude:  21.0291,
		Longitude: 105.8549,
	}).Err(); err != nil {
		t.Fatalf("GeoAdd stale driver failed: %v", err)
	}

	req := httptest.NewRequest(http.MethodGet, "/api/v1/internal/dispatch/demand-zones", nil)
	req.Header.Set("X-Internal-Secret", testInternalSecret)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d (%s)", w.Code, w.Body.String())
	}

	var resp DemandZonesResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("unmarshal failed: %v", err)
	}
	if resp.GeneratedAt == "" {
		t.Fatalf("expected non-empty generatedAt")
	}
	if resp.TotalWaitingOrders != 4 {
		t.Fatalf("expected totalWaitingOrders == 4, got %d", resp.TotalWaitingOrders)
	}
	if resp.TotalOnlineDrivers != 1 {
		t.Fatalf("expected totalOnlineDrivers == 1 (stale excluded), got %d", resp.TotalOnlineDrivers)
	}
	if len(resp.Zones) != 1 {
		t.Fatalf("expected 1 clustered demand zone, got %d (%+v)", len(resp.Zones), resp.Zones)
	}
	zone := resp.Zones[0]
	if zone.WaitingOrders != 4 || zone.OnlineDrivers != 1 {
		t.Fatalf("expected waitingOrders=4, onlineDrivers=1, got %+v", zone)
	}
	if zone.DemandRatio != 4.0 {
		t.Fatalf("expected demandRatio == 4.0, got %v", zone.DemandRatio)
	}
	if zone.Intensity != "SURGE" {
		t.Fatalf("expected intensity == SURGE, got %q", zone.Intensity)
	}
	if zone.RecommendedMultiplier < 1.2 || zone.RecommendedMultiplier > 1.5 {
		t.Fatalf("expected recommendedMultiplier in [1.2, 1.5], got %v", zone.RecommendedMultiplier)
	}
}

func TestDemandZones_ZeroDriverZoneHasFiniteRatio(t *testing.T) {
	_, _, store, r := setupDemandZoneTestServer(t)
	ctx := context.Background()

	for i := 0; i < 3; i++ {
		if err := store.AddWaitingOrder(ctx, client.InternalOrderDto{
			OrderID:   int64(200 + i),
			SenderLat: 21.0285 + float64(i)*0.0003,
			SenderLng: 105.8542 + float64(i)*0.0003,
		}); err != nil {
			t.Fatalf("AddWaitingOrder %d failed: %v", i, err)
		}
	}

	req := httptest.NewRequest(http.MethodGet, "/api/v1/internal/dispatch/demand-zones", nil)
	req.Header.Set("X-Internal-Secret", testInternalSecret)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d (%s)", w.Code, w.Body.String())
	}

	var resp DemandZonesResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("unmarshal failed: %v", err)
	}
	if len(resp.Zones) != 1 {
		t.Fatalf("expected 1 zone, got %d", len(resp.Zones))
	}
	zone := resp.Zones[0]
	if zone.OnlineDrivers != 0 || zone.WaitingOrders != 3 {
		t.Fatalf("expected onlineDrivers=0, waitingOrders=3, got %+v", zone)
	}
	if math.IsNaN(zone.DemandRatio) || math.IsInf(zone.DemandRatio, 0) || zone.DemandRatio != 3.0 {
		t.Fatalf("expected finite demandRatio == 3.0, got %v", zone.DemandRatio)
	}
}

func TestDemandZones_DriverHotspotsAuthAndRadiusFilter(t *testing.T) {
	_, _, store, r := setupDemandZoneTestServer(t)
	ctx := context.Background()

	// 1. Missing Driver JWT -> 401
	unauthReq := httptest.NewRequest(http.MethodGet, "/api/v1/driver/hotspots?lat=21.0285&lng=105.8542&radiusKm=5", nil)
	unauthW := httptest.NewRecorder()
	r.ServeHTTP(unauthW, unauthReq)
	if unauthW.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 without driver JWT, got %d", unauthW.Code)
	}

	// 2. Seed near hotspot (~0 km from 21.0285, 105.8542) and far hotspot (~13.5 km away)
	for i := 0; i < 2; i++ {
		_ = store.AddWaitingOrder(ctx, client.InternalOrderDto{
			OrderID:   int64(300 + i),
			SenderLat: 21.0285 + float64(i)*0.0002,
			SenderLng: 105.8542 + float64(i)*0.0002,
		})
		_ = store.AddWaitingOrder(ctx, client.InternalOrderDto{
			OrderID:   int64(400 + i),
			SenderLat: 21.1500 + float64(i)*0.0002,
			SenderLng: 105.8542 + float64(i)*0.0002,
		})
	}

	token := makeDriverJWT(t, 42)
	req := httptest.NewRequest(http.MethodGet, "/api/v1/driver/hotspots?lat=21.0285&lng=105.8542&radiusKm=5", nil)
	req.Header.Set("Authorization", "Bearer "+token)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d (%s)", w.Code, w.Body.String())
	}

	var resp struct {
		Zones []DemandZoneSummary `json:"zones"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("unmarshal failed: %v", err)
	}
	if len(resp.Zones) != 1 {
		t.Fatalf("expected 1 hotspot within 5km radius, got %d (%+v)", len(resp.Zones), resp.Zones)
	}
	if math.Abs(resp.Zones[0].CenterLat-21.0285) > 0.02 {
		t.Fatalf("expected near zone returned, got %+v", resp.Zones[0])
	}
}

func TestDemandZones_ExcludesZeroOriginPhantomZones(t *testing.T) {
	_, _, store, r := setupDemandZoneTestServer(t)
	ctx := context.Background()

	// Seed 4 un-geocoded (0, 0) waiting orders and 1 (0, 0) driver that would otherwise form phantom zone_0_0
	for i := 0; i < 4; i++ {
		if err := store.AddWaitingOrder(ctx, client.InternalOrderDto{
			OrderID:   int64(500 + i),
			SenderLat: 0,
			SenderLng: 0,
		}); err != nil {
			t.Fatalf("AddWaitingOrder (0,0) failed: %v", err)
		}
	}
	if err := store.UpdateDriverLocation(ctx, 55, 0, 0); err != nil {
		t.Fatalf("UpdateDriverLocation (0,0) failed: %v", err)
	}

	// Seed 2 valid Hanoi waiting orders
	for i := 0; i < 2; i++ {
		if err := store.AddWaitingOrder(ctx, client.InternalOrderDto{
			OrderID:   int64(600 + i),
			SenderLat: 21.0285 + float64(i)*0.0002,
			SenderLng: 105.8542 + float64(i)*0.0002,
		}); err != nil {
			t.Fatalf("AddWaitingOrder valid failed: %v", err)
		}
	}

	req := httptest.NewRequest(http.MethodGet, "/api/v1/internal/dispatch/demand-zones", nil)
	req.Header.Set("X-Internal-Secret", testInternalSecret)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d (%s)", w.Code, w.Body.String())
	}

	var resp DemandZonesResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("unmarshal failed: %v", err)
	}
	if resp.TotalWaitingOrders != 2 || resp.TotalOnlineDrivers != 0 {
		t.Fatalf("expected (0,0) orders/drivers excluded (waiting=2, drivers=0), got waiting=%d drivers=%d",
			resp.TotalWaitingOrders, resp.TotalOnlineDrivers)
	}
	if len(resp.Zones) != 1 || resp.Zones[0].ZoneID == "zone_0_0" {
		t.Fatalf("expected only valid Hanoi zone without zone_0_0, got %+v", resp.Zones)
	}
}

func TestDemandZones_DriverHotspotsClampsOversizedRadius(t *testing.T) {
	_, _, store, r := setupDemandZoneTestServer(t)
	ctx := context.Background()

	// Near Hanoi (~0 km) and very far HCM (~1140 km)
	for i := 0; i < 2; i++ {
		_ = store.AddWaitingOrder(ctx, client.InternalOrderDto{
			OrderID:   int64(700 + i),
			SenderLat: 21.0285 + float64(i)*0.0001,
			SenderLng: 105.8542 + float64(i)*0.0001,
		})
		_ = store.AddWaitingOrder(ctx, client.InternalOrderDto{
			OrderID:   int64(800 + i),
			SenderLat: 10.7769 + float64(i)*0.0001,
			SenderLng: 106.7009 + float64(i)*0.0001,
		})
	}

	token := makeDriverJWT(t, 42)
	req := httptest.NewRequest(http.MethodGet, "/api/v1/driver/hotspots?lat=21.0285&lng=105.8542&radiusKm=5000", nil)
	req.Header.Set("Authorization", "Bearer "+token)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", w.Code)
	}

	var resp struct {
		Zones []DemandZoneSummary `json:"zones"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("unmarshal failed: %v", err)
	}
	if len(resp.Zones) != 1 || math.Abs(resp.Zones[0].CenterLat-21.0285) > 0.02 {
		t.Fatalf("expected radiusKm clamped to 100km so HCM zone is excluded, got %+v", resp.Zones)
	}
}
