package geo

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"strconv"
	"strings"
	"time"

	"github.com/redis/go-redis/v9"

	"rkp-go-dispatch/internal/client"
)

const (
	OnlineDriversGeoKey   = "drivers:online:geo"
	DriverHeartbeatPrefix = "driver:heartbeat:"
	DispatchOfferPrefix   = "dispatch:offer:"
	WaitingOrdersGeoKey   = "dispatch:waiting:orders"
	WaitingOrderPrefix    = "dispatch:waiting:order:"
	HeartbeatTTL          = 30 * time.Second
	OfferStateTTL         = 1 * time.Hour
	WaitingOrderTTL       = 4 * time.Hour
)

type DriverCandidate struct {
	DriverID   int64   `json:"driverId"`
	Lat        float64 `json:"lat"`
	Lng        float64 `json:"lng"`
	DistanceKm float64 `json:"distanceKm"`
}

type OfferState struct {
	OrderID         int64   `json:"orderId"`
	Status          string  `json:"status"`
	CurrentDriverID int64   `json:"currentDriverId"`
	TriedDriverIDs  []int64 `json:"triedDriverIds"`
	ExpiresAt       int64   `json:"expiresAt"`
}

type WaitingOrderMatch struct {
	Order      client.InternalOrderDto `json:"order"`
	DistanceKm float64                 `json:"distanceKm"`
}

type GeoCoord struct {
	ID  int64   `json:"id"`
	Lat float64 `json:"lat"`
	Lng float64 `json:"lng"`
}

type Store interface {
	UpdateDriverLocation(ctx context.Context, driverID int64, lat, lng float64) error
	RemoveDriver(ctx context.Context, driverID int64) error
	FindNearestDrivers(ctx context.Context, lat, lng, radiusKm float64, limit int) ([]DriverCandidate, error)
	GetDriverLocation(ctx context.Context, driverID int64) (*DriverCandidate, bool, error)
	SaveOfferState(ctx context.Context, orderID int64, status string, currentDriverID int64, triedDriverIDs []int64, expiresAtUnixMs int64) error
	GetOfferState(ctx context.Context, orderID int64) (*OfferState, error)
	AcquireOrderLock(ctx context.Context, orderID int64, owner string, ttl time.Duration) (bool, error)
	ReleaseOrderLock(ctx context.Context, orderID int64, owner string) error
	AddWaitingOrder(ctx context.Context, order client.InternalOrderDto) error
	RemoveWaitingOrder(ctx context.Context, orderID int64) error
	FindWaitingOrdersNear(ctx context.Context, lat, lng, radiusKm float64, limit int) ([]client.InternalOrderDto, error)
	FindWaitingOrdersNearWithDistance(ctx context.Context, lat, lng, radiusKm float64, limit int) ([]WaitingOrderMatch, error)
	ListActiveOnlineDriversWithCoords(ctx context.Context) ([]GeoCoord, error)
	ListActiveWaitingOrdersWithCoords(ctx context.Context) ([]GeoCoord, error)
}

type RedisGeoStore struct {
	client *redis.Client
}

func NewRedisGeoStore(client *redis.Client) *RedisGeoStore {
	return &RedisGeoStore{client: client}
}

func driverHeartbeatKey(driverID int64) string {
	return DriverHeartbeatPrefix + strconv.FormatInt(driverID, 10)
}

func dispatchOfferKey(orderID int64) string {
	return DispatchOfferPrefix + strconv.FormatInt(orderID, 10)
}

func waitingOrderKey(orderID int64) string {
	return WaitingOrderPrefix + strconv.FormatInt(orderID, 10)
}

func (s *RedisGeoStore) UpdateDriverLocation(ctx context.Context, driverID int64, lat, lng float64) error {
	member := strconv.FormatInt(driverID, 10)
	pipe := s.client.TxPipeline()
	pipe.GeoAdd(ctx, OnlineDriversGeoKey, &redis.GeoLocation{
		Name:      member,
		Longitude: lng,
		Latitude:  lat,
	})
	pipe.Set(ctx, driverHeartbeatKey(driverID), "1", HeartbeatTTL)
	_, err := pipe.Exec(ctx)
	return err
}

func (s *RedisGeoStore) RemoveDriver(ctx context.Context, driverID int64) error {
	member := strconv.FormatInt(driverID, 10)
	pipe := s.client.TxPipeline()
	pipe.ZRem(ctx, OnlineDriversGeoKey, member)
	pipe.Del(ctx, driverHeartbeatKey(driverID))
	_, err := pipe.Exec(ctx)
	return err
}

func (s *RedisGeoStore) FindNearestDrivers(ctx context.Context, lat, lng, radiusKm float64, limit int) ([]DriverCandidate, error) {
	if limit <= 0 {
		limit = 50
	}

	locations, err := s.client.GeoSearchLocation(ctx, OnlineDriversGeoKey, &redis.GeoSearchLocationQuery{
		GeoSearchQuery: redis.GeoSearchQuery{
			Longitude:  lng,
			Latitude:   lat,
			Radius:     radiusKm,
			RadiusUnit: "km",
			Sort:       "ASC",
		},
		WithCoord: true,
		WithDist:  true,
	}).Result()
	if err != nil && strings.Contains(strings.ToLower(err.Error()), "unknown command") {
		locations, err = s.client.GeoRadius(ctx, OnlineDriversGeoKey, lng, lat, &redis.GeoRadiusQuery{
			Radius:    radiusKm,
			Unit:      "km",
			WithCoord: true,
			WithDist:  true,
			Sort:      "ASC",
		}).Result()
	}
	if err != nil {
		if err == redis.Nil {
			return nil, nil
		}
		return nil, err
	}

	candidates := make([]DriverCandidate, 0, len(locations))
	var staleMembers []any

	for _, loc := range locations {
		driverID, parseErr := strconv.ParseInt(loc.Name, 10, 64)
		if parseErr != nil {
			staleMembers = append(staleMembers, loc.Name)
			continue
		}

		exists, existsErr := s.client.Exists(ctx, driverHeartbeatKey(driverID)).Result()
		if existsErr != nil {
			return nil, existsErr
		}
		if exists == 0 {
			staleMembers = append(staleMembers, loc.Name)
			continue
		}

		if len(candidates) < limit {
			candidates = append(candidates, DriverCandidate{
				DriverID:   driverID,
				Lat:        loc.Latitude,
				Lng:        loc.Longitude,
				DistanceKm: loc.Dist,
			})
		}
	}

	if len(staleMembers) > 0 {
		_ = s.client.ZRem(ctx, OnlineDriversGeoKey, staleMembers...).Err()
	}

	return candidates, nil
}

func (s *RedisGeoStore) GetDriverLocation(ctx context.Context, driverID int64) (*DriverCandidate, bool, error) {
	if driverID <= 0 {
		return nil, false, nil
	}
	alive, err := s.client.Exists(ctx, driverHeartbeatKey(driverID)).Result()
	if err != nil {
		return nil, false, err
	}
	if alive == 0 {
		return nil, false, nil
	}
	posList, err := s.client.GeoPos(ctx, OnlineDriversGeoKey, strconv.FormatInt(driverID, 10)).Result()
	if err != nil {
		return nil, false, err
	}
	if len(posList) == 0 || posList[0] == nil {
		return nil, false, nil
	}
	return &DriverCandidate{
		DriverID: driverID,
		Lat:      posList[0].Latitude,
		Lng:      posList[0].Longitude,
	}, true, nil
}

func (s *RedisGeoStore) SaveOfferState(
	ctx context.Context,
	orderID int64,
	status string,
	currentDriverID int64,
	triedDriverIDs []int64,
	expiresAtUnixMs int64,
) error {
	triedParts := make([]string, 0, len(triedDriverIDs))
	for _, id := range triedDriverIDs {
		triedParts = append(triedParts, strconv.FormatInt(id, 10))
	}

	key := dispatchOfferKey(orderID)
	pipe := s.client.TxPipeline()
	pipe.HSet(ctx, key, map[string]any{
		"status":          status,
		"currentDriverId": strconv.FormatInt(currentDriverID, 10),
		"triedDriverIds":  strings.Join(triedParts, ","),
		"expiresAt":       strconv.FormatInt(expiresAtUnixMs, 10),
	})
	pipe.Expire(ctx, key, OfferStateTTL)
	_, err := pipe.Exec(ctx)
	return err
}

func (s *RedisGeoStore) GetOfferState(ctx context.Context, orderID int64) (*OfferState, error) {
	values, err := s.client.HGetAll(ctx, dispatchOfferKey(orderID)).Result()
	if err != nil {
		return nil, err
	}
	if len(values) == 0 {
		return nil, fmt.Errorf("offer state not found for order %d", orderID)
	}

	currentDriverID, _ := strconv.ParseInt(values["currentDriverId"], 10, 64)
	expiresAt, _ := strconv.ParseInt(values["expiresAt"], 10, 64)

	var tried []int64
	if raw := strings.TrimSpace(values["triedDriverIds"]); raw != "" {
		for _, part := range strings.Split(raw, ",") {
			if id, convErr := strconv.ParseInt(strings.TrimSpace(part), 10, 64); convErr == nil {
				tried = append(tried, id)
			}
		}
	}

	return &OfferState{
		OrderID:         orderID,
		Status:          values["status"],
		CurrentDriverID: currentDriverID,
		TriedDriverIDs:  tried,
		ExpiresAt:       expiresAt,
	}, nil
}

func (s *RedisGeoStore) AddWaitingOrder(ctx context.Context, order client.InternalOrderDto) error {
	if order.OrderID <= 0 {
		return fmt.Errorf("invalid waiting order id %d", order.OrderID)
	}
	payload, err := json.Marshal(order)
	if err != nil {
		return err
	}

	member := strconv.FormatInt(order.OrderID, 10)
	key := waitingOrderKey(order.OrderID)

	pipe := s.client.TxPipeline()
	pipe.GeoAdd(ctx, WaitingOrdersGeoKey, &redis.GeoLocation{
		Name:      member,
		Longitude: order.SenderLng,
		Latitude:  order.SenderLat,
	})
	pipe.HSet(ctx, key, map[string]any{
		"order":     string(payload),
		"createdAt": strconv.FormatInt(time.Now().UnixMilli(), 10),
	})
	pipe.Expire(ctx, key, WaitingOrderTTL)
	_, err = pipe.Exec(ctx)
	return err
}

func (s *RedisGeoStore) RemoveWaitingOrder(ctx context.Context, orderID int64) error {
	if orderID <= 0 {
		return nil
	}
	member := strconv.FormatInt(orderID, 10)
	pipe := s.client.TxPipeline()
	pipe.ZRem(ctx, WaitingOrdersGeoKey, member)
	pipe.Del(ctx, waitingOrderKey(orderID))
	_, err := pipe.Exec(ctx)
	return err
}

func (s *RedisGeoStore) FindWaitingOrdersNear(ctx context.Context, lat, lng, radiusKm float64, limit int) ([]client.InternalOrderDto, error) {
	matches, err := s.FindWaitingOrdersNearWithDistance(ctx, lat, lng, radiusKm, limit)
	if err != nil || len(matches) == 0 {
		return nil, err
	}
	orders := make([]client.InternalOrderDto, 0, len(matches))
	for _, match := range matches {
		orders = append(orders, match.Order)
	}
	return orders, nil
}

func (s *RedisGeoStore) FindWaitingOrdersNearWithDistance(ctx context.Context, lat, lng, radiusKm float64, limit int) ([]WaitingOrderMatch, error) {
	if limit <= 0 {
		limit = 20
	}

	locations, err := s.client.GeoSearchLocation(ctx, WaitingOrdersGeoKey, &redis.GeoSearchLocationQuery{
		GeoSearchQuery: redis.GeoSearchQuery{
			Longitude:  lng,
			Latitude:   lat,
			Radius:     radiusKm,
			RadiusUnit: "km",
			Sort:       "ASC",
		},
		WithCoord: true,
		WithDist:  true,
	}).Result()
	if err != nil && strings.Contains(strings.ToLower(err.Error()), "unknown command") {
		locations, err = s.client.GeoRadius(ctx, WaitingOrdersGeoKey, lng, lat, &redis.GeoRadiusQuery{
			Radius:    radiusKm,
			Unit:      "km",
			WithCoord: true,
			WithDist:  true,
			Sort:      "ASC",
		}).Result()
	}
	if err != nil {
		if err == redis.Nil {
			return nil, nil
		}
		return nil, err
	}

	matches := make([]WaitingOrderMatch, 0, len(locations))
	var staleMembers []any

	for _, loc := range locations {
		orderID, parseErr := strconv.ParseInt(loc.Name, 10, 64)
		if parseErr != nil || orderID <= 0 {
			staleMembers = append(staleMembers, loc.Name)
			continue
		}

		raw, hgetErr := s.client.HGet(ctx, waitingOrderKey(orderID), "order").Result()
		if hgetErr == redis.Nil || strings.TrimSpace(raw) == "" {
			staleMembers = append(staleMembers, loc.Name)
			continue
		}
		if hgetErr != nil {
			return nil, hgetErr
		}

		var order client.InternalOrderDto
		if unmarshalErr := json.Unmarshal([]byte(raw), &order); unmarshalErr != nil {
			staleMembers = append(staleMembers, loc.Name)
			continue
		}

		matches = append(matches, WaitingOrderMatch{
			Order:      order,
			DistanceKm: loc.Dist,
		})
		if len(matches) >= limit {
			break
		}
	}

	if len(staleMembers) > 0 {
		_ = s.client.ZRem(ctx, WaitingOrdersGeoKey, staleMembers...).Err()
	}

	return matches, nil
}

func orderLockKey(orderID int64) string {
	return "dispatch:lock:order:" + strconv.FormatInt(orderID, 10)
}

var releaseOrderLockScript = redis.NewScript(`
if redis.call("get", KEYS[1]) == ARGV[1] then
	return redis.call("del", KEYS[1])
else
	return 0
end
`)

func (s *RedisGeoStore) AcquireOrderLock(ctx context.Context, orderID int64, owner string, ttl time.Duration) (bool, error) {
	if orderID <= 0 {
		return false, nil
	}
	if ttl <= 0 {
		ttl = 5 * time.Second
	}
	return s.client.SetNX(ctx, orderLockKey(orderID), owner, ttl).Result()
}

func (s *RedisGeoStore) ReleaseOrderLock(ctx context.Context, orderID int64, owner string) error {
	if orderID <= 0 || owner == "" {
		return nil
	}
	return releaseOrderLockScript.Run(ctx, s.client, []string{orderLockKey(orderID)}, owner).Err()
}

func (s *RedisGeoStore) ListActiveOnlineDriversWithCoords(ctx context.Context) ([]GeoCoord, error) {
	return s.listActiveGeoCoords(ctx, OnlineDriversGeoKey, driverHeartbeatKey)
}

func (s *RedisGeoStore) ListActiveWaitingOrdersWithCoords(ctx context.Context) ([]GeoCoord, error) {
	return s.listActiveGeoCoords(ctx, WaitingOrdersGeoKey, waitingOrderKey)
}

func (s *RedisGeoStore) listActiveGeoCoords(ctx context.Context, geoKey string, keyBuilder func(int64) string) ([]GeoCoord, error) {
	members, err := s.client.ZRange(ctx, geoKey, 0, -1).Result()
	if err != nil {
		if err == redis.Nil {
			return []GeoCoord{}, nil
		}
		return nil, err
	}
	if len(members) == 0 {
		return []GeoCoord{}, nil
	}

	type parsedMember struct {
		raw string
		id  int64
	}
	valid := make([]parsedMember, 0, len(members))
	rawNames := make([]string, 0, len(members))
	for _, m := range members {
		id, parseErr := strconv.ParseInt(strings.TrimSpace(m), 10, 64)
		if parseErr != nil || id <= 0 {
			continue
		}
		valid = append(valid, parsedMember{raw: m, id: id})
		rawNames = append(rawNames, m)
	}
	if len(valid) == 0 {
		return []GeoCoord{}, nil
	}

	positions, err := s.client.GeoPos(ctx, geoKey, rawNames...).Result()
	if err != nil && err != redis.Nil {
		return nil, err
	}

	pipe := s.client.Pipeline()
	existsCmds := make([]*redis.IntCmd, len(valid))
	for i, pm := range valid {
		existsCmds[i] = pipe.Exists(ctx, keyBuilder(pm.id))
	}
	if _, pipeErr := pipe.Exec(ctx); pipeErr != nil && pipeErr != redis.Nil {
		return nil, pipeErr
	}

	coords := make([]GeoCoord, 0, len(valid))
	for i, pm := range valid {
		if i >= len(positions) || positions[i] == nil {
			continue
		}
		lat := positions[i].Latitude
		lng := positions[i].Longitude
		if math.IsNaN(lat) || math.IsNaN(lng) || math.IsInf(lat, 0) || math.IsInf(lng, 0) {
			continue
		}
		if lat < -90 || lat > 90 || lng < -180 || lng > 180 {
			continue
		}
		if math.Abs(lat) < 1e-4 && math.Abs(lng) < 1e-4 {
			continue
		}
		existsVal, existsErr := existsCmds[i].Result()
		if existsErr != nil || existsVal == 0 {
			continue
		}
		coords = append(coords, GeoCoord{
			ID:  pm.id,
			Lat: lat,
			Lng: lng,
		})
	}
	return coords, nil
}
