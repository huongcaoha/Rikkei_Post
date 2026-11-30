# TÀI LIỆU THIẾT KẾ KIẾN TRÚC HỆ THỐNG (ARCHITECTURE DESIGN DOCUMENT)
## NỀN TẢNG CHUYỂN PHÁT NHANH RIKKEI_POST (CODE-FIRST, WEBSOCKET STOMP & SPRING AI)

---

| **Thuộc tính** | **Nội dung** |
| :--- | :--- |
| **Dự án** | **Rikkei_Post** - Smart Express Logistics Platform |
| **Tác giả thiết kế** | **Nguyễn Công Hưởng** (Solo Fullstack Lead, Microservices & AI Architect) |
| **Nền tảng Ngôn ngữ** | **Java 21 LTS** & **Node.js 20+** |
| **Framework Backend** | **Spring Boot 4.1.x**, **Spring Security JWT**, **JPA / Hibernate 6.x (Code-First)**, **Spring AI 2.0 (GA)** |
| **Real-time & Message**| **WebSocket (STOMP over SockJS)**, **Apache Kafka**, **Redis Cache & Redisson Locks** |
| **Tích hợp Thanh toán**| **PayOS VietQR API** (NAPAS 247 Dynamic QR Code) |
| **Công nghệ Frontend**| **ReactJS 18+**, **TypeScript**, **Tailwind CSS**, **Ant Design**, **Leaflet Map GIS** |
| **Phiên bản tài liệu** | **3.0.0** (Kiến trúc hoàn thiện sau nghiệm thu Sprint 1 -> 7) |
| **Ngày cập nhật** | 27/11/2026 |

---

## 1. TỔNG QUAN KIẾN TRÚC HỆ THỐNG TOÀN DIỆN

Hệ thống được kiến trúc theo mô hình **Event-Driven Microservices & Code-First ORM**, kết hợp với cơ chế cập nhật thời gian thực **WebSocket STOMP** và giao diện đơn trang **ReactJS** được tối ưu hóa tải trang bằng **React.lazy Code Splitting**:

```
+---------------------------------------------------------------------------------------------------+
|                                CLIENT APPLICATION LAYER (ReactJS 18+)                             |
|  - Customer Portal (Tạo đơn, Bản đồ lộ trình Leaflet GIS, Ví Shop, Lịch sử bưu gửi)               |
|  - WMS Hub Desktop (Quét mã Inbound/Outbound, Đóng bao Master Bag, Niêm phong chì, In tem A6)      |
|  - TMS Fleet Dispatcher (Lệnh điều vận xe tải DO, Nạp bao lên xe, WebSocket nhận bao tại đích)     |
|  - Shipper Mobile Web (1-chạm gọi điện, Chụp ảnh POD Watermark GPS, Thu COD VietQR, Hoàn đơn)     |
|  - Accountant & Treasury Dashboard (100% Real DB: Ngân quỹ, COD, Doanh thu, Chi phí, Lương 3P)    |
|  - AI Explanation Preview Modal (Xem trước giải trình tính lương 3P tự động)                      |
+--------------------------------------------------+------------------------------------------------+
                                                   | HTTPS / WSS
                                                   v
+---------------------------------------------------------------------------------------------------+
|                               API GATEWAY & REVERSE PROXY (:8080)                                 |
|  - JWT Authentication Filter        - Redis Rate Limiter          - CORS Configuration (maxAge=1h)|
|  - SockJS / STOMP Handshake         - Dynamic Route Dispatching   - Exception Handling Advice     |
+--------------------------------------------------+------------------------------------------------+
                                                   |
             +----------------------+--------------+--------+----------------------+
             |                      |                       |                      |
             v                      v                       v                      v
    +------------------+   +------------------+   +--------------------+   +--------------------+
    |   auth-service   |   |  order-service   |   |  wms-tms-service   |   |  finance-service   |
    | (User-Role N-N,  |   | (Dynamic Pricing,|   | (MasterBag, Seal,  |   | (Real DB Dashboard,|
    |  JWT, FaceID AI) |   |  Leaflet GIS Map)|   |  Dispatch Orders)  |   |  COD & 3P Payroll) |
    +--------+---------+   +--------+---------+   +---------+----------+   +---------+----------+
             |                      |                       |                        |
             +----------------------+-----------------------+------------------------+
                                                   |
                                                   | Hibernate Code-First (ddl-auto=update)
                                                   v
                                    +-------------------------------+
                                    |        PostgreSQL 15+         |
                                    |  (Composite Indexes, HikariCP)|
                                    +-------------------------------+
                                                   |
                                                   | Event Bus / Real-time Broadcast
                                                   v
+---------------------------------------------------------------------------------------------------+
|                                  INTEGRATION & MESSAGING LAYER                                    |
|  - WebSocket Broker (STOMP: /topic/orders/{code}, /topic/dispatch/{code}, /topic/bags/{code})     |
|  - Apache Kafka (Topics: order-events, tracking-events, dispatch-events, cod-events)               |
|  - PayOS API (Sinh mã VietQR chuyển khoản & Webhook đối soát tức thời)                             |
|  - Cloudflare R2 / S3 (Lưu trữ ảnh POD Watermark GPS và ảnh bằng chứng giao thất bại)            |
|  - Spring AI 2.0 (Mô hình LLM sinh báo cáo giải trình lương 3P & CSKH Tool Calling)              |
+---------------------------------------------------------------------------------------------------+
```

---

## 2. KIẾN TRÚC FRONTEND & TỐI ƯU HIỆU NĂNG CAO ĐỘ

### 2.1. React.lazy & Code Splitting
Hệ thống chuyển toàn bộ các trang quản trị chuyên sâu thành dynamic import qua `React.lazy` kết hợp `Suspense`:
- `WmsHub`: Giao diện chia chọn và đóng bao WMS.
- `TmsFleet`: Giao diện điều vận đội xe và lệnh điều vận xe tải DO.
- `AccountingDashboard`: Bảng điều khiển kế toán quản trị ngân quỹ.
- `PayrollManagement`: Quản lý chấm công và bảng kê lương 3P.
- **Hiệu quả**: Giảm bundle initial từ $2.4\text{ MB}$ xuống $< 350\text{ KB}$, loại bỏ hoàn toàn hiện tượng đơ giật khi điều hướng menu.

### 2.2. Xử lý Quét mã vạch Camera & AudioContext Singleton
- Tránh khởi tạo mới `new AudioContext()` tại mỗi lần quét mã (nguyên nhân gây cảnh báo `"The AudioContext was not allowed to start"` và rò rỉ RAM). Hệ thống triển khai mẫu thiết kế **Singleton AudioContext**: tái sử dụng một instance duy nhất cho toàn bộ phiên làm việc.
- Sử dụng React `useRef` lưu giữ trạng thái quét (Scanned Code Cache), giải quyết triệt để lỗi **Stale-Closure** của React Hook khi camera quét liên tục với tốc độ cao.

### 2.3. Bản đồ số Leaflet GIS Hub-and-Spoke
- Thay thế các API bản đồ trả phí đắt đỏ bằng **Leaflet GIS** mã nguồn mở với OpenStreetMap tile server.
- Tự động tính toán khung nhìn `fitBounds` bao trọn toàn bộ các mốc tọa độ từ Người gửi $\rightarrow$ Bưu cục phát $\rightarrow$ Các Hub trung chuyển $\rightarrow$ Điểm nhận.
- Vẽ đường polyline dạng đứt nét mô phỏng luồng di chuyển của bưu kiện.

---

## 3. KIẾN TRÚC WEBSOCKET STOMP REAL-TIME VẬN HÀNH XE TẢI & KHO

### 3.1. Cấu hình WebSocket STOMP Broker
- Endpoint handshake: `/ws-logistics` hỗ trợ fallback SockJS.
- Message Broker Prefix: `/topic` (Public broadcast) và `/queue` (User-specific).
- Application Destination Prefix: `/app`.

### 3.2. Luồng đồng bộ trạng thái Lệnh Điều Vận Xe Tải (TMS Real-time DO Flow)
1. **Tài xế quét mã bao tải nạp lên xe**:
   - Client gửi REST API `/api/v1/dispatch-orders/{id}/load-bag`.
   - Backend cập nhật trạng thái bao tải sang `IN_TRANSIT` và thêm vào `dispatch_order_items`.
   - Hệ thống phát thông báo STOMP tới topic `/topic/dispatch-orders/{id}`.
2. **Kho đích quét mã nhập kho từng bao tải**:
   - Nhân viên kho đích quét mã barcode hoặc seal chì của bao tải.
   - Endpoint `/api/v1/dispatch-orders/receive-bag` xử lý cập nhật `is_received_at_dest = true`.
   - Ngay lập tức, backend broadcast message sự kiện `BAG_RECEIVED` qua WebSocket tới `/topic/dispatch-orders/{id}`.
   - Ứng dụng của tài xế nhận event cập nhật ngay lập tức badge *"Đã nhập kho đích"* mà **không cần bấm F5**.
3. **Kích hoạt Hoàn thành Chuyến xe**:
   - Khi `total_bags == received_bags`, giao diện tài xế tự động kích hoạt hiển thị nút **"Hoàn thành chuyến xe"**.

---

## 4. BẢNG ĐIỀU KHIỂN KẾ TOÁN 100% REAL DATABASE & NGÂN QUỸ CÔNG TY

Khác với các giao diện mẫu tĩnh, toàn bộ các chỉ số tài chính trên Dashboard kế toán được tính toán theo thời gian thực từ các bảng CSDL:
- **Ngân quỹ công ty (Treasury Reserves)**: Tính toán từ dòng tiền thu ròng tích lũy từ trước đến nay:
  $$\text{Treasury} = \text{Tiền COD thu được} + \text{Doanh thu cước} - \text{COD đã trả Shop} - \text{Chi phí Voucher đã duyệt} - \text{Lương 3P đã chi}.$$
- **Tiền COD thu hộ**: Tổng `cod_amount` của các đơn hàng có trạng thái `DELIVERED` hoặc `COMPLETED`.
- **Phải trả Khách hàng (Shop)**: Tổng số tiền COD đang giữ trong các đơn hàng chưa đối soát hoặc đang nằm trong ví Shop (`available_balance`).
- **Tổng Doanh thu Cước**: Tổng `total_fee` của các đơn đã giao thành công cộng với `return_fee_amount` của các đơn hoàn hàng thành công.
- **Tổng Chi phí Vận hành**: Tổng `amount` từ bảng `payment_vouchers` (`status = 'APPROVED'`) cộng với `net_salary` từ bảng `payroll_records` (`status = 'PAID'`).

---

## 5. ĐỘNG CƠ TÍNH LƯƠNG 3P & TRỢ LÝ AI GIẢI TRÌNH (AI EXPLANATION)

### 5.1. Mô hình Lương 3P Logistics
$$\text{Thực lĩnh (Net)} = P_1 + P_2 + P_3 + \text{Phụ cấp} - \text{Khấu trừ}$$
- $P_1$ (Position): $\dfrac{\text{Lương cơ bản}}{26} \times \text{Số ngày công thực tế}$.
- $P_2$ (Production): $(\text{Số đơn giao} \times \text{Đơn giá giao}) + (\text{Số đơn lấy} \times \text{Đơn giá lấy}) + (\text{Km xe chạy} \times \text{Đơn giá km})$.
- $P_3$ (Performance): Thưởng KPI đạt tỷ lệ giao đúng hạn SLA ($> 95\%$).

### 5.2. AI Explanation Preview Widget
- Tích hợp **Spring AI 2.0 (GA)** phân tích bảng lương và xuất báo cáo markdown chi tiết.
- Hiển thị trực tiếp qua component **`AiExplanationPreview.tsx`** trong hộp thoại Modal, hỗ trợ định dạng trực quan bảng biểu, huy hiệu và tổng kết số liệu rõ ràng.

---

*Tác giả và Kiến trúc sư Hệ thống:*
**Nguyễn Công Hưởng** *(Solo Fullstack Lead, Microservices & AI Architect)*
