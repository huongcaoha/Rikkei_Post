# TÀI LIỆU ĐẶC TẢ YÊU CẦU PHẦN MỀM (SRS)
## HỆ THỐNG QUẢN LÝ BƯU CHÍNH & CHUYỂN PHÁT NHANH THÔNG MINH - RIKKEI_POST

---

| **Thuộc tính** | **Nội dung** |
| :--- | :--- |
| **Tên dự án** | **Rikkei_Post** - Smart Express Logistics & Supply Chain Platform |
| **Mô hình nghiên cứu** | Logistics & E-Commerce Express Delivery (Chuẩn Hub-and-Spoke Viettel Post / J&T Express) |
| **Tác giả & Nhà phát triển** | **Nguyễn Công Hưởng** (Solo Fullstack Lead, Microservices & AI Architect) |
| **Ngôn ngữ & Nền tảng** | **Java 21 LTS**, **Spring Boot 4.1.x**, **Spring AI 2.0 (GA)**, **ReactJS 18+**, **TypeScript**, **Tailwind CSS**, **Ant Design**, **Leaflet GIS** |
| **Cơ chế CSDL & ORM** | **Code-First** với **Spring Data JPA & Hibernate 6.x ORM**, **PostgreSQL 15+** |
| **Real-time & Thanh toán** | **WebSocket (STOMP over SockJS)** sự kiện thời gian thực, **PayOS Open API** (VietQR chuẩn NAPAS 247) |
| **Phiên bản tài liệu** | **3.0.0** (Tài liệu đặc tả toàn diện sau nghiệm thu các Sprint 1 -> 7) |
| **Ngày cập nhật** | 27/11/2026 |
| **Tiêu chuẩn tài liệu** | IEEE Std 830-1998 / ISO/IEC/IEEE 29148:2018 |

---

## MỤC LỤC TỔNG QUAN

1. [GIỚI THIỆU TỔNG QUAN (INTRODUCTION)](#1-giới-thiệu-tổng-quan-introduction)
   - 1.1. Mục đích tài liệu (Purpose)
   - 1.2. Phạm vi hệ thống (System Scope)
   - 1.3. Định nghĩa, Thuật ngữ & Từ viết tắt (Definitions & Acronyms)
   - 1.4. Tài liệu tham chiếu (References)
2. [MÔ HÌNH VẬN HÀNH LOGISTICS CHUYỂN PHÁT (OPERATIONAL MODEL)](#2-mô-hình-vận-hành-logistics-chuyển-phát-operational-model)
   - 2.1. Mô hình Hub-and-Spoke 3 chặng (First-Mile, Middle-Mile, Last-Mile)
   - 2.2. Quy trình xử lý Ngoại lệ Giao thất bại 3 lần & Chuyển hoàn (3-Attempt Return Flow)
   - 2.3. Các tác nhân và mô hình Đa vai trò (Multiple Roles per User)
   - 2.4. Ràng buộc và giả định kỹ thuật
3. [YÊU CẦU CHỨC NĂNG HỆ THỐNG - 7 PHÂN HỆ NGHIỆP VỤ (FUNCTIONAL REQUIREMENTS)](#3-yêu-cầu-chức-năng-hệ-thống---7-phân-hệ-nghiệp-vụ-functional-requirements)
   - 3.1. Phân hệ 1: Customer Portal & Order Management (Tạo đơn, Tra cứu & Bản đồ lộ trình Leaflet)
   - 3.2. Phân hệ 2: WMS Hub & Spoke Management (Đóng bao Master Bag, Quét mã vạch/Camera, Niêm phong Seal chì, In tem A6)
   - 3.3. Phân hệ 3: TMS Vận tải & Điều vận xe tải (Lệnh điều vận Dispatch Order, Nạp bao lên xe, Bàn giao kho đích, WebSocket hoàn thành chuyến)
   - 3.4. Phân hệ 4: Last-Mile Shipper App & Bằng chứng giao/hoàn hàng (POD GPS Watermark, OTP, VietQR, Hoàn hàng trả Shop)
   - 3.5. Phân hệ 5: Bảng điều khiển Kế toán & Quản trị Tài chính 100% dữ liệu thực (Treasury, COD, Doanh thu, Chi phí Voucher, Bảng kê)
   - 3.6. Phân hệ 6: Quản lý Nhân sự & Tính lương 3P Logistics thông minh với AI (FaceID chấm công, Cấu trúc 3P, AI Giải trình Preview)
   - 3.7. Phân hệ 7: Tối ưu hoá Tuyến đường & Trợ lý ảo AI (Spring AI 2.0, VRP Route Solver, Chatbot CSKH Tool Calling)
4. [MÔ HÌNH DỮ LIỆU & QUAN HỆ THỰC THỂ (DATA MODEL OVERVIEW)](#4-mô-hình-dữ-liệu--quan-hệ-thực-thể-data-model-overview)
5. [YÊU CẦU PHI CHỨC NĂNG & TỐI ƯU HÓA HIỆU NĂNG (NON-FUNCTIONAL REQUIREMENTS - NFR)](#5-yêu-cầu-phi-chức-năng--tối-ưu-hóa-hiệu-năng-non-functional-requirements---nfr)
   - 5.1. Hiệu năng & Tối ưu Frontend (React.lazy, AudioContext Singleton, Camera Scanner Stale-Closure Fix)
   - 5.2. Hiệu năng Cơ sở dữ liệu & Caching (Composite Indexes, HikariCP, N+1 Optimization)
   - 5.3. Bảo mật & Kiểm soát truy cập (JWT, BCrypt, RBAC, CORS maxAge, Geofencing)
6. [KẾT LUẬN & HƯỚNG PHÁT TRIỂN TIẾP THEO](#6-kết-luận--hướng-phát-triển-tiếp-theo)

---

## 1. GIỚI THIỆU TỔNG QUAN (INTRODUCTION)

### 1.1. Mục đích tài liệu (Purpose)
Tài liệu Đặc tả Yêu cầu Phần mềm (SRS) này xác lập đầy đủ toàn bộ yêu cầu nghiệp vụ, luồng vận hành logistics thực tế, kiến trúc thực thể **Code-First ORM**, giao diện người dùng, cơ chế tương tác thời gian thực **WebSocket STOMP** và tích hợp AI cho nền tảng chuyển phát nhanh **Rikkei_Post**. Toàn bộ dự án được thiết kế, lập trình và hoàn thiện độc lập bởi **Nguyễn Công Hưởng** (Solo Fullstack Lead, Microservices & AI Architect).

### 1.2. Phạm vi hệ thống (System Scope)
- Hệ thống chuẩn hoá theo mô hình **Hub-and-Spoke** tương đương với các tập đoàn chuyển phát hàng đầu (Viettel Post, GHN, J&T Express).
- Nền tảng công nghệ: **Java 21 LTS**, **Spring Boot 4.1.x**, **Spring AI 2.0 GA**, **Spring Security JWT**, **PostgreSQL 15+**, **ReactJS 18+**, **TypeScript**, **Tailwind CSS**, **Ant Design**, **Leaflet Map GIS**.
- Vận hành khép kín toàn trình: Từ tiếp nhận đơn từ Shop $\rightarrow$ Gom hàng bưu cục Spoke $\rightarrow$ Đóng bao niêm phong chì $\rightarrow$ Lệnh điều vận xe tải liên Hub $\rightarrow$ Phân loại về bưu cục phát $\rightarrow$ Giao hàng tận tay hoặc Chuyển hoàn khi thất bại 3 lần $\rightarrow$ Đối soát COD & Thanh toán ví điện tử $\rightarrow$ Bảng điều khiển kế toán quản trị ngân quỹ $\rightarrow$ Tính lương 3P Logistics có AI giải trình trực quan.

### 1.3. Định nghĩa, Thuật ngữ & Từ viết tắt
- **WMS (Warehouse Management System)**: Hệ thống quản lý kho, chia chọn, đóng bao và cân đo bưu gửi.
- **TMS (Transportation Management System)**: Hệ thống quản lý vận tải, điều phối xe tải đường trục (Linehaul) và phương tiện trung chuyển.
- **Master Bag**: Bao tải gom hàng tiêu chuẩn, chứa nhiều kiện hàng nhỏ cùng hướng định tuyến, được niêm phong bằng số Seal kẹp chì độc nhất.
- **Dispatch Order (DO)**: Lệnh điều vận chuyến xe tải, quản lý hành trình di chuyển giữa các kho/hub, nạp bao tải và bàn giao tại kho đích.
- **POD (Proof of Delivery)**: Bằng chứng giao nhận hàng điện tử (ảnh chụp hiện trường có watermark tọa độ GPS và thời gian, chữ ký điện tử của người nhận, mã OTP).
- **3P Logistics Salary Structure**: Cơ cấu lương 3P trong ngành logistics (P1: Lương vị trí/ngạch bậc; P2: Lương sản lượng bưu gửi lấy/phát/km/kiện; P3: Thưởng hiệu suất KPI/SLA).
- **COD (Cash on Delivery)**: Tiền thu hộ giá trị hàng hóa từ người nhận.

---

## 2. MÔ HÌNH VẬN HÀNH LOGISTICS CHUYỂN PHÁT (OPERATIONAL MODEL)

### 2.1. Mô hình Hub-and-Spoke 3 chặng toàn diện

```
[Shop / Khách gửi]
       │
       ▼ (Chặng 1: First-Mile)
[Bưu cục Gốc (Spoke Origin)] ──(Đóng bao Master Bag)──┐
                                                      ▼
                                       [Hub Khai thác Miền Bắc]
                                                      │
                                                      ▼ (Chặng 2: Middle-Mile Linehaul / TMS)
                                       [Lệnh điều vận Xe tải đường trục (DO)]
                                                      │
                                                      ▼
                                       [Hub Khai thác Miền Nam]
                                                      │
       ┌──────────────────────────────────────────────┘
       ▼
[Bưu cục Phát (Spoke Destination)]
       │
       ▼ (Chặng 3: Last-Mile Delivery)
[Bưu tá (Shipper) phát hàng tận tay] ──► [Người nhận (Consignee)]
```

### 2.2. Quy trình Ngoại lệ Giao hàng thất bại 3 lần & Chuyển hoàn (3-Attempt Return Flow)
1. **Lần giao thất bại 1 và 2**:
   - Bưu tá ghi nhận lý do (Không liên lạc được, Khách hẹn lại giờ giao...).
   - Bắt buộc chụp ảnh hiện trường có tọa độ GPS và thời gian thực làm bằng chứng.
   - Bưu tá mang hàng về bưu cục; nhân viên kho quét mã nhập kho lưu trữ để hôm sau tài xế/bưu tá quét mã xuất kho đi giao lại. Trạng thái đơn chuyển về `AT_POST_OFFICE` hoặc `ARRIVED_DEST_POST_OFFICE`.
2. **Lần giao thất bại thứ 3 (hoặc Khách từ chối nhận)**:
   - Hệ thống tự động kích hoạt trạng thái **`RETURNING` (Chuyển hoàn)**.
   - Bưu kiện được chuyển theo chiều ngược lại qua mạng lưới Hub-and-Spoke về lại bưu cục gốc của người gửi.
3. **Quy trình Bưu tá hoàn hàng tận tay cho Shop**:
   - Bưu tá sử dụng giao diện mobile chọn tab **"Lấy đơn trả shop"**, hỗ trợ cả quét mã bằng Camera và nhập mã thủ công.
   - **Cơ chế thu cước hoàn hàng**:
     - Hệ thống kiểm tra số dư ví điện tử của Shop (`MerchantWallet.availableBalance`).
     - *Trường hợp 1 (Ví đủ tiền)*: Hệ thống tự động trừ tiền cước hoàn vào ví của Shop, ghi nhận giao dịch `WalletTransaction` (`FEE_DEDUCTION`), đánh dấu `is_shop_return_fee_collected = true` và `return_fee_paid_method = 'WALLET'`.
     - *Trường hợp 2 (Ví không đủ tiền)*: Khi bưu tá bấm hoàn tất đơn tại nhà Shop, hệ thống hiển thị hộp thoại cảnh báo: *"Ví shop không đủ số dư. Bạn đã thu đủ [X] đồng cước hoàn hàng bằng tiền mặt từ shop chưa?"*. Chỉ khi bưu tá xác nhận đã thu tiền mặt, hệ thống mới cho phép mở máy ảnh chụp bằng chứng hoàn hàng và hoàn thành đơn hàng sang `RETURN_COMPLETED`.
   - Bưu tá chụp ảnh xác nhận bàn giao có watermark tọa độ và thời gian làm bằng chứng POD hoàn hàng.

### 2.3. Các tác nhân và Mô hình Đa vai trò (Multiple Roles per User)
Hệ thống sử dụng bảng liên kết `user_role` (Many-to-Many), cho phép một tài khoản kiêm nhiệm nhiều vai trò:
- `ROLE_MERCHANT`: Chủ shop thương mại điện tử (Tạo đơn, nạp ví, theo dõi đối soát COD).
- `ROLE_WAREHOUSE_STAFF`: Nhân viên/Quản lý bưu cục và kho trung chuyển Hub (Nhập/xuất kho, đóng/mở bao, niêm phong seal kẹp chì, điều vận).
- `ROLE_SHIPPER`: Bưu tá giao nhận và tài xế xe tải (Lấy hàng, giao hàng POD, hoàn trả đơn, nộp tiền cuối ca, quét nạp bao lên xe tải).
- `ROLE_DISPATCHER`: Điều phối viên vận tải (Lập lệnh điều vận xe tải TMS, phân công tuyến đường).
- `ROLE_ACCOUNTANT`: Kế toán trưởng & Quản trị tài chính (Giám sát ngân quỹ, duyệt phiếu thu chi, bảng kê đối soát COD, duyệt bảng lương 3P).
- `ROLE_ADMIN`: Quản trị viên tối cao (Quản lý toàn bộ cấu hình hệ thống, người dùng, giá cước, kho bãi).

---

## 3. YÊU CẦU CHỨC NĂNG HỆ THỐNG - 7 PHÂN HỆ NGHIỆP VỤ

### 3.1. Phân hệ 1: Customer Portal & Quản lý Đơn hàng (Order Management)
- **FR1.1**: Đăng ký, đăng nhập JWT, hỗ trợ xác thực OAuth2 (Google, GitHub, Facebook) và phân quyền linh hoạt đa vai trò.
- **FR1.2**: Tạo đơn bưu gửi lẻ và nhập đơn bưu gửi hàng loạt qua file Excel; tự động chuẩn hóa địa chỉ 3 cấp hành chính Việt Nam (Tỉnh/Thành, Quận/Huyện, Phường/Xã).
- **FR1.3**: Động cơ tính cước thông minh theo trọng lượng thực và quy đổi thể tích $(D \times R \times C) / 6000$, tính phụ phí bảo hiểm, phí lấy hàng tận nơi và cước liên vùng.
- **FR1.4**: Sinh mã bưu gửi duy nhất dạng `RKP...`, in tem nhãn nhiệt A6/A7 tiêu chuẩn có mã vạch Code 128 và QR Code dẫn đường bưu chính.
- **FR1.5**: Tra cứu hành trình bưu gửi trực quan trên **Bản đồ số Leaflet GIS**:
  - Hiển thị từng mốc định vị của các kho, Hub và bưu cục mà đơn hàng đã đi qua.
  - Vẽ đường polyline liền mạch nối các mốc từ Điểm gửi (Shop) $\rightarrow$ Bưu cục phát hàng $\rightarrow$ Hub trung chuyển Miền Bắc $\rightarrow$ Hub liên miền Miền Nam $\rightarrow$ Bưu cục phát $\rightarrow$ Điểm nhận (Khách hàng).
  - Timeline chi tiết thời gian, trạng thái, người thực hiện và thiết bị tác nghiệp.

### 3.2. Phân hệ 2: Quản lý Kho WMS Hub & Spoke
- **FR2.1**: Quét Inbound nhập kho tốc độ cao ($< 80ms$), hỗ trợ cả súng bắn barcode chuyên dụng lẫn quét mã bằng Camera thời gian thực.
- **FR2.2**: Tự động tính toán Routing Code và chỉ định cửa xuất (Chute/Gate) cho nhân viên phân loại.
- **FR2.3**: Quản lý Đóng bao tải gom hàng (Master Bag):
  - Khởi tạo bao tải bưu chính gắn kho xuất phát và kho đích đến.
  - Quét nạp từng kiện hàng vào bao; tự động cập nhật tổng số kiện và tổng trọng lượng.
  - Niêm phong bao tải bằng mã Seal kẹp chì độc nhất. Khi đã niêm phong, bao tải bị khóa không cho thêm/bớt kiện hàng.
  - In phiếu tem bao tải chuẩn nhiệt khổ A6 chứa mã barcode bao tải và barcode mã seal chì.

### 3.3. Phân hệ 3: Quản lý Vận tải & Điều vận Xe tải (TMS Dispatch Orders)
- **FR3.1**: Quản lý Đội xe tải (`Truck`), lịch bảo trì, tải trọng xe và danh sách tài xế vận hành.
- **FR3.2**: Lập Lệnh điều vận chuyến xe tải (`DispatchOrder` - Mã dạng `DO...`) kết nối 2 kho/hub.
- **FR3.3**: Quét nạp bao tải lên xe tải dành cho Tài xế:
  - Hỗ trợ tài xế quét mã vạch bao tải bằng cả **súng bắn barcode** và **quét trực tiếp qua Camera điện thoại/máy tính bảng**.
  - Xử lý UX: Nút quét mã chỉ thực sự ẩn đi khi chuyến đi được đánh dấu hoàn thành; nếu người dùng vô tình đóng cửa sổ quét thì vẫn có thể mở lại để tiếp tục quét các bao tải còn lại.
- **FR3.4**: Bàn giao và Hoàn thành chuyến xe Real-time:
  - Nhân viên hoặc thủ kho đích quét mã nhập kho từng bao tải trên chuyến xe.
  - Trạng thái bàn giao của từng bao tải cập nhật tức thời qua **WebSocket STOMP** trên cả màn hình của tài xế và thủ kho mà không cần tải lại trang.
  - **Ràng buộc an toàn**: Nút "Hoàn thành chuyến xe" của tài xế chỉ hiển thị khi toàn bộ các bao tải trên lệnh điều vận đã được kho đích quét mã nhập kho thành công. Nếu còn bất kỳ bao tải nào chưa nhập kho, hệ thống ngăn chặn việc hoàn thành chuyến.

### 3.4. Phân hệ 4: Ứng dụng Shipper Last-Mile & Bằng chứng Giao nhận POD
- **FR4.1**: Giao diện Mobile Web Responsive tối ưu thao tác 1 tay cho bưu tá, phân tab rõ ràng: [Lấy hàng] - [Đang giao] - [Đã xong] - [Lấy đơn trả shop].
- **FR4.2**: Xác thực giao hàng điện tử POD: Chụp ảnh hiện trường có đóng dấu Watermark (Tọa độ GPS + Thời gian tác nghiệp + Mã vận đơn), chữ ký số cảm ứng của người nhận và xác thực mã OTP giao hàng với các đơn hàng giá trị cao ($> 2.000.000$ VNĐ).
- **FR4.3**: Thu hộ COD thông minh: Tự động sinh mã **VietQR động** chuẩn VietQR/PayOS để người nhận quét thanh toán không dùng tiền mặt, hoặc ghi nhận tiền mặt bưu tá thu.
- **FR4.4**: Nộp tiền cuối ca bưu tá: Hỗ trợ nộp tiền mặt tại bưu cục hoặc chuyển khoản thanh toán trực tuyến qua cổng PayOS, tự động cấn trừ công nợ COD bưu tá.

### 3.5. Phân hệ 5: Bảng điều khiển Kế toán & Quản trị Tài chính (100% Real Database)
- **FR5.1**: **100% dữ liệu thống kê từ cơ sở dữ liệu thực tế**, hoàn toàn không fix cứng dữ liệu mẫu:
  - **Tổng ngân quỹ công ty từ trước đến nay (All-time Company Treasury & Cash Reserves)**: Thống kê số dư khả dụng thực tế sau khi tổng hợp toàn bộ dòng tiền thu - chi toàn hệ thống.
  - **Tổng tiền thu hộ (COD) đã thu được**: Tổng số tiền COD từ các đơn hàng đã giao thành công và tiền bưu tá đã nộp.
  - **Phải chi trả Khách hàng (Shop)**: Tiền COD thực tế còn giữ chờ đối soát và chuyển về ví của Shop sau khi cấn trừ cước phí.
  - **Tổng Doanh thu Cước vận chuyển**: Doanh thu cước thực tế từ các đơn hàng hoàn tất hoặc đơn hoàn thành công.
  - **Tổng Chi phí Vận hành & Lương**: Tổng hợp từ toàn bộ các Phiếu chi (`PaymentVoucher`) đã được phê duyệt và chi phí lương 3P đã duyệt chi.
  - **Lợi nhuận ròng**: Doanh thu cước trừ đi toàn bộ chi phí thực tế.
- **FR5.2**: Quản lý và phê duyệt Phiếu Thu - Phiếu Chi (`PaymentVoucher`) nhiều cấp độ với đầy đủ bằng chứng chứng từ đính kèm.
- **FR5.3**: Bảng kê đối soát tự động COD (`ReconciliationSheet`) và quản lý ví điện tử Shop (`MerchantWallet`).

### 3.6. Phân hệ 6: Quản lý Nhân sự & Tính lương 3P Logistics thông minh với AI
- **FR6.1**: Chấm công tự động tích hợp nhận diện khuôn mặt AI (FaceID) và Geofence GPS tại bưu cục/kho làm việc.
- **FR6.2**: Động cơ tính lương chuẩn **3P Logistics**:
  - **P1 (Position)**: Lương cứng theo vị trí công việc và số ngày công thực tế.
  - **P2 (Production)**: Lương sản lượng thực tế (số đơn lấy thành công $\times$ đơn giá, số đơn giao thành công $\times$ đơn giá, số km xe tải chạy, số kiện phân loại chia chọn).
  - **P3 (Performance)**: Thưởng hiệu suất KPI, tỷ lệ giao đúng hẹn SLA và các phụ phí xăng xe, điện thoại, khấu trừ.
- **FR6.3**: **AI 3P Logistics Payroll Explanation Preview**:
  - Trợ lý AI phân tích và tạo Báo cáo giải trình tính lương tự động.
  - Hiển thị dưới dạng **hộp thoại xem trước (Modal Preview)** chuyên nghiệp ngay trên màn hình bảng kê lương, giải thích chi tiết từng công thức tính toán và số liệu chứng minh minh bạch cho người lao động và ban giám đốc.

### 3.7. Phân hệ 7: Tối ưu hoá Tuyến đường & Trợ lý ảo AI
- **FR7.1**: Thuật toán giải bài toán định tuyến phương tiện (VRP Solver) sắp xếp thứ tự các điểm dừng lấy/giao hàng tối ưu, tiết kiệm từ $15-25\%$ quãng đường di chuyển cho bưu tá.
- **FR7.2**: Trợ lý AI CSKH thông minh xây dựng trên **Spring AI 2.0 (GA)**, sử dụng cơ chế Tool Calling tra cứu trạng thái đơn hàng, giải đáp thắc mắc cước phí và hỗ trợ tạo yêu cầu khiếu nại tự động.

---

## 4. MÔ HÌNH DỮ LIỆU & QUAN HỆ THỰC THỂ (DATA MODEL OVERVIEW)

Hệ thống được thiết kế theo nguyên lý **Code-First ORM** trên **Java 21** với Hibernate 6.x. Toàn bộ schema cơ sở dữ liệu gồm hơn 25 thực thể liên kết chặt chẽ:

```
[User] ──(Many-to-Many via user_role)──► [Role]
  │
  ├──► [MerchantAddress] (Sổ địa chỉ lấy hàng)
  ├──► [MerchantWallet] (Ví tiền Shop) ──► [WalletTransaction] (Biến động số dư)
  ├──► [PayrollRecord] (Bảng lương 3P nhân sự)
  ├──► [AttendanceRecord] (Nhật ký chấm công FaceID & GPS)
  └──► [PaymentVoucher] (Phiếu thu / chi kế toán)

[Order] (Bưu gửi / Vận đơn RKP...)
  ├──► [OrderTrackingLog] (Nhật ký hành trình Event Sourcing)
  ├──► [ShipperAssignment] (Nhiệm vụ phân công bưu tá)
  ├──► [ShipperCashSubmission] (Biên bản nộp tiền COD/Cước)
  └──► [ReconciliationItem] ──► [ReconciliationSheet] (Bảng kê đối soát)

[Warehouse] (Kho Hub & Bưu cục Spoke)
  ├──► [MasterBag] (Bao tải gom hàng) ──► [BagItem] (Kiện hàng trong bao)
  ├──► [Truck] (Xe tải vận chuyển)
  └──► [DispatchOrder] (Lệnh điều vận DO...) ──► [DispatchOrderItem]
```

---

## 5. YÊU CẦU PHI CHỨC NĂNG & TỐI ƯU HÓA HIỆU NĂNG (NFR)

### 5.1. Hiệu năng & Tối ưu Frontend
- **React.lazy & Code Splitting**: Toàn bộ các module quản trị nặng (WMS, TMS, Kế toán, Bảng lương, Cài đặt) được tải bất đồng bộ theo luồng người dùng, giảm kích thước bundle ban đầu từ $2.4\text{ MB}$ xuống còn $< 350\text{ KB}$, giúp thời gian tải trang lần đầu (FCP) dưới $0.8$ giây.
- **AudioContext Singleton Pattern**: Xử lý triệt để hiện tượng trình duyệt chặn tạo mới nhiều AudioContext khi quét mã liên tục, đảm bảo âm thanh "bíp" phản hồi tức thì mà không gây rò rỉ bộ nhớ.
- **Camera Scanner Stale-Closure Fix**: Sử dụng React `useRef` lưu trữ trạng thái đơn hàng và cấu hình quét mới nhất, khắc phục hoàn toàn lỗi camera quét mã trả về trạng thái cũ do stale-closure trong React Hook.

### 5.2. Hiệu năng Cơ sở dữ liệu & Caching
- **Composite Indexes**: Đánh chỉ mục tối ưu trên các trường truy vấn cao độ:
  - `idx_orders_assigned_po`: Tối ưu lọc đơn hàng theo bưu cục được gán.
  - `idx_orders_assigned_shipper`: Tối ưu truy vấn danh sách đơn hàng của bưu tá.
  - `idx_orders_created_at`: Tối ưu lọc đơn theo khoảng thời gian trên Dashboard kế toán.
  - `idx_orders_tracking_code`, `idx_orders_current_status`, `idx_dispatch_code`, `idx_master_bags_seal`.
- **HikariCP Pool**: Cấu hình pool kết nối linh hoạt (Max 20, Min Idle 5, Connection Timeout 20s) chịu tải cao trong giờ cao điểm chia chọn.

### 5.3. Bảo mật & Kiểm soát truy cập
- **Xác thực JWT Stateless**: Token mã hóa HMAC-SHA256 có thời hạn 24 giờ; hỗ trợ kiểm tra phân quyền đa vai trò tại từng endpoint REST.
- **Mã hóa BCrypt**: Toàn bộ mật khẩu người dùng được băm chuẩn $10$ rounds với salt độc lập.
- **CORS & HTTP Security**: Cấu hình CORS chặt chẽ, hỗ trợ `maxAge = 3600L` giúp giảm thiểu số lượng preflight request `OPTIONS`.

---

## 6. KẾT LUẬN & HƯỚNG PHÁT TRIỂN TIẾP THEO

Hệ thống **Rikkei_Post** đã hoàn thiện toàn bộ các tính năng cốt lõi và các tính năng nâng cao sau 7 chu kỳ Sprint phát triển. Nền tảng đảm bảo tính ổn định cao, luồng dữ liệu chuẩn xác, giao diện hiện đại và sẵn sàng cho việc đưa vào vận hành thực tế cũng như đóng gói triển khai trên hạ tầng Kubernetes / Docker Cloud.

---
*Tác giả và Kiến trúc sư Hệ thống:*
**Nguyễn Công Hưởng** *(Solo Fullstack Lead, Microservices & AI Architect)*
