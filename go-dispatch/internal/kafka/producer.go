package kafka

import (
	"context"
	"encoding/json"
	"errors"
	"strconv"
	"time"

	kafkago "github.com/segmentio/kafka-go"
)

type OrderCompletedEvent struct {
	EventID                string  `json:"eventId"`
	OrderID                int64   `json:"orderId"`
	TrackingCode           string  `json:"trackingCode"`
	DriverID               int64   `json:"driverId"`
	ShippingFee            float64 `json:"shippingFee"`
	DriverCommissionAmount float64 `json:"driverCommissionAmount"`
	DriverNetAmount        float64 `json:"driverNetAmount"`
	PaymentMethod          string  `json:"paymentMethod"`
	CompletedAt            string  `json:"completedAt"`
}

type EventPublisher interface {
	PublishOrderCompleted(ctx context.Context, evt OrderCompletedEvent) error
	Close() error
}

type KafkaProducer struct {
	writer *kafkago.Writer
}

func NewKafkaProducer(brokers []string, topic string) *KafkaProducer {
	writer := &kafkago.Writer{
		Addr:         kafkago.TCP(brokers...),
		Topic:        topic,
		Balancer:     &kafkago.LeastBytes{},
		RequiredAcks: kafkago.RequireOne,
		WriteTimeout: 5 * time.Second,
		ReadTimeout:  5 * time.Second,
	}
	return &KafkaProducer{writer: writer}
}

func (p *KafkaProducer) PublishOrderCompleted(ctx context.Context, evt OrderCompletedEvent) error {
	if p == nil || p.writer == nil {
		return errors.New("kafka producer not initialized")
	}

	payload, err := json.Marshal(evt)
	if err != nil {
		return err
	}

	return p.writer.WriteMessages(ctx, kafkago.Message{
		Key:   []byte(strconv.FormatInt(evt.OrderID, 10)),
		Value: payload,
	})
}

func (p *KafkaProducer) Close() error {
	if p == nil || p.writer == nil {
		return nil
	}
	return p.writer.Close()
}
