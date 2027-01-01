package handler

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"

	"rkp-go-dispatch/internal/auth"
	"rkp-go-dispatch/internal/client"
	"rkp-go-dispatch/internal/dispatch"
	"rkp-go-dispatch/internal/kafka"
	"rkp-go-dispatch/internal/routing"
	"rkp-go-dispatch/internal/ws"
)

const testJWTSecret = "404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970"
const testInternalSecret = "rkp-internal-dispatch-secret-2026"

type stubBackend struct {
	updateResp *client.InternalOrderDto
	updateErr  error
	lastReq    *client.UpdateOrderStatusRequest
}

func (s *stubBackend) CheckDriverEligibility(_ context.Context, _ int64, _ float64) (*client.DriverEligibilityResponse, error) {
	return &client.DriverEligibilityResponse{Eligible: true}, nil
}

func (s *stubBackend) GetDriverRatings(_ context.Context, _ []int64) (map[int64]client.DriverRatingStats, error) {
	return map[int64]client.DriverRatingStats{}, nil
}

func (s *stubBackend) AssignOrder(_ context.Context, orderID, driverID int64) (*client.InternalOrderDto, error) {
	return &client.InternalOrderDto{OrderID: orderID, InstantDriverID: &driverID}, nil
}

func (s *stubBackend) UpdateOrderStatus(_ context.Context, _ int64, req client.UpdateOrderStatusRequest) (*client.InternalOrderDto, error) {
	s.lastReq = &req
	return s.updateResp, s.updateErr
}

func (s *stubBackend) GetOrder(_ context.Context, orderID int64) (*client.InternalOrderDto, error) {
	return &client.InternalOrderDto{OrderID: orderID}, nil
}

func (s *stubBackend) GetSearchingOrders(_ context.Context) ([]client.InternalOrderDto, error) {
	return nil, nil
}

func (s *stubBackend) DriverCancelOrder(_ context.Context, orderID int64, req client.DriverCancelOrderRequest) (*client.DriverCancelOrderResponse, error) {
	return &client.DriverCancelOrderResponse{
		Order: &client.InternalOrderDto{
			OrderID:               orderID,
			CurrentStatus:         "CREATED",
			InstantDispatchStatus: "SEARCHING",
		},
		DriverID:               req.DriverID,
		DriverDailyCancelCount: 1,
		DriverDailyCancelLimit: 5,
		Message:                "Đã hủy nhận đơn (Lần 1/5 trong ngày)",
	}, nil
}

type stubDispatcher struct {
	called       chan client.InternalOrderDto
	cancelOrder  int64
	cancelDriver *int64
	cancelReason string
	cancelCalled bool
}

func (d *stubDispatcher) DispatchOrder(_ context.Context, order client.InternalOrderDto) dispatch.DispatchResult {
	if d.called != nil {
		d.called <- order
	}
	return dispatch.DispatchResult{OrderID: order.OrderID}
}

func (d *stubDispatcher) CancelOrder(orderID int64, driverID *int64) {
	d.CancelOrderWithReason(orderID, driverID, "")
}

func (d *stubDispatcher) CancelOrderWithReason(orderID int64, driverID *int64, reason string) {
	d.cancelCalled = true
	d.cancelOrder = orderID
	d.cancelDriver = driverID
	d.cancelReason = reason
}

func (d *stubDispatcher) HandleDriverCancelledOrder(_ int64, _ int64, _ *client.DriverCancelOrderResponse) {
}

func (d *stubDispatcher) GetWaitingOrdersNearDriver(_ context.Context, _, _, _ float64) ([]dispatch.WaitingOrderSummary, error) {
	return []dispatch.WaitingOrderSummary{
		{
			OrderID:          999,
			TrackingCode:     "RKPWAIT999",
			PickupDistanceKm: 4.5,
			ShippingFee:      45000,
			DriverNetAmount:  36000,
		},
	}, nil
}

func (d *stubDispatcher) ClaimWaitingOrder(_ context.Context, driverID, orderID int64) (*client.InternalOrderDto, *ws.OrderOfferMessage, error) {
	return &client.InternalOrderDto{
			OrderID:               orderID,
			InstantDriverID:       &driverID,
			InstantDispatchStatus: "ASSIGNED",
		}, &ws.OrderOfferMessage{
			Type:    "OFFER_CONFIRMED",
			OrderID: orderID,
		}, nil
}

type stubPublisher struct {
	events []kafka.OrderCompletedEvent
}

func (p *stubPublisher) PublishOrderCompleted(_ context.Context, evt kafka.OrderCompletedEvent) error {
	p.events = append(p.events, evt)
	return nil
}

func (p *stubPublisher) Close() error { return nil }

func makeDriverJWT(t *testing.T, driverID int64) string {
	t.Helper()
	key, _ := base64.StdEncoding.DecodeString(testJWTSecret)
	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, auth.Claims{
		UserID:   driverID,
		FullName: "Test Driver",
		Roles:    "ROLE_INSTANT_DRIVER",
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   "driver",
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
		},
	})
	signed, err := tok.SignedString(key)
	if err != nil {
		t.Fatalf("sign jwt failed: %v", err)
	}
	return signed
}

func TestHTTP_HealthAndRouteFallback(t *testing.T) {
	gin.SetMode(gin.TestMode)
	srv := NewServer(
		testInternalSecret,
		auth.NewJWTValidator(testJWTSecret),
		routing.NewOSRMClient("http://127.0.0.1:1"),
		&stubBackend{},
		&stubDispatcher{},
		&stubPublisher{},
		nil,
	)
	r := srv.SetupRouter()

	req := httptest.NewRequest(http.MethodGet, "/health", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected /health 200, got %d", w.Code)
	}

	reqRoute := httptest.NewRequest(http.MethodGet, "/api/v1/dispatch/route?originLat=21.0285&originLng=105.8542&destLat=21.0368&destLng=105.7905", nil)
	wRoute := httptest.NewRecorder()
	r.ServeHTTP(wRoute, reqRoute)
	if wRoute.Code != http.StatusOK {
		t.Fatalf("expected /route 200, got %d", wRoute.Code)
	}
	var routeRes routing.RouteResult
	if err := json.Unmarshal(wRoute.Body.Bytes(), &routeRes); err != nil {
		t.Fatalf("unmarshal route failed: %v", err)
	}
	if !routeRes.FallbackUsed || routeRes.DistanceKm <= 0 {
		t.Fatalf("expected Haversine fallback route, got %+v", routeRes)
	}

	reqLive := httptest.NewRequest(http.MethodGet, "/api/v1/dispatch/live?driverId=12&originLat=21.0285&originLng=105.8542&destLat=21.0368&destLng=105.7905", nil)
	wLive := httptest.NewRecorder()
	r.ServeHTTP(wLive, reqLive)
	if wLive.Code != http.StatusOK {
		t.Fatalf("expected /live 200, got %d", wLive.Code)
	}
}

func TestHTTP_InternalDispatchSecretAndCompleteKafkaGuard(t *testing.T) {
	gin.SetMode(gin.TestMode)
	driverID := int64(12)
	pub := &stubPublisher{}
	backend := &stubBackend{
		updateResp: &client.InternalOrderDto{
			OrderID:                101,
			TrackingCode:           "RKP261223000101",
			ShippingFee:            50000,
			DriverCommissionAmount: 10000,
			PaymentMethod:          "ONLINE",
			InstantDriverID:        &driverID,
			InstantDispatchStatus:  "DELIVERED",
		},
	}
	disp := &stubDispatcher{called: make(chan client.InternalOrderDto, 1)}

	srv := NewServer(
		testInternalSecret,
		auth.NewJWTValidator(testJWTSecret),
		routing.NewOSRMClient(""),
		backend,
		disp,
		pub,
		nil,
	)
	r := srv.SetupRouter()

	// 1. Missing X-Internal-Secret -> 401
	unauthReq := httptest.NewRequest(http.MethodPost, "/api/v1/internal/dispatch/orders", bytes.NewBufferString(`{"orderId":101}`))
	unauthW := httptest.NewRecorder()
	r.ServeHTTP(unauthW, unauthReq)
	if unauthW.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 without internal secret, got %d", unauthW.Code)
	}

	// 2. Valid X-Internal-Secret -> 202
	authReq := httptest.NewRequest(http.MethodPost, "/api/v1/internal/dispatch/orders", bytes.NewBufferString(`{"orderId":101,"senderLat":21.02,"senderLng":105.85}`))
	authReq.Header.Set("X-Internal-Secret", testInternalSecret)
	authReq.Header.Set("Content-Type", "application/json")
	authW := httptest.NewRecorder()
	r.ServeHTTP(authW, authReq)
	if authW.Code != http.StatusAccepted {
		t.Fatalf("expected 202 with internal secret, got %d", authW.Code)
	}
	select {
	case dispatched := <-disp.called:
		if dispatched.OrderID != 101 {
			t.Errorf("expected dispatched order 101, got %d", dispatched.OrderID)
		}
	case <-time.After(time.Second):
		t.Fatalf("expected async dispatcher to be invoked")
	}

	// 3. Complete order when backend returns 409 Conflict -> MUST NOT publish Kafka event
	token := makeDriverJWT(t, driverID)
	backend.updateErr = &client.BackendError{StatusCode: http.StatusConflict, Message: "already delivered"}
	conflictReq := httptest.NewRequest(http.MethodPost, "/api/v1/driver/orders/101/complete", bytes.NewBufferString(`{"podReceiverName":"B"}`))
	conflictReq.Header.Set("Authorization", "Bearer "+token)
	conflictReq.Header.Set("Content-Type", "application/json")
	conflictW := httptest.NewRecorder()
	r.ServeHTTP(conflictW, conflictReq)
	if conflictW.Code != http.StatusConflict {
		t.Fatalf("expected 409 conflict, got %d", conflictW.Code)
	}
	if len(pub.events) != 0 {
		t.Fatalf("expected 0 Kafka events on backend 409 conflict, got %d", len(pub.events))
	}

	// 4. Complete order when backend returns 200 OK -> MUST publish Kafka event
	backend.updateErr = nil
	okReq := httptest.NewRequest(http.MethodPost, "/api/v1/driver/orders/101/complete", bytes.NewBufferString(`{"podReceiverName":"B"}`))
	okReq.Header.Set("Authorization", "Bearer "+token)
	okReq.Header.Set("Content-Type", "application/json")
	okW := httptest.NewRecorder()
	r.ServeHTTP(okW, okReq)
	if okW.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d (%s)", okW.Code, okW.Body.String())
	}
	if len(pub.events) != 1 {
		t.Fatalf("expected 1 Kafka event on 200 OK, got %d", len(pub.events))
	}
	evt := pub.events[0]
	if evt.OrderID != 101 || evt.DriverID != 12 || evt.ShippingFee != 50000 || evt.DriverCommissionAmount != 10000 || evt.DriverNetAmount != 40000 || evt.PaymentMethod != "ONLINE" {
		t.Fatalf("unexpected Kafka event payload: %+v", evt)
	}
}

func TestHTTP_CompleteOrderChunkedContentLengthMinusOneForwardsPOD(t *testing.T) {
	gin.SetMode(gin.TestMode)
	driverID := int64(12)
	pub := &stubPublisher{}
	backend := &stubBackend{
		updateResp: &client.InternalOrderDto{
			OrderID:                101,
			TrackingCode:           "RKP261223000101",
			ShippingFee:            50000,
			DriverCommissionAmount: 10000,
			PaymentMethod:          "CASH",
			InstantDriverID:        &driverID,
			InstantDispatchStatus:  "DELIVERED",
		},
	}

	srv := NewServer(
		testInternalSecret,
		auth.NewJWTValidator(testJWTSecret),
		routing.NewOSRMClient(""),
		backend,
		&stubDispatcher{},
		pub,
		nil,
	)
	r := srv.SetupRouter()
	token := makeDriverJWT(t, driverID)

	// 1. Chunked request simulation (ContentLength == -1) MUST still bind POD JSON
	chunkedReq := httptest.NewRequest(
		http.MethodPost,
		"/api/v1/driver/orders/101/complete",
		bytes.NewBufferString(`{"podReceiverName":"Tran Van B","podPhotoUrl":"https://cdn.example.com/pod.jpg"}`),
	)
	chunkedReq.ContentLength = -1
	chunkedReq.Header.Set("Authorization", "Bearer "+token)
	chunkedReq.Header.Set("Content-Type", "application/json")
	chunkedW := httptest.NewRecorder()
	r.ServeHTTP(chunkedW, chunkedReq)
	if chunkedW.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for chunked POD payload, got %d (%s)", chunkedW.Code, chunkedW.Body.String())
	}
	if backend.lastReq == nil {
		t.Fatalf("expected backend.UpdateOrderStatus to be called")
	}
	if backend.lastReq.PodReceiverName != "Tran Van B" || backend.lastReq.PodPhotoUrl != "https://cdn.example.com/pod.jpg" {
		t.Fatalf("expected POD fields forwarded to backend, got %+v", backend.lastReq)
	}

	// 2. Empty body (io.EOF) should succeed gracefully
	emptyReq := httptest.NewRequest(http.MethodPost, "/api/v1/driver/orders/101/complete", nil)
	emptyReq.Header.Set("Authorization", "Bearer "+token)
	emptyW := httptest.NewRecorder()
	r.ServeHTTP(emptyW, emptyReq)
	if emptyW.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for empty body, got %d (%s)", emptyW.Code, emptyW.Body.String())
	}

	// 3. Malformed JSON should return 400 Bad Request
	badReq := httptest.NewRequest(http.MethodPost, "/api/v1/driver/orders/101/complete", bytes.NewBufferString(`{"podReceiverName":`))
	badReq.ContentLength = -1
	badReq.Header.Set("Authorization", "Bearer "+token)
	badReq.Header.Set("Content-Type", "application/json")
	badW := httptest.NewRecorder()
	r.ServeHTTP(badW, badReq)
	if badW.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 Bad Request for malformed JSON, got %d", badW.Code)
	}
}

func TestHTTP_InternalCancelOrder(t *testing.T) {
	gin.SetMode(gin.TestMode)
	disp := &stubDispatcher{}
	srv := NewServer(
		testInternalSecret,
		auth.NewJWTValidator(testJWTSecret),
		routing.NewOSRMClient(""),
		&stubBackend{},
		disp,
		&stubPublisher{},
		nil,
	)
	r := srv.SetupRouter()

	// Missing X-Internal-Secret -> 401
	unauthReq := httptest.NewRequest(http.MethodPost, "/api/v1/internal/dispatch/orders/101/cancel", nil)
	unauthW := httptest.NewRecorder()
	r.ServeHTTP(unauthW, unauthReq)
	if unauthW.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 without internal secret, got %d", unauthW.Code)
	}

	// Valid secret with driverId + reason
	req := httptest.NewRequest(http.MethodPost, "/api/v1/internal/dispatch/orders/101/cancel", bytes.NewBufferString(`{"driverId":12,"reason":"CSKH hủy khẩn cấp"}`))
	req.Header.Set("X-Internal-Secret", testInternalSecret)
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d (%s)", w.Code, w.Body.String())
	}
	if !disp.cancelCalled || disp.cancelOrder != 101 || disp.cancelDriver == nil || *disp.cancelDriver != 12 || disp.cancelReason != "CSKH hủy khẩn cấp" {
		t.Fatalf("expected CancelOrderWithReason(101, 12, custom reason), got called=%v order=%d driver=%v reason=%q", disp.cancelCalled, disp.cancelOrder, disp.cancelDriver, disp.cancelReason)
	}

	// Valid secret with empty body
	disp.cancelCalled = false
	emptyReq := httptest.NewRequest(http.MethodPost, "/api/v1/internal/dispatch/orders/202/cancel", nil)
	emptyReq.Header.Set("X-Internal-Secret", testInternalSecret)
	emptyW := httptest.NewRecorder()
	r.ServeHTTP(emptyW, emptyReq)
	if emptyW.Code != http.StatusOK {
		t.Fatalf("expected 200 OK on empty body, got %d", emptyW.Code)
	}
	if !disp.cancelCalled || disp.cancelOrder != 202 || disp.cancelDriver != nil {
		t.Fatalf("expected CancelOrder(202, nil), got called=%v order=%d driver=%v", disp.cancelCalled, disp.cancelOrder, disp.cancelDriver)
	}
}

func TestHTTP_ReturnInitiateAndReturnComplete(t *testing.T) {
	gin.SetMode(gin.TestMode)
	driverID := int64(12)
	pub := &stubPublisher{}
	backend := &stubBackend{
		updateResp: &client.InternalOrderDto{
			OrderID:                101,
			TrackingCode:           "RKP261223000101",
			ShippingFee:            50000,
			DriverCommissionAmount: 10000,
			PaymentMethod:          "ONLINE",
			InstantDriverID:        &driverID,
			InstantDispatchStatus:  "RETURNING",
			CurrentStatus:          "RETURNING",
			ReturnFeeAmount:        15000,
			ReturnReason:           "Khách bom hàng",
		},
	}

	srv := NewServer(
		testInternalSecret,
		auth.NewJWTValidator(testJWTSecret),
		routing.NewOSRMClient(""),
		backend,
		&stubDispatcher{},
		pub,
		nil,
	)
	r := srv.SetupRouter()
	token := makeDriverJWT(t, driverID)

	// 1. Negative returnFeeAmount -> 400
	negReq := httptest.NewRequest(http.MethodPost, "/api/v1/driver/orders/101/return-initiate", bytes.NewBufferString(`{"returnFeeAmount":-5000,"returnReason":"bom"}`))
	negReq.Header.Set("Authorization", "Bearer "+token)
	negReq.Header.Set("Content-Type", "application/json")
	negW := httptest.NewRecorder()
	r.ServeHTTP(negW, negReq)
	if negW.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for negative returnFeeAmount, got %d", negW.Code)
	}

	// 2. Valid return-initiate -> 200 RETURNING
	initReq := httptest.NewRequest(http.MethodPost, "/api/v1/driver/orders/101/return-initiate", bytes.NewBufferString(`{"returnFeeAmount":15000,"returnReason":"Khách bom hàng"}`))
	initReq.Header.Set("Authorization", "Bearer "+token)
	initReq.Header.Set("Content-Type", "application/json")
	initW := httptest.NewRecorder()
	r.ServeHTTP(initW, initReq)
	if initW.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for return-initiate, got %d (%s)", initW.Code, initW.Body.String())
	}
	if backend.lastReq == nil || backend.lastReq.Status != "RETURNING" || backend.lastReq.ReturnFeeAmount == nil || *backend.lastReq.ReturnFeeAmount != 15000 || backend.lastReq.ReturnReason != "Khách bom hàng" {
		t.Fatalf("unexpected UpdateOrderStatusRequest for return-initiate: %+v", backend.lastReq)
	}

	// 3. return-complete when backend returns 409 Conflict -> MUST NOT publish Kafka event
	backend.updateErr = &client.BackendError{StatusCode: http.StatusConflict, Message: "must be in RETURNING status"}
	conflictReq := httptest.NewRequest(http.MethodPost, "/api/v1/driver/orders/101/return-complete", bytes.NewBufferString(`{"podReceiverName":"Shop A"}`))
	conflictReq.Header.Set("Authorization", "Bearer "+token)
	conflictReq.Header.Set("Content-Type", "application/json")
	conflictW := httptest.NewRecorder()
	r.ServeHTTP(conflictW, conflictReq)
	if conflictW.Code != http.StatusConflict {
		t.Fatalf("expected 409 Conflict, got %d", conflictW.Code)
	}
	if len(pub.events) != 0 {
		t.Fatalf("expected 0 Kafka events on return-complete 409 conflict, got %d", len(pub.events))
	}

	// 4. return-complete succeeds -> updates RETURNED and publishes Kafka event preserving original ShippingFee & DriverCommissionAmount
	backend.updateErr = nil
	backend.updateResp.InstantDispatchStatus = "RETURNED"
	backend.updateResp.CurrentStatus = "RETURNED"
	completeReq := httptest.NewRequest(http.MethodPost, "/api/v1/driver/orders/101/return-complete", bytes.NewBufferString(`{"podReceiverName":"Shop A","podPhotoUrl":"https://cdn.example.com/ret.jpg","returnFeeAmount":15000}`))
	completeReq.Header.Set("Authorization", "Bearer "+token)
	completeReq.Header.Set("Content-Type", "application/json")
	completeW := httptest.NewRecorder()
	r.ServeHTTP(completeW, completeReq)
	if completeW.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for return-complete, got %d (%s)", completeW.Code, completeW.Body.String())
	}
	if backend.lastReq == nil || backend.lastReq.Status != "RETURNED" || backend.lastReq.PodReceiverName != "Shop A" {
		t.Fatalf("unexpected UpdateOrderStatusRequest for return-complete: %+v", backend.lastReq)
	}
	if len(pub.events) != 1 {
		t.Fatalf("expected 1 Kafka event on return-complete, got %d", len(pub.events))
	}
	evt := pub.events[0]
	if evt.OrderID != 101 || evt.DriverID != 12 || evt.ShippingFee != 50000 || evt.DriverCommissionAmount != 10000 || evt.DriverNetAmount != 40000 || evt.PaymentMethod != "ONLINE" {
		t.Fatalf("expected original shipping fee & commission preserved in Kafka event, got %+v", evt)
	}
}

func TestHTTP_InternalNotifyDriverChatEvent(t *testing.T) {
	gin.SetMode(gin.TestMode)
	srv := NewServer(
		testInternalSecret,
		auth.NewJWTValidator(testJWTSecret),
		routing.NewOSRMClient(""),
		&stubBackend{},
		&stubDispatcher{},
		nil,
		nil,
	)
	r := srv.SetupRouter()

	// Missing X-Internal-Secret -> 401
	unauthReq := httptest.NewRequest(
		http.MethodPost,
		"/api/v1/internal/dispatch/orders/101/chat-event",
		bytes.NewBufferString(`{"driverId":12,"trackingCode":"RKP101","type":"ORDER_CHAT_MESSAGE","chatOpen":true}`),
	)
	unauthReq.Header.Set("Content-Type", "application/json")
	unauthW := httptest.NewRecorder()
	r.ServeHTTP(unauthW, unauthReq)
	if unauthW.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 when X-Internal-Secret missing, got %d", unauthW.Code)
	}

	// Authorized chat-event returns 200 OK cleanly
	authReq := httptest.NewRequest(
		http.MethodPost,
		"/api/v1/internal/dispatch/orders/101/chat-event",
		bytes.NewBufferString(`{"driverId":12,"trackingCode":"RKP101","type":"ORDER_CHAT_CLOSED","chatOpen":false,"closedReason":"Đã giao hàng"}`),
	)
	authReq.Header.Set("Content-Type", "application/json")
	authReq.Header.Set("X-Internal-Secret", testInternalSecret)
	authW := httptest.NewRecorder()
	r.ServeHTTP(authW, authReq)
	if authW.Code != http.StatusOK {
		t.Fatalf("expected 200 OK for internal chat-event, got %d (%s)", authW.Code, authW.Body.String())
	}
}
