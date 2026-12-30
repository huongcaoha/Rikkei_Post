package geo

import (
	"context"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	"github.com/redis/go-redis/v9"

	"rkp-go-dispatch/internal/client"
)

func setupTestGeoStore(t *testing.T) (*miniredis.Miniredis, *redis.Client, *RedisGeoStore) {
	t.Helper()
	mr := miniredis.RunT(t)
	rdb := redis.NewClient(&redis.Options{Addr: mr.Addr()})
	t.Cleanup(func() {
		_ = rdb.Close()
	})
	return mr, rdb, NewRedisGeoStore(rdb)
}

func TestRedisGeo_UpdateFindAndRemove(t *testing.T) {
	_, _, store := setupTestGeoStore(t)
	ctx := context.Background()

	// Origin: Hoan Kiem Lake, Hanoi (21.0285, 105.8542)
	// Driver 1: ~1.1 km away
	if err := store.UpdateDriverLocation(ctx, 1, 21.0385, 105.8542); err != nil {
		t.Fatalf("UpdateDriverLocation driver 1 failed: %v", err)
	}
	// Driver 2: ~4.4 km away
	if err := store.UpdateDriverLocation(ctx, 2, 21.0685, 105.8542); err != nil {
		t.Fatalf("UpdateDriverLocation driver 2 failed: %v", err)
	}
	// Driver 3: ~15 km away
	if err := store.UpdateDriverLocation(ctx, 3, 21.1635, 105.8542); err != nil {
		t.Fatalf("UpdateDriverLocation driver 3 failed: %v", err)
	}

	cands3km, err := store.FindNearestDrivers(ctx, 21.0285, 105.8542, 3.0, 10)
	if err != nil {
		t.Fatalf("FindNearestDrivers 3km failed: %v", err)
	}
	if len(cands3km) != 1 || cands3km[0].DriverID != 1 {
		t.Fatalf("expected only driver 1 within 3km, got %+v", cands3km)
	}

	cands5km, err := store.FindNearestDrivers(ctx, 21.0285, 105.8542, 5.0, 10)
	if err != nil {
		t.Fatalf("FindNearestDrivers 5km failed: %v", err)
	}
	if len(cands5km) != 2 || cands5km[0].DriverID != 1 || cands5km[1].DriverID != 2 {
		t.Fatalf("expected drivers [1, 2] sorted nearest within 5km, got %+v", cands5km)
	}

	if err := store.RemoveDriver(ctx, 1); err != nil {
		t.Fatalf("RemoveDriver failed: %v", err)
	}
	candsAfterRemove, err := store.FindNearestDrivers(ctx, 21.0285, 105.8542, 5.0, 10)
	if err != nil {
		t.Fatalf("FindNearestDrivers after remove failed: %v", err)
	}
	if len(candsAfterRemove) != 1 || candsAfterRemove[0].DriverID != 2 {
		t.Fatalf("expected only driver 2 after removing driver 1, got %+v", candsAfterRemove)
	}
}

func TestRedisGeo_HeartbeatTTLExpiryRemovesStaleDriver(t *testing.T) {
	mr, rdb, store := setupTestGeoStore(t)
	ctx := context.Background()

	if err := store.UpdateDriverLocation(ctx, 10, 21.0285, 105.8542); err != nil {
		t.Fatalf("UpdateDriverLocation failed: %v", err)
	}

	ttl := mr.TTL(driverHeartbeatKey(10))
	if ttl != HeartbeatTTL {
		t.Fatalf("expected heartbeat TTL %v, got %v", HeartbeatTTL, ttl)
	}

	// Fast-forward 31s so heartbeat expires
	mr.FastForward(31 * time.Second)

	cands, err := store.FindNearestDrivers(ctx, 21.0285, 105.8542, 5.0, 10)
	if err != nil {
		t.Fatalf("FindNearestDrivers failed: %v", err)
	}
	if len(cands) != 0 {
		t.Fatalf("expected 0 drivers after heartbeat expiry, got %+v", cands)
	}

	// Verify stale entry was pruned from drivers:online:geo
	count, err := rdb.ZCard(ctx, OnlineDriversGeoKey).Result()
	if err != nil {
		t.Fatalf("ZCard failed: %v", err)
	}
	if count != 0 {
		t.Fatalf("expected stale GEO member to be pruned, ZCard=%d", count)
	}
}

func TestRedisGeo_OfferStateHash(t *testing.T) {
	_, _, store := setupTestGeoStore(t)
	ctx := context.Background()

	expiresAt := time.Now().Add(20 * time.Second).UnixMilli()
	if err := store.SaveOfferState(ctx, 505, "OFFERED", 12, []int64{10, 11, 12}, expiresAt); err != nil {
		t.Fatalf("SaveOfferState failed: %v", err)
	}

	state, err := store.GetOfferState(ctx, 505)
	if err != nil {
		t.Fatalf("GetOfferState failed: %v", err)
	}
	if state.OrderID != 505 || state.Status != "OFFERED" || state.CurrentDriverID != 12 {
		t.Fatalf("unexpected offer state: %+v", state)
	}
	if len(state.TriedDriverIDs) != 3 || state.TriedDriverIDs[0] != 10 || state.TriedDriverIDs[2] != 12 {
		t.Fatalf("unexpected triedDriverIds: %+v", state.TriedDriverIDs)
	}
	if state.ExpiresAt != expiresAt {
		t.Fatalf("expected expiresAt %d, got %d", expiresAt, state.ExpiresAt)
	}
}

func TestRedisGeo_WaitingOrderQueueAddFindRemove(t *testing.T) {
	mr, rdb, store := setupTestGeoStore(t)
	ctx := context.Background()

	// Origin: (21.0285, 105.8542)
	// Order 201: ~1.1 km away
	orderNear := client.InternalOrderDto{
		OrderID:       201,
		TrackingCode:  "RKP201",
		ServiceType:   "INSTANT",
		SenderLat:     21.0385,
		SenderLng:     105.8542,
		ShippingFee:   40000,
		PaymentMethod: "CASH",
	}
	// Order 202: ~4.4 km away
	orderMid := client.InternalOrderDto{
		OrderID:       202,
		TrackingCode:  "RKP202",
		ServiceType:   "INSTANT",
		SenderLat:     21.0685,
		SenderLng:     105.8542,
		ShippingFee:   60000,
		PaymentMethod: "ONLINE",
	}
	// Order 203: ~15 km away (outside 10km)
	orderFar := client.InternalOrderDto{
		OrderID:      203,
		TrackingCode: "RKP203",
		ServiceType:  "INSTANT",
		SenderLat:    21.1635,
		SenderLng:    105.8542,
	}

	if err := store.AddWaitingOrder(ctx, orderNear); err != nil {
		t.Fatalf("AddWaitingOrder near failed: %v", err)
	}
	if err := store.AddWaitingOrder(ctx, orderMid); err != nil {
		t.Fatalf("AddWaitingOrder mid failed: %v", err)
	}
	if err := store.AddWaitingOrder(ctx, orderFar); err != nil {
		t.Fatalf("AddWaitingOrder far failed: %v", err)
	}

	found, err := store.FindWaitingOrdersNear(ctx, 21.0285, 105.8542, 10.0, 10)
	if err != nil {
		t.Fatalf("FindWaitingOrdersNear failed: %v", err)
	}
	if len(found) != 2 {
		t.Fatalf("expected 2 waiting orders within 10km, got %d (%+v)", len(found), found)
	}
	if found[0].OrderID != 201 || found[0].TrackingCode != "RKP201" || found[0].ShippingFee != 40000 {
		t.Fatalf("expected nearest order 201 first, got %+v", found[0])
	}
	if found[1].OrderID != 202 || found[1].TrackingCode != "RKP202" {
		t.Fatalf("expected order 202 second, got %+v", found[1])
	}

	if err := store.RemoveWaitingOrder(ctx, 201); err != nil {
		t.Fatalf("RemoveWaitingOrder failed: %v", err)
	}
	afterRemove, err := store.FindWaitingOrdersNear(ctx, 21.0285, 105.8542, 10.0, 10)
	if err != nil {
		t.Fatalf("FindWaitingOrdersNear after remove failed: %v", err)
	}
	if len(afterRemove) != 1 || afterRemove[0].OrderID != 202 {
		t.Fatalf("expected only order 202 after remove, got %+v", afterRemove)
	}

	// Simulate TTL expiry of waiting order hash -> stale GEO member pruned on lookup
	mr.Del(waitingOrderKey(202))
	afterExpiry, err := store.FindWaitingOrdersNear(ctx, 21.0285, 105.8542, 10.0, 10)
	if err != nil {
		t.Fatalf("FindWaitingOrdersNear after expiry failed: %v", err)
	}
	if len(afterExpiry) != 0 {
		t.Fatalf("expected 0 waiting orders after hash removal, got %+v", afterExpiry)
	}
	scoreErr := rdb.ZScore(ctx, WaitingOrdersGeoKey, "202").Err()
	if scoreErr != redis.Nil {
		t.Fatalf("expected stale member 202 pruned from %s, got err=%v", WaitingOrdersGeoKey, scoreErr)
	}
}

func TestRedisGeo_ListActiveCoordsExcludesExpiredTTLs(t *testing.T) {
	mr, rdb, store := setupTestGeoStore(t)
	ctx := context.Background()

	if err := store.UpdateDriverLocation(ctx, 1, 21.0285, 105.8542); err != nil {
		t.Fatalf("UpdateDriverLocation failed: %v", err)
	}
	// Stale driver in GEO set without heartbeat key
	if err := rdb.GeoAdd(ctx, OnlineDriversGeoKey, &redis.GeoLocation{
		Name:      "2",
		Latitude:  21.0300,
		Longitude: 105.8550,
	}).Err(); err != nil {
		t.Fatalf("GeoAdd stale driver failed: %v", err)
	}

	if err := store.AddWaitingOrder(ctx, client.InternalOrderDto{
		OrderID:   301,
		SenderLat: 21.0290,
		SenderLng: 105.8545,
	}); err != nil {
		t.Fatalf("AddWaitingOrder 301 failed: %v", err)
	}
	if err := store.AddWaitingOrder(ctx, client.InternalOrderDto{
		OrderID:   302,
		SenderLat: 21.0310,
		SenderLng: 105.8560,
	}); err != nil {
		t.Fatalf("AddWaitingOrder 302 failed: %v", err)
	}
	mr.Del(waitingOrderKey(302))

	drivers, err := store.ListActiveOnlineDriversWithCoords(ctx)
	if err != nil {
		t.Fatalf("ListActiveOnlineDriversWithCoords failed: %v", err)
	}
	if len(drivers) != 1 || drivers[0].ID != 1 {
		t.Fatalf("expected only active driver 1, got %+v", drivers)
	}

	orders, err := store.ListActiveWaitingOrdersWithCoords(ctx)
	if err != nil {
		t.Fatalf("ListActiveWaitingOrdersWithCoords failed: %v", err)
	}
	if len(orders) != 1 || orders[0].ID != 301 {
		t.Fatalf("expected only active waiting order 301, got %+v", orders)
	}
}

func TestRedisGeo_ListActiveCoordsExcludesZeroOrigin(t *testing.T) {
	_, _, store := setupTestGeoStore(t)
	ctx := context.Background()

	if err := store.UpdateDriverLocation(ctx, 11, 0, 0); err != nil {
		t.Fatalf("UpdateDriverLocation (0,0) failed: %v", err)
	}
	if err := store.UpdateDriverLocation(ctx, 12, 21.0285, 105.8542); err != nil {
		t.Fatalf("UpdateDriverLocation valid failed: %v", err)
	}

	if err := store.AddWaitingOrder(ctx, client.InternalOrderDto{
		OrderID:   401,
		SenderLat: 0,
		SenderLng: 0,
	}); err != nil {
		t.Fatalf("AddWaitingOrder (0,0) failed: %v", err)
	}
	if err := store.AddWaitingOrder(ctx, client.InternalOrderDto{
		OrderID:   402,
		SenderLat: 21.0290,
		SenderLng: 105.8545,
	}); err != nil {
		t.Fatalf("AddWaitingOrder valid failed: %v", err)
	}

	drivers, err := store.ListActiveOnlineDriversWithCoords(ctx)
	if err != nil {
		t.Fatalf("ListActiveOnlineDriversWithCoords failed: %v", err)
	}
	if len(drivers) != 1 || drivers[0].ID != 12 {
		t.Fatalf("expected only non-(0,0) driver 12, got %+v", drivers)
	}

	orders, err := store.ListActiveWaitingOrdersWithCoords(ctx)
	if err != nil {
		t.Fatalf("ListActiveWaitingOrdersWithCoords failed: %v", err)
	}
	if len(orders) != 1 || orders[0].ID != 402 {
		t.Fatalf("expected only non-(0,0) order 402, got %+v", orders)
	}
}
