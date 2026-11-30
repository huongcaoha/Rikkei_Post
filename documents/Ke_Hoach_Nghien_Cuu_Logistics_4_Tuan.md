# BẢN KẾ HOẠCH NGHIÊN CỨU & TRIỂN KHAI DỰ ÁN LOGISTICS (4 TUẦN)
## MÔ HÌNH THAM CHIẾU THỰC TẾ: DOANH NGHIỆP BƯU CHÍNH VIETTEL POST

---

| **Thuộc tính** | **Nội dung** |
| :--- | :--- |
| **Dự án** | **Rikkei_Post** - Smart Express Logistics Platform |
| **Chủ đề nghiên cứu** | Nghiên cứu mô hình vận hành logistics thực tế và triển khai dự án chuyển phát nhanh thông minh |
| **Doanh nghiệp tham chiếu** | **Tổng Công ty Cổ phần Bưu chính Viettel (Viettel Post - Mã CK: VTP)** |
| **Tác giả lập kế hoạch** | **Nguyễn Công Hưởng** (Solo Fullstack Lead, Microservices & AI Architect) |
| **File bảng tính (Spreadsheet)**| **[Ke_Hoach_Nghien_Cuu_Va_Trien_Khai_Logistics_4_Tuan.xlsx](file:///d:/My_Project/Logistics_research_project/documents/Ke_Hoach_Nghien_Cuu_Va_Trien_Khai_Logistics_4_Tuan.xlsx)** |
| **Thời lượng kế hoạch** | **4 Tuần** (Tuần 1: Nghiên cứu thực tế | Tuần 2: Viết tài liệu | Tuần 3: Lập trình phát triển | Tuần 4: Triển khai Production) |
| **Định dạng trình bày** | **Gạch đầu dòng công việc trọng tâm (Bullet Points)** |
| **Ngày lập kế hoạch** | 27/11/2026 |

---

## 1. TỔNG QUAN LỘ TRÌNH 4 TUẦN (EXECUTIVE ROADMAP)

```
[TUẦN 1: TÌM HIỂU THỰC TẾ MÔ HÌNH VIETTEL POST]
  ├── Mạng lưới Hub-and-Spoke 3 chặng (First-mile, Middle-mile Linehaul, Last-mile)
  ├── Công nghệ chia chọn tự động Cross-belt, Matrix Sorter, quy trình Cross-docking
  ├── Chuẩn hóa Barcode Code 128, QR Code, Routing Code 3 cấp và tem nhiệt A6
  ├── Quy trình thu hộ COD, đối soát ví shop và quản lý ngân quỹ tiền mặt bưu tá
  ├── Quy trình ngoại lệ giao thất bại 3 lần và chuyển hoàn (RETURNING)
  └── Cơ chế quản trị nhân sự, chấm công FaceID & công thức tính lương 3P Logistics

[TUẦN 2: VIẾT TÀI LIỆU CỤ THỂ CHUẨN BỊ TRIỂN KHAI]
  ├── Tài liệu đặc tả yêu cầu phần mềm SRS (chuẩn IEEE Std 830-1998)
  ├── Thiết kế sơ đồ quan hệ thực thể ERD & CSDL Code-First (38 Entities)
  ├── Đặc tả logic định giá cước động và sinh Routing Code phân luồng cửa Chute
  ├── Đặc tả logic đóng bao Master Bag, kẹp chì seal niêm phong và in tem A6
  ├── Đặc tả logic lệnh điều vận xe tải TMS (Dispatch Order) & WebSocket real-time
  ├── Đặc tả logic bưu tá giao hàng POD GPS và chuyển hoàn trừ ví shop/thu tiền mặt
  └── Đặc tả Dashboard kế toán 100% Real DB và trợ lý AI giải trình lương 3P

[TUẦN 3: KẾ HOẠCH THỰC HIỆN DỰ ÁN (DEVELOPMENT & TEST)]
  ├── Khởi tạo Base Project Java 21, Spring Boot 4.1.x, PostgreSQL 15+ Code-First
  ├── Phát triển tầng Backend REST API cho 7 phân hệ nghiệp vụ
  ├── Xây dựng giao diện Frontend ReactJS 18+, TypeScript, Tailwind CSS, Ant Design
  ├── Tích hợp WebSocket STOMP real-time, PayOS VietQR và bản đồ Leaflet GIS
  ├── Tích hợp Spring AI 2.0 (Chatbot CSKH Tool Calling & AI Giải trình lương 3P)
  └── Kiểm thử tích hợp (Integration Test) và kiểm thử luồng toàn trình E2E

[TUẦN 4: ĐƯA DỰ ÁN LÊN PRODUCTION & GO-LIVE]
  ├── Tối ưu hiệu năng: React.lazy Code Splitting, Audio Singleton, sửa Stale-Closure
  ├── Đóng gói Docker Compose đa tầng (Multi-stage build) và thiết lập CI/CD
  ├── Chuẩn bị hạ tầng VPS Linux Ubuntu Server, cấu hình UFW Firewall & Nginx Reverse Proxy
  ├── Cấu hình chứng chỉ bảo mật SSL/TLS Let's Encrypt và cấu hình CORS chặt chẽ
  ├── Thiết lập cơ chế sao lưu CSDL tự động hàng ngày (pg_dump + gzip + Cloudflare R2)
  └── Kiểm thử tải, nghiệm thu người dùng UAT và kích hoạt Go-Live chính thức
```

---

## 2. CHI TIẾT KẾ HOẠCH THEO TỪNG TUẦN (DẠNG BẢNG GẠCH ĐẦU DÒNG)

### TUẦN 1: TÌM HIỂU THỰC TẾ VỀ MÔ HÌNH VẬN HÀNH DOANH NGHIỆP (VIETTEL POST)

| Mã CV | Hạng mục khảo sát | Gạch đầu dòng công việc nghiên cứu chi tiết | Nguồn thông tin & Link tài liệu tham khảo | Đầu ra dự kiến |
| :---: | :--- | :--- | :--- | :--- |
| **T1-01** | **Mô hình Mạng lưới Hub-and-Spoke 3 chặng** | • Tìm hiểu cấu trúc phân tầng mạng lưới: Bưu cục Spoke $\rightarrow$ Hub cấp tỉnh/vùng $\rightarrow$ Tổng kho liên miền (Mega Hub).<br>• Khảo sát chặng đầu (First-Mile): Bưu tá gom hàng tại shop (Door-pickup) hoặc shop gửi tại quầy (Drop-off).<br>• Khảo sát chặng giữa (Middle-Mile Linehaul): Tuyến xe tải đường trục chạy cố định theo khung giờ kết nối liên tỉnh Bắc - Trung - Nam.<br>• Khảo sát chặng cuối (Last-Mile): Chia chọn về bưu cục phát, phân tuyến cho bưu tá giao tận tay người nhận. | • Báo cáo thường niên Viettel Post 2023 - 2024: [viettelpost.com.vn/bao-cao-thuong-nien](https://viettelpost.com.vn/quan-he-co-dong/bao-cao-thuong-nien/)<br>• Bản cáo bạch niêm yết cổ phiếu VTP trên HOSE: [viettelpost.com.vn/ban-cao-bach](https://viettelpost.com.vn/quan-he-co-dong/ban-cao-bach/)<br>• Mạng lưới bưu cục Viettel Post: [viettelpost.com.vn/mang-luoi-buu-cuc](https://viettelpost.com.vn/mang-luoi-buu-cuc/) | Báo cáo phân tích cấu trúc mạng lưới bưu chính 3 chặng thực tế. |
| **T1-02** | **Công nghệ Chia chọn WMS & Mega Hub** | • Khảo sát công nghệ tự động hóa tại Tổ hợp Logistics Viettel Post (Mega Hub Quang Minh & Tân Bình).<br>• Tìm hiểu nguyên lý băng chuyền chia chọn tự động (Cross-belt Sorter, Matrix Sorter, AGV Robot).<br>• Khảo sát quy trình Cross-docking: Cân đo kích thước và trọng lượng tự động bằng hệ thống DWS.<br>• Tìm hiểu quy trình đóng bao tải gom hàng (Master Bag) theo tuyến đích và kẹp chì niêm phong (Seal chì). | • Chuyên trang Công nghệ Viettel Post Logistics Park: [viettelpost.com.vn/to-hop-logistics](https://viettelpost.com.vn/tin-tuc/viettel-post-khai-truong-to-hop-logistics-thong-minh/)<br>• Cổng thông tin Bộ Thông tin và Truyền thông: [mic.gov.vn](https://mic.gov.vn)<br>• Tài liệu tự động hóa kho bãi Viettel Solutions. | Sơ đồ luồng chia chọn WMS và quy chuẩn đóng bao Master Bag. |
| **T1-03** | **Quy chuẩn Barcode, Tem nhãn & Định tuyến** | • Khảo sát tiêu chuẩn mã bưu gửi duy nhất (Tracking Code) và thuật toán sinh mã bưu chính.<br>• Tìm hiểu quy chuẩn in tem nhãn nhiệt mã vạch Code 128 và QR Code dẫn đường bưu chính khổ A6/A7.<br>• Khảo sát thuật toán sinh Routing Code 3 cấp (Tỉnh/Thành - Quận/Huyện - Phường/Xã) để gán cửa xuất hàng (Chute ID).<br>• Tìm hiểu Nền tảng Bản đồ số và Mã địa chỉ bưu chính quốc gia Vpostcode. | • Quy chuẩn Kỹ thuật Quốc gia QCVN 1:2015/BTTTT: [mic.gov.vn](https://mic.gov.vn/Pages/VanBan/chi-tiet-van-ban.aspx?idVanBan=15340)<br>• Nền tảng Mã bưu chính quốc gia Vpostcode: [vpostcode.vn](https://vpostcode.vn)<br>• Bảng mã bưu chính 5 ký tự Bộ TT&TT. | Bản quy chuẩn kỹ thuật mã vận đơn, tem nhãn nhiệt và Routing Code. |
| **T1-04** | **Quy trình Thu COD, Đối soát & Quản lý Tài chính** | • Khảo sát quy trình thu tiền hộ (COD) bằng tiền mặt và chuyển khoản qua mã VietQR động.<br>• Tìm hiểu quy định bưu tá kết ca nộp tiền COD và tiền cước trong ngày (Cash Settlement).<br>• Khảo sát chu kỳ đối soát công nợ COD cho chủ Shop (hàng ngày, thứ 2-4-6 hoặc định kỳ tuần).<br>• Tìm hiểu quy trình cấn trừ cước vận chuyển, phí bảo hiểm vào tiền COD trước khi giải ngân vào ví Shop. | • Chính sách Chuyển phát & Thu hộ COD Viettel Post: [viettelpost.com.vn/dich-vu](https://viettelpost.com.vn/dich-vu/chuyen-phat-trong-nuoc/)<br>• Quy định đối soát tiền COD Viettel Post: [viettelpost.com.vn/chinh-sach-doi-soat](https://viettelpost.com.vn/tin-tuc/chinh-sach-doi-soat-tien-cod-viettel-post/)<br>• Báo cáo tài chính soát xét VTP (Vietstock). | Tài liệu luồng đối soát COD, quản lý ví Shop và quyết toán ca bưu tá. |
| **T1-05** | **Quy trình Giao thất bại 3 lần & Chuyển hoàn** | • Khảo sát cam kết chất lượng dịch vụ (SLA) và tỷ lệ phát thành công trong ngành bưu chính.<br>• Tìm hiểu quy chuẩn ghi nhận lý do giao thất bại kèm ảnh hiện trường có tọa độ GPS và thời gian.<br>• Khảo sát quy định giao lại tối đa 3 lần: Đơn hàng mang về kho bưu cục lưu giữ phát lại hôm sau.<br>• Tìm hiểu quy trình kích hoạt trạng thái Chuyển hoàn (RETURNING) về người gửi: luồng bưu kiện đi ngược Hub $\rightarrow$ bưu tá giao hoàn tận tay shop $\rightarrow$ tự động trừ ví shop hoặc thu tiền mặt. | • Quy chế bồi thường & hàng hoàn Viettel Post: [viettelpost.com.vn/chinh-sach-boi-thuong](https://viettelpost.com.vn/chinh-sach-boi-thuong/)<br>• Điều khoản dịch vụ chuyển phát thương mại điện tử Viettel Post: [viettelpost.com.vn/dieu-khoan](https://viettelpost.com.vn/dieu-khoan-su-dung/)<br>• Thông tư 22/2017/TT-BTTTT về bưu chính. | Sơ đồ cỗ máy trạng thái (State Machine) giao thất bại & chuyển hoàn. |
| **T1-06** | **Cơ chế Chấm công & Tính lương 3P Logistics** | • Khảo sát mô hình quản trị nhân sự và chấm công bưu cục/kho (FaceID nhận diện khuôn mặt + Geofence GPS).<br>• Tìm hiểu phương pháp tính lương 3P trong ngành logistics:<br>  - P1 (Position): Lương cứng định mức theo vị trí công việc.<br>  - P2 (Production): Lương sản lượng khoán theo đơn giao, đơn lấy, số km xe tải, số kiện đóng/phân loại.<br>  - P3 (Performance): Thưởng KPI hoàn thành tỷ lệ SLA giao đúng giờ, thưởng chất lượng phục vụ.<br>• Khảo sát cơ chế giải trình minh bạch bảng lương cho người lao động. | • Báo cáo Quản trị Nhân sự & ESG Viettel Post: [viettelpost.com.vn/quan-he-co-dong](https://viettelpost.com.vn/quan-he-co-dong/)<br>• Tạp chí Logistics Việt Nam (VLA) - Chuyên đề Lương 3P: [vla.com.vn](https://vla.com.vn)<br>• Quy chế tiền lương Tập đoàn Viettel. | Công thức toán học tính lương 3P và phương án ứng dụng AI giải trình. |

---

### TUẦN 2: VIẾT TÀI LIỆU CỤ THỂ CHUẨN BỊ CHO TRIỂN KHAI DỰ ÁN THỰC TẾ

| Mã CV | Hạng mục tài liệu | Gạch đầu dòng công việc chi tiết | Tiêu chuẩn & Phương pháp áp dụng | Sản phẩm đầu ra |
| :---: | :--- | :--- | :--- | :--- |
| **T2-01** | **Tài liệu Đặc tả Yêu cầu Phần mềm (SRS)** | • Biên soạn tài liệu SRS theo chuẩn quốc tế IEEE Std 830-1998 / ISO 29148:2018.<br>• Đặc tả 7 phân hệ chức năng: Cổng khách hàng OMS, Quản lý kho WMS, Quản lý vận tải TMS, Bưu tá Last-Mile, Kế toán tài chính, Nhân sự & Lương 3P, Tối ưu tuyến đường AI.<br>• Đặc tả các tác nhân và cơ chế Đa vai trò (Many-to-Many giữa User và Role qua bảng `user_role`).<br>• Đặc tả các yêu cầu phi chức năng (NFR): Tốc độ quét barcode $< 80\text{ms}$, bảo mật JWT, hiệu năng React.lazy và độ sẵn sàng $99.9\%$. | • IEEE Std 830-1998 / ISO 29148<br>• Nghiệp vụ Hub-and-Spoke Viettel Post<br>• Clean Architecture | **[Tai_Lieu_Dac_Ta_SRS.docx](file:///d:/My_Project/Logistics_research_project/documents/Tai_Lieu_Dac_Ta_SRS.docx)** (Word 63KB) & **[SRS_Rikkei_Post.md](file:///d:/My_Project/Logistics_research_project/documents/SRS_Rikkei_Post.md)** |
| **T2-02** | **Sơ đồ Thực thể ERD & CSDL Code-First** | • Thiết kế mô hình quan hệ thực thể toàn diện gồm 38 Entity Java Code-First trên Hibernate/JPA.<br>• Xây dựng sơ đồ Mermaid ERD mô tả các mối liên kết 1-N, N-N, Cascade Type và Fetch Type tối ưu.<br>• Thiết lập các chỉ mục hiệu năng (Composite Indexes): `idx_orders_tracking_code`, `idx_orders_current_status`, `idx_orders_assigned_po`, `idx_orders_created_at`, `idx_master_bags_seal`, `idx_dispatch_code`.<br>• Viết script khởi tạo cơ sở dữ liệu hoàn chỉnh `init_db.sql` tích hợp ràng buộc toàn vẹn và dữ liệu mẫu. | • Code-First ORM Spring Data JPA<br>• PostgreSQL 15+ Dialect<br>• Sơ đồ quan hệ thực thể Mermaid ERD | **[Data_Model_ERD_Rikkei_Post.md](file:///d:/My_Project/Logistics_research_project/documents/Data_Model_ERD_Rikkei_Post.md)** & **[init_db.sql](file:///d:/My_Project/Logistics_research_project/documents/init_db.sql)** |
| **T2-03** | **Đặc tả Logic Định giá & Định tuyến Bưu chính** | • Đặc tả công thức định giá cước động: So sánh khối lượng thực vs khối lượng thể tích $(D \times R \times C) / 6000$.<br>• Xây dựng ma trận giá cước `PricingMatrix` theo vùng miền: Nội tỉnh, Nội miền, Cận miền, Liên miền.<br>• Đặc tả thuật toán tự động sinh Routing Code 3 cấp (ví dụ: `HN-02-HBT`) từ địa chỉ hành chính 3 cấp của người nhận.<br>• Đặc tả logic tự động ánh xạ Routing Code sang số hiệu cửa xuất chia chọn (Chute ID / Gate) trong kho Hub. | • Công thức quy đổi thể tích IATA / Bưu chính<br>• CSDL 34 tỉnh và 3.321 phường xã | Module `PricingPolicy`, `PricingMatrix` & `RoutingEngine` trong SRS |
| **T2-04** | **Đặc tả Logic Đóng bao WMS & Điều vận TMS DO** | • Đặc tả quy trình đóng bao Master Bag: Quét gom nhiều kiện hàng, tự động cộng dồn số kiện và khối lượng.<br>• Đặc tả quy tắc niêm phong mã Seal chì độc nhất; khóa bao không cho thêm/bớt hàng sau khi niêm phong; in tem A6.<br>• Đặc tả quy trình lập Lệnh điều vận xe tải (Dispatch Order - DO) kết nối 2 kho/hub và nạp bao tải lên xe.<br>• Đặc tả logic an toàn: Nút quét nạp bao của tài xế chỉ ẩn khi chuyến đi hoàn thành; nút hoàn thành chuyến xe chỉ mở khi 100% bao tải đã được kho đích quét nhập. | • Nghiệp vụ Cross-docking WMS & TMS Linehaul<br>• Đồng bộ trạng thái Real-time WebSocket | Quy trình nghiệp vụ Master Bag & Dispatch Order trong SRS & ADD |
| **T2-05** | **Đặc tả Logic Bưu tá Last-Mile & Chuyển hoàn** | • Đặc tả giao diện Mobile Web tối ưu cảm ứng chia 4 tab: [Lấy hàng] - [Đang giao] - [Đã xong] - [Lấy đơn trả shop].<br>• Đặc tả quy trình giao hàng POD: Chụp ảnh hiện trường có Watermark (GPS + Ngày giờ + Mã đơn), chữ ký số, OTP cho đơn $> 2$ triệu VNĐ.<br>• Đặc tả logic xử lý giao thất bại: Lần 1 và 2 mang về bưu cục phát lại hôm sau; Lần 3 kích hoạt chuyển hoàn (RETURNING).<br>• Đặc tả logic hoàn hàng trả Shop: Kiểm tra ví Shop tự động trừ cước hoàn, nếu thiếu tiền thì cảnh báo nhắc bưu tá thu tiền mặt trước khi chụp ảnh POD hoàn tất. | • Chuẩn xác thực giao hàng điện tử POD<br>• PayOS VietQR API & State Machine | Cỗ máy trạng thái đơn hàng (Order State Machine) & Bằng chứng POD |
| **T2-06** | **Đặc tả Kế toán Ngân quỹ & Động cơ Lương 3P AI** | • Đặc tả bảng điều khiển Kế toán 100% Real Database: Công thức tính ngân quỹ công ty từ trước đến nay, tiền COD thu hộ, nợ shop, cước vận chuyển, chi phí phiếu chi voucher và chi phí lương 3P.<br>• Đặc tả quy trình lập và duyệt Phiếu Thu - Chi (`PaymentVoucher`) đính kèm chứng từ.<br>• Đặc tả công thức tính lương 3P Logistics: $P_1$ (Vị trí) + $P_2$ (Sản lượng) + $P_3$ (Hiệu suất KPI) + Phụ cấp - Khấu trừ.<br>• Đặc tả quy chuẩn hộp thoại xem trước (Modal Preview) báo cáo AI giải trình minh bạch bảng lương cho người lao động. | • Chuẩn mực Kế toán Doanh nghiệp VAS<br>• Mô hình đãi ngộ 3P Logistics Standard<br>• Spring AI 2.0 GA Prompt Engineering | **[Architecture_Design_Rikkei_Post.md](file:///d:/My_Project/Logistics_research_project/documents/Architecture_Design_Rikkei_Post.md)** & Component `AiExplanationPreview.tsx` |

---

### TUẦN 3: KẾ HOẠCH THỰC HIỆN DỰ ÁN (DEVELOPMENT & INTEGRATION SPRINT)

| Mã CV | Khối phát triển | Gạch đầu dòng công việc lập trình & tích hợp chi tiết | Công nghệ & Thư viện sử dụng | Kết quả hoàn thành |
| :---: | :--- | :--- | :--- | :--- |
| **T3-01** | **Hạ tầng Base & CSDL Code-First** | • Khởi tạo kiến trúc dự án Spring Boot 4.1.x trên nền tảng Java 21 LTS.<br>• Cấu hình Docker Compose: PostgreSQL 15+, Redis Cache, MailHog.<br>• Định nghĩa 38 Class Entity Code-First trong gói `vn.rikkei.post.entity`.<br>• Cấu hình `spring.jpa.hibernate.ddl-auto=update` tự động sinh bảng, khóa chính, khóa ngoại và bảng trung gian `user_role`.<br>• Cấu hình HikariCP Connection Pool tối ưu kết nối và đánh Composite Indexes. | • Java 21 LTS, Spring Boot 4.1.x<br>• Spring Data JPA, Hibernate 6.x<br>• PostgreSQL 15+, HikariCP Pool | CSDL sinh tự động hoàn tất, kết nối ổn định qua cổng 5433. |
| **T3-02** | **Tầng Backend REST API Cốt lõi** | • Xây dựng hệ thống bảo mật Spring Security 6 với JWT Stateless Authentication & phân quyền RBAC.<br>• Hiện thực hóa OrderService: Tạo đơn lẻ, import đơn Excel, tính cước động, sinh mã bưu gửi RKP và Routing Code.<br>• Hiện thực hóa WmsService: Quét Inbound, tạo bao MasterBag, niêm phong seal kẹp chì, in tem nhiệt A6.<br>• Hiện thực hóa TmsService: Lập lệnh điều vận DispatchOrder, quét nạp bao lên xe tải, xử lý nhận bao tại kho đích.<br>• Hiện thực hóa FinanceService & PayrollService: Thống kê ngân quỹ 100% Real DB, phiếu thu/chi, tính lương 3P. | • Spring Security, jjwt 0.11.5<br>• Apache POI (đọc Excel)<br>• Barbecue / ZXing (barcode Code 128)<br>• MapStruct, Lombok | Hơn 45 RESTful API endpoints sẵn sàng, có tài liệu Swagger UI. |
| **T3-03** | **Giao diện Frontend Web Đa phân hệ** | • Xây dựng khung ứng dụng ReactJS 18+ với Vite, Tailwind CSS và Ant Design.<br>• Triển khai Cổng khách hàng (Customer Portal): Form tạo đơn thông minh 2 cột, bảng giá cước, lịch sử bưu gửi.<br>• Triển khai Giao diện WMS Hub: Màn hình quét Inbound siêu tốc, bàn đóng bao Master Bag, modal in tem nhiệt A6.<br>• Triển khai Giao diện TMS Vận tải: Danh sách lệnh điều vận xe tải DO, giao diện tài xế quét nạp bao bằng súng & camera.<br>• Triển khai Bảng điều khiển Kế toán: Thống kê ngân quỹ thời gian thực, bảng duyệt phiếu thu/chi, bảng kê đối soát COD. | • ReactJS 18+, TypeScript<br>• Tailwind CSS, Ant Design v5<br>• React Router v6, Axios | Giao diện người dùng hoàn thiện, hiển thị trực quan và tương thích responsive. |
| **T3-04** | **Tích hợp Real-time WebSocket, VietQR & GIS** | • Cấu hình WebSocket STOMP over SockJS tại endpoint `/ws-logistics`; tạo các topic `/topic/dispatch-orders/{id}`.<br>• Triển khai cơ chế đồng bộ real-time: Khi kho đích quét nhận bao tải, tự động bắn sự kiện cập nhật giao diện tài xế tức thì.<br>• Tích hợp cổng PayOS Open API sinh mã VietQR động NAPAS 247 cho bưu tá thu COD và nộp tiền ca.<br>• Tích hợp thư viện Leaflet Map GIS: Cắm mốc định vị các kho/hub/bưu cục và vẽ polyline nối tuyến hành trình bưu gửi. | • SockJS Client, STOMP.js<br>• PayOS Open API SDK<br>• Leaflet GIS, OpenStreetMap Tiles | Trải nghiệm real-time mượt mà không cần F5; bản đồ bưu chính và mã VietQR hoạt động chuẩn xác. |
| **T3-05** | **Tích hợp Trợ lý AI Thông minh (Spring AI)** | • Tích hợp Spring AI 2.0 (bản GA chính thức) kết nối mô hình ngôn ngữ lớn LLM.<br>• Xây dựng Chatbot AI CSKH thông minh có cơ chế Tool Calling tự động tra cứu hành trình bưu gửi và giải đáp cước phí.<br>• Xây dựng động cơ AI Giải trình Lương 3P Logistics: Phân tích dữ liệu công, sản lượng và KPI để xuất báo cáo Markdown.<br>• Hiện thực hóa component `AiExplanationPreview.tsx` hiển thị hộp thoại xem trước (Modal Preview) báo cáo giải trình trực quan. | • Spring AI 2.0 GA<br>• Gemini API / OpenAI API Client<br>• React Markdown, KaTeX | Chatbot AI phản hồi thông minh; modal preview giải trình lương 3P hoạt động ấn tượng. |
| **T3-06** | **Kiểm thử Tích hợp & Toàn trình E2E** | • Thực hiện kiểm thử đơn vị (Unit Test) cho các Service cốt lõi (Order, WMS, TMS, Billing, Payroll).<br>• Kiểm thử luồng E2E tích hợp toàn trình (Happy Path): Shop tạo đơn $\rightarrow$ Bưu tá lấy hàng $\rightarrow$ Đóng bao Hub Bắc $\rightarrow$ Điều vận xe tải liên miền $\rightarrow$ Nhập kho Hub Nam $\rightarrow$ Bưu tá giao hàng $\rightarrow$ Chụp POD $\rightarrow$ Thu COD VietQR $\rightarrow$ Đối soát ví Shop.<br>• Kiểm thử kịch bản ngoại lệ: Giao thất bại 3 lần $\rightarrow$ Nhập kho bưu cục phát $\rightarrow$ Chuyển hoàn về shop $\rightarrow$ Tự động trừ ví shop / nhắc shipper thu tiền mặt. | • JUnit 5, Mockito<br>• Postman Collection Test Runner<br>• Cypress / Selenium E2E Automation | Toàn bộ các luồng nghiệp vụ chuẩn và luồng ngoại lệ đều vượt qua kiểm thử với tỷ lệ lỗi 0%. |

---

### TUẦN 4: KẾ HOẠCH ĐƯA DỰ ÁN LÊN PRODUCTION (DEVOPS & GO-LIVE)

| Mã CV | Giai đoạn triển khai | Gạch đầu dòng công việc DevOps & Production chi tiết | Công cụ & Môi trường | Đầu ra nghiệm thu |
| :---: | :--- | :--- | :--- | :--- |
| **T4-01** | **Tối ưu Hiệu năng & Khắc phục Code Smell** | • Triển khai `React.lazy` Code Splitting cho toàn bộ các module quản trị nặng (WMS, TMS, Kế toán, Lương 3P); giảm bundle từ $2.4\text{ MB}$ xuống $< 350\text{ KB}$.<br>• Áp dụng `AudioContext Singleton Pattern` để loại bỏ cảnh báo trình duyệt và ngăn ngừa rò rỉ RAM khi quét barcode.<br>• Xử lý triệt để lỗi Stale-Closure trong Camera Barcode Scanner bằng React `useRef` lưu cache trạng thái quét mới nhất.<br>• Kiểm tra và tối ưu hóa các câu truy vấn SQL Hibernate, loại bỏ hoàn toàn lỗi N+1 Query. | • React Suspense & Dynamic Import<br>• Web Audio API Singleton<br>• SonarLint Code Quality Analyzer | Hệ thống đạt chuẩn Clean Code, FCP $< 0.8\text{s}$, thao tác quét barcode và camera cực kỳ mượt mà. |
| **T4-02** | **Đóng gói Docker & Cấu hình CI/CD Pipeline** | • Viết Dockerfile đa tầng (Multi-stage build) tối ưu dung lượng image: Backend Java (Eclipse Temurin JRE 21) và Frontend Nginx Alpine.<br>• Xây dựng tệp `docker-compose.yml` hoàn chỉnh phối hợp các dịch vụ: PostgreSQL, Redis, Backend, Frontend, Nginx Reverse Proxy.<br>• Thiết lập quy trình tự động hóa CI/CD qua GitHub Actions: Tự động chạy Unit Test, build Docker image và đẩy lên Docker Hub / Container Registry.<br>• Cấu hình tệp biến môi trường `.env.production` bảo mật tách biệt thông tin nhạy cảm. | • Docker Engine 26+, Docker Compose v2<br>• GitHub Actions / GitLab CI<br>• Docker Hub / Container Registry | Quy trình build và đóng gói tự động 1 lệnh `docker compose up -d` sẵn sàng. |
| **T4-03** | **Cấu hình Hạ tầng VPS Linux & Reverse Proxy** | • Khởi tạo máy chủ VPS Linux Ubuntu 22.04 LTS (4 vCPU, 8GB RAM, 100GB SSD NVMe).<br>• Thiết lập bảo mật máy chủ cơ bản: Vô hiệu hóa mật khẩu SSH, chuyển sang SSH Key Ed25519, đổi cổng SSH mặc định.<br>• Cấu hình UFW Firewall: Chỉ mở các cổng cần thiết 80 (HTTP), 443 (HTTPS) và cổng SSH tùy chỉnh.<br>• Cài đặt và cấu hình Nginx Reverse Proxy điều hướng tên miền chính và API Gateway, cấu hình gzip compression và HTTP/2. | • VPS Ubuntu Server 22.04 LTS<br>• UFW (Uncomplicated Firewall), Fail2ban<br>• Nginx Web Server (HTTP/2, Gzip) | Máy chủ VPS bảo mật cao, Nginx phân luồng thông suốt vào container. |
| **T4-04** | **Cấu hình Chứng chỉ Bảo mật SSL/TLS & CORS** | • Cài đặt Certbot và cấu hình chứng chỉ số SSL/TLS miễn phí từ Let's Encrypt cho domain chính thức.<br>• Cấu hình tự động gia hạn chứng chỉ SSL định kỳ qua Cron Job (`certbot renew`).<br>• Cấu hình bảo mật HTTP Security Headers trên Nginx (HSTS, X-Content-Type-Options, X-Frame-Options, CSP).<br>• Cấu hình CORS chặt chẽ trên Spring Boot Backend với `Access-Control-Max-Age = 3600L` để giảm tải preflight OPTIONS request. | • Certbot Let's Encrypt<br>• SSL/TLS 1.3 Encryption<br>• Spring Security CORS Configuration | Website đạt chứng chỉ bảo mật HTTPS ổ khóa xanh, điểm đánh giá SSL Labs hạng A+. |
| **T4-05** | **Thiết lập Chiến lược Sao lưu Tự động & DR** | • Thiết lập kịch bản sao lưu tự động CSDL hàng ngày lúc 01:00 AM (giờ thấp điểm) bằng `pg_dump` và nén `gzip -9`.<br>• Tạo mã hash SHA-256 xác thực tính toàn vẹn của tệp sao lưu dữ liệu.<br>• Đồng bộ tự động tệp nén lên Cloudflare R2 Object Storage thông qua công cụ Rclone (miễn phí 100% dung lượng tải ra).<br>• Biên soạn kịch bản khôi phục thảm họa (Disaster Recovery Runbook) với cam kết RPO $< 1$ giờ và RTO $< 15$ phút. | • Script `backup-db.sh` & `restore-db.sh`<br>• Rclone sync tool<br>• Cloudflare R2 Object Storage | **[Data_Backup_And_Disaster_Recovery_Strategy.md](file:///d:/My_Project/Logistics_research_project/documents/Data_Backup_And_Disaster_Recovery_Strategy.md)** hoạt động tin cậy. |
| **T4-06** | **Kiểm thử Tải, Nghiệm thu UAT & Kích hoạt Go-Live** | • Thực hiện kiểm thử tải và chịu lỗi (Stress Test & Load Test) với Apache JMeter mô phỏng 500 yêu cầu đồng thời.<br>• Kiểm tra giám sát hệ thống qua Spring Boot Actuator health check và Docker stats.<br>• Thực hiện nghiệm thu chấp nhận người dùng (UAT - User Acceptance Testing) với tài khoản mẫu các vai trò.<br>• Bàn giao tài liệu hướng dẫn vận hành, bàn giao mã nguồn và phát lệnh kích hoạt hệ thống Go-Live chính thức. | • Apache JMeter / k6 Load Testing<br>• Spring Boot Actuator (`:8080/actuator/health`)<br>• UAT Test Cases Checklist | Hệ thống vận hành trơn tru trên Production, sẵn sàng phục vụ người dùng thực tế. |

---

## 3. DANH MỤC TÀI LIỆU & NGUỒN THÔNG TIN THAM KHẢO VIETTEL POST

1. **Cổng thông tin điện tử Tổng Công ty Cổ phần Bưu chính Viettel**:
   - URL: [https://viettelpost.com.vn](https://viettelpost.com.vn)
   - Nội dung áp dụng: Nghiên cứu danh mục dịch vụ bưu chính (Tiết kiệm, Hỏa tốc, Chuyển phát đường bộ), chính sách cước phí và mạng lưới bưu cục toàn quốc.
2. **Bản cáo bạch niêm yết cổ phiếu Tổng Công ty CP Bưu chính Viettel (Mã CK: VTP)**:
   - URL: [https://viettelpost.com.vn/quan-he-co-dong/ban-cao-bach/](https://viettelpost.com.vn/quan-he-co-dong/ban-cao-bach/)
   - Nội dung áp dụng: Khảo sát năng lực vận tải, đội xe đường trục, thị phần chuyển phát, cơ cấu hạ tầng logistics Hub-and-Spoke và công nghệ băng chuyền chia chọn.
3. **Báo cáo thường niên & Báo cáo Quản trị Doanh nghiệp Viettel Post (2022 - 2024)**:
   - URL: [https://viettelpost.com.vn/quan-he-co-dong/bao-cao-thuong-nien/](https://viettelpost.com.vn/quan-he-co-dong/bao-cao-thuong-nien/)
   - Nội dung áp dụng: Tìm hiểu chiến lược chuyển đổi số, mô hình chia chọn tự động Cross-belt Matrix Sorter và chỉ số hoàn thành dịch vụ SLA.
4. **Tổ hợp Công viên Logistics & Chia chọn Thông minh Viettel Post (Mega Hub Quang Minh & Tân Bình)**:
   - URL: [https://viettelpost.com.vn/tin-tuc/viettel-post-khai-truong-to-hop-logistics-thong-minh/](https://viettelpost.com.vn/tin-tuc/viettel-post-khai-truong-to-hop-logistics-thong-minh/)
   - Nội dung áp dụng: Khảo sát công nghệ tự động hóa cân đo trọng lượng thể tích DWS, hệ thống robot AGV chia chọn và quy trình đóng bao Master Bag.
5. **Chính sách Dịch vụ Chuyển phát & Thu hộ COD Viettel Post**:
   - URL: [https://viettelpost.com.vn/dich-vu/chuyen-phat-trong-nuoc/](https://viettelpost.com.vn/dich-vu/chuyen-phat-trong-nuoc/)
   - Nội dung áp dụng: Nghiên cứu quy trình thu tiền hộ COD, nộp tiền cuối ca bưu tá, cấn trừ cước phí và chính sách giải ngân ví tiền Shop.
6. **Quy định Xử lý Khiếu nại, Bồi thường & Chuyển hoàn Hàng hóa**:
   - URL: [https://viettelpost.com.vn/chinh-sach-boi-thuong/](https://viettelpost.com.vn/chinh-sach-boi-thuong/)
   - Nội dung áp dụng: Nghiên cứu quy định bưu tá liên hệ phát tối đa 3 lần, nhập kho bưu cục lưu giữ và quy trình chuyển hoàn thu cước shop/thu tiền mặt.
7. **Tiêu chuẩn Kỹ thuật Quốc gia về Dịch vụ Bưu chính (QCVN 1:2015/BTTTT)**:
   - URL: [https://mic.gov.vn](https://mic.gov.vn)
   - Nội dung áp dụng: Quy chuẩn về thời gian toàn trình bưu gửi, độ an toàn bưu phẩm, quy định bưu kiện cồng kềnh và quy cách bảo đảm niêm phong.
8. **Nền tảng Bản đồ số và Mã Bưu chính Quốc gia (Vpostcode)**:
   - URL: [https://vpostcode.vn](https://vpostcode.vn)
   - Nội dung áp dụng: Khảo sát cấu trúc mã định danh bưu chính 5 ký tự và mã định vị tọa độ địa chỉ bưu chính phục vụ thuật toán gán Routing Code.
9. **Hiệp hội Doanh nghiệp Dịch vụ Logistics Việt Nam (VLA) & Tạp chí Vietnam Logistics Review**:
   - URL: [https://vla.com.vn](https://vla.com.vn)
   - Nội dung áp dụng: Nghiên cứu cơ chế khoán sản lượng và phương pháp tính lương 3P (Position - Production - Performance) trong ngành 3PL/Express.

---

*Tác giả lập kế hoạch & Kiến trúc sư Dự án:*
**Nguyễn Công Hưởng** *(Solo Fullstack Lead, Microservices & AI Architect)*
