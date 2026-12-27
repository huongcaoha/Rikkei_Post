# 08. LUỒNG ĐIỀU PHỐI GIAO HÀNG HỎA TỐC, KHÓA BI QUAN 2 LỚP, GIỚI HẠN HỦY ĐƠN & XỬ LÝ KHIẾU NẠI CSKH (`ROLE_SUPPORT`)

---

## 1. Tổng quan Nghiệp vụ
Tài liệu này mô tả luồng vận hành khép kín của dịch vụ **Giao hàng Hỏa tốc (`INSTANT`)** và quy trình **Hậu kiểm – Xử lý Khiếu nại sau giao hàng** giữa 5 tác nhân: **Chủ Shop (`ROLE_MERCHANT`)**, **Core Backend (`Spring Boot :8080`)**, **Động cơ Điều phối (`go-dispatch :8085`)**, **Tài xế Hỏa tốc (`mobile-driver`)** và **Nhân viên Tổng đài Hỗ trợ (`ROLE_SUPPORT`)**.

---

## 2. Sơ đồ Tuần tự Điều phối 20 Giây, Hàng chờ Radar & Khóa Bi quan 2 Lớp

```mermaid
sequenceDiagram
    actor Shop as Chủ Shop (Web)
    participant BE as Spring Boot (:8080)
    participant GO as Go Dispatch (:8085)
    participant RD as Redis 7 (GEO + Lock)
    actor D1 as Tài xế A (App)
    actor D2 as Tài xế B (App)

    Shop->>BE: Tạo đơn Hỏa tốc (Tự động đo km OSRM, min cước 17.000đ + Surge)
    BE->>BE: Lưu Order (serviceType=INSTANT, instantDispatchStatus=SEARCHING)
    BE->>GO: POST /api/v1/internal/dispatch/orders
    GO->>RD: GEOSEARCH tìm tài xế online (3km -> 5km -> 10km)

    alt Có Tài xế A trong vùng phủ
        GO->>BE: Kiểm tra eligibility (Đã duyệt, không khóa hủy ngày, Ví >= 20% cước)
        GO->>D1: WS ORDER_OFFER (20s đếm ngược, đổ chuông lặp + rung kể cả tắt màn hình)
        alt Tài xế A xác nhận Nhận đơn trong 20s
            D1->>GO: WS OFFER_RESPONSE (accepted=true)
            GO->>RD: SET dispatch:lock:order:{id} NX PX 5000 (Khóa lớp 1)
            GO->>BE: POST /assign (SELECT ... FOR UPDATE - Khóa lớp 2)
            BE-->>Shop: STOMP WS cập nhật tài xế nhận đơn (Ảnh FaceID + Biển số xe)
            GO-->>D1: WS OFFER_CONFIRMED
        else Tài xế A Từ chối hoặc Hết 20s
            GO->>GO: Ghi cooldown cho Tài xế A & chào tiếp cho Tài xế B
        end
    else Chưa có tài xế nhận trong 3km
        GO->>RD: Đưa đơn vào WaitingOrdersGeoKey (Ghim cam trên Radar)
        par Tài xế A và Tài xế B cùng vuốt thanh đơn chờ & bấm Nhận đơn trong cùng 1 ms
            D1->>GO: POST /api/v1/driver/orders/{id}/claim
            D2->>GO: POST /api/v1/driver/orders/{id}/claim
        end
        GO->>RD: AcquireOrderLock (SET NX) -> Duy nhất D1 thắng khóa, D2 nhận 409 Conflict
        GO->>BE: POST /assign cho D1 (PESSIMISTIC_WRITE)
    end
```

---

## 3. Quy tắc Hủy đơn Vừa nhận & Khóa Tài khoản Cuối ngày

```mermaid
flowchart TD
    A["Tài xế bấm Hủy nhận đơn khi trạng thái = ASSIGNED<br/>(Chọn lý do: Xe hỏng / Hàng quá khổ / Không gọi được Shop...)"] --> B["Backend khóa dòng đơn hàng (FOR UPDATE)<br/>Tăng bộ đếm hủy ngày của Tài xế & bộ đếm hủy của Đơn"]
    B --> C{"Số lần hủy trong ngày<br/>của Tài xế >= 6?"}
    C -- "Có (Lần thứ 6)" --> D["Đặt driverCancelLockedUntil = 00:00 ngày mai<br/>Gỡ khỏi Redis GEO + Bắn WS DRIVER_LOCKED tắt Radar<br/>(Tự động mở khóa khi sang ngày mới)"]
    C -- "Không (1..5 lần)" --> E["Giữ tài khoản hoạt động, cảnh báo X/5 lần"]
    D --> F{"Tổng số lần đơn hàng<br/>bị tài xế hủy > 5?"}
    E --> F
    F -- "Có (Lần thứ 6 của đơn)" --> G["Tự động chuyển đơn sang CANCELLED<br/>Hiển thị toàn bộ danh sách lý do các xế đã hủy cho Chủ Shop"]
    F -- "Không (<= 5 lần)" --> H["Reset đơn về CREATED / SEARCHING<br/>Đặt cooldown tài xế vừa hủy & điều phối ngay cho tài xế khác"]
```

---

## 4. Quy trình Giao hàng Ứng COD, Upload POD Ngầm & Khiếu nại CSKH (`ROLE_SUPPORT`)

1. **Tác nghiệp Giao hàng**:
   - Tài xế bấm **Chỉ đường Google Maps** hoặc bấm nút **Gọi Shop** / **Gọi Khách** ngay trên thẻ địa chỉ.
   - Khi lấy hàng: tài xế ứng trước tiền COD cho Shop (cấn trừ cước nếu Shop trả cước).
   - Khi giao hàng: bắt buộc chụp ảnh bằng chứng giao hàng (**POD**) tải ngầm Base64 qua Kafka lên Cloudinary + xác nhận hoàn tất → Kafka tự động quyết toán 20% hoa hồng công ty, màn hình Radar tự đồng bộ xóa đơn đang giao.
2. **Khiếu nại Sau hoàn thành & Xử lý bởi `ROLE_SUPPORT`**:
   - Chủ Shop bấm **Khiếu nại** trên đơn `DELIVERED` / `RETURNED` (chọn chủ đề: *Chưa giao hàng*, *Bất lịch sự*, *Thu thừa tiền*...).
   - Nhân viên **`ROLE_SUPPORT`** mở `/complaints`, xem song song thẻ **Thông tin Khách hàng (Shop & Người nhận)** và **Thông tin Tài xế (Họ tên, SĐT, Biển số xe)**, bấm gọi điện xác minh trực tiếp, nhập kết quả giải quyết và chuyển trạng thái sang **Đã xử lý (`RESOLVED`)** để Chủ Shop xem kết quả minh bạch.
