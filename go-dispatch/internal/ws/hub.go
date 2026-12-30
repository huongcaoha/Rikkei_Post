package ws

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/gorilla/websocket"

	"rkp-go-dispatch/internal/auth"
	"rkp-go-dispatch/internal/geo"
)

const (
	writeWait  = 10 * time.Second
	pongWait   = 60 * time.Second
	pingPeriod = 25 * time.Second
)

type DriverHub interface {
	IsDriverConnected(driverID int64) bool
	SendToDriver(driverID int64, payload any) error
	Broadcast(payload any)
}

type OfferResponseHandler func(driverID, orderID int64, accepted bool)
type LocationUpdateHandler func(driverID int64, lat, lng float64)

type IncomingMessage struct {
	Type     string  `json:"type"`
	Lat      float64 `json:"lat"`
	Lng      float64 `json:"lng"`
	Online   *bool   `json:"online,omitempty"`
	OrderID  int64   `json:"orderId"`
	Accepted bool    `json:"accepted"`
}

type OrderOfferMessage struct {
	Type                   string  `json:"type"`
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
	ShippingFee            float64 `json:"shippingFee"`
	CodAmount              float64 `json:"codAmount"`
	PaymentParty           string  `json:"paymentParty"`
	DriverCommissionAmount float64 `json:"driverCommissionAmount"`
	DriverNetAmount        float64 `json:"driverNetAmount"`
	PaymentMethod          string  `json:"paymentMethod"`
	TimeoutSeconds         int     `json:"timeoutSeconds"`
	ExpiresAt              string  `json:"expiresAt"`
}

type OfferStatusMessage struct {
	Type         string             `json:"type"`
	OrderID      int64              `json:"orderId"`
	TrackingCode string             `json:"trackingCode,omitempty"`
	Reason       string             `json:"reason,omitempty"`
	Order        *OrderOfferMessage `json:"order,omitempty"`
}

type driverConn struct {
	driverID int64
	conn     *websocket.Conn
	send     chan []byte
	closeMu  sync.Mutex
	closed   bool
}

func (dc *driverConn) closeSend() {
	dc.closeMu.Lock()
	defer dc.closeMu.Unlock()
	if !dc.closed {
		dc.closed = true
		close(dc.send)
	}
}

type Hub struct {
	mu               sync.RWMutex
	drivers          map[int64]*driverConn
	geoStore         geo.Store
	jwtValidator     *auth.JWTValidator
	onOfferResp      OfferResponseHandler
	onLocationUpdate LocationUpdateHandler
	upgrader         websocket.Upgrader
}

func NewHub(geoStore geo.Store, jwtValidator *auth.JWTValidator) *Hub {
	return &Hub{
		drivers:      make(map[int64]*driverConn),
		geoStore:     geoStore,
		jwtValidator: jwtValidator,
		upgrader: websocket.Upgrader{
			ReadBufferSize:  1024,
			WriteBufferSize: 1024,
			CheckOrigin: func(r *http.Request) bool {
				return true
			},
		},
	}
}

func (h *Hub) SetOfferResponseHandler(fn OfferResponseHandler) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.onOfferResp = fn
}

func (h *Hub) SetLocationUpdateHandler(fn LocationUpdateHandler) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.onLocationUpdate = fn
}

func (h *Hub) IsDriverConnected(driverID int64) bool {
	h.mu.RLock()
	defer h.mu.RUnlock()
	_, ok := h.drivers[driverID]
	return ok
}

func (h *Hub) SendToDriver(driverID int64, payload any) error {
	encoded, err := json.Marshal(payload)
	if err != nil {
		return err
	}

	h.mu.RLock()
	dc, ok := h.drivers[driverID]
	h.mu.RUnlock()
	if !ok {
		return errors.New("driver not connected")
	}

	dc.closeMu.Lock()
	defer dc.closeMu.Unlock()
	if dc.closed {
		return errors.New("driver connection closed")
	}

	select {
	case dc.send <- encoded:
		return nil
	default:
		return errors.New("driver send buffer full")
	}
}

func (h *Hub) Broadcast(payload any) {
	encoded, err := json.Marshal(payload)
	if err != nil {
		return
	}

	h.mu.RLock()
	targets := make([]*driverConn, 0, len(h.drivers))
	for _, dc := range h.drivers {
		targets = append(targets, dc)
	}
	h.mu.RUnlock()

	for _, dc := range targets {
		dc.closeMu.Lock()
		if !dc.closed {
			select {
			case dc.send <- encoded:
			default:
			}
		}
		dc.closeMu.Unlock()
	}
}

func (h *Hub) ServeWS(c *gin.Context) {
	token := extractToken(c)
	claims, err := h.jwtValidator.ValidateInstantDriverToken(token)
	if err != nil {
		status := http.StatusUnauthorized
		if errors.Is(err, auth.ErrInsufficientRole) {
			status = http.StatusForbidden
		}
		c.JSON(status, gin.H{"error": err.Error()})
		return
	}

	conn, err := h.upgrader.Upgrade(c.Writer, c.Request, nil)
	if err != nil {
		log.Printf("ws upgrade failed for driver %d: %v", claims.UserID, err)
		return
	}

	dc := &driverConn{
		driverID: claims.UserID,
		conn:     conn,
		send:     make(chan []byte, 64),
	}

	h.register(dc)
	go h.writePump(dc)
	h.readPump(dc)
}

func (h *Hub) register(dc *driverConn) {
	h.mu.Lock()
	old, exists := h.drivers[dc.driverID]
	h.drivers[dc.driverID] = dc
	h.mu.Unlock()

	if exists && old != nil {
		old.closeSend()
		_ = old.conn.Close()
	}
}

func (h *Hub) unregister(dc *driverConn) {
	h.mu.Lock()
	if current, ok := h.drivers[dc.driverID]; ok && current == dc {
		delete(h.drivers, dc.driverID)
	}
	h.mu.Unlock()
	dc.closeSend()
	_ = dc.conn.Close()
}

func (h *Hub) readPump(dc *driverConn) {
	defer h.unregister(dc)

	dc.conn.SetReadLimit(65536)
	_ = dc.conn.SetReadDeadline(time.Now().Add(pongWait))
	dc.conn.SetPongHandler(func(string) error {
		return dc.conn.SetReadDeadline(time.Now().Add(pongWait))
	})

	for {
		_, data, err := dc.conn.ReadMessage()
		if err != nil {
			break
		}

		var msg IncomingMessage
		if jsonErr := json.Unmarshal(data, &msg); jsonErr != nil {
			continue
		}

		switch strings.ToUpper(strings.TrimSpace(msg.Type)) {
		case "GPS_PING":
			h.handleGPSPing(dc.driverID, msg)
		case "OFFER_RESPONSE":
			h.mu.RLock()
			handler := h.onOfferResp
			h.mu.RUnlock()
			if handler != nil && msg.OrderID > 0 {
				handler(dc.driverID, msg.OrderID, msg.Accepted)
			}
		}
	}
}

func (h *Hub) handleGPSPing(driverID int64, msg IncomingMessage) {
	if h.geoStore == nil {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	if msg.Online != nil && !*msg.Online {
		if err := h.geoStore.RemoveDriver(ctx, driverID); err != nil {
			log.Printf("remove driver %d failed: %v", driverID, err)
		}
		return
	}

	if msg.Lat < -90 || msg.Lat > 90 || msg.Lng < -180 || msg.Lng > 180 {
		return
	}
	if err := h.geoStore.UpdateDriverLocation(ctx, driverID, msg.Lat, msg.Lng); err != nil {
		log.Printf("update driver %d location failed: %v", driverID, err)
		return
	}

	h.mu.RLock()
	locHandler := h.onLocationUpdate
	h.mu.RUnlock()
	if locHandler != nil {
		go locHandler(driverID, msg.Lat, msg.Lng)
	}
}

func (h *Hub) writePump(dc *driverConn) {
	ticker := time.NewTicker(pingPeriod)
	defer func() {
		ticker.Stop()
		_ = dc.conn.Close()
	}()

	for {
		select {
		case message, ok := <-dc.send:
			_ = dc.conn.SetWriteDeadline(time.Now().Add(writeWait))
			if !ok {
				_ = dc.conn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}
			if err := dc.conn.WriteMessage(websocket.TextMessage, message); err != nil {
				return
			}
		case <-ticker.C:
			_ = dc.conn.SetWriteDeadline(time.Now().Add(writeWait))
			if err := dc.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}

func (h *Hub) GetDriverLocation(ctx context.Context, driverID int64) (*geo.DriverCandidate, bool, error) {
	if h == nil || h.geoStore == nil {
		return nil, false, nil
	}
	return h.geoStore.GetDriverLocation(ctx, driverID)
}

func (h *Hub) GeoStore() geo.Store {
	if h == nil {
		return nil
	}
	return h.geoStore
}

func extractToken(c *gin.Context) string {
	authHeader := strings.TrimSpace(c.GetHeader("Authorization"))
	if strings.HasPrefix(strings.ToLower(authHeader), "bearer ") {
		return strings.TrimSpace(authHeader[7:])
	}
	return strings.TrimSpace(c.Query("token"))
}
