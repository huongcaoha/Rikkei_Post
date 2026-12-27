# TÀI LIỆU THIẾT KẾ KIẾN TRÚC HỆ THỐNG (ARCHITECTURE DESIGN v4.0)
## NỀN TẢNG POLYGLOT MICROSERVICES RIKKEI_POST (SPRING BOOT + GO DISPATCH + REACT + EXPO)

---

| **Thuộc tính** | **Nội dung** |
| :--- | :--- |
| **Dự án** | **Rikkei_Post** — Unified Hub-and-Spoke & Instant Delivery Platform |
| **Kiến trúc sư trưởng** | **Nguyễn Công Hưởng** |
| **Mô hình Kiến trúc** | **Polyglot Event-Driven Microservices** (Java 21 Spring Boot + Go 1.23 Gin/WS) |
| **Giao tiếp Thời gian thực** | Dual WebSocket: **STOMP over SockJS** (`:8080/ws-logistics`) & **Native Gorilla WS** (`:8085/ws/driver`) |
| **Hàng đợi Sự kiện & Cache** | **Apache Kafka 3.8 (KRaft Mode)** & **Redis 7 (GEO + Distributed Lock + Cache)** |
| **Định tuyến & Đám mây** | **OSRM Routing Engine**, **PayOS NAPAS 247**, **Cloudinary CDN**, **Cloudflare R2 S3** |
| **Cập nhật lần cuối** | **27/12/2026** |

---

## 1. SƠ ĐỒ KIẾN TRÚC PHÂN TẦNG POLYGLOT MICROSERVICES

```mermaid
flowchart LR
    subgraph Presentation["1. PRESENTATION LAYER"]
        Web["React 18 Web Portal<br/>39 Pages • AntD 5 • Leaflet"]
        DriverApp["Expo SDK 58 Driver App<br/>11 Screens • Foreground GPS<br/>expo-audio Looping Ringtone"]
    end

    subgraph Application["2. MICROSERVICES LAYER"]
        Spring["Spring Boot 3.3.5 (:8080)<br/>37 Controllers • 56 Entities<br/>OMS/WMS/TMS • Billing • CSKH • AI"]
        GoSvc["Go 1.23 Dispatch (:8085)<br/>Matcher 3-5-10km • 20s Offer<br/>Waiting Pool • Pessimistic Lock"]
    end

    subgraph DataAndMessaging["3. DATA, LOCKING & EVENT BUS"]
        Postgres[("PostgreSQL 15 (:5433)<br/>SELECT ... FOR UPDATE")]
        Redis[("Redis 7 (:6379)<br/>GEO • Offer Hash • SET NX")]
        Kafka[["Kafka 3.8 KRaft (:9092)<br/>instant-order-completed<br/>media-upload-tasks"]]
    end

    subgraph External["4. EXTERNAL CLOUD SERVICES"]
        OSRM["OSRM Router<br/>Polyline & Road Distance"]
        PayOS["PayOS API<br/>VietQR & Webhook"]
        Cloudinary["Cloudinary CDN<br/>POD, Docs & FaceID"]
        R2["Cloudflare R2<br/>Daily Encrypted DB Backups"]
    end

    Web <-->|"HTTPS + STOMP WS"| Spring
    Web <-->|"Live Tracking REST"| GoSvc
    DriverApp <-->|"HTTPS (Auth/eKYC/Wallet/Media)"| Spring
    DriverApp <-->|"WSS /ws/driver + Claim/Cancel"| GoSvc
    Spring <-->|"X-Internal-Secret REST"| GoSvc
    Spring <--> Postgres
    Spring <--> Redis
    GoSvc <--> Redis
    GoSvc --> Kafka
    Spring <--> Kafka
    Spring <--> PayOS
    Spring <--> Cloudinary
    Spring --> R2
    GoSvc --> OSRM
    Web --> OSRM
```

---

## 2. CÁC QUYẾT ĐỊNH KIẾN TRÚC TRỌNG YẾU (ARCHITECTURAL DECISIONS)

### 2.1. Tách Động cơ Điều phối Hỏa tốc sang Ngôn ngữ Go (`go-dispatch`)
- **Bài toán**: Điều phối Hỏa tốc đòi hỏi duy trì hàng nghìn kết nối WebSocket mở liên tục từ điện thoại tài xế, nhận `GPS_PING` mỗi 3 giây, truy vấn bán kính địa lý và đếm ngược phiên chào đơn 20s song song cho từng đơn hàng.
- **Giải pháp**: Sử dụng **Go 1.23** với Goroutines nhẹ (~2KB stack/goroutine) kết hợp **Redis GEO (`GEOSEARCH`)** cho phép xử lý hàng chục nghìn tọa độ tài xế và đơn chờ với mức tiêu thụ RAM dưới `50MB`, tách biệt hoàn toàn tải I/O thời gian thực khỏi dịch vụ nghiệp vụ tài chính/kho bãi trên Spring Boot.

### 2.2. Khóa Bi quan 2 Lớp Chống Race Condition (Double-Layer Pessimistic Locking)
Khi nhiều tài xế cùng vuốt thanh đơn chờ Radar và bấm **Nhận đơn** vào đúng cùng 1 mili-giây:
1. **Tầng 1 — Redis Distributed Lock (`go-dispatch/internal/geo/redis_geo.go`)**:
   - Thực thi `SET dispatch:lock:order:{orderId} {owner} NX PX 5000`.
   - Chỉ duy nhất 1 request giành được khóa và đi tiếp vào `AssignOrder`; các request đồng thời còn lại bị từ chối tức thì với mã `409 Conflict` mà không gây áp lực lên CSDL. Khóa được giải phóng an toàn qua Lua Script kiểm tra đúng `owner`.
2. **Tầng 2 — PostgreSQL `PESSIMISTIC_WRITE` (`backend/.../OrderRepository.java`)**:
   - `findByIdForUpdate` phát lệnh SQL `SELECT ... FROM orders WHERE id = ? FOR UPDATE` bên trong `@Transactional`, khóa dòng vật lý cho tới khi commit xong trạng thái `ASSIGNED`, bảo vệ toàn vẹn dữ liệu tuyệt đối ngay cả khi có nhiều instance dịch vụ gọi đồng thời.

### 2.3. Bất đồng bộ hóa Tác vụ Nặng bằng Apache Kafka KRaft
- **Upload Ảnh Chạy ngầm (`media-upload-tasks`)**:
  - `MediaController` (`/upload-async`, `/upload-base64-async`) kiểm tra định dạng ảnh, tính toán trước đường dẫn định danh `expectedUrl` trên Cloudinary, đẩy byte Base64 vào Kafka và trả kết quả HTTP ngay trong `< 20ms`.
  - `MediaUploadKafkaConsumer` tiêu thụ message ở hậu cảnh để đẩy dữ liệu thực lên Cloudinary CDN, mang lại cảm giác bấm chụp/gửi hồ sơ mượt tức thì trên di động.
- **Quyết toán Ví Tự động (`instant-order-completed`)**:
  - Ngay khi tài xế hoàn tất giao hàng (`DELIVERED`) hoặc hoàn trả Shop (`RETURNED`), `go-dispatch` bắn sự kiện sang Kafka để `InstantSettlementKafkaConsumer` bên Spring Boot thực thi khấu trừ 20% hoa hồng / cộng 80% doanh thu cước online có kiểm tra chống trùng (Idempotency).

### 2.4. Kiến trúc Di động Chạy ngầm & Đổ Chuông Liên tục (`mobile-driver`)
- **Foreground Location Service**: `expo-task-manager` + `expo-location` đăng ký dịch vụ nền Android giữ kết nối GPS và tự động kết nối lại WebSocket để đẩy `GPS_PING` ngay cả khi tài xế tắt màn hình điện thoại.
- **Background Audio & Wall-Clock Sync**: `expo-audio` cấu hình `shouldPlayInBackground: true` và `playsInSilentMode: true` phát lặp âm thanh `order_ringtone.wav` kèm rung máy liên tục; reducer `SYNC_CLOCK` tính thời gian còn lại dựa trên mốc `expiresAtMs` thực tế thay vì phụ thuộc bộ đếm JS dễ bị hệ điều hành tạm dừng.

### 2.5. Tối ưu Tốc độ Build Docker với BuildKit Cache Mounts
- Các `Dockerfile` của `backend` (Gradle cache mount `/root/.gradle`), `go-dispatch` (Go mod & build cache mount) và `frontend` (npm cache mount) được tối ưu phân tách layer phụ thuộc khỏi mã nguồn, rút ngắn thời gian build lại từ nhiều phút xuống chỉ còn vài chục giây.
