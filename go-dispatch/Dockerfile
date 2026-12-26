FROM golang:1.23-alpine AS builder

WORKDIR /app
RUN apk add --no-cache ca-certificates git

COPY go.mod go.sum* ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o /rkp-go-dispatch ./cmd/server

FROM alpine:3.20

WORKDIR /app
RUN apk add --no-cache ca-certificates tzdata

COPY --from=builder /rkp-go-dispatch /app/rkp-go-dispatch

EXPOSE 8085
ENTRYPOINT ["/app/rkp-go-dispatch"]
