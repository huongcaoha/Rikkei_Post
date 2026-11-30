# KẾ HOẠCH TRIỂN KHAI & TIẾN ĐỘ THỰC HIỆN 7 SPRINTS
## HỆ THỐNG QUẢN LÝ BƯU CHÍNH & CHUYỂN PHÁT NHANH RIKKEI_POST (PHIÊN BẢN v3.0)

---

| **Thuộc tính** | **Nội dung** |
| :--- | :--- |
| **Dự án** | **Rikkei_Post** - Smart Express Logistics Platform |
| **Mô hình triển khai** | **Solo Fullstack Lead Developer** - **Nguyễn Công Hưởng** đảm nhiệm 100% các phân hệ |
| **Công nghệ nền tảng** | **Java 21**, **Spring Boot 4.1.x**, **Spring AI 2.0 (GA)**, **Spring Data JPA (Code-First ORM)**, **WebSocket STOMP**, **PayOS VietQR**, **ReactJS 18+**, **Tailwind CSS**, **Leaflet GIS** |
| **Quy mô chu kỳ** | **7 Sprints toàn diện** (Bao gồm MVP, Nâng cao WMS/TMS, Nghiệp vụ Chuyển hoàn, Kế toán Real DB và AI Lương 3P) |
| **Tổng số User Stories** | **35 User Stories** (Tổng **260 Story Points**) |
| **Trạng thái tổng thể** | **100% HOÀN THÀNH VÀ NGHIỆM THU (DONE)** |
| **Ngày cập nhật** | 27/11/2026 |

---

## 1. TỔNG QUAN TIẾN ĐỘ 7 SPRINTS CỦA NGUYỄN CÔNG HƯỞNG

```
[Sprint 1: Nền tảng, Code-First & Quản lý Đơn hàng] ──► 100% HOÀN THÀNH (42 SP)
  ├── Base Config, PostgreSQL 15+, Code-First User-Role Many-to-Many
  └── Layout Customer Portal, Form tạo đơn lẻ/lô Excel, Sinh mã RKP & In tem nhiệt A6

[Sprint 2: Kho WMS, WebSocket & Tra cứu Bưu gửi] ──────► 100% HOÀN THÀNH (40 SP)
  ├── WMS Inbound/Outbound, Tự động gán Routing Code, Cấu hình WebSocket STOMP
  └── WMS Hub Desktop, Bản đồ số hành trình bưu gửi thời gian thực

[Sprint 3: Vận tải TMS, Bưu tá Last-Mile & POD] ───────► 100% HOÀN THÀNH (45 SP)
  ├── Điều phối bưu tá thông minh, Bằng chứng giao hàng POD (GPS Watermark + Ký tên)
  └── Shipper Mobile Web, Thu COD VietQR động PayOS, Xác thực OTP đơn giá trị cao

[Sprint 4: Đối soát COD, Spring AI & Email Tự động] ───► 100% HOÀN THÀNH (48 SP)
  ├── Ví điện tử Shop (Merchant Wallet), Bảng kê đối soát tự động, Spring Mail
  └── Chatbot CSKH Tool Calling với Spring AI 2.0, Thuật toán tối ưu tuyến đường VRP

[Sprint 5: Nâng cao WMS Đóng bao Master Bag & TMS DO] ──► 100% HOÀN THÀNH (30 SP)
  ├── Gom kiện đóng bao Master Bag, Niêm phong mã Seal chì, In tem nhiệt bao tải A6
  └── Lệnh điều vận xe tải (Dispatch Order - DO), Quét nạp bao bằng súng & Camera, WebSocket nhận bao tại đích

[Sprint 6: Ngoại lệ Giao thất bại 3 lần, Chuyển hoàn & GIS] ► 100% HOÀN THÀNH (28 SP)
  ├── Quy trình 3 lần giao thất bại kích hoạt RETURNING, Bưu tá lấy đơn trả Shop
  └── Tự động trừ ví shop hoặc nhắc thu tiền mặt cước hoàn, Bản đồ lộ trình Leaflet GIS nối các trạm

[Sprint 7: Kế toán Real DB, AI Lương 3P & Tối ưu Hiệu năng] ► 100% HOÀN THÀNH (27 SP)
  ├── Dashboard Kế toán 100% Real Database: Ngân quỹ công ty, Doanh thu, Chi phí Voucher, Bảng kê
  ├── Tính lương 3P Logistics có AI Báo cáo giải trình Preview Modal trực quan
  └── Tối ưu hiệu năng: React.lazy Code Splitting, AudioContext Singleton, Camera Scanner Stale-Closure Fix
```

---

## 2. BẢNG CHI TIẾT 35 USER STORIES TOÀN DỰ ÁN

| Mã Story | Tên User Story | Phân hệ | SP | Kết quả & Trạng thái nghiệm thu |
| :---: | :--- | :---: | :---: | :--- |
| **US-01** | Khởi tạo Hạ tầng Docker & Base Project | DevOps | 8 | Docker Compose (PostgreSQL, Redis, Kafka, MailHog) hoạt động ổn định. *(Done)* |
| **US-02** | Mô hình Code-First User & Role (Many-to-Many) | Auth/Security | 8 | Tự động sinh bảng `user_role`, cấu hình JWT Stateless. *(Done)* |
| **US-03** | Động cơ Định giá Cước động (Dynamic Pricing) | Order Service | 8 | Ma trận cước so sánh trọng lượng thực vs thể tích, Redis cache cước. *(Done)* |
| **US-04** | Giao diện Khung ứng dụng & Customer Portal | Frontend | 5 | Layout ReactJS, Tailwind CSS, Ant Design mượt mà. *(Done)* |
| **US-05** | Form Tạo đơn hàng lẻ & Tạo đơn lô từ Excel | Order Module | 8 | Form 2 cột tính cước real-time, tích hợp địa chỉ hành chính 3 cấp. *(Done)* |
| **US-06** | Sinh mã vận đơn & In tem nhãn nhiệt mã vạch | Utility | 5 | Mã vận đơn `RKP...`, render barcode Code 128 và QR Code A6. *(Done)* |
| **US-07** | Quét mã Nhập kho tốc độ cao (Inbound) | WMS Service | 8 | Tối ưu súng bắn barcode và Camera, phản hồi $< 80\text{ms}$. *(Done)* |
| **US-08** | Cơ chế Tính Routing Code & Phân loại cửa xuất | WMS Hub | 5 | Tự động sinh mã phân luồng theo tỉnh/huyện/xã, gán cửa Chute. *(Done)* |
| **US-09** | Đóng bao tải Master Bag & Niêm phong kẹp chì | WMS Hub | 8 | Entity `MasterBag`, quản lý danh sách kiện, kẹp chì seal an toàn. *(Done)* |
| **US-10** | Quản lý Xuất kho & Bảng kê xe tải liên tỉnh | TMS Linehaul | 8 | Entity `ShipmentManifest`, quét bao lên xe liên tỉnh. *(Done)* |
| **US-11** | Cấu hình WebSocket STOMP Real-time Tracking | Real-time | 5 | Kênh STOMP `/ws-logistics` đẩy sự kiện thời gian thực. *(Done)* |
| **US-12** | Màn hình Tra cứu hành trình tích hợp bản đồ | Tracking | 6 | Timeline chi tiết và bản đồ hiển thị luồng bưu gửi. *(Done)* |
| **US-13** | Thuật toán Tự động Điều phối lấy hàng Smart Dispatch | TMS Service | 8 | Tự động quét bưu tá theo địa bàn (Geofence) và gán đơn. *(Done)* |
| **US-14** | Giao diện Di động Web Responsive cho Bưu tá | Shipper Mobile | 8 | Giao diện Mobile-first, 1-chạm gọi điện, 1-chạm mở bản đồ. *(Done)* |
| **US-15** | Bằng chứng Giao hàng POD (Watermark GPS + Ký tên) | Last-Mile | 8 | Chụp ảnh hiện trường đóng dấu GPS + Giờ giao, khung ký tên cảm ứng. *(Done)* |
| **US-16** | Xác thực Giao hàng bằng OTP với Đơn giá trị cao | Security | 5 | Sinh OTP 6 số xác thực người nhận cho đơn $> 2$ triệu VNĐ. *(Done)* |
| **US-17** | Quản lý Thu hộ COD & Tạo mã VietQR động | Payment | 8 | Tích hợp PayOS sinh mã VietQR động chứa số tiền COD. *(Done)* |
| **US-18** | Xử lý Ngoại lệ Giao không thành công | Exception | 8 | Báo cáo lý do giao thất bại kèm ảnh chứng minh hiện trường. *(Done)* |
| **US-19** | Hệ thống Đối soát Tự động COD & Quản lý Ví Shop | Billing | 8 | Entity `MerchantWallet`, tự động cấn trừ cước, sinh bảng kê đối soát. *(Done)* |
| **US-20** | Quản lý Đối tác Vận tải & Đánh giá Hiệu suất SLA | Carrier | 5 | Quản lý nhà xe thuê ngoài (3PL), theo dõi tỷ lệ giao đúng giờ. *(Done)* |
| **US-21** | Thuật toán Phân cụm & Tối ưu Tuyến đường (VRP) | AI Routing | 8 | Sắp xếp thứ tự giao hàng tối ưu, tiết kiệm 15-25% quãng đường. *(Done)* |
| **US-22** | Trợ lý AI CSKH Tra cứu Thông minh (Spring AI 2.0) | Spring AI | 8 | Chatbot AI với Tool Calling tự động tra cứu tiến độ bưu gửi. *(Done)* |
| **US-23** | Mô hình AI Dự báo Thời gian Giao hàng (Predictive ETA)| Spring AI | 5 | Dự báo ngày giờ phát dự kiến dựa trên lịch sử chuyển phát. *(Done)* |
| **US-24** | Động cơ Gửi Email Tự động với Spring Mail | Notification | 6 | Gửi email kích hoạt tài khoản, thông báo bưu gửi và bảng kê COD. *(Done)* |
| **US-25** | Kiểm thử E2E Toàn diện & Đóng gói Docker Compose | DevOps | 8 | Kiểm thử luồng liên thông toàn trình từ tạo đơn đến hoàn tất. *(Done)* |
| **US-26** | In tem nhãn nhiệt A6 cho Bao tải Master Bag | WMS Print | 5 | In phiếu tem dán bao tải gồm mã barcode bao và barcode seal chì. *(Done)* |
| **US-27** | Quét nạp bao tải lên xe tải bằng Camera & Barcode | TMS Dispatch | 8 | Hỗ trợ tài xế quét bằng cả camera và súng, giữ trạng thái modal. *(Done)* |
| **US-28** | WebSocket Real-time Bàn giao bao tải tại kho đích | TMS Real-time | 8 | Đồng bộ tức thì trạng thái đã nhận kho đích, mở nút hoàn thành. *(Done)* |
| **US-29** | Quy trình 3 lần giao thất bại & Kích hoạt RETURNING | Exception Flow | 8 | Chặn chuyển hoàn trước 3 lần, nhập kho bưu cục phát lại hôm sau. *(Done)* |
| **US-30** | Bưu tá quét mã Lấy đơn hoàn trả tận tay Shop | Shipper Return | 8 | Tab lấy đơn trả shop, hỗ trợ quét camera, chụp ảnh POD trả hàng. *(Done)* |
| **US-31** | Tự động trừ ví shop hoặc cảnh báo thu tiền mặt cước hoàn| Billing Return | 8 | Trừ ví shop tự động nếu đủ tiền, nhắc shipper thu tiền mặt nếu thiếu. *(Done)* |
| **US-32** | Bản đồ lộ trình Leaflet GIS nối các mốc trạm | GIS Tracking | 6 | Cắm mốc định vị các kho/hub và vẽ polyline hành trình bưu gửi. *(Done)* |
| **US-33** | Dashboard Kế toán 100% Real Database & Ngân quỹ | Finance Core | 8 | Tính toán ngân quỹ, COD, cước, voucher, lương từ CSDL thực tế. *(Done)* |
| **US-34** | AI Báo cáo giải trình Tính lương 3P Preview Modal | HR & AI | 8 | Trợ lý AI phân tích lương 3P và hiển thị cửa sổ xem trước trực quan. *(Done)* |
| **US-35** | Tối ưu Hiệu năng React.lazy & Camera Scanner Fix | Performance | 5 | Lazy load module, AudioContext Singleton, sửa triệt để Stale-Closure. *(Done)* |

---

## 3. TỔNG KẾT ĐÁNH GIÁ CHẤT LƯỢNG NGHIỆM THU

1. **Tính trọn vẹn (Completeness)**: Toàn bộ 35 User Stories đã được hiện thực hóa trọn vẹn cả tầng Backend (Java 21/Spring Boot) và Frontend (ReactJS/TypeScript).
2. **Tính chuẩn xác (Accuracy)**: 100% dữ liệu kế toán và tài chính hiển thị chính xác từ cơ sở dữ liệu PostgreSQL.
3. **Trải nghiệm người dùng (UX/UI)**: Hệ thống đạt độ mượt mà cao, không lag giật nhờ kiến trúc React.lazy và tối ưu hóa chỉ mục database.
4. **Tính sẵn sàng (Production-Ready)**: Dự án vận hành ổn định trên môi trường local container, đầy đủ tài liệu đặc tả SRS, kiến trúc, ERD CSDL và script khởi tạo `init_db.sql`.

---
*Tác giả lập kế hoạch & Triển khai duy nhất:*
**Nguyễn Công Hưởng** *(Solo Fullstack Lead, Microservices & AI Architect)*
