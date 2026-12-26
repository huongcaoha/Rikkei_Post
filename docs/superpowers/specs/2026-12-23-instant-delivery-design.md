# Thiết kế Hệ thống Giao hàng Hỏa tốc (Instant Delivery), Go + Redis GEO Dispatch, Bảng giá Động & Hồ sơ Nhân sự

**Ngày:** 23/12/2026  
**Phạm vi:** Spring Boot Core (`backend/`), Go Dispatch Service (`go-dispatch/`), Web Admin (`frontend/`), App Tài xế Hỏa tốc (`mobile-driver/`), Hạ tầng (`docker-compose.yml`).

---

## 1. Mục tiêu & Bài toán
- Mở rộng nền tảng **Rikkei_Post** thêm dịch vụ **Giao hàng Hỏa tốc (`INSTANT`)** điểm-đến-điểm theo mô hình AhaMove/GrabExpress:
  - Khách hàng đặt đơn hỏa tốc trên Web/Mobile, tính khoảng cách đường đi ngắn nhất qua **OSRM Docker (`osrm-backend` + dữ liệu OpenStreetMap Việt Nam)** hoàn toàn miễn phí với đơn giá cấu hình (mặc định **5.000 VNĐ/km**).
  - Admin cấu hình **bảng giá động (Surge/Surcharge Rules)** khi thời tiết khắc nghiệt, nghỉ lễ Tết, giờ cao điểm (nhân hệ số hoặc cộng tiền cố định).
  - **Go Dispatch Service** kết hợp **Redis GEO** lưu vị trí tài xế theo thời gian thực và bắn cuốc **tuần tự (Sequential/Cascade)** 15–20 giây/người qua **WebSocket**.
  - **App Tài xế (`mobile-driver/` — React Native Expo)** tách riêng cho `ROLE_INSTANT_DRIVER`: đăng ký tài khoản, nộp hồ sơ xét duyệt tại văn phòng, bật/tắt trực tuyến, nhận cuốc, giao hàng, sử dụng bản đồ OpenStreetMap/MapLibre (không cần Google Maps API Key).
  - **Ví & Chiết khấu 20% (dùng chung bảng `MerchantWallet` & `WalletTransaction` hiện có):** Không lương cứng, không lương 3P. Nạp/rút/trừ tự động không cần kế toán duyệt thủ công. Tài xế phải có số dư ví `>= 20%` tiền cước mới được nhận bắn cuốc; khi hoàn thành đơn, thanh toán online cộng `80%` vào ví tài xế, thanh toán tiền mặt trừ `20%` chiết khấu khỏi ví tài xế; **phần chiết khấu 20% được cộng trực tiếp vào số dư ví công ty** (dùng `MerchantWallet` của tài khoản công ty/Admin + ghi nhận `WalletTransaction`).
  - **Quản lý Hồ sơ Nhân sự (`EmployeeProfile`):** Bổ sung bảng sơ yếu lý lịch cho toàn bộ nhân viên và luồng duyệt hồ sơ tài xế hỏa tốc tại `StaffManagementPage.tsx`.

## 2. Phương án Kiến trúc đã chọn (Hybrid REST + Kafka)
- **Phương án A (Đã chọn):**
  - `go-dispatch/` (Go 1.23+, Gin, `go-redis`, `gorilla/websocket`, `segmentio/kafka-go`) chịu trách nhiệm:
    - Nhận GPS heartbeat (`GEOADD drivers:online:geo lng lat driverId` + key TTL `driver:heartbeat:{id}`).
    - Tính khoảng cách & polyline qua **OSRM (`osrm-backend` Docker)** (có fallback Haversine × 1.3 khi chưa dựng data OSM hoặc trong unit test).
    - Matching tuần tự: `GEOSEARCH` bán kính 3km → 5km → 10km, gọi **Internal REST** sang Spring Boot kiểm tra điều kiện ví (`>= 20%` cước) và khóa nhận đơn tức thì, sau đó đẩy offer qua WebSocket.
    - Khi tài xế bấm **Hoàn thành giao hàng**, Go phát sự kiện `instant-order-completed` lên **Kafka (`rkp-kafka`)** để Spring Boot xử lý đối soát ví tự động (idempotent).
  - **Lý do chọn:** Tận dụng `rkp-redis` và `rkp-kafka` có sẵn trong `docker-compose.yml`; đảm bảo kiểm tra ví tức thì khi bắn cuốc nhưng không mất dữ liệu tài chính khi hoàn thành đơn.


## 3. Thiết kế Dữ liệu & Nghiệp vụ Trọng tâm

### 3.1. Spring Boot (`backend/`)
1. **Vai trò & Trạng thái Tài khoản (`User`, `Role`):**
   - Thêm `ROLE_INSTANT_DRIVER` vào `Role`/`DataInitializer`.
   - Thêm `approvalStatus` (`PENDING_APPROVAL`, `APPROVED`, `REJECTED`) trên `User` (mặc định `APPROVED` cho user hiện hữu; tài xế hỏa tốc đăng ký từ `mobile-driver/` khởi tạo `isActive = false`, `approvalStatus = PENDING_APPROVAL`).
2. **Hồ sơ Nhân viên (`EmployeeProfile` — bảng `employee_profiles`):**
   - Quan hệ `1-1` với `User`: `citizenId` (CCCD), `dateOfBirth`, `permanentAddress`, `emergencyContactName`, `emergencyContactPhone`, `driverLicenseNumber`, `driverLicenseClass`, `vehiclePlate`, `vehicleBrand`, `idCardFrontUrl`, `idCardBackUrl`, `driverLicenseUrl`, `criminalRecordUrl`, `approvedBy`, `approvedAt`, `rejectionReason`.
   - Phục vụ quản lý sơ yếu lý lịch **toàn bộ nhân viên** tại `StaffManagementPage.tsx` và xét duyệt tài xế hỏa tốc.
3. **Bảng giá Hỏa tốc & Phụ thu Động (`InstantPricingConfig`, `PricingSurgeRule`):**
   - `InstantPricingConfig`: `baseFare` (vd `10000` cho `baseDistanceKm = 2.0`), `pricePerKm` (mặc định `5000`), `minFare`, `driverCommissionRate` (mặc định `0.20` = 20%).
   - `PricingSurgeRule`: `name` (vd "Mưa bão", "Tết Nguyên Đán"), `ruleType` (`WEATHER`, `HOLIDAY`, `PEAK_HOUR`, `CUSTOM`), `adjustmentMode` (`MULTIPLIER` vd `1.3` hoặc `FIXED_ADD` vd `10000`), `value`, `provinceName` (null = toàn quốc), `startAt`, `endAt`, `isActive`.
4. **Đơn hàng Hỏa tốc (`Order`) & Thanh toán Ví tự động (`MerchantWallet` + `WalletTransaction` — Không tạo bảng mới):**
   - Mở rộng `Order`: `serviceType = "INSTANT"`, `distanceKm`, `surgeAmount`, `surgeRuleSummary`, `paymentMethod` (`CASH` | `ONLINE` | `WALLET`), `driverCommissionAmount`, `instantDriverId`, `instantDispatchStatus` (`SEARCHING`, `ASSIGNED`, `PICKED_UP`, `DELIVERED`, `NO_DRIVER`).
   - **Nạp & Rút tự động cho `ROLE_INSTANT_DRIVER`:** Giao dịch nạp (`DEPOSIT`) và rút (`WITHDRAWAL`) của tài xế hỏa tốc chuyển thẳng sang trạng thái `COMPLETED` ngay lập tức, không tạo hàng chờ kế toán duyệt thủ công.
   - **Quy tắc Đối soát Ví Tài xế & Ví Công ty (Idempotent):**
     - `PAYMENT = ONLINE / WALLET`: `driverNet = shippingFee * (1 - 0.20)` → `+driverNet` vào `MerchantWallet.availableBalance` của tài xế (`INSTANT_EARNING`).
     - `PAYMENT = CASH`: `commission = shippingFee * 0.20` → `-commission` khỏi `MerchantWallet.availableBalance` của tài xế (`INSTANT_COMMISSION_DEDUCT`).
     - **Ví Công ty:** Cộng trực tiếp `commission` (`20%` cước) vào `MerchantWallet.availableBalance` của tài khoản công ty/Admin (ghi `WalletTransaction` loại `COMPANY_COMMISSION_INCOME`) và đồng bộ vào tổng tiền mặt công ty (`allTimeCompanyCash`) mà không cần tạo bảng ví mới.

### 3.2. Go Dispatch Service (`go-dispatch/`)
- **Redis GEO Keys:**
  - `drivers:online:geo` (GEO set): tọa độ tài xế đang trực tuyến.
  - `driver:heartbeat:{driverId}` (String TTL 30s): tự hết hạn nếu app mất kết nối.
  - `dispatch:offer:{orderId}` (Hash/Lock): lưu trạng thái matching tuần tự, danh sách `triedDriverIds`, `currentDriverId`, `expiresAt`.
- **Internal Security:** Xác thực giữa Go ↔ Spring Boot qua header `X-Internal-Secret`; xác thực JWT từ `mobile-driver/` dùng chung `APP_JWT_SECRET`.

### 3.3. Web Admin (`frontend/`) & Driver App (`mobile-driver/`)
- **Web Admin:**
  - `PricingManagementPage.tsx`: Thêm tab **Giá Hỏa tốc & Phụ thu Động** (cấu hình 5.000đ/km, chiết khấu 20%, CRUD quy tắc Thời tiết/Lễ Tết).
  - `StaffManagementPage.tsx`: Thêm tab/bảng **Hồ sơ Nhân viên (Sơ yếu lý lịch)** và **Duyệt Tài xế Hỏa tốc**.
  - `CreateOrderPage.tsx`: Thêm lựa chọn `INSTANT` (Hỏa tốc), hiển thị quãng đường OSRM/OpenStreetMap, chi tiết phụ thu và tổng cước.
- **Mobile Driver (`mobile-driver/`):**
  - Màn hình: Đăng nhập, Đăng ký + Nộp hồ sơ, Radar Trực tuyến + Popup Nhận cuốc (đếm ngược 20s), Chi tiết chuyến + Chỉ đường OpenStreetMap/MapLibre + Chụp POD, Ví tài xế (số dư, cảnh báo tối thiểu, nạp/rút tự động, lịch sử).
