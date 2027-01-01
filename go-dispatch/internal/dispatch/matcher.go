package dispatch

import (
	"context"
	"errors"
	"fmt"
	"math"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"rkp-go-dispatch/internal/client"
	"rkp-go-dispatch/internal/geo"
	"rkp-go-dispatch/internal/ws"
)

var DefaultSearchRadiiKm = []float64{3.0, 5.0, 10.0}

const (
	DefaultMaxRetryRounds   = 2
	DefaultRetryBackoff     = 5 * time.Second
	DefaultLocationThrottle = 2 * time.Second
	WaitingSearchRadiusKm   = 10.0
	WaitingSearchLimit      = 10
	BackendSyncCooldown     = 8 * time.Second
	DefaultDriverCooldown   = 90 * time.Second
	cancelledOrderTTL       = 1 * time.Hour
)

type WaitingOrderSummary struct {
	OrderID                int64   `json:"orderId"`
	TrackingCode           string  `json:"trackingCode"`
	SenderName             string  `json:"senderName"`
	SenderPhone            string  `json:"senderPhone"`
	PickupAddress          string  `json:"pickupAddress"`
	PickupLat              float64 `json:"pickupLat"`
	PickupLng              float64 `json:"pickupLng"`
	ReceiverName           string  `json:"receiverName"`
	ReceiverPhone          string  `json:"receiverPhone"`
	DropoffAddress         string  `json:"dropoffAddress"`
	DropoffLat             float64 `json:"dropoffLat"`
	DropoffLng             float64 `json:"dropoffLng"`
	ItemName               string  `json:"itemName,omitempty"`
	ActualWeightGram       int     `json:"actualWeightGram,omitempty"`
	DistanceKm             float64 `json:"distanceKm"`
	PickupDistanceKm       float64 `json:"pickupDistanceKm"`
	ShippingFee            float64 `json:"shippingFee"`
	CodAmount              float64 `json:"codAmount"`
	PaymentParty           string  `json:"paymentParty"`
	DriverCommissionAmount float64 `json:"driverCommissionAmount"`
	DriverNetAmount        float64 `json:"driverNetAmount"`
	PaymentMethod          string  `json:"paymentMethod"`
	InstantDispatchStatus  string  `json:"instantDispatchStatus"`
}

type DispatchResult struct {
	OrderID         int64   `json:"orderId"`
	Assigned        bool    `json:"assigned"`
	DriverID        int64   `json:"driverId,omitempty"`
	Conflict        bool    `json:"conflict,omitempty"`
	Cancelled       bool    `json:"cancelled,omitempty"`
	WaitingQueued   bool    `json:"waitingQueued,omitempty"`
	TriedDriverIDs  []int64 `json:"triedDriverIds"`
	MatchedRadiusKm float64 `json:"matchedRadiusKm,omitempty"`
}

type Matcher struct {
	geo              geo.Store
	backend          client.BackendClient
	hub              ws.DriverHub
	offerTimeout     time.Duration
	radiiKm          []float64
	maxRetryRounds   int
	retryBackoff     time.Duration
	locationThrottle time.Duration
	driverCooldown   time.Duration

	mu                       sync.Mutex
	pendingOffers            map[string]chan bool
	driverPendingCounts      map[int64]int
	activeOrders             map[int64]bool
	orderCancels             map[int64]context.CancelFunc
	cancelledOrders          map[int64]time.Time
	claimedOrders            map[int64]int64
	lastLocationCheck        map[int64]time.Time
	activeDriverMatching     map[int64]bool
	driverOrderCooldowns     map[string]time.Time
	driverCancelledCooldowns map[string]time.Time
	lastBackendSync          time.Time
}

func NewMatcher(geoStore geo.Store, backend client.BackendClient, hub ws.DriverHub, offerTimeout time.Duration) *Matcher {
	if offerTimeout <= 0 {
		offerTimeout = 20 * time.Second
	}
	return &Matcher{
		geo:                      geoStore,
		backend:                  backend,
		hub:                      hub,
		offerTimeout:             offerTimeout,
		radiiKm:                  DefaultSearchRadiiKm,
		maxRetryRounds:           DefaultMaxRetryRounds,
		retryBackoff:             DefaultRetryBackoff,
		locationThrottle:         DefaultLocationThrottle,
		driverCooldown:           DefaultDriverCooldown,
		pendingOffers:            make(map[string]chan bool),
		driverPendingCounts:      make(map[int64]int),
		activeOrders:             make(map[int64]bool),
		orderCancels:             make(map[int64]context.CancelFunc),
		cancelledOrders:          make(map[int64]time.Time),
		claimedOrders:            make(map[int64]int64),
		lastLocationCheck:        make(map[int64]time.Time),
		activeDriverMatching:     make(map[int64]bool),
		driverOrderCooldowns:     make(map[string]time.Time),
		driverCancelledCooldowns: make(map[string]time.Time),
	}
}

func (m *Matcher) SetRetryConfig(maxRetryRounds int, retryBackoff time.Duration) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if maxRetryRounds >= 0 {
		m.maxRetryRounds = maxRetryRounds
	}
	if retryBackoff >= 0 {
		m.retryBackoff = retryBackoff
	}
}

func (m *Matcher) SetLocationThrottle(throttle time.Duration) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if throttle >= 0 {
		m.locationThrottle = throttle
	}
}

func offerKey(orderID, driverID int64) string {
	return fmt.Sprintf("%d:%d", orderID, driverID)
}

func (m *Matcher) HandleOfferResponse(driverID, orderID int64, accepted bool) {
	key := offerKey(orderID, driverID)
	m.mu.Lock()
	ch, ok := m.pendingOffers[key]
	m.mu.Unlock()
	if ok {
		select {
		case ch <- accepted:
		default:
		}
	}
}

func (m *Matcher) isOrderCancelledLocked(orderID int64) bool {
	ts, ok := m.cancelledOrders[orderID]
	if !ok {
		return false
	}
	if time.Since(ts) > cancelledOrderTTL {
		delete(m.cancelledOrders, orderID)
		return false
	}
	return true
}

func (m *Matcher) isOrderCancelled(orderID int64) bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.isOrderCancelledLocked(orderID)
}

func (m *Matcher) markOrderCancelledLocked(orderID int64) {
	now := time.Now()
	m.cancelledOrders[orderID] = now
	if len(m.cancelledOrders) > 500 {
		for id, ts := range m.cancelledOrders {
			if now.Sub(ts) > cancelledOrderTTL {
				delete(m.cancelledOrders, id)
			}
		}
	}
}

func (m *Matcher) addPendingOffer(orderID, driverID int64, ch chan bool) string {
	key := offerKey(orderID, driverID)
	m.mu.Lock()
	m.pendingOffers[key] = ch
	m.driverPendingCounts[driverID]++
	m.mu.Unlock()
	return key
}

func (m *Matcher) removePendingOffer(key string, driverID int64) {
	m.mu.Lock()
	if _, ok := m.pendingOffers[key]; ok {
		delete(m.pendingOffers, key)
		if m.driverPendingCounts[driverID] > 1 {
			m.driverPendingCounts[driverID]--
		} else {
			delete(m.driverPendingCounts, driverID)
		}
	}
	m.mu.Unlock()
}

func (m *Matcher) DispatchOrder(ctx context.Context, order client.InternalOrderDto) DispatchResult {
	result := DispatchResult{
		OrderID: order.OrderID,
	}

	m.mu.Lock()
	if m.activeOrders[order.OrderID] {
		m.mu.Unlock()
		return result
	}
	if m.isOrderCancelledLocked(order.OrderID) {
		m.mu.Unlock()
		result.Cancelled = true
		return result
	}
	dispatchCtx, cancel := context.WithCancel(ctx)
	m.activeOrders[order.OrderID] = true
	m.orderCancels[order.OrderID] = cancel
	maxRetries := m.maxRetryRounds
	retryBackoff := m.retryBackoff
	m.mu.Unlock()

	defer func() {
		cancel()
		m.mu.Lock()
		delete(m.activeOrders, order.OrderID)
		delete(m.orderCancels, order.OrderID)
		delete(m.claimedOrders, order.OrderID)
		m.mu.Unlock()
	}()

	triedSet := make(map[int64]bool)
	var triedList []int64
	offeredSet := make(map[int64]bool)
	var offeredDrivers []int64

	// Surface unassigned SEARCHING orders in Redis GEO right away so Radar map renders small red dots immediately.
	if m.geo != nil && !m.isOrderCancelled(order.OrderID) && !isOrderNoLongerDispatchable(&order) && (order.SenderLat != 0 || order.SenderLng != 0) {
		_ = m.geo.AddWaitingOrder(dispatchCtx, order)
		m.broadcastWaitingOrdersUpdated()
	}

	recordTried := func(driverID int64) {
		if !triedSet[driverID] {
			triedSet[driverID] = true
			triedList = append(triedList, driverID)
		}
	}
	recordOffered := func(driverID int64) {
		if !offeredSet[driverID] {
			offeredSet[driverID] = true
			offeredDrivers = append(offeredDrivers, driverID)
		}
	}

	tryDriver := func(driverID int64, radiusKm float64) (assigned bool, conflict bool, cancelled bool) {
		if dispatchCtx.Err() != nil || m.isOrderCancelled(order.OrderID) {
			return false, false, true
		}
		if m.isDriverCancelledCooldown(order.OrderID, driverID) {
			return false, false, false
		}
		if !m.hub.IsDriverConnected(driverID) {
			return false, false, false
		}

		elig, eligErr := m.backend.CheckDriverEligibility(dispatchCtx, driverID, order.ShippingFee)
		if eligErr != nil || elig == nil || !elig.Eligible {
			return false, false, false
		}

		expiresAt := time.Now().Add(m.offerTimeout)
		_ = m.geo.SaveOfferState(dispatchCtx, order.OrderID, "OFFERED", driverID, triedList, expiresAt.UnixMilli())

		respCh := make(chan bool, 1)
		key := m.addPendingOffer(order.OrderID, driverID, respCh)

		offerMsg := buildOrderOfferMessage(
			order,
			int(math.Ceil(m.offerTimeout.Seconds())),
			expiresAt.UTC().Format(time.RFC3339),
		)

		if sendErr := m.hub.SendToDriver(driverID, offerMsg); sendErr != nil {
			m.removePendingOffer(key, driverID)
			return false, false, false
		}
		recordOffered(driverID)

		accepted, timedOut, wasCancelled := m.waitForOfferResponse(dispatchCtx, respCh, m.offerTimeout)
		m.removePendingOffer(key, driverID)

		if wasCancelled || m.isOrderCancelled(order.OrderID) {
			return false, false, true
		}

		if timedOut {
			_ = m.hub.SendToDriver(driverID, ws.OfferStatusMessage{
				Type:    "OFFER_EXPIRED",
				OrderID: order.OrderID,
			})
			return false, false, false
		}

		if !accepted {
			return false, false, false
		}

		assignedOrder, assignErr := m.backend.AssignOrder(dispatchCtx, order.OrderID, driverID)
		if assignErr == nil {
			mergedOrder := mergeOrderDetails(order, assignedOrder)
			confirmedOffer := buildOrderOfferMessage(
				mergedOrder,
				int(math.Ceil(m.offerTimeout.Seconds())),
				time.Now().UTC().Format(time.RFC3339),
			)
			_ = m.geo.RemoveWaitingOrder(dispatchCtx, order.OrderID)
			_ = m.geo.SaveOfferState(dispatchCtx, order.OrderID, "ASSIGNED", driverID, triedList, time.Now().UnixMilli())
			_ = m.hub.SendToDriver(driverID, ws.OfferStatusMessage{
				Type:         "OFFER_CONFIRMED",
				OrderID:      order.OrderID,
				TrackingCode: mergedOrder.TrackingCode,
				Order:        &confirmedOffer,
			})
			m.broadcastWaitingOrdersUpdated()
			result.Assigned = true
			result.DriverID = driverID
			result.TriedDriverIDs = triedList
			result.MatchedRadiusKm = radiusKm
			return true, false, false
		}

		var be *client.BackendError
		if errors.As(assignErr, &be) && be.StatusCode == http.StatusConflict {
			_ = m.geo.RemoveWaitingOrder(context.Background(), order.OrderID)
			_ = m.geo.SaveOfferState(dispatchCtx, order.OrderID, "CONFLICT", driverID, triedList, time.Now().UnixMilli())
			m.broadcastWaitingOrdersUpdated()
			_ = m.hub.SendToDriver(driverID, ws.OfferStatusMessage{
				Type:    "OFFER_FAILED",
				OrderID: order.OrderID,
				Reason:  be.Message,
			})
			result.Conflict = true
			result.TriedDriverIDs = triedList
			return false, true, false
		}

		_ = m.hub.SendToDriver(driverID, ws.OfferStatusMessage{
			Type:    "OFFER_FAILED",
			OrderID: order.OrderID,
			Reason:  assignErr.Error(),
		})
		return false, false, false
	}

	// Round 1: Cascading search (3km -> 5km -> 10km)
	// As soon as 3km fails to assign, also surface the order in the public Radar waiting queue
	// so drivers slightly further away (> 3km) can see it on their Radar map and claim manually.
	exposedAfter3Km := false
	for rIdx, radiusKm := range m.radiiKm {
		if dispatchCtx.Err() != nil || m.isOrderCancelled(order.OrderID) {
			if claimedBy, ok := m.getClaimedDriver(order.OrderID); ok {
				result.Assigned = true
				result.DriverID = claimedBy
			} else {
				result.Cancelled = m.isOrderCancelled(order.OrderID)
				if result.Cancelled && m.geo != nil {
					_ = m.geo.RemoveWaitingOrder(context.Background(), order.OrderID)
					m.broadcastWaitingOrdersUpdated()
				}
			}
			result.TriedDriverIDs = triedList
			return result
		}

		candidates, err := m.geo.FindNearestDrivers(dispatchCtx, order.SenderLat, order.SenderLng, radiusKm, 25)
		if err == nil {
			candidates = m.sortCandidatesByRatingAndDistance(dispatchCtx, candidates)
			for _, cand := range candidates {
				if dispatchCtx.Err() != nil || m.isOrderCancelled(order.OrderID) {
					if claimedBy, ok := m.getClaimedDriver(order.OrderID); ok {
						result.Assigned = true
						result.DriverID = claimedBy
					} else {
						result.Cancelled = m.isOrderCancelled(order.OrderID)
					}
					result.TriedDriverIDs = triedList
					return result
				}

				if triedSet[cand.DriverID] {
					continue
				}
				recordTried(cand.DriverID)

				assigned, conflict, cancelled := tryDriver(cand.DriverID, radiusKm)
				if assigned || conflict {
					return result
				}
				if cancelled {
					if claimedBy, ok := m.getClaimedDriver(order.OrderID); ok {
						result.Assigned = true
						result.DriverID = claimedBy
					} else {
						result.Cancelled = true
					}
					result.TriedDriverIDs = triedList
					return result
				}
			}
		}

		if rIdx == 0 && !exposedAfter3Km && !m.isOrderCancelled(order.OrderID) {
			exposedAfter3Km = true
			_ = m.geo.AddWaitingOrder(dispatchCtx, order)
			_ = m.geo.SaveOfferState(dispatchCtx, order.OrderID, "WAITING_DRIVER", 0, triedList, time.Now().UnixMilli())
			_, _ = m.backend.UpdateOrderStatus(dispatchCtx, order.OrderID, client.UpdateOrderStatusRequest{
				Status: "WAITING_DRIVER",
			})
			m.broadcastWaitingOrdersUpdated()
		}
	}

	// Round-Robin Retry Rounds across previously offered drivers (+ newly online drivers within 10km)
	if len(offeredDrivers) > 0 && maxRetries > 0 {
		maxRadius := 10.0
		if len(m.radiiKm) > 0 {
			maxRadius = m.radiiKm[len(m.radiiKm)-1]
		}

		for round := 1; round <= maxRetries; round++ {
			if retryBackoff > 0 {
				timer := time.NewTimer(retryBackoff)
				select {
				case <-timer.C:
				case <-dispatchCtx.Done():
					timer.Stop()
					result.Cancelled = m.isOrderCancelled(order.OrderID)
					result.TriedDriverIDs = triedList
					return result
				}
			}

			if dispatchCtx.Err() != nil || m.isOrderCancelled(order.OrderID) {
				result.Cancelled = true
				result.TriedDriverIDs = triedList
				return result
			}

			if fetched, err := m.backend.GetOrder(dispatchCtx, order.OrderID); err == nil && fetched != nil {
				if isOrderNoLongerDispatchable(fetched) {
					result.Cancelled = fetched.CurrentStatus == "CANCELLED"
					result.TriedDriverIDs = triedList
					return result
				}
			}

			roundCandidates := make([]int64, 0, len(offeredDrivers))
			roundSeen := make(map[int64]bool)
			for _, id := range offeredDrivers {
				if !roundSeen[id] {
					roundSeen[id] = true
					roundCandidates = append(roundCandidates, id)
				}
			}

			if nearby, err := m.geo.FindNearestDrivers(dispatchCtx, order.SenderLat, order.SenderLng, maxRadius, 25); err == nil {
				nearby = m.sortCandidatesByRatingAndDistance(dispatchCtx, nearby)
				for _, cand := range nearby {
					if !roundSeen[cand.DriverID] {
						roundSeen[cand.DriverID] = true
						roundCandidates = append(roundCandidates, cand.DriverID)
						recordTried(cand.DriverID)
					}
				}
			}

			for _, driverID := range roundCandidates {
				if dispatchCtx.Err() != nil || m.isOrderCancelled(order.OrderID) {
					result.Cancelled = true
					result.TriedDriverIDs = triedList
					return result
				}

				assigned, conflict, cancelled := tryDriver(driverID, maxRadius)
				if assigned || conflict {
					return result
				}
				if cancelled {
					result.Cancelled = true
					result.TriedDriverIDs = triedList
					return result
				}
			}
		}
	}

	if dispatchCtx.Err() != nil || m.isOrderCancelled(order.OrderID) {
		result.Cancelled = m.isOrderCancelled(order.OrderID)
		result.TriedDriverIDs = triedList
		return result
	}

	// Still unassigned (or no drivers in area): queue in Redis GEO area waiting list
	_ = m.geo.SaveOfferState(dispatchCtx, order.OrderID, "WAITING_DRIVER", 0, triedList, time.Now().UnixMilli())
	if !exposedAfter3Km {
		_ = m.geo.AddWaitingOrder(dispatchCtx, order)
		_, _ = m.backend.UpdateOrderStatus(dispatchCtx, order.OrderID, client.UpdateOrderStatusRequest{
			Status: "WAITING_DRIVER",
		})
		m.broadcastWaitingOrdersUpdated()
	}

	result.WaitingQueued = true
	result.TriedDriverIDs = triedList
	return result
}

func (m *Matcher) getClaimedDriver(orderID int64) (int64, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	id, ok := m.claimedOrders[orderID]
	return id, ok && id > 0
}

func (m *Matcher) broadcastWaitingOrdersUpdated() {
	if m.hub == nil {
		return
	}
	m.hub.Broadcast(ws.OfferStatusMessage{
		Type: "WAITING_ORDERS_UPDATED",
	})
}

func (m *Matcher) SyncWaitingOrdersFromBackend(ctx context.Context, force bool) {
	if m.backend == nil || m.geo == nil {
		return
	}

	m.mu.Lock()
	if !force && !m.lastBackendSync.IsZero() && time.Since(m.lastBackendSync) < BackendSyncCooldown {
		m.mu.Unlock()
		return
	}
	m.lastBackendSync = time.Now()
	m.mu.Unlock()

	searching, err := m.backend.GetSearchingOrders(ctx)
	if err != nil {
		return
	}

	for _, o := range searching {
		if o.OrderID <= 0 || m.isOrderCancelled(o.OrderID) || !isWaitingOrderStillEligible(&o) {
			continue
		}
		if o.SenderLat == 0 && o.SenderLng == 0 {
			continue
		}
		_ = m.geo.AddWaitingOrder(ctx, o)
	}
}

func (m *Matcher) GetWaitingOrdersNearDriver(ctx context.Context, driverLat, driverLng, radiusKm float64) ([]WaitingOrderSummary, error) {
	if radiusKm <= 0 {
		radiusKm = 50.0
	}
	m.SyncWaitingOrdersFromBackend(ctx, false)

	matches, err := m.geo.FindWaitingOrdersNearWithDistance(ctx, driverLat, driverLng, radiusKm, 50)
	if err != nil {
		return nil, err
	}

	out := make([]WaitingOrderSummary, 0, len(matches))
	for _, match := range matches {
		o := match.Order
		if m.isOrderCancelled(o.OrderID) {
			_ = m.geo.RemoveWaitingOrder(ctx, o.OrderID)
			continue
		}
		commission := o.DriverCommissionAmount
		if commission <= 0 && o.ShippingFee > 0 {
			commission = math.Round(o.ShippingFee * 0.20)
		}
		netAmount := o.ShippingFee - commission
		if netAmount < 0 {
			netAmount = 0
		}
		dist := match.DistanceKm
		if dist == 0 && (driverLat != 0 || driverLng != 0) && (o.SenderLat != 0 || o.SenderLng != 0) {
			dist = haversineKm(driverLat, driverLng, o.SenderLat, o.SenderLng)
		}
		out = append(out, WaitingOrderSummary{
			OrderID:                o.OrderID,
			TrackingCode:           o.TrackingCode,
			SenderName:             o.SenderName,
			SenderPhone:            o.SenderPhone,
			PickupAddress:          o.SenderAddress,
			PickupLat:              o.SenderLat,
			PickupLng:              o.SenderLng,
			ReceiverName:           o.ReceiverName,
			ReceiverPhone:          o.ReceiverPhone,
			DropoffAddress:         o.ReceiverAddress,
			DropoffLat:             o.ReceiverLat,
			DropoffLng:             o.ReceiverLng,
			ItemName:               o.ItemName,
			ActualWeightGram:       o.ActualWeightGram,
			DistanceKm:             o.DistanceKm,
			PickupDistanceKm:       math.Round(dist*100) / 100,
			ShippingFee:            o.ShippingFee,
			CodAmount:              o.CodAmount,
			PaymentParty:           o.PaymentParty,
			DriverCommissionAmount: commission,
			DriverNetAmount:        netAmount,
			PaymentMethod:          o.PaymentMethod,
			InstantDispatchStatus:  o.InstantDispatchStatus,
		})
	}
	return out, nil
}

func (m *Matcher) ClaimWaitingOrder(ctx context.Context, driverID, orderID int64) (*client.InternalOrderDto, *ws.OrderOfferMessage, error) {
	if driverID <= 0 || orderID <= 0 {
		return nil, nil, &client.BackendError{StatusCode: http.StatusBadRequest, Message: "driverId và orderId phải hợp lệ"}
	}
	if m.isOrderCancelled(orderID) {
		return nil, nil, &client.BackendError{StatusCode: http.StatusConflict, Message: "Đơn hàng đã bị hủy"}
	}

	lockOwner := fmt.Sprintf("claim-%d-%d", driverID, time.Now().UnixNano())
	acquired, lockErr := m.geo.AcquireOrderLock(ctx, orderID, lockOwner, 5*time.Second)
	if lockErr != nil {
		return nil, nil, &client.BackendError{StatusCode: http.StatusConflict, Message: "Không thể khóa xử lý đơn hàng, vui lòng thử lại"}
	}
	if !acquired {
		return nil, nil, &client.BackendError{StatusCode: http.StatusConflict, Message: "Đơn hàng đang được tài xế khác xác nhận nhận, vui lòng chọn đơn khác"}
	}
	defer func() {
		_ = m.geo.ReleaseOrderLock(context.Background(), orderID, lockOwner)
	}()

	fetched, getErr := m.backend.GetOrder(ctx, orderID)
	if getErr != nil {
		return nil, nil, getErr
	}
	if !isWaitingOrderStillEligible(fetched) {
		_ = m.geo.RemoveWaitingOrder(ctx, orderID)
		m.broadcastWaitingOrdersUpdated()
		return nil, nil, &client.BackendError{StatusCode: http.StatusConflict, Message: "Đơn hàng đã có tài xế khác nhận hoặc không còn ở trạng thái chờ"}
	}

	elig, eligErr := m.backend.CheckDriverEligibility(ctx, driverID, fetched.ShippingFee)
	if eligErr != nil {
		return nil, nil, eligErr
	}
	if elig == nil || !elig.Eligible {
		reason := "Bạn chưa đủ điều kiện nhận đơn Hỏa tốc"
		if elig != nil && elig.Reason != "" {
			reason = elig.Reason
		}
		return nil, nil, &client.BackendError{StatusCode: http.StatusPaymentRequired, Message: reason}
	}

	assigned, assignErr := m.backend.AssignOrder(ctx, orderID, driverID)
	if assignErr != nil {
		var be *client.BackendError
		if errors.As(assignErr, &be) && be.StatusCode == http.StatusConflict {
			_ = m.geo.RemoveWaitingOrder(ctx, orderID)
			m.broadcastWaitingOrdersUpdated()
		}
		return nil, nil, assignErr
	}

	merged := mergeOrderDetails(*fetched, assigned)
	m.mu.Lock()
	m.claimedOrders[orderID] = driverID
	if cancelFn, ok := m.orderCancels[orderID]; ok && cancelFn != nil {
		cancelFn()
	}
	m.mu.Unlock()

	_ = m.geo.RemoveWaitingOrder(ctx, orderID)
	_ = m.geo.SaveOfferState(ctx, orderID, "ASSIGNED", driverID, []int64{driverID}, time.Now().UnixMilli())

	confirmedOffer := buildOrderOfferMessage(
		merged,
		int(math.Ceil(m.offerTimeout.Seconds())),
		time.Now().UTC().Format(time.RFC3339),
	)
	if m.hub != nil {
		_ = m.hub.SendToDriver(driverID, ws.OfferStatusMessage{
			Type:         "OFFER_CONFIRMED",
			OrderID:      orderID,
			TrackingCode: merged.TrackingCode,
			Order:        &confirmedOffer,
		})
	}
	m.broadcastWaitingOrdersUpdated()
	return &merged, &confirmedOffer, nil
}

func haversineKm(lat1, lng1, lat2, lng2 float64) float64 {
	const r = 6371.0
	dLat := (lat2 - lat1) * math.Pi / 180.0
	dLng := (lng2 - lng1) * math.Pi / 180.0
	a := math.Sin(dLat/2)*math.Sin(dLat/2) +
		math.Cos(lat1*math.Pi/180.0)*math.Cos(lat2*math.Pi/180.0)*math.Sin(dLng/2)*math.Sin(dLng/2)
	return 2 * r * math.Atan2(math.Sqrt(a), math.Sqrt(1-a))
}

func (m *Matcher) OnDriverLocationUpdate(driverID int64, lat, lng float64) {
	if driverID <= 0 || math.IsNaN(lat) || math.IsNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180 {
		return
	}

	m.mu.Lock()
	if m.driverPendingCounts[driverID] > 0 || m.activeDriverMatching[driverID] {
		m.mu.Unlock()
		return
	}
	if m.locationThrottle > 0 {
		if last, ok := m.lastLocationCheck[driverID]; ok && time.Since(last) < m.locationThrottle {
			m.mu.Unlock()
			return
		}
	}
	m.lastLocationCheck[driverID] = time.Now()
	m.activeDriverMatching[driverID] = true
	m.mu.Unlock()

	defer func() {
		m.mu.Lock()
		delete(m.activeDriverMatching, driverID)
		m.mu.Unlock()
	}()

	if !m.hub.IsDriverConnected(driverID) {
		return
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	m.SyncWaitingOrdersFromBackend(ctx, false)

	waitingOrders, err := m.geo.FindWaitingOrdersNear(ctx, lat, lng, WaitingSearchRadiusKm, WaitingSearchLimit)
	if err != nil || len(waitingOrders) == 0 {
		return
	}

	for _, waitingOrder := range waitingOrders {
		if !m.hub.IsDriverConnected(driverID) {
			return
		}
		if m.isDriverOrderInCooldown(waitingOrder.OrderID, driverID) {
			continue
		}

		m.mu.Lock()
		if m.driverPendingCounts[driverID] > 0 {
			m.mu.Unlock()
			return
		}
		if m.activeOrders[waitingOrder.OrderID] || m.isOrderCancelledLocked(waitingOrder.OrderID) {
			m.mu.Unlock()
			continue
		}
		m.activeOrders[waitingOrder.OrderID] = true
		m.mu.Unlock()

		stopDriver := m.offerWaitingOrder(driverID, waitingOrder)

		m.mu.Lock()
		delete(m.activeOrders, waitingOrder.OrderID)
		m.mu.Unlock()

		if stopDriver {
			return
		}
	}
}

func (m *Matcher) setDriverOrderCooldown(orderID, driverID int64) {
	if m.driverCooldown <= 0 {
		return
	}
	m.mu.Lock()
	m.driverOrderCooldowns[offerKey(orderID, driverID)] = time.Now().Add(m.driverCooldown)
	m.mu.Unlock()
}

func (m *Matcher) isDriverOrderInCooldown(orderID, driverID int64) bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	exp, ok := m.driverOrderCooldowns[offerKey(orderID, driverID)]
	if !ok {
		return false
	}
	if time.Now().After(exp) {
		delete(m.driverOrderCooldowns, offerKey(orderID, driverID))
		return false
	}
	return true
}

func (m *Matcher) setDriverCancelledCooldown(orderID, driverID int64) {
	ttl := m.driverCooldown
	if ttl <= 0 {
		ttl = DefaultDriverCooldown
	}
	m.mu.Lock()
	m.driverCancelledCooldowns[offerKey(orderID, driverID)] = time.Now().Add(ttl)
	m.mu.Unlock()
}

func (m *Matcher) isDriverCancelledCooldown(orderID, driverID int64) bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	exp, ok := m.driverCancelledCooldowns[offerKey(orderID, driverID)]
	if !ok {
		return false
	}
	if time.Now().After(exp) {
		delete(m.driverCancelledCooldowns, offerKey(orderID, driverID))
		return false
	}
	return true
}

func (m *Matcher) SetDriverCooldown(d time.Duration) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.driverCooldown = d
}

// offerWaitingOrder sends a 20s confirmation ORDER_OFFER instead of auto-assigning without consent.
func (m *Matcher) offerWaitingOrder(driverID int64, order client.InternalOrderDto) (stopDriver bool) {
	offerCtx, cancel := context.WithTimeout(context.Background(), m.offerTimeout+8*time.Second)
	defer cancel()

	fetched, getErr := m.backend.GetOrder(offerCtx, order.OrderID)
	if getErr != nil {
		var be *client.BackendError
		if errors.As(getErr, &be) && be.StatusCode == http.StatusNotFound {
			_ = m.geo.RemoveWaitingOrder(offerCtx, order.OrderID)
			m.broadcastWaitingOrdersUpdated()
		}
		return false
	}
	if fetched != nil {
		if !isWaitingOrderStillEligible(fetched) {
			_ = m.geo.RemoveWaitingOrder(offerCtx, order.OrderID)
			m.broadcastWaitingOrdersUpdated()
			return false
		}
		order = mergeOrderDetails(order, fetched)
	}

	if m.isOrderCancelled(order.OrderID) {
		_ = m.geo.RemoveWaitingOrder(offerCtx, order.OrderID)
		m.broadcastWaitingOrdersUpdated()
		return false
	}

	elig, eligErr := m.backend.CheckDriverEligibility(offerCtx, driverID, order.ShippingFee)
	if eligErr != nil || elig == nil || !elig.Eligible {
		return false
	}

	expiresAt := time.Now().Add(m.offerTimeout)
	_ = m.geo.SaveOfferState(offerCtx, order.OrderID, "OFFERED", driverID, []int64{driverID}, expiresAt.UnixMilli())

	respCh := make(chan bool, 1)
	key := m.addPendingOffer(order.OrderID, driverID, respCh)

	offerMsg := buildOrderOfferMessage(
		order,
		int(math.Ceil(m.offerTimeout.Seconds())),
		expiresAt.UTC().Format(time.RFC3339),
	)
	if sendErr := m.hub.SendToDriver(driverID, offerMsg); sendErr != nil {
		m.removePendingOffer(key, driverID)
		return true
	}

	accepted, timedOut, wasCancelled := m.waitForOfferResponse(offerCtx, respCh, m.offerTimeout)
	m.removePendingOffer(key, driverID)

	if wasCancelled || m.isOrderCancelled(order.OrderID) {
		_ = m.hub.SendToDriver(driverID, ws.OfferStatusMessage{
			Type:    "OFFER_EXPIRED",
			OrderID: order.OrderID,
		})
		return false
	}

	if timedOut || !accepted {
		m.setDriverOrderCooldown(order.OrderID, driverID)
		if timedOut {
			_ = m.hub.SendToDriver(driverID, ws.OfferStatusMessage{
				Type:    "OFFER_EXPIRED",
				OrderID: order.OrderID,
			})
		}
		_ = m.geo.SaveOfferState(offerCtx, order.OrderID, "WAITING_DRIVER", 0, []int64{driverID}, time.Now().UnixMilli())
		return false
	}

	lockOwner := fmt.Sprintf("offer-%d-%d", driverID, time.Now().UnixNano())
	acquired, lockErr := m.geo.AcquireOrderLock(offerCtx, order.OrderID, lockOwner, 5*time.Second)
	if lockErr != nil || !acquired {
		_ = m.hub.SendToDriver(driverID, ws.OfferStatusMessage{
			Type:    "OFFER_FAILED",
			OrderID: order.OrderID,
			Reason:  "Đơn hàng vừa được tài xế khác nhận trước",
		})
		return false
	}
	defer func() {
		_ = m.geo.ReleaseOrderLock(context.Background(), order.OrderID, lockOwner)
	}()

	assignedOrder, assignErr := m.backend.AssignOrder(offerCtx, order.OrderID, driverID)
	if assignErr == nil {
		mergedOrder := mergeOrderDetails(order, assignedOrder)
		confirmedOffer := buildOrderOfferMessage(
			mergedOrder,
			int(math.Ceil(m.offerTimeout.Seconds())),
			time.Now().UTC().Format(time.RFC3339),
		)
		m.mu.Lock()
		m.claimedOrders[order.OrderID] = driverID
		m.mu.Unlock()
		_ = m.geo.RemoveWaitingOrder(offerCtx, order.OrderID)
		_ = m.geo.SaveOfferState(offerCtx, order.OrderID, "ASSIGNED", driverID, []int64{driverID}, time.Now().UnixMilli())
		_ = m.hub.SendToDriver(driverID, ws.OfferStatusMessage{
			Type:         "OFFER_CONFIRMED",
			OrderID:      order.OrderID,
			TrackingCode: mergedOrder.TrackingCode,
			Order:        &confirmedOffer,
		})
		m.broadcastWaitingOrdersUpdated()
		return true
	}

	var be *client.BackendError
	if errors.As(assignErr, &be) && be.StatusCode == http.StatusConflict {
		_ = m.geo.RemoveWaitingOrder(offerCtx, order.OrderID)
		m.broadcastWaitingOrdersUpdated()
	}
	_ = m.hub.SendToDriver(driverID, ws.OfferStatusMessage{
		Type:    "OFFER_FAILED",
		OrderID: order.OrderID,
		Reason:  assignErr.Error(),
	})
	return false
}

func (m *Matcher) HandleDriverCancelledOrder(orderID, driverID int64, resp *client.DriverCancelOrderResponse) {
	if orderID <= 0 || resp == nil {
		return
	}
	m.setDriverCancelledCooldown(orderID, driverID)
	m.setDriverOrderCooldown(orderID, driverID)

	m.mu.Lock()
	delete(m.claimedOrders, orderID)
	var leftoverCancel context.CancelFunc
	if !resp.OrderAutoCancelled {
		delete(m.cancelledOrders, orderID)
		if fn, ok := m.orderCancels[orderID]; ok && fn != nil {
			leftoverCancel = fn
		}
	}
	m.mu.Unlock()
	if leftoverCancel != nil {
		leftoverCancel()
	}

	if resp.DriverLocked {
		_ = m.geo.RemoveDriver(context.Background(), driverID)
		if m.hub != nil {
			_ = m.hub.SendToDriver(driverID, ws.OfferStatusMessage{
				Type:    "DRIVER_LOCKED",
				OrderID: orderID,
				Reason:  resp.Message,
			})
		}
	}

	if resp.OrderAutoCancelled {
		m.CancelOrder(orderID, nil)
		return
	}

	if resp.Order != nil {
		orderCopy := *resp.Order
		if orderCopy.SenderLat != 0 || orderCopy.SenderLng != 0 {
			_ = m.geo.AddWaitingOrder(context.Background(), orderCopy)
			m.broadcastWaitingOrdersUpdated()
		}
		go func() {
			for i := 0; i < 20; i++ {
				m.mu.Lock()
				busy := m.activeOrders[orderID]
				m.mu.Unlock()
				if !busy {
					break
				}
				time.Sleep(10 * time.Millisecond)
			}
			m.DispatchOrder(context.Background(), orderCopy)
		}()
	}
}

func (m *Matcher) sortCandidatesByRatingAndDistance(ctx context.Context, candidates []geo.DriverCandidate) []geo.DriverCandidate {
	if len(candidates) <= 1 {
		return candidates
	}
	ordered := append([]geo.DriverCandidate(nil), candidates...)
	var ratings map[int64]client.DriverRatingStats
	if m.backend != nil {
		ids := make([]int64, 0, len(ordered))
		for _, c := range ordered {
			if c.DriverID > 0 {
				ids = append(ids, c.DriverID)
			}
		}
		if fetched, err := m.backend.GetDriverRatings(ctx, ids); err == nil && fetched != nil {
			ratings = fetched
		}
	}

	avgFor := func(driverID int64) float64 {
		if ratings != nil {
			if st, ok := ratings[driverID]; ok && st.AverageRating > 0 {
				return st.AverageRating
			}
		}
		return 5.0
	}

	sort.SliceStable(ordered, func(i, j int) bool {
		avgI := avgFor(ordered[i].DriverID)
		avgJ := avgFor(ordered[j].DriverID)
		if math.Abs(avgI-avgJ) > 1e-4 {
			return avgI > avgJ
		}
		if math.Abs(ordered[i].DistanceKm-ordered[j].DistanceKm) > 1e-6 {
			return ordered[i].DistanceKm < ordered[j].DistanceKm
		}
		return ordered[i].DriverID < ordered[j].DriverID
	})
	return ordered
}

func (m *Matcher) CancelOrder(orderID int64, driverID *int64) {
	m.CancelOrderWithReason(orderID, driverID, "")
}

func (m *Matcher) CancelOrderWithReason(orderID int64, driverID *int64, reason string) {
	if orderID <= 0 {
		return
	}
	cancelReason := strings.TrimSpace(reason)
	if cancelReason == "" {
		cancelReason = "Shop đã hủy đơn hàng"
	}

	var pendingDriverIDs []int64
	prefix := strconv.FormatInt(orderID, 10) + ":"

	m.mu.Lock()
	m.markOrderCancelledLocked(orderID)
	if cancelFn, ok := m.orderCancels[orderID]; ok && cancelFn != nil {
		cancelFn()
	}
	for key := range m.pendingOffers {
		if strings.HasPrefix(key, prefix) {
			if idStr := strings.TrimPrefix(key, prefix); idStr != "" {
				if dID, err := strconv.ParseInt(idStr, 10, 64); err == nil && dID > 0 {
					pendingDriverIDs = append(pendingDriverIDs, dID)
				}
			}
		}
	}
	m.mu.Unlock()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_ = m.geo.RemoveWaitingOrder(ctx, orderID)

	var targetDriverID int64
	if driverID != nil && *driverID > 0 {
		targetDriverID = *driverID
	}

	state, stateErr := m.geo.GetOfferState(ctx, orderID)
	if targetDriverID == 0 && stateErr == nil && state != nil && state.Status == "ASSIGNED" && state.CurrentDriverID > 0 {
		targetDriverID = state.CurrentDriverID
	}
	if targetDriverID == 0 && m.backend != nil {
		if fetched, err := m.backend.GetOrder(ctx, orderID); err == nil && fetched != nil && fetched.InstantDriverID != nil && *fetched.InstantDriverID > 0 {
			targetDriverID = *fetched.InstantDriverID
		}
	}

	var tried []int64
	if state != nil {
		tried = state.TriedDriverIDs
	}
	_ = m.geo.SaveOfferState(ctx, orderID, "CANCELLED", targetDriverID, tried, time.Now().UnixMilli())

	if m.hub != nil {
		for _, pDriverID := range pendingDriverIDs {
			_ = m.hub.SendToDriver(pDriverID, ws.OfferStatusMessage{
				Type:    "OFFER_EXPIRED",
				OrderID: orderID,
				Reason:  cancelReason,
			})
		}
		if targetDriverID > 0 {
			_ = m.hub.SendToDriver(targetDriverID, ws.OfferStatusMessage{
				Type:    "ORDER_CANCELLED",
				OrderID: orderID,
				Reason:  cancelReason,
			})
		}
	}
}

func (m *Matcher) waitForOfferResponse(ctx context.Context, ch <-chan bool, timeout time.Duration) (accepted bool, timedOut bool, cancelled bool) {
	timer := time.NewTimer(timeout)
	defer timer.Stop()

	select {
	case resp := <-ch:
		return resp, false, false
	case <-timer.C:
		return false, true, false
	case <-ctx.Done():
		return false, false, true
	}
}

func isOrderNoLongerDispatchable(order *client.InternalOrderDto) bool {
	if order == nil {
		return false
	}
	if order.CurrentStatus != "" && order.CurrentStatus != "CREATED" {
		return true
	}
	if order.InstantDriverID != nil && *order.InstantDriverID > 0 {
		return true
	}
	if order.InstantDispatchStatus == "ASSIGNED" || order.InstantDispatchStatus == "PICKED_UP" ||
		order.InstantDispatchStatus == "DELIVERED" || order.InstantDispatchStatus == "RETURNING" ||
		order.InstantDispatchStatus == "RETURNED" || order.InstantDispatchStatus == "CANCELLED" {
		return true
	}
	return false
}

func isWaitingOrderStillEligible(order *client.InternalOrderDto) bool {
	if order == nil {
		return false
	}
	if order.CurrentStatus != "CREATED" {
		return false
	}
	if order.InstantDriverID != nil && *order.InstantDriverID > 0 {
		return false
	}
	switch order.InstantDispatchStatus {
	case "", "SEARCHING", "WAITING_DRIVER", "NO_DRIVER":
		return true
	default:
		return false
	}
}

func mergeOrderDetails(base client.InternalOrderDto, override *client.InternalOrderDto) client.InternalOrderDto {
	if override == nil {
		return base
	}
	if override.TrackingCode != "" {
		return *override
	}
	if override.InstantDriverID != nil {
		base.InstantDriverID = override.InstantDriverID
	}
	if override.InstantDispatchStatus != "" {
		base.InstantDispatchStatus = override.InstantDispatchStatus
	}
	if override.CurrentStatus != "" {
		base.CurrentStatus = override.CurrentStatus
	}
	return base
}

func buildOrderOfferMessage(order client.InternalOrderDto, timeoutSeconds int, expiresAt string) ws.OrderOfferMessage {
	commission := order.DriverCommissionAmount
	if commission <= 0 && order.ShippingFee > 0 {
		commission = math.Round(order.ShippingFee * 0.20)
	}
	netAmount := order.ShippingFee - commission
	if netAmount < 0 {
		netAmount = 0
	}

	return ws.OrderOfferMessage{
		Type:                   "ORDER_OFFER",
		OrderID:                order.OrderID,
		TrackingCode:           order.TrackingCode,
		SenderName:             order.SenderName,
		SenderPhone:            order.SenderPhone,
		PickupAddress:          order.SenderAddress,
		PickupLat:              order.SenderLat,
		PickupLng:              order.SenderLng,
		ReceiverName:           order.ReceiverName,
		ReceiverPhone:          order.ReceiverPhone,
		DropoffAddress:         order.ReceiverAddress,
		DropoffLat:             order.ReceiverLat,
		DropoffLng:             order.ReceiverLng,
		ItemName:               order.ItemName,
		ActualWeightGram:       order.ActualWeightGram,
		DistanceKm:             order.DistanceKm,
		ShippingFee:            order.ShippingFee,
		CodAmount:              order.CodAmount,
		PaymentParty:           order.PaymentParty,
		DriverCommissionAmount: commission,
		DriverNetAmount:        netAmount,
		PaymentMethod:          order.PaymentMethod,
		TimeoutSeconds:         timeoutSeconds,
		ExpiresAt:              expiresAt,
	}
}
