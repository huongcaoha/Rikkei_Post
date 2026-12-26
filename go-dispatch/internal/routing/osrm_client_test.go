package routing

import (
	"context"
	"encoding/json"
	"math"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestOSRMClient_GetRouteSuccess(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("overview") != "full" || r.URL.Query().Get("geometries") != "geojson" {
			t.Errorf("unexpected query params: %s", r.URL.RawQuery)
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"code": "Ok",
			"routes": []map[string]any{
				{
					"distance": 4250.0,
					"duration": 510.0,
					"geometry": map[string]any{
						"coordinates": [][2]float64{
							{105.8542, 21.0285},
							{105.8400, 21.0300},
							{105.8200, 21.0400},
						},
					},
				},
			},
		})
	}))
	defer srv.Close()

	client := NewOSRMClient(srv.URL)
	res := client.GetRoute(context.Background(), 21.0285, 105.8542, 21.0400, 105.8200)

	if res.FallbackUsed {
		t.Fatalf("expected FallbackUsed=false when OSRM succeeds")
	}
	if res.DistanceKm != 4.25 {
		t.Errorf("expected DistanceKm=4.25, got %v", res.DistanceKm)
	}
	if res.DurationMinutes != 9 {
		t.Errorf("expected DurationMinutes=9 (ceil(510/60)), got %d", res.DurationMinutes)
	}
	if len(res.Polyline) != 3 {
		t.Errorf("expected 3 polyline points, got %d", len(res.Polyline))
	}
}

func TestOSRMClient_HaversineFallbackOnErrorOrEmpty(t *testing.T) {
	// Case 1: OSRM returns HTTP 500
	errSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
	}))
	defer errSrv.Close()

	res := NewOSRMClient(errSrv.URL).GetRoute(context.Background(), 21.0285, 105.8542, 21.0450, 105.8200)
	if !res.FallbackUsed {
		t.Fatalf("expected FallbackUsed=true on HTTP 500")
	}
	expectedKm := math.Round(HaversineKm(21.0285, 105.8542, 21.0450, 105.8200)*1.3*100) / 100
	if res.DistanceKm != expectedKm {
		t.Errorf("expected DistanceKm=%v, got %v", expectedKm, res.DistanceKm)
	}
	expectedDuration := int(math.Ceil((expectedKm / 30.0) * 60.0))
	if res.DurationMinutes != expectedDuration {
		t.Errorf("expected DurationMinutes=%d, got %d", expectedDuration, res.DurationMinutes)
	}
	if len(res.Polyline) != 2 {
		t.Fatalf("expected 2-point straight polyline, got %d", len(res.Polyline))
	}
	if res.Polyline[0] != [2]float64{105.8542, 21.0285} || res.Polyline[1] != [2]float64{105.8200, 21.0450} {
		t.Errorf("unexpected polyline coordinates: %+v", res.Polyline)
	}

	// Case 2: OSRM returns empty routes
	emptySrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"code":   "NoRoute",
			"routes": []any{},
		})
	}))
	defer emptySrv.Close()

	resEmpty := NewOSRMClient(emptySrv.URL).GetRoute(context.Background(), 21.0285, 105.8542, 21.0450, 105.8200)
	if !resEmpty.FallbackUsed {
		t.Fatalf("expected FallbackUsed=true on empty OSRM routes")
	}

	// Case 3: Unreachable OSRM URL
	resUnreachable := NewOSRMClient("http://127.0.0.1:1").GetRoute(context.Background(), 21.0285, 105.8542, 21.0450, 105.8200)
	if !resUnreachable.FallbackUsed {
		t.Fatalf("expected FallbackUsed=true when OSRM is unreachable")
	}
}
