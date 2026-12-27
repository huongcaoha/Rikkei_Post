# RIKKEI_POST — CORE BACKEND SERVICE (`backend/`)

> **Dịch vụ Lõi Nghiệp vụ Logistics, Định giá Động, Tài chính Ví PayOS, eKYC Chấm công, Khiếu nại CSKH & Trí tuệ Nhân tạo (Spring Boot 3.3.5 / Java 21)**

---

## 1. Tổng quan Vai trò
`backend/` là trái tim dữ liệu và nghiệp vụ của toàn bộ hệ sinh thái **Rikkei_Post**, quản lý **56 thực thể JPA (Code-First ORM)**, **37 REST Controllers** và **54 Repositories** trên PostgreSQL 15:
- **Phân quyền Đa vai trò (13+ RBAC Roles)**: `ROLE_ADMIN`, `ROLE_BRANCH_MANAGER`, `ROLE_POST_OFFICE_MANAGER`, `ROLE_WAREHOUSE_STAFF`, `ROLE_DISPATCHER`, `ROLE_TRUCK_DRIVER`, `ROLE_SHIPPER`, `ROLE_INSTANT_DRIVER`, `ROLE_SUPPORT`, `ROLE_ACCOUNTANT`, `ROLE_INVENTORY_MANAGER`, `ROLE_SECURITY_GUARD`, `ROLE_MERCHANT`.
- **Quản lý Đơn hàng Hợp nhất (`OrderController`, `OrderServiceImpl`)**: xử lý cả luồng bưu cục Hub-and-Spoke lẫn luồng Giao hàng Hỏa tốc (`INSTANT`), phát sự kiện STOMP WebSocket thời gian thực (`/topic/orders`, `/topic/orders/{trackingCode}`).
- **Định giá Động Hỏa tốc (`InstantPricingController`, `InstantPricingServiceImpl`)**: giá sàn tối thiểu **17.000 VNĐ** (`minFare = 17000`), cước cơ bản + đơn giá km và quy tắc phụ thu động (`WEATHER`, `HOLIDAY`, `PEAK_HOUR`, `CUSTOM`) theo hệ số nhân (`MULTIPLIER`) hoặc cộng cố định (`FIXED_ADD`).
- **Cổng Nội bộ Điều phối & Kiểm soát Hủy đơn (`InternalDispatchController`, `InternalDispatchServiceImpl`)**: xác thực bằng `X-Internal-Secret`, khóa bi quan cấp DB `@Lock(LockModeType.PESSIMISTIC_WRITE)` (`findByIdForUpdate`), xử lý hủy đơn vừa nhận (tự động hủy đơn khi `> 5` lần bị tài xế hủy; khóa tài xế đến `00:00` ngày mai ở lần hủy thứ 6 trong ngày và tự mở khóa qua ngày mới qua `DriverCancelLimitUtils`).
- **Ví Tài xế & Shop, PayOS VietQR & Quyết toán Tự động (`BillingController`, `InstantSettlementKafkaConsumer`)**: nạp tiền QR PayOS tự động cộng ví qua Webhook; lắng nghe Kafka `instant-order-completed` để tự động thu 20% hoa hồng công ty hoặc cộng 80% doanh thu cước online.
- **eKYC Khuôn mặt 2 bước & Chấm công (`AttendanceController`, `AttendanceServiceImpl`)**: sinh thử thách Liveness, tự động xoay chiều EXIF, cân bằng sáng Gamma/khử nhiễu cho môi trường thiếu sáng, đối chiếu hồ sơ FaceID.
- **Upload Ảnh Chạy ngầm qua Kafka lên Cloudinary (`MediaController`, `CloudinaryUploadService`, `MediaUploadKafkaProducer`/`Consumer`)**: hỗ trợ cả Multipart và Base64 JSON (`/api/v1/media/upload-base64-async`) phản hồi tức thì `< 20ms`.
- **Khiếu nại Đơn hàng & Trung tâm CSKH (`OrderComplaintController`, `OrderComplaintServiceImpl`)**: Chủ Shop gửi khiếu nại trên đơn `DELIVERED`/`RETURNED`; nhân viên `ROLE_SUPPORT` tra cứu đầy đủ thông tin Khách hàng + Tài xế và cập nhật kết quả `RESOLVED` (*Đã xử lý*).
- **Kho `WMS`, Đội xe `TMS`, Vật tư, Lương `3P` & 6 Luồng `AI/RAG` + Sao lưu `Cloudflare R2`**.

---

## 2. Cấu hình & Khởi chạy Nhanh

### Yêu cầu môi trường
- **JDK 21** trở lên (dùng sẵn Gradle Wrapper `.\gradlew.bat`).
- PostgreSQL (`localhost:5433`), Redis (`localhost:6379`), Kafka (`localhost:9092`).

### Chạy trực tiếp ở môi trường Dev
```powershell
cd backend
$env:GO_DISPATCH_URL="http://localhost:8085"
.\gradlew.bat bootRun
```

### Chạy toàn bộ Bộ Kiểm thử Tự động (JUnit 5 + Mockito)
```powershell
cd backend
.\gradlew.bat test
```

---

## 3. Các Nhóm Endpoint Trọng yếu
- `/api/v1/auth/**` — Đăng nhập JWT/OAuth2, Refresh Token xoay vòng, Đăng ký Shop & Đăng ký Tài xế Hỏa tốc bằng SĐT.
- `/api/v1/orders/**` — Tạo đơn lẻ/lô Excel, tra cứu hành trình, lấy đơn đang giao của tài xế (`/instant-driver/active`), lịch sử đơn Hỏa tốc (`/instant-driver/history`).
- `/api/v1/pricing/**` — Báo giá cước tiêu chuẩn & Hỏa tốc (`/instant/quote`), quản trị cấu hình giá & quy tắc phụ thu Surge (`/admin/pricing/instant/**`).
- `/api/v1/internal/dispatch/**` — API nội bộ cho `go-dispatch` (`eligibility`, `assign`, `status`, `driver-cancel`, `searching`).
- `/api/v1/complaints/**` — Gửi khiếu nại Shop, tra cứu theo mã đơn và xử lý khiếu nại cho `ROLE_SUPPORT` / Quản lý.
- `/api/v1/attendance/**` — Thử thách Liveness & Check-in khuôn mặt cho nhân viên bưu cục và tài xế Hỏa tốc.
- `/api/v1/billing/**` — Ví điện tử, nạp tiền PayOS QR, rút tiền, đối soát COD & thống kê thu nhập Ngày/Tuần/Tháng/Năm.
- `/api/v1/media/**` — Upload ảnh Multipart & Base64 chạy ngầm qua Kafka lên Cloudinary.
- `/api/v1/wms/**`, `/api/v1/dispatch/**`, `/api/v1/supplies/**`, `/api/v1/payroll/**`, `/api/v1/ai/**`, `/api/v1/admin/backups/**`.
