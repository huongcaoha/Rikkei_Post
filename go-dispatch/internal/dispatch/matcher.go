package dispatch

import (
	"context"
	"errors"
	"fmt"
	"math"
	"net/http"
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
	DefaultLocationThrottle = 3 * time.Second
	WaitingSearchRadiusKm   = 10.0
	WaitingSearchLimit      = 10
	cancelledOrderTTL       = 1 * time.Hour
)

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

	mu                   sync.Mutex
	pendingOffers        map[string]chan bool
	driverPendingCounts  map[int64]int
	activeOrders         map[int64]bool
	orderCancels         map[int64]context.CancelFunc
	cancelledOrders      map[int64]time.Time
	lastLocationCheck    map[int64]time.Time
	activeDriverMatching map[int64]bool
}

func NewMatcher(geoStore geo.Store, backend client.BackendClient, hub ws.DriverHub, offerTimeout time.Duration) *Matcher {
	if offerTimeout <= 0 {
		offerTimeout = 20 * time.Second
	}
	return &Matcher{
		geo:                  geoStore,
		backend:              backend,
		hub:                  hub,
		offerTimeout:         offerTimeout,
		radiiKm:              DefaultSearchRadiiKm,
		maxRetryRounds:       DefaultMaxRetryRounds,
		retryBackoff:         DefaultRetryBackoff,
		locationThrottle:     DefaultLocationThrottle,
		pendingOffers:        make(map[string]chan bool),
		driverPendingCounts:  make(map[int64]int),
		activeOrders:         make(map[int64]bool),
		orderCancels:         make(map[int64]context.CancelFunc),
		cancelledOrders:      make(map[int64]time.Time),
		lastLocationCheck:    make(map[int64]time.Time),
		activeDriverMatching: make(map[int64]bool),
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
		m.mu.Unlock()
	}()

	triedSet := make(map[int64]bool)
	var triedList []int64
	offeredSet := make(map[int64]bool)
	var offeredDrivers []int64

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
			result.Assigned = true
			result.DriverID = driverID
			result.TriedDriverIDs = triedList
			result.MatchedRadiusKm = radiusKm
			return true, false, false
		}

		var be *client.BackendError
		if errors.As(assignErr, &be) && be.StatusCode == http.StatusConflict {
			_ = m.geo.SaveOfferState(dispatchCtx, order.OrderID, "CONFLICT", driverID, triedList, time.Now().UnixMilli())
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
	for _, radiusKm := range m.radiiKm {
		if dispatchCtx.Err() != nil || m.isOrderCancelled(order.OrderID) {
			result.Cancelled = m.isOrderCancelled(order.OrderID)
			result.TriedDriverIDs = triedList
			return result
		}

		candidates, err := m.geo.FindNearestDrivers(dispatchCtx, order.SenderLat, order.SenderLng, radiusKm, 25)
		if err != nil {
			continue
		}

		for _, cand := range candidates {
			if dispatchCtx.Err() != nil || m.isOrderCancelled(order.OrderID) {
				result.Cancelled = m.isOrderCancelled(order.OrderID)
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
				result.Cancelled = true
				result.TriedDriverIDs = triedList
				return result
			}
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
	_ = m.geo.AddWaitingOrder(dispatchCtx, order)
	_ = m.geo.SaveOfferState(dispatchCtx, order.OrderID, "WAITING_DRIVER", 0, triedList, time.Now().UnixMilli())
	_, _ = m.backend.UpdateOrderStatus(dispatchCtx, order.OrderID, client.UpdateOrderStatusRequest{
		Status: "WAITING_DRIVER",
	})

	result.WaitingQueued = true
	result.TriedDriverIDs = triedList
	return result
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

	waitingOrders, err := m.geo.FindWaitingOrdersNear(ctx, lat, lng, WaitingSearchRadiusKm, WaitingSearchLimit)
	if err != nil || len(waitingOrders) == 0 {
		return
	}

	for _, waitingOrder := range waitingOrders {
		if !m.hub.IsDriverConnected(driverID) {
			return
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

		stopDriver := m.tryAutoAssignWaitingOrder(ctx, driverID, waitingOrder)

		m.mu.Lock()
		delete(m.activeOrders, waitingOrder.OrderID)
		m.mu.Unlock()

		if stopDriver {
			return
		}
	}
}

func (m *Matcher) tryAutoAssignWaitingOrder(ctx context.Context, driverID int64, order client.InternalOrderDto) (stopDriver bool) {
	fetched, getErr := m.backend.GetOrder(ctx, order.OrderID)
	if getErr != nil {
		var be *client.BackendError
		if errors.As(getErr, &be) && be.StatusCode == http.StatusNotFound {
			_ = m.geo.RemoveWaitingOrder(ctx, order.OrderID)
		}
		return false
	}
	if fetched != nil {
		if !isWaitingOrderStillEligible(fetched) {
			_ = m.geo.RemoveWaitingOrder(ctx, order.OrderID)
			return false
		}
		order = mergeOrderDetails(order, fetched)
	}

	if m.isOrderCancelled(order.OrderID) {
		_ = m.geo.RemoveWaitingOrder(ctx, order.OrderID)
		return false
	}

	elig, eligErr := m.backend.CheckDriverEligibility(ctx, driverID, order.ShippingFee)
	if eligErr != nil || elig == nil || !elig.Eligible {
		return false
	}

	assignedOrder, assignErr := m.backend.AssignOrder(ctx, order.OrderID, driverID)
	if assignErr == nil {
		mergedOrder := mergeOrderDetails(order, assignedOrder)
		confirmedOffer := buildOrderOfferMessage(
			mergedOrder,
			int(math.Ceil(m.offerTimeout.Seconds())),
			time.Now().UTC().Format(time.RFC3339),
		)
		_ = m.geo.RemoveWaitingOrder(ctx, order.OrderID)
		_ = m.geo.SaveOfferState(ctx, order.OrderID, "ASSIGNED", driverID, []int64{driverID}, time.Now().UnixMilli())
		_ = m.hub.SendToDriver(driverID, ws.OfferStatusMessage{
			Type:         "OFFER_CONFIRMED",
			OrderID:      order.OrderID,
			TrackingCode: mergedOrder.TrackingCode,
			Order:        &confirmedOffer,
		})
		return true
	}

	var be *client.BackendError
	if errors.As(assignErr, &be) && be.StatusCode == http.StatusConflict {
		_ = m.geo.RemoveWaitingOrder(ctx, order.OrderID)
	}
	return false
}

func (m *Matcher) CancelOrder(orderID int64, driverID *int64) {
	if orderID <= 0 {
		return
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
				Reason:  "Shop đã hủy đơn hàng",
			})
		}
		if targetDriverID > 0 {
			_ = m.hub.SendToDriver(targetDriverID, ws.OfferStatusMessage{
				Type:    "ORDER_CANCELLED",
				OrderID: orderID,
				Reason:  "Shop đã hủy đơn hàng",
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
