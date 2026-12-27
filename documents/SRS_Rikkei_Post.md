# TÀI LIỆU ĐẶC TẢ YÊU CẦU PHẦN MỀM (SRS v4.0)
## HỆ THỐNG BƯU CHÍNH HUB-AND-SPOKE & GIAO HÀNG HỎA TỐC THÔNG MINH — RIKKEI_POST

---

| **Thuộc tính** | **Nội dung** |
| :--- | :--- |
| **Tên dự án** | **Rikkei_Post** — Unified Hub-and-Spoke & On-Demand Instant Delivery Platform |
| **Mô hình vận hành** | **Hybrid Logistics**: Mạng lưới Bưu cục Hub-and-Spoke 3 chặng (Viettel Post / QCVN 1:2015/BTTTT) kết hợp Điều phối Hỏa tốc Trực tiếp (GrabExpress / ShopeeFood) |
| **Tác giả & Kiến trúc sư** | **Nguyễn Công Hưởng** (Solo Fullstack Lead, Polyglot Microservices & AI Architect) |
| **Công nghệ Backend** | **Java 21 LTS (Spring Boot 3.3.5)** + **Go 1.23 (Gin, Gorilla WebSocket, Redis GEO, OSRM)** |
| **Công nghệ Frontend & Mobile** | **React 18 + TypeScript + Ant Design 5 + Tailwind + Leaflet GIS** (`39` Pages) & **React Native 0.88 + Expo SDK 58** (`11` Screens) |
| **Dữ liệu & Sự kiện** | **PostgreSQL 15** (`56` JPA Entities), **Redis 7** (GEO + Distributed Pessimistic Lock), **Apache Kafka 3.8 KRaft** |
| **Thanh toán & Đám mây** | **PayOS VietQR (NAPAS 247)**, **Cloudinary Async Media**, **Cloudflare R2 Disaster Recovery** |
| **Phiên bản tài liệu** | **4.0.0** (Unified Commercial Release) |
| **Ngày cập nhật** | **27/12/2026** |
| **Tiêu chuẩn tham chiếu** | IEEE Std 830 / ISO/IEC/IEEE 29148:2018 & QCVN 1:2015/BTTTT |

---

## 1. GIỚI THIỆU TỔNG QUAN

### 1.1. Mục đích & Tầm nhìn Hệ thống
**Rikkei_Post v4.0** giải quyết đồng thời hai nhu cầu vận chuyển cốt lõi của thương mại điện tử và doanh nghiệp hiện đại trên cùng một nền tảng hợp nhất:
1. **Chuyển phát Bưu chính Liên tỉnh / Nội tỉnh (Hub-and-Spoke)**: tối ưu chi phí theo trọng lượng & vùng địa lý qua chuỗi *Bưu cục Gốc → Đóng bao Master Bag kẹp chì → Xe tải đường trục TMS → Hub Khai thác → Bưu cục Phát → Bưu tá Last-mile*.
2. **Giao hàng Hỏa tốc Nội đô 1–2 giờ (`INSTANT`)**: bỏ qua hoàn toàn trung chuyển kho bưu cục; động cơ **Go Dispatch** định vị tài xế xe máy gần nhất bằng **Redis GEO**, mời nhận đơn trong **20 giây** (đổ nhạc chuông liên tục & chạy ngầm ngay cả khi tắt màn hình), tài xế tự ứng COD và chịu trách nhiệm xuyên suốt từ lấy hàng đến giao hàng hoặc hoàn hàng.

### 1.2. Hệ thống Phân quyền 13 Vai trò Chuyên biệt (RBAC)

| STT | Mã Role | Vai trò Nghiệp vụ | Phạm vi Tác nghiệp Chính |
| :---: | :--- | :--- | :--- |
| 1 | `ROLE_ADMIN` | Quản trị viên Hệ thống | Toàn quyền cấu hình giá/Surge, nhân sự 2 tab, khóa/mở tài khoản, AI/RAG, sao lưu R2 |
| 2 | `ROLE_BRANCH_MANAGER` | Giám đốc Chi nhánh Tỉnh/TP | Quản lý các bưu cục, đội xe, nhân sự, lương 3P và khiếu nại thuộc tỉnh phụ trách |
| 3 | `ROLE_POST_OFFICE_MANAGER` | Trưởng Bưu cục | Quản lý nhân sự bưu cục, phân tuyến giao hàng, duyệt vật tư & xử lý khiếu nại |
| 4 | `ROLE_WAREHOUSE_STAFF` | Nhân viên Khai thác Kho | Quét mã Inbound/Outbound `< 80ms`, đóng bao Master Bag, khóa Seal chì, in tem A6 |
| 5 | `ROLE_DISPATCHER` | Điều phối viên Vận tải | Lập lệnh điều vận xe tải (DO), điều phối chuyến xe liên Hub & bảng kê Manifest |
| 6 | `ROLE_TRUCK_DRIVER` | Tài xế Xe tải Đường trục | Quét camera nạp bao tải lên xe, cập nhật hành trình vận chuyển và bàn giao kho đích |
| 7 | `ROLE_SHIPPER` | Bưu tá Bưu cục | Lấy/phát đơn tiêu chuẩn & nhanh theo tuyến bưu cục, thu COD tiền mặt/VietQR, nộp tiền cuối ca |
| 8 | `ROLE_INSTANT_DRIVER` | Tài xế Giao hàng Hỏa tốc | Chạy App Mobile riêng: eKYC FaceID vào ca, Radar nhận đơn 20s/vuốt đơn chờ, ứng COD, giao/hoàn/hủy đơn, ví PayOS |
| 9 | `ROLE_SUPPORT` | Nhân viên Hỗ trợ & CSKH | Trực tổng đài xử lý khiếu nại: xem thông tin Khách hàng & Tài xế, gọi điện xác minh, cập nhật kết quả *Đã xử lý (`RESOLVED`)* |
| 10 | `ROLE_ACCOUNTANT` | Kế toán Ngân quỹ & Đối soát | Quản trị dòng tiền thực 100% DB, đối soát COD Shop, duyệt phiếu thu/chi & bảng lương 3P |
| 11 | `ROLE_INVENTORY_MANAGER` | Quản lý Kho Vật tư | Cấp phát bao tải, kẹp chì, cuộn tem nhiệt, thu hồi thiết bị hỏng và thanh lý phế liệu |
| 12 | `ROLE_SECURITY_GUARD` | Bảo vệ / Kiểm soát Cổng | Giám sát an ninh ra vào kho và đối chiếu phương tiện |
| 13 | `ROLE_MERCHANT` | Chủ Shop / Khách hàng Gửi | Tạo đơn lẻ/lô Excel, tự động đo khoảng cách bản đồ, in tem, theo dõi Live GPS, đối soát ví & gửi khiếu nại |

---

## 2. ĐẶC TẢ CHI TIẾT 10 PHÂN HỆ CHỨC NĂNG

### 2.1. Phân hệ 1: Cổng Khách hàng & Quản lý Đơn hàng Đa dịch vụ (`OMS`)
- **Tạo đơn thông minh (`CreateOrderPage`)**:
  - Hỗ trợ 4 gói dịch vụ: `STANDARD` (Tiêu chuẩn), `EXPRESS` (Nhanh), `ROAD_FREIGHT` (Đường bộ nặng) và `INSTANT` (Hỏa tốc 1–2 giờ).
  - **Tự động đo khoảng cách bản đồ**: khi chọn vị trí lấy và giao trên bản đồ (hoặc định vị GPS hiện tại), hệ thống tự động gọi OSRM tính chính xác số km đường bộ và khóa/ẩn ô nhập khoảng cách thủ công để chống sai lệch cước.
  - Hỗ trợ tạo đơn hàng loạt bằng file Excel (`BatchOrderPage`) và kết nối 5 Open API tích hợp sàn TMĐT (`EcommerceOpenApiController`).
- **Định giá Động & Phụ thu Thời tiết / Lễ Tết (`InstantPricingService`)**:
  - Giá sàn tối thiểu một chuyến Hỏa tốc: **`minFare = 17.000 VNĐ`** (`baseDistanceKm = 2.0 km`, mỗi km tiếp theo `5.000 VNĐ/km`).
  - Admin cấu hình linh hoạt các quy tắc phụ thu động (`WEATHER`, `HOLIDAY`, `PEAK_HOUR`, `CUSTOM`) theo tỉnh/thành và khung giờ hiệu lực; hệ thống tự động nhân hệ số (`MULTIPLIER`) trước rồi cộng phụ phí cố định (`FIXED_ADD`).
- **Đồng bộ Trạng thái Thời gian thực & Tra cứu Live GPS (`TrackOrderPage`)**:
  - Mọi bước chuyển trạng thái của đơn thường lẫn đơn Hỏa tốc đều bắn sự kiện **STOMP WebSocket** tức thì.
  - Bản đồ hành trình hiển thị trực tiếp vị trí xe máy tài xế Hỏa tốc đang di chuyển (`GET /api/v1/dispatch/live`), kèm ảnh đại diện FaceID, họ tên, SĐT và biển số xe của tài xế.

### 2.2. Phân hệ 2: Động cơ Điều phối Hỏa tốc & Khóa Bi quan 2 Lớp (`go-dispatch`)
- **Tìm kiếm Bán kính Mở rộng (`3km → 5km → 10km`)**:
  - Truy vấn tài xế trực tuyến qua **Redis GEO** và kiểm tra điều kiện đủ tư cách (`checkDriverEligibility`: đã duyệt `APPROVED`, đang kích hoạt, không bận đơn Hỏa tốc khác, không bị khóa hủy đơn trong ngày và số dư ví khả dụng `>= 20%` phí ship).
- **Xác nhận 20 Giây Bắt buộc (Không tự động ép nhận đơn)**:
  - Mọi đơn hàng (kể cả đơn trong danh sách chờ khi tài xế di chuyển vào khu vực qua `OnDriverLocationUpdate`) đều gửi bản tin `ORDER_OFFER` với đồng hồ đếm ngược **20 giây**, hiển thị đầy đủ điểm lấy/giao, **tên hàng hóa, khối lượng thực tế (`actualWeightGram`)**, số tiền ứng COD và thu nhập ròng 80%.
  - Nếu tài xế bấm **Từ chối** hoặc hết 20 giây không phản hồi, hệ thống đặt cooldown cho cặp `(orderId, driverId)` và tự động chào đơn cho tài xế tiếp theo.
- **Hàng chờ Khu vực & Thanh Đơn chờ Vuốt ngang trên Radar**:
  - Nếu chưa có tài xế nhận trong bán kính `3km`, đơn tự động đưa vào hàng chờ khu vực (`WAITING_DRIVER`) hiển thị ghim cam 📦 trên bản đồ Radar (tới `50km`) và hiển thị dạng các thẻ nhỏ vuốt trái/phải ở đáy màn hình Radar để tài xế chủ động chọn nhận.
- **Khóa Bi quan 2 Lớp Chống Nhận trùng Cấp Mili-giây (Double-Layer Pessimistic Locking)**:
  - **Lớp 1 (Redis Distributed Lock)**: `SET dispatch:lock:order:{id} owner NX PX 5000` kết hợp giải phóng nguyên tử bằng Lua script tại `ClaimWaitingOrder` và `offerWaitingOrder`.
  - **Lớp 2 (PostgreSQL Row-Level Lock)**: `@Lock(LockModeType.PESSIMISTIC_WRITE)` (`SELECT ... FOR UPDATE`) trong `OrderRepository.findByIdForUpdate`.
  - Kết quả: nếu 5–10 tài xế bấm **Nhận đơn** trong cùng 1 mili-giây, duy nhất **1 tài xế** đầu tiên thành công; toàn bộ request còn lại nhận `409 Conflict` sạch sẽ.

### 2.3. Phân hệ 3: Ứng dụng Di động Tài xế Hỏa tốc (`mobile-driver`)
- **Đăng ký bằng SĐT & Hồ sơ Số hóa**: dùng trực tiếp số điện thoại làm định danh đăng nhập, chọn ngày sinh qua DatePicker, tải ảnh giấy tờ lên Cloudinary.
- **Check-in Khuôn mặt eKYC 2 Bước Vào Ca**:
  - Bắt buộc thực hiện mỗi lần bật nút nhận đơn trên Radar (kèm hiệu ứng loading chuyển trạng thái).
  - Bước 1 giữ thẳng mặt trong khung Oval + Bước 2 thực hiện thử thách Liveness ngẫu nhiên; hỗ trợ đèn trợ sáng màn hình và thuật toán cân bằng sáng Gamma/khử nhiễu cho môi trường thiếu sáng.
- **Đổ Nhạc chuông Liên tục & Chạy ngầm khi Tắt màn hình**:
  - Phát lặp nhạc chuông `order_ringtone.wav` (`expo-audio`, `shouldPlayInBackground: true`, `playsInSilentMode: true`) + rung máy liên tục cho tới khi tài xế bấm nhận, từ chối hoặc hết 20s.
  - Duy trì **Android Foreground Service** (`expo-location` + `expo-task-manager`), thông báo ưu tiên tối đa (`expo-notifications`) và đồng bộ đồng hồ thực `SYNC_CLOCK`, đảm bảo tắt màn hình vẫn nhận đơn, đổ chuông và tính giờ chính xác.
- **Xác nhận Chống Bấm nhầm trên Radar**:
  - Cả nút **Nhận đơn** ở thanh đơn chờ vuốt ngang lẫn nút **Nhận đơn ngay** trong popup 20s đều có bước xác nhận rõ ràng trước khi chốt nhận đơn.
- **Thực hiện Giao hàng, Ứng COD, Gọi nhanh, Chỉ đường & POD**:
  - Nút **Chỉ đường Google Maps** mở thẳng ứng dụng Google Maps vạch sẵn lộ trình đến Shop hoặc Khách.
  - Nút **Gọi Shop** và **Gọi Khách** 1 chạm ngay tại thẻ địa chỉ lấy/giao hàng.
  - **Cơ chế COD Hỏa tốc**: tài xế ứng trước tiền mặt COD cho Shop khi lấy hàng và thu lại từ Khách khi giao (cộng thêm cước bên nào trả cước).
  - **Bắt buộc chụp ảnh giao hàng (POD)** + hộp thoại xác nhận đã giao: upload ảnh Base64 qua `/api/v1/media/upload-base64-async` vào Kafka xử lý ngầm lên Cloudinary, tự khôi phục `getPendingResultAsync` trên Android và kèm Camera dự phòng ngay trong app.
  - **Đồng bộ Radar tức thì**: sau khi hoàn tất giao/hoàn/hủy đơn, màn hình Radar tự đối soát `GET /api/v1/orders/instant-driver/active` để xóa sạch banner đơn cũ.
- **Quy tắc Hủy đơn Vừa nhận & Giới hạn Khóa Tài khoản Theo ngày**:
  - Khi đơn đang ở trạng thái `ASSIGNED` (trước khi lấy hàng), tài xế có thể bấm **Hủy nhận đơn** với lý do (*Xe hỏng*, *Hàng to nặng sai kích thước khai báo*, *Không liên hệ được với shop*...).
  - Đơn bị hủy quay về `CREATED` / `SEARCHING` để bắn cho tài xế khác. Nếu **1 đơn hàng bị tài xế hủy quá 5 lần (`> 5`, từ lần thứ 6)**, hệ thống **tự động hủy đơn (`CANCELLED`)** và hiển thị toàn bộ danh sách lý do các tài xế đã hủy cho Chủ Shop xem.
  - Mỗi tài xế chỉ được hủy tối đa **5 lần/ngày**; ở **lần hủy thứ 6 trong ngày**, hệ thống tự động **khóa quyền nhận đơn đến hết ngày (`00:00` ngày hôm sau)**, ngắt Radar ngay lập tức và **tự động mở khóa lại** khi bước sang ngày mới.

### 2.4. Phân hệ 4: Quản lý Kho `WMS` & Điều vận Xe tải `TMS`
- Quét mã vạch liên tục tốc độ cao, phân loại theo vùng định tuyến (`AreaSortingScannerPage`).
- Đóng bao tải tổng (**Master Bag**), khóa **Seal chì an ninh**, in nhãn nhiệt A6 và lập lệnh điều vận xe tải đường trục (**DO**). Cổng tài xế xe tải chỉ cho phép hoàn tất chuyến khi đã bàn giao đủ 100% số bao trên xe.

### 2.5. Phân hệ 5: Bưu tá Chặng cuối (`ROLE_SHIPPER`) & Hoàn hàng 3 Lượt
- Giao diện tác nghiệp bưu tá 4 tab, chụp POD đính kèm tọa độ GPS/OTP, thu hộ tiền mặt hoặc sinh mã **VietQR PayOS** động, nộp tiền mặt cuối ca và tự động kích hoạt chuyển hoàn sau 3 lượt phát thất bại.

### 2.6. Phân hệ 6: Ví Điện tử PayOS Tự động, Kế toán Ngân quỹ & Đối soát COD
- **Ví Tài xế Hỏa tốc**: nạp tiền trực tuyến qua mã QR **PayOS** tự động cộng số dư tức thì; rút tiền và quyết toán cước hoàn toàn tự động (đơn tiền mặt trừ 20% chiết khấu từ ví tài xế cộng thẳng vào ví công ty; đơn online cộng 80% vào ví tài xế và 20% vào ví công ty).
- **Thống kê Lịch sử & Thu nhập Tài xế**: lọc lịch sử đơn và xem biểu đồ thu nhập ròng theo **Ngày / Tuần / Tháng / Năm**.
- **Dashboard Kế toán**: 100% truy vấn số liệu thực từ PostgreSQL, tách bạch quỹ tiền thu hộ COD và doanh thu cước thực tế của công ty.

### 2.7. Phân hệ 7: Quản trị Nhân sự 2 Tab, Chấm công FaceID & Lương 3P
- Trang Quản trị Nhân sự tách riêng **Tab Nhân viên Bưu cục** và **Tab Tài xế Hỏa tốc**: quy trình duyệt hồ sơ 1 chiều chặt chẽ (đã Duyệt hoặc Từ chối sẽ ẩn nút thao tác ngược lại), nút **Khóa / Mở khóa** cho mọi tài khoản trừ Admin, và cập nhật ảnh chuẩn FaceID (đồng thời làm ảnh đại diện hiển thị cho khách hàng & hồ sơ tài xế).
- Động cơ tính lương **3P Logistics** tự động tổng hợp công chấm công + sản lượng giao nhận + KPI, tích hợp AI sinh bản giải trình chi tiết.

### 2.8. Phân hệ 8: Khiếu nại Đơn hàng của Shop & Tổng đài Xử lý `ROLE_SUPPORT`
- Chủ Shop gửi khiếu nại trên các đơn đã hoàn thành (`DELIVERED` / `RETURNED`) theo các chủ đề chuẩn: *Tài xế chưa giao hàng nhưng đã bấm hoàn thành*, *Tài xế bất lịch sự*, *Tài xế thu thêm / thu thừa tiền của khách*, *Hàng hóa hư hỏng*, *Sai lệch COD*, *Khác*.
- Tài khoản nhân viên **`ROLE_SUPPORT`** đăng nhập vào thẳng **Trung tâm Hỗ trợ & Xử lý Khiếu nại (`/complaints`)**, xem đầy đủ thông tin **Khách hàng (Shop & Người nhận)** và **Tài xế (Họ tên, SĐT bấm gọi ngay, ảnh đại diện, biển số & hãng xe)**, cập nhật nội dung giải quyết và chuyển trạng thái thành **Đã xử lý (`RESOLVED`)** để khách hàng theo dõi trực tiếp kết quả.

### 2.9. Phân hệ 9: Quản lý Kho Vật tư, Thiết bị & Thu hồi Phế liệu
- Quản lý tồn kho vật tư tại kho tổng và các bưu cục, phiếu xuất cấp phát có xác nhận 2 chiều, phiếu thu hồi thiết bị hỏng và duyệt bán phế liệu tích hợp tài chính.

### 2.10. Phân hệ 10: Hệ sinh thái 6 Ứng dụng AI/RAG & Sao lưu Cloudflare R2
- 6 luồng AI: Chatbot CSKH Tool-Calling + RAG tri thức nội bộ, Tối ưu lộ trình VRP, Dự báo thời gian giao ETA, Giải trình bảng lương 3P, AI tự động viết bài Blog & Săn Lead Marketing, cùng cơ chế Multi-LLM Fallback & Guardrails chống Prompt Injection.
- Lưu trữ toàn bộ ảnh nghiệp vụ trên **Cloudinary** (xử lý ngầm qua Kafka) và tự động sao lưu CSDL hàng đêm lên **Cloudflare R2**.

---

## 3. YÊU CẦU PHI CHỨC NĂNG (NON-FUNCTIONAL REQUIREMENTS)

1. **Tính nhất quán đồng thời (Concurrency Safety)**: Khóa bi quan 2 lớp (`Redis SET NX` + PostgreSQL `PESSIMISTIC_WRITE`) đảm bảo tuyệt đối `0` trường hợp gán trùng đơn dưới tải cao.
2. **Tốc độ phản hồi Trải nghiệm Người dùng**: Các tác vụ nặng như upload ảnh POD/giấy tờ và quyết toán ví được tách bất đồng bộ qua **Apache Kafka**, trả kết quả HTTP `< 30ms`.
3. **Khả năng vận hành Di động Nền**: Ứng dụng tài xế duy trì kết nối định vị & chuông báo đơn mới ngay cả khi màn hình điện thoại tắt.
4. **An toàn Bảo mật**: JWT HMAC-SHA256 + Refresh Token Rotation, `X-Internal-Secret` so sánh hằng thời gian (`MessageDigest.isEqual`) giữa Go và Spring Boot, phân quyền `@PreAuthorize` chặt chẽ tới từng endpoint, chống DDoS/429 ở màn hình chờ duyệt.
