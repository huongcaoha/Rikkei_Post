# RIKKEI_POST — GO DISPATCH MICROSERVICE (`go-dispatch/`)

> **Động cơ Điều phối Giao hàng Hỏa tốc Thời gian thực, Định vị Redis GEO, Bản đồ Tuyến đường OSRM, WebSocket Tài xế & Khóa Bi quan Phân tán (Go 1.23)**

---

## 1. Kiến trúc & Trách nhiệm Cốt lõi
`go-dispatch/` là microservice hiệu năng cao viết bằng **Go 1.23** chuyên trách bài toán điều phối đơn Hỏa tốc độ trễ mili-giây:

- **`internal/geo` (`redis_geo.go`)**:
  - Lưu vị trí trực tuyến của tài xế trên **Redis GEO** kèm khóa Heartbeat TTL tự dọn tài xế mất kết nối.
  - Quản lý hàng đợi đơn chờ khu vực (`WaitingOrdersGeoKey`) hỗ trợ tìm kiếm đơn chờ theo tọa độ và khoảng cách (`GEOSEARCH`).
  - **Khóa bi quan phân tán (Distributed Pessimistic Lock)**: `AcquireOrderLock` (`SET dispatch:lock:order:{id} owner NX PX 5000`) và `ReleaseOrderLock` (Lua script xóa nguyên tử), chặn đứng hoàn toàn tình huống nhiều tài xế bấm nhận cùng 1 đơn trong cùng 1 mili-giây.
- **`internal/dispatch` (`matcher.go`)**:
  - **Tìm kiếm mở rộng bán kính (`3km → 5km → 10km`)** kết hợp vòng lặp thử lại thông minh.
  - **Xác nhận 20 giây bắt buộc (`ORDER_OFFER`)**: mọi đơn bắn tới tài xế (kể cả khi tài xế mới di chuyển vào vùng có đơn chờ thông qua `OnDriverLocationUpdate` → `offerWaitingOrder`) đều yêu cầu tài xế xem thông tin hàng hóa/cân nặng và bấm xác nhận trong 20s; nếu từ chối hoặc hết giờ sẽ ghi cooldown cho tài xế đó và chuyển cho tài xế khác.
  - **Danh sách đơn chờ Radar**: khi chưa có tài xế nhận trong bán kính 3km đầu tiên, đơn được đồng bộ lên bản đồ Radar để các tài xế ở xa hơn có thể xem và chủ động bấm nhận (`ClaimWaitingOrder`).
  - **Điều phối lại khi Tài xế hủy đơn (`HandleDriverCancelledOrder`)**: đặt cooldown để không bắn lặp lại cho tài xế vừa hủy; nếu tài xế chạm ngưỡng hủy lần thứ 6 trong ngày sẽ gỡ khỏi Redis GEO và bắn sự kiện `DRIVER_LOCKED`; nếu đơn chưa vượt quá 5 lần hủy sẽ tự động đưa lại vào luồng tìm tài xế mới.
- **`internal/ws` (`hub.go`)**:
  - Quản lý kết nối WebSocket `/ws/driver` xác thực bằng JWT `ROLE_INSTANT_DRIVER`.
  - Nhận `GPS_PING` liên tục 3s/lần (kể cả từ tiến trình chạy ngầm khi tắt màn hình) và phản hồi `OFFER_RESPONSE`.
- **`internal/routing` (`osrm.go`)**:
  - Truy vấn lộ trình đường bộ thực tế và polyline từ **OSRM**, tự động fallback sang công thức `Haversine × 1.3` khi mạng ngoại tuyến.
- **`internal/kafka` (`producer.go`)**:
  - Phát sự kiện hoàn tất đơn hàng vào topic `instant-order-completed` để Spring Boot xử lý quyết toán ví tự động.

---

## 2. Cấu trúc Thư mục
```text
go-dispatch/
├── cmd/server/main.go             # Điểm khởi chạy HTTP + WS Server (:8085)
├── internal/
│   ├── auth/                      # Giải mã & xác thực JWT tương thích Spring Boot Base64 Secret
│   ├── client/                    # HTTP Client gọi sang Spring Boot Internal Dispatch API
│   ├── config/                    # Đọc cấu hình từ biến môi trường
│   ├── dispatch/                  # Thuật toán Matcher, 20s Offer, Waiting Pool, Pessimistic Lock
│   ├── geo/                       # Redis GEO & Distributed Lock Store
│   ├── handler/                   # Gin REST Endpoints (/health, /dispatch/*, /driver/*, /internal/*)
│   ├── kafka/                     # Kafka Event Producer
│   ├── routing/                   # OSRM Polyline & Distance Client
│   └── ws/                        # Gorilla WebSocket Hub cho tài xế trực tuyến
└── Dockerfile
```

---

## 3. Khởi chạy & Kiểm thử

### Chạy trực tiếp trên máy Host
```powershell
cd go-dispatch
$env:PORT="8085"
$env:REDIS_ADDR="localhost:6379"
$env:REDIS_PASSWORD="rkp_redis_2026"
$env:KAFKA_BROKERS="localhost:9092"
$env:BACKEND_BASE_URL="http://localhost:8080"
$env:OSRM_BASE_URL="https://router.project-osrm.org"
go run ./cmd/server
```

### Chạy Unit Tests & Concurrency Race Tests
```powershell
cd go-dispatch
go test -count=1 -v ./...
```
