package routing

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"strings"
	"time"
)

const earthRadiusKm = 6371.0

type RouteResult struct {
	DistanceKm      float64      `json:"distanceKm"`
	DurationMinutes int          `json:"durationMinutes"`
	Polyline        [][2]float64 `json:"polyline"`
	FallbackUsed    bool         `json:"fallbackUsed"`
}

type Router interface {
	GetRoute(ctx context.Context, originLat, originLng, destLat, destLng float64) RouteResult
}

type OSRMClient struct {
	baseURL    string
	httpClient *http.Client
}

func NewOSRMClient(baseURL string) *OSRMClient {
	return &OSRMClient{
		baseURL: strings.TrimRight(baseURL, "/"),
		httpClient: &http.Client{
			Timeout: 3 * time.Second,
		},
	}
}

type osrmResponse struct {
	Code   string `json:"code"`
	Routes []struct {
		Distance float64 `json:"distance"`
		Duration float64 `json:"duration"`
		Geometry struct {
			Coordinates [][2]float64 `json:"coordinates"`
		} `json:"geometry"`
	} `json:"routes"`
}

func (c *OSRMClient) GetRoute(ctx context.Context, originLat, originLng, destLat, destLng float64) RouteResult {
	if c.baseURL == "" {
		return FallbackRoute(originLat, originLng, destLat, destLng)
	}

	url := fmt.Sprintf(
		"%s/route/v1/driving/%.6f,%.6f;%.6f,%.6f?overview=full&geometries=geojson",
		c.baseURL,
		originLng, originLat,
		destLng, destLat,
	)

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return FallbackRoute(originLat, originLng, destLat, destLng)
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return FallbackRoute(originLat, originLng, destLat, destLng)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return FallbackRoute(originLat, originLng, destLat, destLng)
	}

	var parsed osrmResponse
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil {
		return FallbackRoute(originLat, originLng, destLat, destLng)
	}
	if !strings.EqualFold(parsed.Code, "Ok") || len(parsed.Routes) == 0 {
		return FallbackRoute(originLat, originLng, destLat, destLng)
	}

	route := parsed.Routes[0]
	distanceKm := math.Round((route.Distance/1000.0)*100) / 100
	durationMinutes := int(math.Ceil(route.Duration / 60.0))
	if distanceKm > 0 && durationMinutes == 0 {
		durationMinutes = 1
	}

	polyline := route.Geometry.Coordinates
	if len(polyline) == 0 {
		polyline = [][2]float64{
			{originLng, originLat},
			{destLng, destLat},
		}
	}

	return RouteResult{
		DistanceKm:      distanceKm,
		DurationMinutes: durationMinutes,
		Polyline:        polyline,
		FallbackUsed:    false,
	}
}

func HaversineKm(lat1, lng1, lat2, lng2 float64) float64 {
	lat1Rad := lat1 * math.Pi / 180.0
	lat2Rad := lat2 * math.Pi / 180.0
	dLat := (lat2 - lat1) * math.Pi / 180.0
	dLng := (lng2 - lng1) * math.Pi / 180.0

	a := math.Sin(dLat/2)*math.Sin(dLat/2) +
		math.Cos(lat1Rad)*math.Cos(lat2Rad)*math.Sin(dLng/2)*math.Sin(dLng/2)
	c := 2 * math.Atan2(math.Sqrt(a), math.Sqrt(1-a))
	return earthRadiusKm * c
}

func FallbackRoute(originLat, originLng, destLat, destLng float64) RouteResult {
	rawKm := HaversineKm(originLat, originLng, destLat, destLng) * 1.3
	distanceKm := math.Round(rawKm*100) / 100
	durationMinutes := 0
	if distanceKm > 0 {
		durationMinutes = int(math.Ceil((distanceKm / 30.0) * 60.0))
	}

	return RouteResult{
		DistanceKm:      distanceKm,
		DurationMinutes: durationMinutes,
		Polyline: [][2]float64{
			{originLng, originLat},
			{destLng, destLat},
		},
		FallbackUsed: true,
	}
}
