package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/redis/go-redis/v9"

	"rkp-go-dispatch/internal/auth"
	"rkp-go-dispatch/internal/client"
	"rkp-go-dispatch/internal/config"
	"rkp-go-dispatch/internal/dispatch"
	"rkp-go-dispatch/internal/geo"
	"rkp-go-dispatch/internal/handler"
	"rkp-go-dispatch/internal/kafka"
	"rkp-go-dispatch/internal/routing"
	"rkp-go-dispatch/internal/ws"
)

func main() {
	cfg := config.Load()

	redisClient := redis.NewClient(&redis.Options{
		Addr:     cfg.RedisAddr,
		Password: cfg.RedisPassword,
		DB:       0,
	})
	defer func() {
		_ = redisClient.Close()
	}()

	pingCtx, pingCancel := context.WithTimeout(context.Background(), 3*time.Second)
	if err := redisClient.Ping(pingCtx).Err(); err != nil {
		log.Printf("warning: initial redis ping failed (%s): %v", cfg.RedisAddr, err)
	}
	pingCancel()

	jwtValidator := auth.NewJWTValidator(cfg.AppJWTSecret)
	geoStore := geo.NewRedisGeoStore(redisClient)
	osrmClient := routing.NewOSRMClient(cfg.OSRMBaseURL)
	backendClient := client.NewHTTPBackendClient(cfg.BackendBaseURL, cfg.InternalAPISecret)
	hub := ws.NewHub(geoStore, jwtValidator)
	matcher := dispatch.NewMatcher(
		geoStore,
		backendClient,
		hub,
		time.Duration(cfg.OfferTimeoutSeconds)*time.Second,
	)
	matcher.SetRetryConfig(cfg.MaxRetryRounds, time.Duration(cfg.RetryBackoffSeconds)*time.Second)
	hub.SetOfferResponseHandler(matcher.HandleOfferResponse)
	hub.SetLocationUpdateHandler(matcher.OnDriverLocationUpdate)

	syncStop := make(chan struct{})
	go func() {
		initCtx, initCancel := context.WithTimeout(context.Background(), 5*time.Second)
		matcher.SyncWaitingOrdersFromBackend(initCtx, true)
		initCancel()

		ticker := time.NewTicker(15 * time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-ticker.C:
				tCtx, tCancel := context.WithTimeout(context.Background(), 5*time.Second)
				matcher.SyncWaitingOrdersFromBackend(tCtx, true)
				tCancel()
			case <-syncStop:
				return
			}
		}
	}()
	defer close(syncStop)

	kafkaProducer := kafka.NewKafkaProducer(cfg.KafkaBrokers, cfg.KafkaTopicOrderCompleted)
	defer func() {
		_ = kafkaProducer.Close()
	}()

	srv := handler.NewServer(
		cfg.InternalAPISecret,
		jwtValidator,
		osrmClient,
		backendClient,
		matcher,
		kafkaProducer,
		hub,
	)
	srv.SetGeoStore(geoStore)

	httpServer := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           srv.SetupRouter(),
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		log.Printf("rkp-go-dispatch listening on :%s", cfg.Port)
		if err := httpServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("server failed: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := httpServer.Shutdown(shutdownCtx); err != nil {
		log.Printf("graceful shutdown error: %v", err)
	}
}
