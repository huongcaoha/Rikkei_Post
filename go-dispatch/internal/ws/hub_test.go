package ws

import (
	"context"
	"encoding/json"
	"sync"
	"testing"
	"time"

	"rkp-go-dispatch/internal/client"
	"rkp-go-dispatch/internal/geo"
)

type mockGeoStore struct {
	mu          sync.Mutex
	updated     []int64
	removed     []int64
	waiting     []client.InternalOrderDto
	offerStates map[int64]*geo.OfferState
}

func (m *mockGeoStore) UpdateDriverLocation(_ context.Context, driverID int64, _, _ float64) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.updated = append(m.updated, driverID)
	return nil
}

func (m *mockGeoStore) RemoveDriver(_ context.Context, driverID int64) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.removed = append(m.removed, driverID)
	return nil
}

func (m *mockGeoStore) FindNearestDrivers(_ context.Context, _, _, _ float64, _ int) ([]geo.DriverCandidate, error) {
	return nil, nil
}

func (m *mockGeoStore) GetDriverLocation(_ context.Context, _ int64) (*geo.DriverCandidate, bool, error) {
	return nil, false, nil
}

func (m *mockGeoStore) SaveOfferState(_ context.Context, orderID int64, status string, currentDriverID int64, triedDriverIDs []int64, expiresAtUnixMs int64) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.offerStates == nil {
		m.offerStates = make(map[int64]*geo.OfferState)
	}
	m.offerStates[orderID] = &geo.OfferState{
		OrderID:         orderID,
		Status:          status,
		CurrentDriverID: currentDriverID,
		TriedDriverIDs:  triedDriverIDs,
		ExpiresAt:       expiresAtUnixMs,
	}
	return nil
}

func (m *mockGeoStore) GetOfferState(_ context.Context, orderID int64) (*geo.OfferState, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.offerStates[orderID], nil
}

func (m *mockGeoStore) AddWaitingOrder(_ context.Context, order client.InternalOrderDto) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.waiting = append(m.waiting, order)
	return nil
}

func (m *mockGeoStore) RemoveWaitingOrder(_ context.Context, _ int64) error {
	return nil
}

func (m *mockGeoStore) FindWaitingOrdersNear(_ context.Context, _, _, _ float64, _ int) ([]client.InternalOrderDto, error) {
	return nil, nil
}

func (m *mockGeoStore) FindWaitingOrdersNearWithDistance(_ context.Context, _, _, _ float64, _ int) ([]geo.WaitingOrderMatch, error) {
	return nil, nil
}

func (m *mockGeoStore) AcquireOrderLock(_ context.Context, _ int64, _ string, _ time.Duration) (bool, error) {
	return true, nil
}

func (m *mockGeoStore) ReleaseOrderLock(_ context.Context, _ int64, _ string) error {
	return nil
}

func (m *mockGeoStore) ListActiveOnlineDriversWithCoords(_ context.Context) ([]geo.GeoCoord, error) {
	return nil, nil
}

func (m *mockGeoStore) ListActiveWaitingOrdersWithCoords(_ context.Context) ([]geo.GeoCoord, error) {
	return nil, nil
}

func TestHub_HandleGPSPingTriggersLocationUpdateWhenOnlineOnly(t *testing.T) {
	store := &mockGeoStore{}
	hub := NewHub(store, nil)

	called := make(chan int64, 4)
	hub.SetLocationUpdateHandler(func(driverID int64, lat, lng float64) {
		called <- driverID
	})

	onlineTrue := true
	hub.handleGPSPing(15, IncomingMessage{
		Type:   "GPS_PING",
		Lat:    21.0285,
		Lng:    105.8542,
		Online: &onlineTrue,
	})

	select {
	case id := <-called:
		if id != 15 {
			t.Fatalf("expected driverID 15, got %d", id)
		}
	case <-time.After(time.Second):
		t.Fatalf("expected location update handler to be invoked for online GPS_PING")
	}

	onlineFalse := false
	hub.handleGPSPing(15, IncomingMessage{
		Type:   "GPS_PING",
		Lat:    21.0285,
		Lng:    105.8542,
		Online: &onlineFalse,
	})

	select {
	case id := <-called:
		t.Fatalf("did not expect location update handler when online=false, got driverID=%d", id)
	case <-time.After(50 * time.Millisecond):
	}

	store.mu.Lock()
	defer store.mu.Unlock()
	if len(store.updated) != 1 || store.updated[0] != 15 {
		t.Fatalf("expected UpdateDriverLocation called once for driver 15, got %+v", store.updated)
	}
	if len(store.removed) != 1 || store.removed[0] != 15 {
		t.Fatalf("expected RemoveDriver called once for driver 15, got %+v", store.removed)
	}
}

func TestOfferStatusMessage_JSONIncludesOrderWhenSet(t *testing.T) {
	msg := OfferStatusMessage{
		Type:         "OFFER_CONFIRMED",
		OrderID:      101,
		TrackingCode: "RKP101",
		Order: &OrderOfferMessage{
			Type:         "ORDER_OFFER",
			OrderID:      101,
			TrackingCode: "RKP101",
			ShippingFee:  50000,
		},
	}

	raw, err := json.Marshal(msg)
	if err != nil {
		t.Fatalf("marshal failed: %v", err)
	}
	var decoded map[string]any
	if err := json.Unmarshal(raw, &decoded); err != nil {
		t.Fatalf("unmarshal failed: %v", err)
	}
	if decoded["type"] != "OFFER_CONFIRMED" || decoded["order"] == nil {
		t.Fatalf("expected order payload in OFFER_CONFIRMED JSON, got %s", string(raw))
	}

	cancelMsg := OfferStatusMessage{
		Type:    "ORDER_CANCELLED",
		OrderID: 101,
		Reason:  "Shop đã hủy đơn hàng",
	}
	rawCancel, err := json.Marshal(cancelMsg)
	if err != nil {
		t.Fatalf("marshal cancel failed: %v", err)
	}
	var decodedCancel map[string]any
	_ = json.Unmarshal(rawCancel, &decodedCancel)
	if _, hasOrder := decodedCancel["order"]; hasOrder {
		t.Fatalf("expected omitted order field on ORDER_CANCELLED, got %s", string(rawCancel))
	}
}
