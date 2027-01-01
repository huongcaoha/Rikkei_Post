package handler

import (
	"context"
	"crypto/subtle"
	"errors"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"rkp-go-dispatch/internal/auth"
	"rkp-go-dispatch/internal/client"
	"rkp-go-dispatch/internal/dispatch"
	"rkp-go-dispatch/internal/geo"
	"rkp-go-dispatch/internal/kafka"
	"rkp-go-dispatch/internal/routing"
	"rkp-go-dispatch/internal/ws"
)

type OrderDispatcher interface {
	DispatchOrder(ctx context.Context, order client.InternalOrderDto) dispatch.DispatchResult
	CancelOrder(orderID int64, driverID *int64)
	CancelOrderWithReason(orderID int64, driverID *int64, reason string)
	HandleDriverCancelledOrder(orderID, driverID int64, resp *client.DriverCancelOrderResponse)
	GetWaitingOrdersNearDriver(ctx context.Context, driverLat, driverLng, radiusKm float64) ([]dispatch.WaitingOrderSummary, error)
	ClaimWaitingOrder(ctx context.Context, driverID, orderID int64) (*client.InternalOrderDto, *ws.OrderOfferMessage, error)
}

type Server struct {
	internalSecret string
	jwtValidator   *auth.JWTValidator
	router         routing.Router
	backend        client.BackendClient
	dispatcher     OrderDispatcher
	publisher      kafka.EventPublisher
	hub            *ws.Hub
	geoStore       geo.Store
}

func NewServer(
	internalSecret string,
	jwtValidator *auth.JWTValidator,
	router routing.Router,
	backend client.BackendClient,
	dispatcher OrderDispatcher,
	publisher kafka.EventPublisher,
	hub *ws.Hub,
) *Server {
	return &Server{
		internalSecret: internalSecret,
		jwtValidator:   jwtValidator,
		router:         router,
		backend:        backend,
		dispatcher:     dispatcher,
		publisher:      publisher,
		hub:            hub,
	}
}

func (s *Server) SetGeoStore(store geo.Store) {
	s.geoStore = store
}

func (s *Server) resolveGeoStore() geo.Store {
	if s.geoStore != nil {
		return s.geoStore
	}
	if s.hub != nil {
		return s.hub.GeoStore()
	}
	return nil
}

func (s *Server) SetupRouter() *gin.Engine {
	r := gin.New()
	r.Use(gin.Logger(), gin.Recovery())
	r.Use(corsMiddleware())

	r.GET("/health", s.Health)
	if s.hub != nil {
		r.GET("/ws/driver", s.hub.ServeWS)
	}

	v1 := r.Group("/api/v1")
	{
		v1.GET("/dispatch/route", s.GetRoute)
		v1.GET("/dispatch/live", s.GetLiveTracking)

		internal := v1.Group("/internal/dispatch")
		internal.Use(s.requireInternalSecret())
		{
			internal.POST("/orders", s.StartDispatch)
			internal.POST("/orders/:orderId/cancel", s.CancelDispatchOrder)
			internal.POST("/orders/:orderId/chat-event", s.NotifyDriverChatEvent)
			internal.GET("/demand-zones", s.GetDemandZones)
		}

		driver := v1.Group("/driver")
		driver.Use(s.requireDriverJWT())
		{
			driver.GET("/waiting-orders", s.GetWaitingOrders)
			driver.GET("/hotspots", s.GetDriverHotspots)
			driver.POST("/orders/:orderId/claim", s.ClaimOrder)
			driver.POST("/orders/:orderId/cancel", s.DriverCancelOrder)
			driver.POST("/orders/:orderId/pickup", s.PickupOrder)
			driver.POST("/orders/:orderId/complete", s.CompleteOrder)
			driver.POST("/orders/:orderId/return-initiate", s.InitiateReturnOrder)
			driver.POST("/orders/:orderId/return-complete", s.CompleteReturnOrder)
		}
	}

	return r
}

func corsMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Writer.Header().Set("Access-Control-Allow-Origin", "*")
		c.Writer.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		c.Writer.Header().Set("Access-Control-Allow-Headers", "Origin, Content-Type, Accept, Authorization, X-Internal-Secret")
		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	}
}

func (s *Server) Health(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}

func (s *Server) GetRoute(c *gin.Context) {
	originLat, err1 := strconv.ParseFloat(c.Query("originLat"), 64)
	originLng, err2 := strconv.ParseFloat(c.Query("originLng"), 64)
	destLat, err3 := strconv.ParseFloat(c.Query("destLat"), 64)
	destLng, err4 := strconv.ParseFloat(c.Query("destLng"), 64)
	if err1 != nil || err2 != nil || err3 != nil || err4 != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "originLat, originLng, destLat, destLng are required numeric query params"})
		return
	}
	if !validCoords(originLat, originLng) || !validCoords(destLat, destLng) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid latitude/longitude coordinates"})
		return
	}

	res := s.router.GetRoute(c.Request.Context(), originLat, originLng, destLat, destLng)
	c.JSON(http.StatusOK, res)
}

// GetLiveTracking returns the live driver location from Redis GEO (if online)
// plus the real-road route polyline for customer & driver map tracking.
func (s *Server) GetLiveTracking(c *gin.Context) {
	driverID, _ := strconv.ParseInt(c.Query("driverId"), 10, 64)
	originLat, err1 := strconv.ParseFloat(c.Query("originLat"), 64)
	originLng, err2 := strconv.ParseFloat(c.Query("originLng"), 64)
	destLat, err3 := strconv.ParseFloat(c.Query("destLat"), 64)
	destLng, err4 := strconv.ParseFloat(c.Query("destLng"), 64)
	if err1 != nil || err2 != nil || err3 != nil || err4 != nil || !validCoords(originLat, originLng) || !validCoords(destLat, destLng) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "valid originLat, originLng, destLat, destLng are required"})
		return
	}

	var driverLat, driverLng *float64
	online := false
	if driverID > 0 && s.hub != nil {
		if loc, ok, err := s.hub.GetDriverLocation(c.Request.Context(), driverID); err == nil && ok && loc != nil {
			online = true
			driverLat = &loc.Lat
			driverLng = &loc.Lng
		}
	}

	routeOriginLat, routeOriginLng := originLat, originLng
	if online && driverLat != nil && driverLng != nil && c.Query("status") == "PICKED_UP" {
		routeOriginLat = *driverLat
		routeOriginLng = *driverLng
	}

	routeRes := s.router.GetRoute(c.Request.Context(), routeOriginLat, routeOriginLng, destLat, destLng)
	c.JSON(http.StatusOK, gin.H{
		"driverId":  driverID,
		"online":    online,
		"driverLat": driverLat,
		"driverLng": driverLng,
		"route":     routeRes,
	})
}

func (s *Server) StartDispatch(c *gin.Context) {
	var order client.InternalOrderDto
	if err := c.ShouldBindJSON(&order); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid dispatch order payload"})
		return
	}
	if order.OrderID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "orderId must be positive"})
		return
	}

	if order.SenderLat == 0 && order.SenderLng == 0 && s.backend != nil {
		if fetched, err := s.backend.GetOrder(c.Request.Context(), order.OrderID); err == nil && fetched != nil {
			order = *fetched
		}
	}

	go func(o client.InternalOrderDto) {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
		defer cancel()
		s.dispatcher.DispatchOrder(ctx, o)
	}(order)

	c.JSON(http.StatusAccepted, gin.H{
		"accepted": true,
		"orderId":  order.OrderID,
	})
}

func (s *Server) GetWaitingOrders(c *gin.Context) {
	if s.dispatcher == nil {
		c.JSON(http.StatusOK, gin.H{"orders": []dispatch.WaitingOrderSummary{}})
		return
	}
	driverID := c.GetInt64("driverId")
	lat, err1 := strconv.ParseFloat(c.Query("lat"), 64)
	lng, err2 := strconv.ParseFloat(c.Query("lng"), 64)
	radiusKm, errR := strconv.ParseFloat(c.Query("radiusKm"), 64)
	if errR != nil || radiusKm <= 0 {
		radiusKm = 50.0
	}

	if err1 != nil || err2 != nil || !validCoords(lat, lng) {
		if s.hub != nil && driverID > 0 {
			if loc, ok, err := s.hub.GetDriverLocation(c.Request.Context(), driverID); err == nil && ok && loc != nil {
				lat = loc.Lat
				lng = loc.Lng
				err1, err2 = nil, nil
			}
		}
	}

	if err1 != nil || err2 != nil || !validCoords(lat, lng) {
		lat = 21.0285
		lng = 105.8542
		radiusKm = 100.0
	}

	orders, err := s.dispatcher.GetWaitingOrdersNearDriver(c.Request.Context(), lat, lng, radiusKm)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"error": err.Error()})
		return
	}
	if orders == nil {
		orders = []dispatch.WaitingOrderSummary{}
	}
	c.JSON(http.StatusOK, gin.H{"orders": orders})
}

func (s *Server) ClaimOrder(c *gin.Context) {
	orderID, ok := parseOrderIDParam(c)
	if !ok {
		return
	}
	if s.dispatcher == nil {
		c.JSON(http.StatusServiceUnavailable, gin.H{"error": "dispatcher not initialized"})
		return
	}
	driverID := c.GetInt64("driverId")
	assigned, offer, err := s.dispatcher.ClaimWaitingOrder(c.Request.Context(), driverID, orderID)
	if err != nil {
		writeBackendError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"order": assigned,
		"offer": offer,
	})
}

type DriverCancelRequest struct {
	Reason string `json:"reason" binding:"required"`
}

func (s *Server) DriverCancelOrder(c *gin.Context) {
	orderID, ok := parseOrderIDParam(c)
	if !ok {
		return
	}
	var req DriverCancelRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Vui lòng chọn hoặc nhập lý do hủy đơn"})
		return
	}
	driverID := c.GetInt64("driverId")
	cancelResp, err := s.backend.DriverCancelOrder(c.Request.Context(), orderID, client.DriverCancelOrderRequest{
		DriverID: driverID,
		Reason:   req.Reason,
	})
	if err != nil {
		writeBackendError(c, err)
		return
	}
	if s.dispatcher != nil {
		s.dispatcher.HandleDriverCancelledOrder(orderID, driverID, cancelResp)
	}
	c.JSON(http.StatusOK, cancelResp)
}

func (s *Server) PickupOrder(c *gin.Context) {
	orderID, ok := parseOrderIDParam(c)
	if !ok {
		return
	}
	driverID := c.GetInt64("driverId")

	updated, err := s.backend.UpdateOrderStatus(c.Request.Context(), orderID, client.UpdateOrderStatusRequest{
		DriverID: &driverID,
		Status:   "PICKED_UP",
	})
	if err != nil {
		writeBackendError(c, err)
		return
	}

	c.JSON(http.StatusOK, updated)
}

type CompleteOrderRequest struct {
	PodPhotoUrl     string   `json:"podPhotoUrl"`
	PodSignatureUrl string   `json:"podSignatureUrl"`
	PodLatitude     *float64 `json:"podLatitude"`
	PodLongitude    *float64 `json:"podLongitude"`
	PodReceiverName string   `json:"podReceiverName"`
}

func (s *Server) CompleteOrder(c *gin.Context) {
	orderID, ok := parseOrderIDParam(c)
	if !ok {
		return
	}
	driverID := c.GetInt64("driverId")

	var body CompleteOrderRequest
	if c.Request.Body != nil {
		if err := c.ShouldBindJSON(&body); err != nil && !errors.Is(err, io.EOF) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid completion payload"})
			return
		}
	}

	updated, err := s.backend.UpdateOrderStatus(c.Request.Context(), orderID, client.UpdateOrderStatusRequest{
		DriverID:        &driverID,
		Status:          "DELIVERED",
		PodPhotoUrl:     body.PodPhotoUrl,
		PodSignatureUrl: body.PodSignatureUrl,
		PodLatitude:     body.PodLatitude,
		PodLongitude:    body.PodLongitude,
		PodReceiverName: body.PodReceiverName,
	})
	if err != nil {
		// Do NOT emit Kafka event on 403/409/error
		writeBackendError(c, err)
		return
	}

	kafkaPublished, eventID := s.publishOrderCompletedEvent(c.Request.Context(), updated, driverID)

	c.JSON(http.StatusOK, gin.H{
		"order":          updated,
		"kafkaPublished": kafkaPublished,
		"eventId":        eventID,
	})
}

type CancelDispatchOrderRequest struct {
	DriverID *int64 `json:"driverId"`
	Reason   string `json:"reason"`
}

func (s *Server) CancelDispatchOrder(c *gin.Context) {
	orderID, ok := parseOrderIDParam(c)
	if !ok {
		return
	}

	var body CancelDispatchOrderRequest
	if c.Request.Body != nil {
		if err := c.ShouldBindJSON(&body); err != nil && !errors.Is(err, io.EOF) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid cancel payload"})
			return
		}
	}

	if s.dispatcher != nil {
		s.dispatcher.CancelOrderWithReason(orderID, body.DriverID, body.Reason)
	}

	c.JSON(http.StatusOK, gin.H{
		"cancelled": true,
		"orderId":   orderID,
	})
}

type DriverChatEventRequest struct {
	DriverID     int64                  `json:"driverId" binding:"required"`
	TrackingCode string                 `json:"trackingCode"`
	Type         string                 `json:"type" binding:"required"`
	ChatOpen     bool                   `json:"chatOpen"`
	ClosedReason string                 `json:"closedReason,omitempty"`
	Message      map[string]interface{} `json:"message,omitempty"`
}

func (s *Server) NotifyDriverChatEvent(c *gin.Context) {
	orderID, ok := parseOrderIDParam(c)
	if !ok {
		return
	}

	var body DriverChatEventRequest
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid chat-event payload"})
		return
	}

	delivered := false
	if s.hub != nil && body.DriverID > 0 {
		payload := map[string]interface{}{
			"type":         strings.TrimSpace(body.Type),
			"orderId":      orderID,
			"trackingCode": strings.TrimSpace(body.TrackingCode),
			"chatOpen":     body.ChatOpen,
		}
		if body.ClosedReason != "" {
			payload["closedReason"] = body.ClosedReason
		}
		if body.Message != nil {
			payload["message"] = body.Message
		}
		if err := s.hub.SendToDriver(body.DriverID, payload); err == nil {
			delivered = true
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"orderId":   orderID,
		"delivered": delivered,
	})
}

type ReturnInitiateRequest struct {
	ReturnFeeAmount *float64 `json:"returnFeeAmount"`
	ReturnReason    string   `json:"returnReason"`
}

func (s *Server) InitiateReturnOrder(c *gin.Context) {
	orderID, ok := parseOrderIDParam(c)
	if !ok {
		return
	}
	driverID := c.GetInt64("driverId")

	var body ReturnInitiateRequest
	if c.Request.Body != nil {
		if err := c.ShouldBindJSON(&body); err != nil && !errors.Is(err, io.EOF) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid return-initiate payload"})
			return
		}
	}

	fee := 0.0
	if body.ReturnFeeAmount != nil {
		if math.IsNaN(*body.ReturnFeeAmount) || math.IsInf(*body.ReturnFeeAmount, 0) || *body.ReturnFeeAmount < 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "returnFeeAmount must be >= 0"})
			return
		}
		fee = *body.ReturnFeeAmount
	}

	updated, err := s.backend.UpdateOrderStatus(c.Request.Context(), orderID, client.UpdateOrderStatusRequest{
		DriverID:        &driverID,
		Status:          "RETURNING",
		ReturnFeeAmount: &fee,
		ReturnReason:    strings.TrimSpace(body.ReturnReason),
	})
	if err != nil {
		writeBackendError(c, err)
		return
	}

	c.JSON(http.StatusOK, updated)
}

type ReturnCompleteRequest struct {
	PodPhotoUrl     string   `json:"podPhotoUrl"`
	PodSignatureUrl string   `json:"podSignatureUrl"`
	PodLatitude     *float64 `json:"podLatitude"`
	PodLongitude    *float64 `json:"podLongitude"`
	PodReceiverName string   `json:"podReceiverName"`
	ReturnFeeAmount *float64 `json:"returnFeeAmount"`
}

func (s *Server) CompleteReturnOrder(c *gin.Context) {
	orderID, ok := parseOrderIDParam(c)
	if !ok {
		return
	}
	driverID := c.GetInt64("driverId")

	var body ReturnCompleteRequest
	if c.Request.Body != nil {
		if err := c.ShouldBindJSON(&body); err != nil && !errors.Is(err, io.EOF) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid return-complete payload"})
			return
		}
	}

	if body.ReturnFeeAmount != nil {
		if math.IsNaN(*body.ReturnFeeAmount) || math.IsInf(*body.ReturnFeeAmount, 0) || *body.ReturnFeeAmount < 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "returnFeeAmount must be >= 0"})
			return
		}
	}

	updated, err := s.backend.UpdateOrderStatus(c.Request.Context(), orderID, client.UpdateOrderStatusRequest{
		DriverID:        &driverID,
		Status:          "RETURNED",
		PodPhotoUrl:     body.PodPhotoUrl,
		PodSignatureUrl: body.PodSignatureUrl,
		PodLatitude:     body.PodLatitude,
		PodLongitude:    body.PodLongitude,
		PodReceiverName: body.PodReceiverName,
		ReturnFeeAmount: body.ReturnFeeAmount,
	})
	if err != nil {
		// Do NOT emit Kafka event on 403/409/error
		writeBackendError(c, err)
		return
	}

	kafkaPublished, eventID := s.publishOrderCompletedEvent(c.Request.Context(), updated, driverID)

	c.JSON(http.StatusOK, gin.H{
		"order":          updated,
		"kafkaPublished": kafkaPublished,
		"eventId":        eventID,
	})
}

func (s *Server) publishOrderCompletedEvent(ctx context.Context, updated *client.InternalOrderDto, driverID int64) (bool, string) {
	commission := updated.DriverCommissionAmount
	if commission <= 0 && updated.ShippingFee > 0 {
		commission = math.Round(updated.ShippingFee * 0.20)
	}
	driverNet := updated.ShippingFee - commission
	if driverNet < 0 {
		driverNet = 0
	}

	paymentMethod := updated.PaymentMethod
	if paymentMethod == "" {
		paymentMethod = "CASH"
	}

	evt := kafka.OrderCompletedEvent{
		EventID:                fmt.Sprintf("evt-order-%d-%d", updated.OrderID, time.Now().UnixMilli()),
		OrderID:                updated.OrderID,
		TrackingCode:           updated.TrackingCode,
		DriverID:               driverID,
		ShippingFee:            updated.ShippingFee,
		DriverCommissionAmount: commission,
		DriverNetAmount:        driverNet,
		PaymentMethod:          paymentMethod,
		CompletedAt:            time.Now().UTC().Format(time.RFC3339),
	}

	kafkaPublished := false
	if s.publisher != nil {
		if pubErr := s.publisher.PublishOrderCompleted(ctx, evt); pubErr != nil {
			log.Printf("failed to publish instant-order-completed for order %d: %v", updated.OrderID, pubErr)
		} else {
			kafkaPublished = true
		}
	}
	return kafkaPublished, evt.EventID
}

func (s *Server) requireInternalSecret() gin.HandlerFunc {
	return func(c *gin.Context) {
		provided := c.GetHeader("X-Internal-Secret")
		if len(provided) == 0 || subtle.ConstantTimeCompare([]byte(provided), []byte(s.internalSecret)) != 1 {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "invalid X-Internal-Secret"})
			return
		}
		c.Next()
	}
}

func (s *Server) requireDriverJWT() gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := strings.TrimSpace(c.GetHeader("Authorization"))
		token := ""
		if strings.HasPrefix(strings.ToLower(authHeader), "bearer ") {
			token = strings.TrimSpace(authHeader[7:])
		}
		claims, err := s.jwtValidator.ValidateInstantDriverToken(token)
		if err != nil {
			status := http.StatusUnauthorized
			if errors.Is(err, auth.ErrInsufficientRole) {
				status = http.StatusForbidden
			}
			c.AbortWithStatusJSON(status, gin.H{"error": err.Error()})
			return
		}
		c.Set("driverId", claims.UserID)
		c.Set("username", claims.Subject)
		c.Next()
	}
}

func parseOrderIDParam(c *gin.Context) (int64, bool) {
	id, err := strconv.ParseInt(c.Param("orderId"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid orderId"})
		return 0, false
	}
	return id, true
}

func writeBackendError(c *gin.Context, err error) {
	var be *client.BackendError
	if errors.As(err, &be) {
		c.JSON(be.StatusCode, gin.H{"error": be.Message})
		return
	}
	c.JSON(http.StatusBadGateway, gin.H{"error": err.Error()})
}

func validCoords(lat, lng float64) bool {
	if math.IsNaN(lat) || math.IsNaN(lng) || math.IsInf(lat, 0) || math.IsInf(lng, 0) {
		return false
	}
	if lat < -90 || lat > 90 || lng < -180 || lng > 180 {
		return false
	}
	if math.Abs(lat) < 1e-4 && math.Abs(lng) < 1e-4 {
		return false
	}
	return true
}

const (
	demandCellDegrees        = 0.018
	demandZoneRadiusMeters   = 1000.0
	defaultHotspotRadiusKm   = 20.0
	maxDriverHotspotRadiusKm = 100.0
)

type DemandZoneSummary struct {
	ZoneID                string  `json:"zoneId"`
	CenterLat             float64 `json:"centerLat"`
	CenterLng             float64 `json:"centerLng"`
	RadiusMeters          float64 `json:"radiusMeters"`
	WaitingOrders         int     `json:"waitingOrders"`
	OnlineDrivers         int     `json:"onlineDrivers"`
	DemandRatio           float64 `json:"demandRatio"`
	RecommendedMultiplier float64 `json:"recommendedMultiplier"`
	Intensity             string  `json:"intensity"`
}

type DemandZonesResponse struct {
	GeneratedAt        string              `json:"generatedAt"`
	TotalWaitingOrders int                 `json:"totalWaitingOrders"`
	TotalOnlineDrivers int                 `json:"totalOnlineDrivers"`
	Zones              []DemandZoneSummary `json:"zones"`
}

func (s *Server) GetDemandZones(c *gin.Context) {
	zones, totalWaiting, totalDrivers, err := s.computeDemandZones(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, DemandZonesResponse{
		GeneratedAt:        time.Now().UTC().Format(time.RFC3339),
		TotalWaitingOrders: totalWaiting,
		TotalOnlineDrivers: totalDrivers,
		Zones:              zones,
	})
}

func (s *Server) GetDriverHotspots(c *gin.Context) {
	driverID := c.GetInt64("driverId")
	lat, err1 := strconv.ParseFloat(c.Query("lat"), 64)
	lng, err2 := strconv.ParseFloat(c.Query("lng"), 64)
	radiusKm, errR := strconv.ParseFloat(c.Query("radiusKm"), 64)
	if errR != nil || math.IsNaN(radiusKm) || math.IsInf(radiusKm, 0) || radiusKm <= 0 {
		radiusKm = defaultHotspotRadiusKm
	} else if radiusKm > maxDriverHotspotRadiusKm {
		radiusKm = maxDriverHotspotRadiusKm
	}

	if err1 != nil || err2 != nil || !validCoords(lat, lng) {
		if s.hub != nil && driverID > 0 {
			if loc, ok, err := s.hub.GetDriverLocation(c.Request.Context(), driverID); err == nil && ok && loc != nil {
				lat = loc.Lat
				lng = loc.Lng
				err1, err2 = nil, nil
			}
		}
	}
	if err1 != nil || err2 != nil || !validCoords(lat, lng) {
		lat = 21.0285
		lng = 105.8542
	}

	zones, _, _, err := s.computeDemandZones(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"error": err.Error()})
		return
	}

	filtered := make([]DemandZoneSummary, 0, len(zones))
	for _, z := range zones {
		if z.Intensity != "HIGH" && z.Intensity != "SURGE" {
			continue
		}
		if routing.HaversineKm(lat, lng, z.CenterLat, z.CenterLng) <= radiusKm {
			filtered = append(filtered, z)
		}
	}

	c.JSON(http.StatusOK, gin.H{"zones": filtered})
}

func (s *Server) computeDemandZones(ctx context.Context) ([]DemandZoneSummary, int, int, error) {
	store := s.resolveGeoStore()
	if store == nil {
		return []DemandZoneSummary{}, 0, 0, nil
	}

	waitingOrders, err := store.ListActiveWaitingOrdersWithCoords(ctx)
	if err != nil {
		return nil, 0, 0, err
	}
	onlineDrivers, err := store.ListActiveOnlineDriversWithCoords(ctx)
	if err != nil {
		return nil, 0, 0, err
	}

	zones := aggregateDemandZones(waitingOrders, onlineDrivers)
	return zones, len(waitingOrders), len(onlineDrivers), nil
}

type gridCellKey struct {
	latIdx int64
	lngIdx int64
}

type gridCellStats struct {
	latSum        float64
	lngSum        float64
	waitingOrders int
	onlineDrivers int
}

func aggregateDemandZones(waitingOrders, onlineDrivers []geo.GeoCoord) []DemandZoneSummary {
	cells := make(map[gridCellKey]*gridCellStats)

	getCell := func(lat, lng float64) (gridCellKey, *gridCellStats, bool) {
		if !validCoords(lat, lng) {
			return gridCellKey{}, nil, false
		}
		k := gridCellKey{
			latIdx: int64(math.Floor(lat / demandCellDegrees)),
			lngIdx: int64(math.Floor(lng / demandCellDegrees)),
		}
		st, ok := cells[k]
		if !ok {
			st = &gridCellStats{}
			cells[k] = st
		}
		return k, st, true
	}

	for _, o := range waitingOrders {
		if _, st, ok := getCell(o.Lat, o.Lng); ok {
			st.latSum += o.Lat
			st.lngSum += o.Lng
			st.waitingOrders++
		}
	}
	for _, d := range onlineDrivers {
		if _, st, ok := getCell(d.Lat, d.Lng); ok {
			st.onlineDrivers++
		}
	}

	zones := make([]DemandZoneSummary, 0, len(cells))
	for k, st := range cells {
		if st.waitingOrders <= 0 {
			continue
		}
		centerLat := math.Round((st.latSum/float64(st.waitingOrders))*1e6) / 1e6
		centerLng := math.Round((st.lngSum/float64(st.waitingOrders))*1e6) / 1e6
		if !validCoords(centerLat, centerLng) {
			continue
		}

		denom := math.Max(float64(st.onlineDrivers), 1.0)
		ratio := math.Round((float64(st.waitingOrders)/denom)*100) / 100
		if math.IsNaN(ratio) || math.IsInf(ratio, 0) {
			ratio = 0
		}

		intensity, multiplier := classifyDemandZone(st.waitingOrders, ratio)
		zones = append(zones, DemandZoneSummary{
			ZoneID:                fmt.Sprintf("zone_%d_%d", k.latIdx, k.lngIdx),
			CenterLat:             centerLat,
			CenterLng:             centerLng,
			RadiusMeters:          demandZoneRadiusMeters,
			WaitingOrders:         st.waitingOrders,
			OnlineDrivers:         st.onlineDrivers,
			DemandRatio:           ratio,
			RecommendedMultiplier: multiplier,
			Intensity:             intensity,
		})
	}

	sort.Slice(zones, func(i, j int) bool {
		if zones[i].DemandRatio != zones[j].DemandRatio {
			return zones[i].DemandRatio > zones[j].DemandRatio
		}
		if zones[i].WaitingOrders != zones[j].WaitingOrders {
			return zones[i].WaitingOrders > zones[j].WaitingOrders
		}
		return zones[i].ZoneID < zones[j].ZoneID
	})

	return zones
}

func classifyDemandZone(waitingOrders int, demandRatio float64) (string, float64) {
	if waitingOrders >= 4 || demandRatio >= 3.0 {
		switch {
		case demandRatio >= 5.0 || waitingOrders >= 8:
			return "SURGE", 1.5
		case demandRatio >= 4.0 || waitingOrders >= 6:
			return "SURGE", 1.4
		default:
			return "SURGE", 1.3
		}
	}
	if waitingOrders >= 2 || demandRatio >= 2.0 {
		if demandRatio >= 2.5 || waitingOrders >= 3 {
			return "HIGH", 1.3
		}
		return "HIGH", 1.2
	}
	return "NORMAL", 1.0
}
