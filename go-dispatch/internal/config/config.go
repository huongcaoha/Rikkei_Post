package config

import (
	"os"
	"strconv"
	"strings"
)

type Config struct {
	Port                     string
	RedisAddr                string
	RedisPassword            string
	KafkaBrokers             []string
	KafkaTopicOrderCompleted string
	BackendBaseURL           string
	OSRMBaseURL              string
	AppJWTSecret             string
	InternalAPISecret        string
	OfferTimeoutSeconds      int
	MaxRetryRounds           int
	RetryBackoffSeconds      int
}

func Load() Config {
	brokersRaw := getEnv("KAFKA_BROKERS", "localhost:9092")
	var brokers []string
	for _, b := range strings.Split(brokersRaw, ",") {
		trimmed := strings.TrimSpace(b)
		if trimmed != "" {
			brokers = append(brokers, trimmed)
		}
	}
	if len(brokers) == 0 {
		brokers = []string{"localhost:9092"}
	}

	offerTimeout := 20
	if raw := strings.TrimSpace(os.Getenv("OFFER_TIMEOUT_SECONDS")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 {
			offerTimeout = parsed
		}
	}

	maxRetryRounds := 2
	if raw := strings.TrimSpace(os.Getenv("DISPATCH_MAX_RETRY_ROUNDS")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed >= 0 {
			maxRetryRounds = parsed
		}
	}

	retryBackoff := 5
	if raw := strings.TrimSpace(os.Getenv("DISPATCH_RETRY_BACKOFF_SECONDS")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed >= 0 {
			retryBackoff = parsed
		}
	}

	return Config{
		Port:                     getEnv("PORT", "8085"),
		RedisAddr:                getEnv("REDIS_ADDR", "localhost:6379"),
		RedisPassword:            getEnv("REDIS_PASSWORD", "rkp_redis_2026"),
		KafkaBrokers:             brokers,
		KafkaTopicOrderCompleted: getEnv("KAFKA_TOPIC_ORDER_COMPLETED", "instant-order-completed"),
		BackendBaseURL:           strings.TrimRight(getEnv("BACKEND_BASE_URL", "http://localhost:8080"), "/"),
		OSRMBaseURL:              strings.TrimRight(getEnv("OSRM_BASE_URL", "http://localhost:5000"), "/"),
		AppJWTSecret:             getEnv("APP_JWT_SECRET", "404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970"),
		InternalAPISecret:        getEnv("INTERNAL_API_SECRET", "rkp-internal-dispatch-secret-2026"),
		OfferTimeoutSeconds:      offerTimeout,
		MaxRetryRounds:           maxRetryRounds,
		RetryBackoffSeconds:      retryBackoff,
	}
}

func getEnv(key, fallback string) string {
	if val, ok := os.LookupEnv(key); ok {
		trimmed := strings.TrimSpace(val)
		if trimmed != "" {
			return trimmed
		}
	}
	return fallback
}
