package dispatch

import (
	"context"
	"net/http"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	"github.com/redis/go-redis/v9"

	"rkp-go-dispatch/internal/client"
	"rkp-go-dispatch/internal/geo"
	"rkp-go-dispatch/internal/ws"
)

type mockBackendClient struct {
	mu           sync.Mutex
	eligMap      map[int64]bool
	ratingsMap   map[int64]client.DriverRatingStats
	eligCalls    []int64
	assignErr    map[int64]error
	assignCalls  []int64
	statusCalls  []client.UpdateOrderStatusRequest
	getOrderResp       *client.InternalOrderDto
	getOrderErr        error
	getOrderFn         func(orderID int64) (*client.InternalOrderDto, error)
	searchingOrders    []client.InternalOrderDto
	searchingOrdersErr error
}

func (m *mockBackendClient) CheckDriverEligibility(_ context.Context, driverID int64, shippingFee float64) (*client.DriverEligibilityResponse, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.eligCalls = append(m.eligCalls, driverID)
	elig := m.eligMap[driverID]
	return &client.DriverEligibilityResponse{
		Eligible:           elig,
		DriverID:           driverID,
		RequiredCommission: shippingFee * 0.20,
	}, nil
}

func (m *mockBackendClient) GetDriverRatings(_ context.Context, driverIDs []int64) (map[int64]client.DriverRatingStats, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := make(map[int64]client.DriverRatingStats, len(driverIDs))
	for _, id := range driverIDs {
		if st, ok := m.ratingsMap[id]; ok {
			out[id] = st
		} else {
			out[id] = client.DriverRatingStats{DriverID: id, AverageRating: 5.0, RatingCount: 0}
		}
	}
	return out, nil
}

func (m *mockBackendClient) AssignOrder(_ context.Context, orderID, driverID int64) (*client.InternalOrderDto, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.assignCalls = append(m.assignCalls, driverID)
	if err, ok := m.assignErr[driverID]; ok && err != nil {
		return nil, err
	}
	return &client.InternalOrderDto{
		OrderID:               orderID,
		InstantDriverID:       &driverID,
		InstantDispatchStatus: "ASSIGNED",
		CurrentStatus:         "CREATED",
	}, nil
}

func (m *mockBackendClient) UpdateOrderStatus(_ context.Context, orderID int64, req client.UpdateOrderStatusRequest) (*client.InternalOrderDto, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.statusCalls = append(m.statusCalls, req)
	return &client.InternalOrderDto{
		OrderID:               orderID,
		InstantDispatchStatus: req.Status,
	}, nil
}

func (m *mockBackendClient) GetOrder(_ context.Context, orderID int64) (*client.InternalOrderDto, error) {
	m.mu.Lock()
	fn := m.getOrderFn
	resp := m.getOrderResp
	err := m.getOrderErr
	m.mu.Unlock()
	if fn != nil {
		return fn(orderID)
	}
	if err != nil {
		return nil, err
	}
	if resp != nil {
		copyResp := *resp
		return &copyResp, nil
	}
	return &client.InternalOrderDto{
		OrderID:               orderID,
		CurrentStatus:         "CREATED",
		InstantDispatchStatus: "SEARCHING",
	}, nil
}

func (m *mockBackendClient) GetSearchingOrders(_ context.Context) ([]client.InternalOrderDto, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.searchingOrdersErr != nil {
		return nil, m.searchingOrdersErr
	}
	return append([]client.InternalOrderDto(nil), m.searchingOrders...), nil
}

func (m *mockBackendClient) DriverCancelOrder(_ context.Context, orderID int64, req client.DriverCancelOrderRequest) (*client.DriverCancelOrderResponse, error) {
	return &client.DriverCancelOrderResponse{
		Order: &client.InternalOrderDto{
			OrderID:               orderID,
			CurrentStatus:         "CREATED",
			InstantDispatchStatus: "SEARCHING",
		},
		DriverID:               req.DriverID,
		DriverDailyCancelCount: 1,
		DriverDailyCancelLimit: 5,
	}, nil
}

type sentMsg struct {
	driverID int64
	payload  any
}

type mockHub struct {
	mu        sync.Mutex
	connected map[int64]bool
	sent      []sentMsg
	onOffer   func(driverID int64, offer ws.OrderOfferMessage)
}

func (h *mockHub) IsDriverConnected(driverID int64) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	return h.connected[driverID]
}

func (h *mockHub) SendToDriver(driverID int64, payload any) error {
	h.mu.Lock()
	h.sent = append(h.sent, sentMsg{driverID: driverID, payload: payload})
	cb := h.onOffer
	h.mu.Unlock()

	if offer, ok := payload.(ws.OrderOfferMessage); ok && cb != nil {
		go cb(driverID, offer)
	}
	return nil
}

func (h *mockHub) Broadcast(payload any) {
	h.mu.Lock()
	for id, ok := range h.connected {
		if ok {
			h.sent = append(h.sent, sentMsg{driverID: id, payload: payload})
		}
	}
	h.mu.Unlock()
}

func newTestStore(t *testing.T) *geo.RedisGeoStore {
	t.Helper()
	mr := miniredis.RunT(t)
	rdb := redis.NewClient(&redis.Options{Addr: mr.Addr()})
	t.Cleanup(func() { _ = rdb.Close() })
	return geo.NewRedisGeoStore(rdb)
}

func sampleOrder() client.InternalOrderDto {
	return client.InternalOrderDto{
		OrderID:                101,
		TrackingCode:           "RKP261223000101",
		ServiceType:            "INSTANT",
		SenderName:             "Nguyen Van A",
		SenderPhone:            "0901112222",
		SenderAddress:          "Hoan Kiem",
		SenderLat:              21.0285,
		SenderLng:              105.8542,
		ReceiverName:           "Tran Thi B",
		ReceiverPhone:          "0903334444",
		ReceiverAddress:        "Cau Giay",
		ReceiverLat:            21.0368,
		ReceiverLng:            105.7905,
		DistanceKm:             6.5,
		ShippingFee:            50000,
		CodAmount:              120000,
		DriverCommissionAmount: 10000,
		PaymentMethod:          "ONLINE",
	}
}

func TestMatcher_Cascade3kmTo5kmTo10kmWithRejectTimeoutAndWalletGate(t *testing.T) {
	ctx := context.Background()
	store := newTestStore(t)

	// Driver 1 (~1.1km, in 3km radius) -> ineligible wallet
	_ = store.UpdateDriverLocation(ctx, 1, 21.0385, 105.8542)
	// Driver 2 (~2.2km, in 3km radius) -> eligible, rejects
	_ = store.UpdateDriverLocation(ctx, 2, 21.0485, 105.8542)
	// Driver 3 (~4.4km, in 5km radius) -> eligible, times out
	_ = store.UpdateDriverLocation(ctx, 3, 21.0685, 105.8542)
	// Driver 4 (~7.8km, in 10km radius) -> eligible, accepts!
	_ = store.UpdateDriverLocation(ctx, 4, 21.0985, 105.8542)

	backend := &mockBackendClient{
		eligMap: map[int64]bool{
			1: false, // wallet < 20%
			2: true,
			3: true,
			4: true,
		},
	}

	var matcherPtr atomic.Pointer[Matcher]
	hub := &mockHub{
		connected: map[int64]bool{1: true, 2: true, 3: true, 4: true},
		onOffer: func(driverID int64, offer ws.OrderOfferMessage) {
			m := matcherPtr.Load()
			switch driverID {
			case 2:
				m.HandleOfferResponse(2, offer.OrderID, false) // reject
			case 3:
				// do nothing -> let offer timeout!
			case 4:
				m.HandleOfferResponse(4, offer.OrderID, true) // accept
			}
		},
	}

	matcher := NewMatcher(store, backend, hub, 60*time.Millisecond)
	matcherPtr.Store(matcher)
	res := matcher.DispatchOrder(ctx, sampleOrder())

	if !res.Assigned {
		t.Fatalf("expected order to be assigned, got %+v", res)
	}
	if res.DriverID != 4 {
		t.Errorf("expected DriverID 4, got %d", res.DriverID)
	}
	if res.MatchedRadiusKm != 10.0 {
		t.Errorf("expected MatchedRadiusKm 10.0, got %v", res.MatchedRadiusKm)
	}
	if len(backend.assignCalls) != 1 || backend.assignCalls[0] != 4 {
		t.Errorf("expected AssignOrder called only for driver 4, got %v", backend.assignCalls)
	}

	// Verify offer state in Redis
	state, err := store.GetOfferState(ctx, 101)
	if err != nil {
		t.Fatalf("GetOfferState failed: %v", err)
	}
	if state.Status != "ASSIGNED" || state.CurrentDriverID != 4 {
		t.Errorf("unexpected Redis offer state: %+v", state)
	}

	// Verify OFFER_EXPIRED was sent to driver 3, OFFER_CONFIRMED to driver 4,
	// and ORDER_OFFER includes contact & COD fields
	var expiredFor3, confirmedFor4, verifiedOfferFields bool
	hub.mu.Lock()
	sentCopy := append([]sentMsg(nil), hub.sent...)
	hub.mu.Unlock()
	for _, m := range sentCopy {
		if offer, ok := m.payload.(ws.OrderOfferMessage); ok && m.driverID == 4 {
			if offer.SenderName == "Nguyen Van A" &&
				offer.SenderPhone == "0901112222" &&
				offer.ReceiverName == "Tran Thi B" &&
				offer.ReceiverPhone == "0903334444" &&
				offer.CodAmount == 120000 {
				verifiedOfferFields = true
			}
		}
		if st, ok := m.payload.(ws.OfferStatusMessage); ok {
			if m.driverID == 3 && st.Type == "OFFER_EXPIRED" {
				expiredFor3 = true
			}
			if m.driverID == 4 && st.Type == "OFFER_CONFIRMED" {
				confirmedFor4 = true
			}
		}
	}
	if !verifiedOfferFields {
		t.Errorf("expected ORDER_OFFER to include senderName, senderPhone, receiverName, receiverPhone, codAmount")
	}
	if !expiredFor3 {
		t.Errorf("expected OFFER_EXPIRED sent to driver 3")
	}
	if !confirmedFor4 {
		t.Errorf("expected OFFER_CONFIRMED sent to driver 4")
	}
}

func TestMatcher_StopsOn409AssignConflict(t *testing.T) {
	ctx := context.Background()
	store := newTestStore(t)
	_ = store.UpdateDriverLocation(ctx, 1, 21.0385, 105.8542)
	_ = store.UpdateDriverLocation(ctx, 2, 21.0485, 105.8542)

	backend := &mockBackendClient{
		eligMap: map[int64]bool{1: true, 2: true},
		assignErr: map[int64]error{
			1: &client.BackendError{StatusCode: http.StatusConflict, Message: "order already assigned"},
		},
	}

	var matcherPtr atomic.Pointer[Matcher]
	hub := &mockHub{
		connected: map[int64]bool{1: true, 2: true},
		onOffer: func(driverID int64, offer ws.OrderOfferMessage) {
			matcherPtr.Load().HandleOfferResponse(driverID, offer.OrderID, true)
		},
	}
	matcher := NewMatcher(store, backend, hub, 100*time.Millisecond)
	matcherPtr.Store(matcher)
	res := matcher.DispatchOrder(ctx, sampleOrder())

	if res.Assigned || !res.Conflict {
		t.Fatalf("expected Conflict=true and Assigned=false, got %+v", res)
	}
	if len(backend.assignCalls) != 1 {
		t.Fatalf("expected cascade to stop after 409 conflict, assignCalls=%v", backend.assignCalls)
	}
}

func TestMatcher_ExhaustedAllRadiiQueuesWaitingDriver(t *testing.T) {
	ctx := context.Background()
	store := newTestStore(t)
	// No drivers online

	backend := &mockBackendClient{eligMap: map[int64]bool{}}
	hub := &mockHub{connected: map[int64]bool{}}

	matcher := NewMatcher(store, backend, hub, 50*time.Millisecond)
	matcher.SetRetryConfig(1, 5*time.Millisecond)
	res := matcher.DispatchOrder(ctx, sampleOrder())

	if res.Assigned || !res.WaitingQueued {
		t.Fatalf("expected Assigned=false and WaitingQueued=true when no drivers available, got %+v", res)
	}
	if len(backend.statusCalls) != 1 || backend.statusCalls[0].Status != "WAITING_DRIVER" {
		t.Fatalf("expected UpdateOrderStatus WAITING_DRIVER, got %+v", backend.statusCalls)
	}
	state, err := store.GetOfferState(ctx, 101)
	if err != nil || state.Status != "WAITING_DRIVER" {
		t.Fatalf("expected Redis offer state WAITING_DRIVER, got %+v, err=%v", state, err)
	}
	waiting, err := store.FindWaitingOrdersNear(ctx, 21.0285, 105.8542, 10.0, 10)
	if err != nil || len(waiting) != 1 || waiting[0].OrderID != 101 {
		t.Fatalf("expected order 101 in waiting queue, got %+v, err=%v", waiting, err)
	}
}

func TestMatcher_RoundRobinRetryAcrossPreviouslyOfferedDrivers(t *testing.T) {
	ctx := context.Background()
	store := newTestStore(t)

	_ = store.UpdateDriverLocation(ctx, 1, 21.0385, 105.8542)
	_ = store.UpdateDriverLocation(ctx, 2, 21.0485, 105.8542)

	backend := &mockBackendClient{
		eligMap: map[int64]bool{1: true, 2: true},
	}

	var mu sync.Mutex
	offerCount := map[int64]int{}
	var matcherPtr atomic.Pointer[Matcher]
	hub := &mockHub{
		connected: map[int64]bool{1: true, 2: true},
		onOffer: func(driverID int64, offer ws.OrderOfferMessage) {
			mu.Lock()
			offerCount[driverID]++
			cnt := offerCount[driverID]
			mu.Unlock()

			m := matcherPtr.Load()
			// Round 1: both driver 1 and driver 2 reject.
			// Retry round 1: driver 1 rejects again, driver 2 accepts!
			if driverID == 2 && cnt == 2 {
				m.HandleOfferResponse(driverID, offer.OrderID, true)
			} else {
				m.HandleOfferResponse(driverID, offer.OrderID, false)
			}
		},
	}

	matcher := NewMatcher(store, backend, hub, 60*time.Millisecond)
	matcher.SetRetryConfig(2, 10*time.Millisecond)
	matcherPtr.Store(matcher)

	res := matcher.DispatchOrder(ctx, sampleOrder())
	if !res.Assigned || res.DriverID != 2 {
		t.Fatalf("expected order assigned to driver 2 on retry round, got %+v", res)
	}

	mu.Lock()
	if offerCount[1] != 2 || offerCount[2] != 2 {
		t.Fatalf("expected driver 1 & 2 each offered twice (round 1 + retry 1), got %+v", offerCount)
	}
	mu.Unlock()

	waiting, _ := store.FindWaitingOrdersNear(ctx, 21.0285, 105.8542, 10.0, 10)
	if len(waiting) != 0 {
		t.Fatalf("expected no waiting order after retry assign, got %+v", waiting)
	}
}

func TestMatcher_RetryExhaustedFallsBackToWaitingAndAutoAssignsOnLocationUpdate(t *testing.T) {
	ctx := context.Background()
	store := newTestStore(t)

	// Driver 1 initially online, rejects all rounds
	_ = store.UpdateDriverLocation(ctx, 1, 21.0385, 105.8542)

	order := sampleOrder()
	order.CurrentStatus = "CREATED"
	order.InstantDispatchStatus = "SEARCHING"

	backend := &mockBackendClient{
		eligMap: map[int64]bool{1: true, 9: true},
		getOrderFn: func(orderID int64) (*client.InternalOrderDto, error) {
			copyOrder := order
			copyOrder.InstantDispatchStatus = "WAITING_DRIVER"
			return &copyOrder, nil
		},
	}

	var offerCount1 atomic.Int32
	var offerCount9 atomic.Int32
	var matcherPtr atomic.Pointer[Matcher]
	hub := &mockHub{
		connected: map[int64]bool{1: true, 9: true},
		onOffer: func(driverID int64, offer ws.OrderOfferMessage) {
			if driverID == 1 {
				offerCount1.Add(1)
				matcherPtr.Load().HandleOfferResponse(1, offer.OrderID, false)
			} else if driverID == 9 {
				offerCount9.Add(1)
				matcherPtr.Load().HandleOfferResponse(9, offer.OrderID, true)
			}
		},
	}

	matcher := NewMatcher(store, backend, hub, 40*time.Millisecond)
	matcher.SetRetryConfig(2, 5*time.Millisecond)
	matcher.SetLocationThrottle(0)
	matcherPtr.Store(matcher)

	res := matcher.DispatchOrder(ctx, order)
	if res.Assigned || !res.WaitingQueued {
		t.Fatalf("expected WaitingQueued=true after retries exhausted, got %+v", res)
	}
	if offerCount1.Load() != 3 { // Round 1 + 2 retry rounds
		t.Fatalf("expected driver 1 offered 3 times (1 initial + 2 retries), got %d", offerCount1.Load())
	}

	// Driver 9 enters the area -> receives ORDER_OFFER and accepts in confirmation modal!
	matcher.OnDriverLocationUpdate(9, 21.0310, 105.8542)
	if offerCount9.Load() != 1 {
		t.Fatalf("expected driver 9 offered waiting order once before assign, got %d", offerCount9.Load())
	}

	if len(backend.assignCalls) != 1 || backend.assignCalls[0] != 9 {
		t.Fatalf("expected AssignOrder called for driver 9, got %v", backend.assignCalls)
	}

	waiting, _ := store.FindWaitingOrdersNear(ctx, 21.0285, 105.8542, 10.0, 10)
	if len(waiting) != 0 {
		t.Fatalf("expected waiting order removed after auto-assign, got %+v", waiting)
	}

	state, err := store.GetOfferState(ctx, order.OrderID)
	if err != nil || state.Status != "ASSIGNED" || state.CurrentDriverID != 9 {
		t.Fatalf("expected Redis offer state ASSIGNED for driver 9, got %+v, err=%v", state, err)
	}

	hub.mu.Lock()
	sentCopy := append([]sentMsg(nil), hub.sent...)
	hub.mu.Unlock()
	var confirmedWithOrder bool
	for _, m := range sentCopy {
		if st, ok := m.payload.(ws.OfferStatusMessage); ok && m.driverID == 9 && st.Type == "OFFER_CONFIRMED" {
			if st.Order != nil && st.Order.OrderID == order.OrderID && st.Order.TrackingCode == order.TrackingCode && st.Order.ShippingFee == order.ShippingFee {
				confirmedWithOrder = true
			}
		}
	}
	if !confirmedWithOrder {
		t.Fatalf("expected OFFER_CONFIRMED with full Order payload sent to driver 9")
	}
}

func TestMatcher_OnDriverLocationUpdate_ExcludesBusyDriver(t *testing.T) {
	ctx := context.Background()
	store := newTestStore(t)

	waitingOrder := sampleOrder()
	waitingOrder.OrderID = 301
	waitingOrder.CurrentStatus = "CREATED"
	waitingOrder.InstantDispatchStatus = "WAITING_DRIVER"
	if err := store.AddWaitingOrder(ctx, waitingOrder); err != nil {
		t.Fatalf("AddWaitingOrder failed: %v", err)
	}

	backend := &mockBackendClient{
		eligMap: map[int64]bool{
			7: true,
			8: false, // busy with active ASSIGNED/PICKED_UP/RETURNING order on backend
		},
		getOrderResp: &waitingOrder,
	}
	hub := &mockHub{
		connected: map[int64]bool{7: true, 8: true},
	}

	matcher := NewMatcher(store, backend, hub, 100*time.Millisecond)
	matcher.SetLocationThrottle(0)

	// Case A: Driver 7 has an open pending offer -> skipped immediately without calling AssignOrder
	key := matcher.addPendingOffer(999, 7, make(chan bool, 1))
	matcher.OnDriverLocationUpdate(7, 21.0285, 105.8542)
	matcher.removePendingOffer(key, 7)

	if len(backend.assignCalls) != 0 || len(backend.eligCalls) != 0 {
		t.Fatalf("expected driver 7 with pending offer to be skipped before backend calls, assign=%v elig=%v", backend.assignCalls, backend.eligCalls)
	}

	// Case B: Driver 8 is ineligible on backend (active order) -> NOT assigned, waiting order stays queued
	matcher.OnDriverLocationUpdate(8, 21.0285, 105.8542)
	if len(backend.assignCalls) != 0 {
		t.Fatalf("expected no AssignOrder call for ineligible busy driver 8, got %v", backend.assignCalls)
	}
	waiting, _ := store.FindWaitingOrdersNear(ctx, 21.0285, 105.8542, 10.0, 10)
	if len(waiting) != 1 || waiting[0].OrderID != 301 {
		t.Fatalf("expected waiting order 301 to remain queued, got %+v", waiting)
	}
}

func TestMatcher_OnDriverLocationUpdate_Handles409AndCancelledStaleOrder(t *testing.T) {
	ctx := context.Background()
	store := newTestStore(t)

	// Case A: Driver accepts waiting offer -> Backend returns 409 Conflict on AssignOrder -> remove from waiting queue & do NOT send OFFER_CONFIRMED
	staleOrder := sampleOrder()
	staleOrder.OrderID = 401
	staleOrder.CurrentStatus = "CREATED"
	staleOrder.InstantDispatchStatus = "WAITING_DRIVER"
	_ = store.AddWaitingOrder(ctx, staleOrder)

	backend := &mockBackendClient{
		eligMap: map[int64]bool{10: true},
		assignErr: map[int64]error{
			10: &client.BackendError{StatusCode: http.StatusConflict, Message: "order already assigned"},
		},
		getOrderResp: &staleOrder,
	}
	var mPtr409 atomic.Pointer[Matcher]
	hub := &mockHub{
		connected: map[int64]bool{10: true},
		onOffer: func(driverID int64, offer ws.OrderOfferMessage) {
			if m := mPtr409.Load(); m != nil {
				m.HandleOfferResponse(driverID, offer.OrderID, true)
			}
		},
	}
	matcher := NewMatcher(store, backend, hub, 50*time.Millisecond)
	matcher.SetLocationThrottle(0)
	mPtr409.Store(matcher)

	matcher.OnDriverLocationUpdate(10, 21.0285, 105.8542)

	waiting, _ := store.FindWaitingOrdersNear(ctx, 21.0285, 105.8542, 10.0, 10)
	if len(waiting) != 0 {
		t.Fatalf("expected stale 409 waiting order removed from GEO, got %+v", waiting)
	}
	hub.mu.Lock()
	for _, m := range hub.sent {
		if st, ok := m.payload.(ws.OfferStatusMessage); ok && st.Type == "OFFER_CONFIRMED" {
			t.Fatalf("MUST NOT send OFFER_CONFIRMED on 409 conflict")
		}
	}
	hub.mu.Unlock()

	// Case B: Backend GetOrder returns CANCELLED -> remove from waiting queue without calling AssignOrder
	cancelledOrder := sampleOrder()
	cancelledOrder.OrderID = 402
	cancelledOrder.CurrentStatus = "CREATED"
	cancelledOrder.InstantDispatchStatus = "WAITING_DRIVER"
	_ = store.AddWaitingOrder(ctx, cancelledOrder)

	backend.assignCalls = nil
	backend.getOrderResp = &client.InternalOrderDto{
		OrderID:               402,
		CurrentStatus:         "CANCELLED",
		InstantDispatchStatus: "CANCELLED",
	}

	matcher.OnDriverLocationUpdate(10, 21.0285, 105.8542)
	if len(backend.assignCalls) != 0 {
		t.Fatalf("expected no AssignOrder for cancelled order 402, got %v", backend.assignCalls)
	}
	waiting2, _ := store.FindWaitingOrdersNear(ctx, 21.0285, 105.8542, 10.0, 10)
	if len(waiting2) != 0 {
		t.Fatalf("expected cancelled order 402 removed from waiting queue, got %+v", waiting2)
	}
}

func TestMatcher_CancelOrder_WaitingAssignedAndActiveDispatch(t *testing.T) {
	ctx := context.Background()
	store := newTestStore(t)
	backend := &mockBackendClient{eligMap: map[int64]bool{6: true}}
	hub := &mockHub{connected: map[int64]bool{5: true, 6: true}}

	matcher := NewMatcher(store, backend, hub, 2*time.Second)

	// 1. Cancel waiting order
	waitingOrder := sampleOrder()
	waitingOrder.OrderID = 501
	_ = store.AddWaitingOrder(ctx, waitingOrder)
	matcher.CancelOrder(501, nil)

	waiting, _ := store.FindWaitingOrdersNear(ctx, 21.0285, 105.8542, 10.0, 10)
	if len(waiting) != 0 {
		t.Fatalf("expected waiting order 501 removed on cancel, got %+v", waiting)
	}
	st501, err := store.GetOfferState(ctx, 501)
	if err != nil || st501.Status != "CANCELLED" {
		t.Fatalf("expected offer state CANCELLED for 501, got %+v, err=%v", st501, err)
	}

	// 2. Cancel already-assigned order -> pushes ORDER_CANCELLED to driver 5
	assignedDriver := int64(5)
	matcher.CancelOrder(502, &assignedDriver)
	hub.mu.Lock()
	var pushedCancelTo5 bool
	for _, m := range hub.sent {
		if st, ok := m.payload.(ws.OfferStatusMessage); ok && m.driverID == 5 && st.Type == "ORDER_CANCELLED" && st.OrderID == 502 {
			pushedCancelTo5 = true
		}
	}
	hub.mu.Unlock()
	if !pushedCancelTo5 {
		t.Fatalf("expected ORDER_CANCELLED pushed to assigned driver 5")
	}

	// 3. Cancel active DispatchOrder while awaiting driver 6 response -> interrupts promptly + sends OFFER_EXPIRED
	_ = store.UpdateDriverLocation(ctx, 6, 21.0385, 105.8542)
	activeOrder := sampleOrder()
	activeOrder.OrderID = 503
	offeredCh := make(chan struct{})
	hub.onOffer = func(driverID int64, offer ws.OrderOfferMessage) {
		if offer.OrderID == 503 && driverID == 6 {
			close(offeredCh)
		}
	}

	doneCh := make(chan DispatchResult, 1)
	go func() {
		doneCh <- matcher.DispatchOrder(ctx, activeOrder)
	}()

	select {
	case <-offeredCh:
	case <-time.After(time.Second):
		t.Fatalf("timed out waiting for offer to driver 6")
	}

	matcher.CancelOrder(503, nil)

	select {
	case res := <-doneCh:
		if res.Assigned || !res.Cancelled || res.WaitingQueued {
			t.Fatalf("expected Cancelled=true, Assigned=false, WaitingQueued=false, got %+v", res)
		}
	case <-time.After(time.Second):
		t.Fatalf("expected DispatchOrder to exit promptly upon CancelOrder")
	}

	hub.mu.Lock()
	var expired503 bool
	for _, m := range hub.sent {
		if st, ok := m.payload.(ws.OfferStatusMessage); ok && m.driverID == 6 && st.OrderID == 503 && st.Type == "OFFER_EXPIRED" {
			expired503 = true
		}
	}
	hub.mu.Unlock()
	if !expired503 {
		t.Fatalf("expected OFFER_EXPIRED sent to driver 6 on CancelOrder")
	}
}

func TestMatcher_ConcurrentTwoDriversPassingThroughForOneWaitingOrder(t *testing.T) {
	ctx := context.Background()
	store := newTestStore(t)

	waitingOrder := sampleOrder()
	waitingOrder.OrderID = 601
	waitingOrder.CurrentStatus = "CREATED"
	waitingOrder.InstantDispatchStatus = "WAITING_DRIVER"
	if err := store.AddWaitingOrder(ctx, waitingOrder); err != nil {
		t.Fatalf("AddWaitingOrder failed: %v", err)
	}

	var assignMu sync.Mutex
	var assignedTo int64
	var successCount int
	backend := &mockBackendClient{
		eligMap: map[int64]bool{21: true, 22: true},
		getOrderFn: func(orderID int64) (*client.InternalOrderDto, error) {
			assignMu.Lock()
			cur := assignedTo
			assignMu.Unlock()
			copyOrder := waitingOrder
			if cur != 0 {
				copyOrder.InstantDriverID = &cur
				copyOrder.InstantDispatchStatus = "ASSIGNED"
			}
			return &copyOrder, nil
		},
		assignErr: map[int64]error{},
	}

	// Custom wrapper to enforce atomic single-winner backend behavior under race
	atomicBackend := &singleWinnerBackend{
		inner:   backend,
		orderID: 601,
		mu:      &assignMu,
		winner:  &assignedTo,
		wins:    &successCount,
	}

	var mPtr601 atomic.Pointer[Matcher]
	hub := &mockHub{
		connected: map[int64]bool{21: true, 22: true},
		onOffer: func(driverID int64, offer ws.OrderOfferMessage) {
			if m := mPtr601.Load(); m != nil {
				m.HandleOfferResponse(driverID, offer.OrderID, true)
			}
		},
	}

	matcher := NewMatcher(store, atomicBackend, hub, 100*time.Millisecond)
	matcher.SetLocationThrottle(0)
	mPtr601.Store(matcher)

	startGate := make(chan struct{})
	var wg sync.WaitGroup
	for _, dID := range []int64{21, 22} {
		wg.Add(1)
		go func(id int64) {
			defer wg.Done()
			<-startGate
			matcher.OnDriverLocationUpdate(id, 21.0285, 105.8542)
		}(dID)
	}
	close(startGate)
	wg.Wait()

	assignMu.Lock()
	wins := successCount
	winDriver := assignedTo
	assignMu.Unlock()

	if wins != 1 || (winDriver != 21 && winDriver != 22) {
		t.Fatalf("expected exactly 1 winning driver (21 or 22), got wins=%d winner=%d", wins, winDriver)
	}

	hub.mu.Lock()
	confirmedCount := 0
	for _, m := range hub.sent {
		if st, ok := m.payload.(ws.OfferStatusMessage); ok && st.Type == "OFFER_CONFIRMED" && st.OrderID == 601 {
			confirmedCount++
		}
	}
	hub.mu.Unlock()
	if confirmedCount != 1 {
		t.Fatalf("expected exactly 1 OFFER_CONFIRMED message, got %d", confirmedCount)
	}
}

type singleWinnerBackend struct {
	inner   *mockBackendClient
	orderID int64
	mu      *sync.Mutex
	winner  *int64
	wins    *int
}

func (s *singleWinnerBackend) CheckDriverEligibility(ctx context.Context, driverID int64, shippingFee float64) (*client.DriverEligibilityResponse, error) {
	return s.inner.CheckDriverEligibility(ctx, driverID, shippingFee)
}

func (s *singleWinnerBackend) GetDriverRatings(ctx context.Context, driverIDs []int64) (map[int64]client.DriverRatingStats, error) {
	return s.inner.GetDriverRatings(ctx, driverIDs)
}

func (s *singleWinnerBackend) AssignOrder(_ context.Context, orderID, driverID int64) (*client.InternalOrderDto, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if *s.winner != 0 {
		return nil, &client.BackendError{StatusCode: http.StatusConflict, Message: "order already assigned"}
	}
	*s.winner = driverID
	*s.wins++
	return &client.InternalOrderDto{
		OrderID:               orderID,
		InstantDriverID:       &driverID,
		InstantDispatchStatus: "ASSIGNED",
		CurrentStatus:         "CREATED",
	}, nil
}

func (s *singleWinnerBackend) UpdateOrderStatus(ctx context.Context, orderID int64, req client.UpdateOrderStatusRequest) (*client.InternalOrderDto, error) {
	return s.inner.UpdateOrderStatus(ctx, orderID, req)
}

func (s *singleWinnerBackend) GetOrder(ctx context.Context, orderID int64) (*client.InternalOrderDto, error) {
	return s.inner.GetOrder(ctx, orderID)
}

func (s *singleWinnerBackend) GetSearchingOrders(ctx context.Context) ([]client.InternalOrderDto, error) {
	return s.inner.GetSearchingOrders(ctx)
}

func (s *singleWinnerBackend) DriverCancelOrder(ctx context.Context, orderID int64, req client.DriverCancelOrderRequest) (*client.DriverCancelOrderResponse, error) {
	return s.inner.DriverCancelOrder(ctx, orderID, req)
}

func TestMatcher_ConcurrentLocationUpdateRacingWithCancelOrder(t *testing.T) {
	ctx := context.Background()
	store := newTestStore(t)

	for i := int64(0); i < 10; i++ {
		orderID := int64(700) + i
		order := sampleOrder()
		order.OrderID = orderID
		order.CurrentStatus = "CREATED"
		order.InstantDispatchStatus = "WAITING_DRIVER"
		if err := store.AddWaitingOrder(ctx, order); err != nil {
			t.Fatalf("AddWaitingOrder failed: %v", err)
		}

		var stateMu sync.Mutex
		cancelled := false
		backend := &cancelRaceBackend{
			elig:      true,
			mu:        &stateMu,
			cancelled: &cancelled,
		}
		hub := &mockHub{connected: map[int64]bool{31: true}}
		matcher := NewMatcher(store, backend, hub, 50*time.Millisecond)
		matcher.SetLocationThrottle(0)

		startGate := make(chan struct{})
		var wg sync.WaitGroup
		wg.Add(2)
		go func() {
			defer wg.Done()
			<-startGate
			matcher.OnDriverLocationUpdate(31, 21.0285, 105.8542)
		}()
		go func() {
			defer wg.Done()
			<-startGate
			stateMu.Lock()
			cancelled = true
			stateMu.Unlock()
			matcher.CancelOrder(orderID, nil)
		}()
		close(startGate)
		wg.Wait()

		waiting, _ := store.FindWaitingOrdersNear(ctx, 21.0285, 105.8542, 10.0, 10)
		for _, w := range waiting {
			if w.OrderID == orderID {
				t.Fatalf("expected cancelled order %d removed from waiting queue", orderID)
			}
		}

		hub.mu.Lock()
		for _, m := range hub.sent {
			if st, ok := m.payload.(ws.OfferStatusMessage); ok && st.Type == "OFFER_CONFIRMED" && st.OrderID == orderID {
				t.Fatalf("MUST NOT send OFFER_CONFIRMED for cancelled order %d", orderID)
			}
		}
		hub.mu.Unlock()
	}
}

type cancelRaceBackend struct {
	elig      bool
	mu        *sync.Mutex
	cancelled *bool
}

func (b *cancelRaceBackend) CheckDriverEligibility(_ context.Context, driverID int64, shippingFee float64) (*client.DriverEligibilityResponse, error) {
	return &client.DriverEligibilityResponse{Eligible: b.elig, DriverID: driverID, RequiredCommission: shippingFee * 0.2}, nil
}

func (b *cancelRaceBackend) GetDriverRatings(_ context.Context, driverIDs []int64) (map[int64]client.DriverRatingStats, error) {
	out := make(map[int64]client.DriverRatingStats, len(driverIDs))
	for _, id := range driverIDs {
		out[id] = client.DriverRatingStats{DriverID: id, AverageRating: 5.0, RatingCount: 0}
	}
	return out, nil
}

func (b *cancelRaceBackend) AssignOrder(_ context.Context, orderID, driverID int64) (*client.InternalOrderDto, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if *b.cancelled {
		return nil, &client.BackendError{StatusCode: http.StatusConflict, Message: "order cancelled"}
	}
	return &client.InternalOrderDto{OrderID: orderID, InstantDriverID: &driverID, InstantDispatchStatus: "ASSIGNED", CurrentStatus: "CREATED"}, nil
}

func (b *cancelRaceBackend) UpdateOrderStatus(_ context.Context, orderID int64, req client.UpdateOrderStatusRequest) (*client.InternalOrderDto, error) {
	return &client.InternalOrderDto{OrderID: orderID, InstantDispatchStatus: req.Status}, nil
}

func (b *cancelRaceBackend) GetOrder(_ context.Context, orderID int64) (*client.InternalOrderDto, error) {
	b.mu.Lock()
	isCancelled := *b.cancelled
	b.mu.Unlock()
	if isCancelled {
		return &client.InternalOrderDto{OrderID: orderID, CurrentStatus: "CANCELLED", InstantDispatchStatus: "CANCELLED"}, nil
	}
	return &client.InternalOrderDto{OrderID: orderID, CurrentStatus: "CREATED", InstantDispatchStatus: "WAITING_DRIVER"}, nil
}

func (b *cancelRaceBackend) GetSearchingOrders(_ context.Context) ([]client.InternalOrderDto, error) {
	return nil, nil
}

func (b *cancelRaceBackend) DriverCancelOrder(_ context.Context, orderID int64, req client.DriverCancelOrderRequest) (*client.DriverCancelOrderResponse, error) {
	return &client.DriverCancelOrderResponse{Order: &client.InternalOrderDto{OrderID: orderID}, DriverID: req.DriverID}, nil
}

func TestMatcher_SyncsWaitingOrdersFromBackendAndSupportsFarManualClaim(t *testing.T) {
	ctx := context.Background()
	store := newTestStore(t)

	waitingOrder := sampleOrder()
	waitingOrder.OrderID = 801
	waitingOrder.TrackingCode = "RKPWAIT801"
	waitingOrder.CurrentStatus = "CREATED"
	waitingOrder.InstantDispatchStatus = "WAITING_DRIVER"

	backend := &mockBackendClient{
		eligMap:         map[int64]bool{55: true},
		searchingOrders: []client.InternalOrderDto{waitingOrder},
		getOrderFn: func(orderID int64) (*client.InternalOrderDto, error) {
			copyOrder := waitingOrder
			return &copyOrder, nil
		},
	}
	hub := &mockHub{connected: map[int64]bool{55: true}}
	matcher := NewMatcher(store, backend, hub, 40*time.Millisecond)
	matcher.SetLocationThrottle(0)

	// Driver 55 is ~12 km away (outside 3km, visible on Radar map up to 50km)
	list, err := matcher.GetWaitingOrdersNearDriver(ctx, 20.9300, 105.7800, 50.0)
	if err != nil {
		t.Fatalf("GetWaitingOrdersNearDriver failed: %v", err)
	}
	if len(list) != 1 || list[0].OrderID != 801 || list[0].PickupDistanceKm <= 5.0 {
		t.Fatalf("expected 1 synced waiting order > 5km away, got %+v", list)
	}

	claimed, offer, err := matcher.ClaimWaitingOrder(ctx, 55, 801)
	if err != nil {
		t.Fatalf("ClaimWaitingOrder failed: %v", err)
	}
	if claimed == nil || offer == nil || offer.OrderID != 801 {
		t.Fatalf("unexpected claimed result: %+v %+v", claimed, offer)
	}

	afterClaim, err := store.FindWaitingOrdersNear(ctx, 21.0285, 105.8542, 50.0, 10)
	if err != nil || len(afterClaim) != 0 {
		t.Fatalf("expected waiting order removed after manual claim, got %+v", afterClaim)
	}
}

func TestMatcher_WaitingOrderDeclinedDoesNotAutoAssignAndReoffersOtherDriver(t *testing.T) {
	ctx := context.Background()
	store := newTestStore(t)

	waitingOrder := sampleOrder()
	waitingOrder.OrderID = 810
	waitingOrder.ItemName = "Laptop Gaming"
	waitingOrder.ActualWeightGram = 3500
	waitingOrder.CurrentStatus = "CREATED"
	waitingOrder.InstantDispatchStatus = "WAITING_DRIVER"
	if err := store.AddWaitingOrder(ctx, waitingOrder); err != nil {
		t.Fatalf("AddWaitingOrder failed: %v", err)
	}

	backend := &mockBackendClient{
		eligMap:      map[int64]bool{61: true, 62: true},
		getOrderResp: &waitingOrder,
	}
	var mPtr atomic.Pointer[Matcher]
	hub := &mockHub{
		connected: map[int64]bool{61: true, 62: true},
		onOffer: func(driverID int64, offer ws.OrderOfferMessage) {
			if m := mPtr.Load(); m != nil {
				// Driver 61 declines heavy package; driver 62 accepts!
				m.HandleOfferResponse(driverID, offer.OrderID, driverID == 62)
			}
		},
	}
	matcher := NewMatcher(store, backend, hub, 100*time.Millisecond)
	matcher.SetLocationThrottle(0)
	mPtr.Store(matcher)

	// Driver 61 enters first and declines -> must NOT assign
	matcher.OnDriverLocationUpdate(61, 21.0285, 105.8542)
	if len(backend.assignCalls) != 0 {
		t.Fatalf("expected 0 AssignOrder calls after driver 61 declined, got %v", backend.assignCalls)
	}
	// Driver 61 moves again during cooldown -> skipped, order remains waiting
	matcher.OnDriverLocationUpdate(61, 21.0286, 105.8543)
	if len(backend.assignCalls) != 0 {
		t.Fatalf("expected driver 61 skipped during cooldown after declining, got %v", backend.assignCalls)
	}

	// Driver 62 enters -> offered and accepts -> assigned to 62
	matcher.OnDriverLocationUpdate(62, 21.0285, 105.8542)
	if len(backend.assignCalls) != 1 || backend.assignCalls[0] != 62 {
		t.Fatalf("expected order assigned to driver 62 after acceptance, got %v", backend.assignCalls)
	}
}

func TestMatcher_ConcurrentSameMillisecondManualClaimPessimisticLock(t *testing.T) {
	ctx := context.Background()
	store := newTestStore(t)

	waitingOrder := sampleOrder()
	waitingOrder.OrderID = 820
	waitingOrder.CurrentStatus = "CREATED"
	waitingOrder.InstantDispatchStatus = "WAITING_DRIVER"
	if err := store.AddWaitingOrder(ctx, waitingOrder); err != nil {
		t.Fatalf("AddWaitingOrder failed: %v", err)
	}

	var assignMu sync.Mutex
	var assignedDriver int64
	var assignAttempts int
	backend := &mockBackendClient{
		eligMap: map[int64]bool{71: true, 72: true, 73: true, 74: true, 75: true},
		getOrderFn: func(orderID int64) (*client.InternalOrderDto, error) {
			assignMu.Lock()
			d := assignedDriver
			assignMu.Unlock()
			copyOrder := waitingOrder
			if d != 0 {
				copyOrder.InstantDriverID = &d
				copyOrder.InstantDispatchStatus = "ASSIGNED"
			}
			return &copyOrder, nil
		},
	}
	raceBackend := &singleWinnerBackend{
		inner:   backend,
		orderID: 820,
		mu:      &assignMu,
		winner:  &assignedDriver,
		wins:    &assignAttempts,
	}
	hub := &mockHub{connected: map[int64]bool{71: true, 72: true, 73: true, 74: true, 75: true}}
	matcher := NewMatcher(store, raceBackend, hub, time.Second)

	gate := make(chan struct{})
	var wg sync.WaitGroup
	var winCount atomic.Int32
	var conflictCount atomic.Int32

	for _, id := range []int64{71, 72, 73, 74, 75} {
		wg.Add(1)
		go func(driverID int64) {
			defer wg.Done()
			<-gate
			claimed, _, err := matcher.ClaimWaitingOrder(ctx, driverID, 820)
			if err == nil && claimed != nil {
				winCount.Add(1)
				return
			}
			conflictCount.Add(1)
		}(id)
	}
	close(gate)
	wg.Wait()

	if winCount.Load() != 1 {
		t.Fatalf("expected strictly 1 winner under same-ms pessimistic lock, got %d", winCount.Load())
	}
	if conflictCount.Load() != 4 {
		t.Fatalf("expected 4 drivers rejected with conflict, got %d", conflictCount.Load())
	}
}

func TestMatcher_HandleDriverCancelledOrder_RequeuesAndLocksSixthCancel(t *testing.T) {
	ctx := context.Background()
	store := newTestStore(t)

	// Driver 81 and Driver 82 both near pickup
	_ = store.UpdateDriverLocation(ctx, 81, 21.0285, 105.8542)
	_ = store.UpdateDriverLocation(ctx, 82, 21.0290, 105.8545)

	order := sampleOrder()
	order.OrderID = 830
	order.CurrentStatus = "CREATED"
	order.InstantDispatchStatus = "SEARCHING"

	backend := &mockBackendClient{
		eligMap:      map[int64]bool{81: true, 82: true},
		getOrderResp: &order,
	}
	var offeredDrivers []int64
	var offerMu sync.Mutex
	var mPtr atomic.Pointer[Matcher]
	assignedCh := make(chan int64, 1)
	hub := &mockHub{
		connected: map[int64]bool{81: true, 82: true},
		onOffer: func(driverID int64, offer ws.OrderOfferMessage) {
			offerMu.Lock()
			offeredDrivers = append(offeredDrivers, driverID)
			offerMu.Unlock()
			if m := mPtr.Load(); m != nil {
				if driverID == 82 {
					m.HandleOfferResponse(driverID, offer.OrderID, true)
					select {
					case assignedCh <- driverID:
					default:
					}
				}
			}
		},
	}

	matcher := NewMatcher(store, backend, hub, 100*time.Millisecond)
	matcher.SetRetryConfig(0, 5*time.Millisecond)
	mPtr.Store(matcher)

	// Driver 81 cancelled and was locked (6th cancel) -> removed from GEO, gets DRIVER_LOCKED, order requeued to Driver 82!
	matcher.HandleDriverCancelledOrder(830, 81, &client.DriverCancelOrderResponse{
		Order:                  &order,
		DriverID:               81,
		DriverDailyCancelCount: 6,
		DriverDailyCancelLimit: 5,
		DriverLocked:           true,
		OrderAutoCancelled:     false,
		Message:                "Tài khoản tạm khóa đến hết ngày",
	})

	select {
	case winner := <-assignedCh:
		if winner != 82 {
			t.Fatalf("expected driver 82 to receive and accept requeued order, got %d", winner)
		}
	case <-time.After(time.Second):
		t.Fatalf("timed out waiting for requeued order to offer driver 82")
	}

	if _, ok, _ := store.GetDriverLocation(ctx, 81); ok {
		t.Fatalf("expected locked driver 81 removed from online GEO")
	}

	hub.mu.Lock()
	var lockedNotified bool
	for _, m := range hub.sent {
		if st, ok := m.payload.(ws.OfferStatusMessage); ok && m.driverID == 81 && st.Type == "DRIVER_LOCKED" {
			lockedNotified = true
		}
	}
	hub.mu.Unlock()
	if !lockedNotified {
		t.Fatalf("expected DRIVER_LOCKED WS notification sent to driver 81")
	}
}

func TestMatcher_PrioritizesHighestAverageRatingDriverOverCloserLowerRatedDriver(t *testing.T) {
	ctx := context.Background()
	store := newTestStore(t)

	// Driver 92 is VERY close (0.4 km away) with lower rating 4.2
	// Driver 91 is farther (2.3 km away) with higher rating 5.0
	// Driver 93 is 1.5 km away with 5.0 -> tie-break 5.0 by closer distance -> 93 first, then 91, then 92!
	_ = store.UpdateDriverLocation(ctx, 92, 21.0315, 105.8542)
	_ = store.UpdateDriverLocation(ctx, 91, 21.0490, 105.8542)
	_ = store.UpdateDriverLocation(ctx, 93, 21.0420, 105.8542)

	backend := &mockBackendClient{
		eligMap: map[int64]bool{91: true, 92: true, 93: true},
		ratingsMap: map[int64]client.DriverRatingStats{
			91: {DriverID: 91, AverageRating: 5.0, RatingCount: 8},
			92: {DriverID: 92, AverageRating: 4.2, RatingCount: 5},
			93: {DriverID: 93, AverageRating: 5.0, RatingCount: 3},
		},
	}

	var offeredOrder []int64
	var mu sync.Mutex
	var mPtr atomic.Pointer[Matcher]
	hub := &mockHub{
		connected: map[int64]bool{91: true, 92: true, 93: true},
		onOffer: func(driverID int64, offer ws.OrderOfferMessage) {
			mu.Lock()
			offeredOrder = append(offeredOrder, driverID)
			mu.Unlock()
			if m := mPtr.Load(); m != nil {
				// Reject 93, accept on 91 so we confirm priority 93 -> 91 (92 never reached ahead of 5.0 drivers!)
				m.HandleOfferResponse(driverID, offer.OrderID, driverID == 91)
			}
		},
	}

	matcher := NewMatcher(store, backend, hub, 200*time.Millisecond)
	matcher.SetRetryConfig(0, 5*time.Millisecond)
	mPtr.Store(matcher)

	order := sampleOrder()
	order.OrderID = 940
	res := matcher.DispatchOrder(ctx, order)
	if !res.Assigned || res.DriverID != 91 {
		t.Fatalf("expected driver 91 (5.0★) assigned after 93 (5.0★, closer) rejected, got %+v", res)
	}
	if len(offeredOrder) != 2 || offeredOrder[0] != 93 || offeredOrder[1] != 91 {
		t.Fatalf("expected offer sequence [93, 91] sorted by rating DESC then distance ASC, got %v", offeredOrder)
	}

	// Cancel with explicit reason must forward custom reason to driver WS
	matcher.CancelOrderWithReason(940, &res.DriverID, "CSKH hủy đơn theo yêu cầu khách hàng")
	hub.mu.Lock()
	defer hub.mu.Unlock()
	var sawCustomReason bool
	for _, m := range hub.sent {
		if st, ok := m.payload.(ws.OfferStatusMessage); ok && st.Type == "ORDER_CANCELLED" && st.Reason == "CSKH hủy đơn theo yêu cầu khách hàng" {
			sawCustomReason = true
		}
	}
	if !sawCustomReason {
		t.Fatalf("expected ORDER_CANCELLED WS message carrying custom reason")
	}
}

func TestMatcher_ExposesSearchingOrderInWaitingGeoImmediatelyDuringOfferCascade(t *testing.T) {
	ctx := context.Background()
	store := newTestStore(t)

	_ = store.UpdateDriverLocation(ctx, 1, 21.0315, 105.8542)

	var seenInWaitingDuringOffer atomic.Bool
	var mPtr atomic.Pointer[Matcher]
	hub := &mockHub{
		connected: map[int64]bool{1: true},
		onOffer: func(driverID int64, offer ws.OrderOfferMessage) {
			// While Round 1 offer is in-flight (not yet fallen back to WAITING_DRIVER),
			// the order MUST already be indexed in waiting GEO so Radar renders a small red dot!
			near, err := store.FindWaitingOrdersNear(ctx, 21.0285, 105.8542, 10.0, 20)
			if err == nil && len(near) == 1 && near[0].OrderID == offer.OrderID {
				seenInWaitingDuringOffer.Store(true)
			}
			if m := mPtr.Load(); m != nil {
				m.HandleOfferResponse(driverID, offer.OrderID, true)
			}
		},
	}

	backend := &mockBackendClient{eligMap: map[int64]bool{1: true}}
	matcher := NewMatcher(store, backend, hub, 200*time.Millisecond)
	matcher.SetRetryConfig(0, 5*time.Millisecond)
	mPtr.Store(matcher)

	order := sampleOrder()
	order.OrderID = 950
	order.TrackingCode = "RKPREDDOT950"
	res := matcher.DispatchOrder(ctx, order)

	if !seenInWaitingDuringOffer.Load() {
		t.Fatalf("expected SEARCHING order 950 to be exposed immediately in Redis waiting GEO for Radar red-dot rendering during Round 1")
	}
	if !res.Assigned || res.DriverID != 1 {
		t.Fatalf("expected order assigned to driver 1, got %+v", res)
	}
	afterAssign, err := store.FindWaitingOrdersNear(ctx, 21.0285, 105.8542, 10.0, 20)
	if err != nil || len(afterAssign) != 0 {
		t.Fatalf("expected order 950 removed from waiting GEO after assignment, got %+v (err=%v)", afterAssign, err)
	}
}
