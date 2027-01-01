package client

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

type BackendClient interface {
	CheckDriverEligibility(ctx context.Context, driverID int64, shippingFee float64) (*DriverEligibilityResponse, error)
	GetDriverRatings(ctx context.Context, driverIDs []int64) (map[int64]DriverRatingStats, error)
	AssignOrder(ctx context.Context, orderID, driverID int64) (*InternalOrderDto, error)
	UpdateOrderStatus(ctx context.Context, orderID int64, req UpdateOrderStatusRequest) (*InternalOrderDto, error)
	GetOrder(ctx context.Context, orderID int64) (*InternalOrderDto, error)
	GetSearchingOrders(ctx context.Context) ([]InternalOrderDto, error)
	DriverCancelOrder(ctx context.Context, orderID int64, req DriverCancelOrderRequest) (*DriverCancelOrderResponse, error)
}

type DriverRatingStats struct {
	DriverID      int64   `json:"driverId"`
	AverageRating float64 `json:"averageRating"`
	RatingCount   int64   `json:"ratingCount"`
}

type BackendError struct {
	StatusCode int
	Message    string
}

func (e *BackendError) Error() string {
	return fmt.Sprintf("backend error (%d): %s", e.StatusCode, e.Message)
}

type DriverEligibilityResponse struct {
	Eligible                bool    `json:"eligible"`
	DriverID                int64   `json:"driverId"`
	FullName                string  `json:"fullName"`
	PhoneNumber             string  `json:"phoneNumber"`
	VehiclePlate            string  `json:"vehiclePlate"`
	AvailableBalance        float64 `json:"availableBalance"`
	RequiredCommission      float64 `json:"requiredCommission"`
	Reason                  string  `json:"reason"`
	DriverDailyCancelCount  int     `json:"driverDailyCancelCount"`
	DriverCancelLockedUntil string  `json:"driverCancelLockedUntil,omitempty"`
	ActiveOrderCount        int     `json:"activeOrderCount"`
	MaxActiveOrders         int     `json:"maxActiveOrders"`
	AverageRating           float64 `json:"averageRating"`
	RatingCount             int64   `json:"ratingCount"`
}

type InternalOrderDto struct {
	OrderID                int64   `json:"orderId"`
	TrackingCode           string  `json:"trackingCode"`
	ServiceType            string  `json:"serviceType"`
	SenderName             string  `json:"senderName"`
	SenderPhone            string  `json:"senderPhone"`
	SenderAddress          string  `json:"senderAddress"`
	SenderLat              float64 `json:"senderLat"`
	SenderLng              float64 `json:"senderLng"`
	ReceiverName           string  `json:"receiverName"`
	ReceiverPhone          string  `json:"receiverPhone"`
	ReceiverAddress        string  `json:"receiverAddress"`
	ReceiverLat            float64 `json:"receiverLat"`
	ReceiverLng            float64 `json:"receiverLng"`
	ItemName               string  `json:"itemName,omitempty"`
	ActualWeightGram       int     `json:"actualWeightGram,omitempty"`
	DistanceKm             float64 `json:"distanceKm"`
	ShippingFee            float64 `json:"shippingFee"`
	SurgeAmount            float64 `json:"surgeAmount"`
	TotalFee               float64 `json:"totalFee"`
	CodAmount              float64 `json:"codAmount"`
	PaymentParty           string  `json:"paymentParty"`
	PaymentMethod          string  `json:"paymentMethod"`
	DriverCommissionAmount float64 `json:"driverCommissionAmount"`
	InstantDriverID        *int64  `json:"instantDriverId"`
	InstantDispatchStatus  string  `json:"instantDispatchStatus"`
	CurrentStatus          string  `json:"currentStatus"`
	DriverCancelCount      int     `json:"driverCancelCount,omitempty"`
	DriverCancelReasons    string  `json:"driverCancelReasons,omitempty"`
	ReturnFeeAmount        float64 `json:"returnFeeAmount,omitempty"`
	ReturnReason           string  `json:"returnReason,omitempty"`
}

type DriverCancelOrderRequest struct {
	DriverID int64  `json:"driverId"`
	Reason   string `json:"reason"`
}

type DriverCancelOrderResponse struct {
	Order                   *InternalOrderDto `json:"order"`
	DriverID                int64             `json:"driverId"`
	DriverDailyCancelCount  int               `json:"driverDailyCancelCount"`
	DriverDailyCancelLimit  int               `json:"driverDailyCancelLimit"`
	DriverLocked            bool              `json:"driverLocked"`
	DriverCancelLockedUntil string            `json:"driverCancelLockedUntil,omitempty"`
	OrderAutoCancelled      bool              `json:"orderAutoCancelled"`
	OrderDriverCancelCount  int               `json:"orderDriverCancelCount"`
	Message                 string            `json:"message"`
}

type UpdateOrderStatusRequest struct {
	DriverID        *int64   `json:"driverId,omitempty"`
	Status          string   `json:"status"`
	PodPhotoUrl     string   `json:"podPhotoUrl,omitempty"`
	PodSignatureUrl string   `json:"podSignatureUrl,omitempty"`
	PodLatitude     *float64 `json:"podLatitude,omitempty"`
	PodLongitude    *float64 `json:"podLongitude,omitempty"`
	PodReceiverName string   `json:"podReceiverName,omitempty"`
	ReturnFeeAmount *float64 `json:"returnFeeAmount,omitempty"`
	ReturnReason    string   `json:"returnReason,omitempty"`
}

type apiResponse[T any] struct {
	Success bool   `json:"success"`
	Message string `json:"message"`
	Data    T      `json:"data"`
}

type HTTPBackendClient struct {
	baseURL        string
	internalSecret string
	httpClient     *http.Client
}

func NewHTTPBackendClient(baseURL, internalSecret string) *HTTPBackendClient {
	return &HTTPBackendClient{
		baseURL:        strings.TrimRight(baseURL, "/"),
		internalSecret: internalSecret,
		httpClient: &http.Client{
			Timeout: 5 * time.Second,
		},
	}
}

func (c *HTTPBackendClient) CheckDriverEligibility(ctx context.Context, driverID int64, shippingFee float64) (*DriverEligibilityResponse, error) {
	url := fmt.Sprintf("%s/api/v1/internal/dispatch/drivers/%d/eligibility?shippingFee=%.2f", c.baseURL, driverID, shippingFee)
	var out DriverEligibilityResponse
	if err := c.doJSON(ctx, http.MethodGet, url, nil, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *HTTPBackendClient) GetDriverRatings(ctx context.Context, driverIDs []int64) (map[int64]DriverRatingStats, error) {
	out := make(map[int64]DriverRatingStats)
	if len(driverIDs) == 0 {
		return out, nil
	}
	parts := make([]string, 0, len(driverIDs))
	for _, id := range driverIDs {
		if id > 0 {
			parts = append(parts, fmt.Sprintf("%d", id))
		}
	}
	if len(parts) == 0 {
		return out, nil
	}
	url := fmt.Sprintf("%s/api/v1/internal/dispatch/drivers/ratings?driverIds=%s", c.baseURL, strings.Join(parts, ","))
	if err := c.doJSON(ctx, http.MethodGet, url, nil, &out); err != nil {
		return nil, err
	}
	return out, nil
}

func (c *HTTPBackendClient) AssignOrder(ctx context.Context, orderID, driverID int64) (*InternalOrderDto, error) {
	url := fmt.Sprintf("%s/api/v1/internal/dispatch/orders/%d/assign", c.baseURL, orderID)
	body := map[string]int64{"driverId": driverID}
	var out InternalOrderDto
	if err := c.doJSON(ctx, http.MethodPost, url, body, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *HTTPBackendClient) UpdateOrderStatus(ctx context.Context, orderID int64, req UpdateOrderStatusRequest) (*InternalOrderDto, error) {
	url := fmt.Sprintf("%s/api/v1/internal/dispatch/orders/%d/status", c.baseURL, orderID)
	var out InternalOrderDto
	if err := c.doJSON(ctx, http.MethodPost, url, req, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *HTTPBackendClient) GetOrder(ctx context.Context, orderID int64) (*InternalOrderDto, error) {
	url := fmt.Sprintf("%s/api/v1/internal/dispatch/orders/%d", c.baseURL, orderID)
	var out InternalOrderDto
	if err := c.doJSON(ctx, http.MethodGet, url, nil, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *HTTPBackendClient) GetSearchingOrders(ctx context.Context) ([]InternalOrderDto, error) {
	url := fmt.Sprintf("%s/api/v1/internal/dispatch/orders/searching", c.baseURL)
	var out []InternalOrderDto
	if err := c.doJSON(ctx, http.MethodGet, url, nil, &out); err != nil {
		return nil, err
	}
	return out, nil
}

func (c *HTTPBackendClient) DriverCancelOrder(ctx context.Context, orderID int64, req DriverCancelOrderRequest) (*DriverCancelOrderResponse, error) {
	url := fmt.Sprintf("%s/api/v1/internal/dispatch/orders/%d/driver-cancel", c.baseURL, orderID)
	var out DriverCancelOrderResponse
	if err := c.doJSON(ctx, http.MethodPost, url, req, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *HTTPBackendClient) doJSON(ctx context.Context, method, url string, payload any, target any) error {
	var bodyReader io.Reader
	if payload != nil {
		encoded, err := json.Marshal(payload)
		if err != nil {
			return err
		}
		bodyReader = bytes.NewReader(encoded)
	}

	req, err := http.NewRequestWithContext(ctx, method, url, bodyReader)
	if err != nil {
		return err
	}
	req.Header.Set("X-Internal-Secret", c.internalSecret)
	if payload != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	req.Header.Set("Accept", "application/json")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	rawBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return err
	}

	if resp.StatusCode >= 400 {
		msg := strings.TrimSpace(string(rawBody))
		var envelope apiResponse[json.RawMessage]
		if jsonErr := json.Unmarshal(rawBody, &envelope); jsonErr == nil && envelope.Message != "" {
			msg = envelope.Message
		}
		return &BackendError{
			StatusCode: resp.StatusCode,
			Message:    msg,
		}
	}

	if target == nil {
		return nil
	}

	// Support both ApiResponse<T> envelope and direct JSON T
	var envelope apiResponse[json.RawMessage]
	if err := json.Unmarshal(rawBody, &envelope); err == nil && len(envelope.Data) > 0 && string(envelope.Data) != "null" {
		if !envelope.Success && envelope.Message != "" {
			return &BackendError{StatusCode: http.StatusBadRequest, Message: envelope.Message}
		}
		return json.Unmarshal(envelope.Data, target)
	}
	if err := json.Unmarshal(rawBody, &envelope); err == nil && !envelope.Success && envelope.Message != "" {
		return &BackendError{StatusCode: http.StatusBadRequest, Message: envelope.Message}
	}

	return json.Unmarshal(rawBody, target)
}
