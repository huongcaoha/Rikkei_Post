# KỊCH BẢN THUYẾT TRÌNH BÁO CÁO NGHIÊN CỨU LOGISTICS & HỆ THỐNG RIKKEI POST (16 SLIDE)

- **File trình chiếu:** `presentation/Slide_Gioi_Thieu_San_Pham_Rikkei_Post.html`
- **Phong cách thiết kế:** Tối giản chuyên nghiệp chuẩn doanh nghiệp (tập trung vào sơ đồ kiến trúc, icon công nghệ trực quan, số liệu định lượng, sơ đồ chức năng 3 vai trò trọng tâm và ảnh chụp giao diện thực tế có phóng to Lightbox).
- **Cấu trúc 4 Phần logic:**
  - **Phần 01 (Slide 01 – 04):** Quá trình nghiên cứu quy trình Logistics tham chiếu từ **Viettel Post**, kết quả đạt được sau **04 tuần** và tổng quan bộ 3 sản phẩm **Rikkei Post (Web App • Mobile App • Driver App)**.
  - **Phần 02 (Slide 05 – 12):** Giới thiệu **Mô hình Quản trị Khép kín 10 Nghiệp vụ**, **Stack Công nghệ, Framework & Thư viện** sử dụng trong dự án, và **Sơ đồ Chức năng + Giao diện Thực tế của 03 vai trò trọng tâm: Admin, Chủ Shop & Tài xế (Driver)**.
  - **Phần 03 (Slide 13 – 15):** Giới thiệu 3 sản phẩm phần mềm đã hoàn thiện (**Web Application**, **Mobile App PWA**, **Native Driver App**).
  - **Phần 04 (Slide 16):** Kiểm chứng chất lượng kỹ thuật & Tổng kết.

---

## PHẦN 01: NGHIÊN CỨU NGHIỆP VỤ VIETTEL POST, KẾT QUẢ 4 TUẦN & TỔNG QUAN SẢN PHẨM

### Slide 01 — Trang bìa: Nghiên Cứu Quy Trình Logistics & Hệ Thống Quản Trị Khép Kín Rikkei Post
- **Ảnh minh họa:** `01_tong_quan_he_thong_rikkei_post.jpg`
- **Lời thoại trình bày:**
  > "Kính chào Ban Lãnh đạo, Quý Khách hàng và Đối tác. Bài trình bày hôm nay xin báo cáo toàn diện quá trình 4 tuần nghiên cứu chuyên sâu về quy trình hoạt động và luồng xử lý chức năng của một hệ thống Logistics thực thụ — lấy mô hình tham chiếu từ Tổng Công ty Cổ phần Bưu chính Viettel (**Viettel Post**) — đồng thời giới thiệu hệ sinh thái phần mềm **Rikkei Post** được xây dựng hoàn chỉnh sau quá trình nghiên cứu, bao gồm trọn bộ 3 sản phẩm: **Web App, Mobile App và Driver App**."

### Slide 02 — Sơ Đồ Chuỗi Vận Hành Logistics & Mô Hình Tham Chiếu Viettel Post
- **Lời thoại trình bày:**
  > "Trước khi thiết kế phần mềm, chúng tôi khảo sát quy trình vận hành thực tế của **Viettel Post** và quy chuẩn quốc gia `QCVN 1:2015/BTTTT`, tổng hợp thành chuỗi 5 bước khép kín từ Khách hàng & Đơn hàng → Tiếp nhận & Xử lý → Vận chuyển & Phân phối → Giao tận tay → Chăm sóc sau bán hàng, kèm nhánh giao hàng hỏa tốc nội đô 1–2 giờ."

### Slide 03 — Kết Quả Đạt Được Sau 04 Tuần Nghiên Cứu & Xây Dựng Sản Phẩm
- **Lời thoại trình bày:**
  > "Sau đúng 4 tuần thực thi bài bản, dự án đạt quy mô hoàn chỉnh từ khảo sát Viettel Post (Tuần 1), đặc tả SRS & ERD (Tuần 2), xây dựng hệ thống lõi Java/React/AI (Tuần 3) tới mở rộng Go Dispatch Hỏa tốc, Native Driver App và kiểm toán SonarQube + Cloud R2 (Tuần 4), với 20+ tài liệu, 56 bảng DB, 37 Controllers, 50 màn hình và 195+ Unit Tests đạt 100% PASS."

### Slide 04 — Tổng Quan Sản Phẩm Rikkei Post: Web App • Mobile App • Driver App
- **Lời thoại trình bày:**
  > "Thành quả sau 4 tuần là hệ sinh thái **Rikkei Post** vận hành trên kiến trúc đa ngôn ngữ hợp nhất một lõi dữ liệu, phục vụ đồng thời **03 ứng dụng đầu cuối**: Web Application (39 trang), Mobile App PWA cho Bưu tá/Xe tải hiện trường và Native Driver App cho Tài xế Hỏa tốc."

---

## PHẦN 02: MÔ HÌNH QUẢN TRỊ KHÉP KÍN, CÔNG NGHỆ & SƠ ĐỒ CHỨC NĂNG (ADMIN • SHOP • DRIVER)

### Slide 05 — Vòng Tròn Quản Trị Khép Kín 10 Nghiệp Vụ Trên Một Nguồn Dữ Liệu
- **Ảnh minh họa:** `05_phan_quyen_rbac_nhan_su.jpg`
- **Lời thoại trình bày:**
  > "Điểm mạnh cốt lõi của Rikkei Post là **Mô hình Quản trị Khép kín trên một nguồn dữ liệu duy nhất (56 bảng DB, 13 vai trò RBAC)**. Toàn bộ 10 nghiệp vụ từ OMS, State Machine, Kho WMS, Tuyến & Xe TMS, Kho Vật tư, Tài chính COD & PayOS, Nhân sự 3P tới CSKH, AI RAG và Backup R2 đều tự động liên thông tức thì."

### Slide 06 — Công Nghệ & Framework Sử Dụng Trong Dự Án
- **Lời thoại trình bày:**
  > "Ngay sau bức tranh nghiệp vụ là 2 nhóm trụ cột kỹ thuật được phân tách rõ ràng: **Bên trái là 9 Công nghệ & Nền tảng** gồm **Java 21, Go 1.23, TypeScript, PostgreSQL 15, Redis 7, Apache Kafka, Docker, Nginx và Gemini/OpenAI**; **Bên phải là 9 Framework phát triển** gồm **Spring Boot 3, Spring Security, Spring Data JPA, Gin Framework, React 18, Vite 5, Ant Design 5, Tailwind CSS và React Native • Expo**."

### Slide 07 — Sơ Đồ Chức Năng: Quản Trị Hệ Thống (Admin)
- **Lời thoại trình bày:**
  > "Đi sâu vào **03 vai trò trọng tâm (Admin – Chủ Shop – Tài xế)**. Đầu tiên là **Admin (`ROLE_ADMIN`)** nắm toàn quyền điều hành 6 trụ cột: Quản lý đơn hàng toàn mạng lưới, Quản lý tài chính & đối soát, Quản lý nhân sự 2 tab & phân quyền RBAC, Quản lý kho & đội xe, Cấu hình giá cước Surge & AI/RAG, và Quản lý sao lưu dữ liệu Cloudflare R2."

### Slide 08 — Hình Ảnh Thực Tế: Quản Lý Giá Cước Surge & Duyệt Nhân Sự eKYC (Admin)
- **Ảnh minh họa:** `04_admin_quan_ly_gia_ship_surge.png` & `08_admin_2_tab_nhan_su_duyet_ekyc.png`
- **Lời thoại trình bày:**
  > "Hai màn hình thực tế trên giao diện Admin: bên trái là trung tâm cấu hình ma trận biểu cước và phụ thu động Surge (giá sàn Hỏa tốc 17.000đ); bên phải là trang quản lý nhân sự tách 2 tab Nhân viên bưu cục và Duyệt hồ sơ eKYC Tài xế Hỏa tốc kèm ảnh chuẩn FaceID."

### Slide 09 — Sơ Đồ Chức Năng: Chủ Shop / Khách Hàng
- **Lời thoại trình bày:**
  > "Vai trò thứ hai là **Chủ Shop / Khách Hàng (`ROLE_MERCHANT`)** với 6 nhóm chức năng: Tạo đơn hàng đa dịch vụ (Bưu chính & Hỏa tốc), Nhập lô Excel & kết nối API TMĐT, Xem báo giá tự động theo bản đồ, In tem vận đơn khổ A6, Tra cứu hành trình GPS trực tuyến, và Đối soát ví COD kèm gửi khiếu nại."

### Slide 10 — Hình Ảnh Thực Tế: Đặt Đơn Hỏa Tốc 17K & Theo Dõi Lộ Trình Live GPS (Shop)
- **Ảnh minh họa:** `03_shop_tao_don_hoa_toc_17k.png` & `05_ban_do_theo_doi_lo_trinh_live_gps.png`
- **Lời thoại trình bày:**
  > "Giao diện thực tế của Chủ Shop: màn hình đặt đơn Hỏa tốc tự động đo khoảng cách trên bản đồ và hiển thị giá sàn 17.000đ ngay lập tức; cùng bản đồ Live GPS theo dõi lộ trình di chuyển của tài xế theo từng giây."

### Slide 11 — Sơ Đồ Chức Năng: Tài Xế Giao Hàng (Driver)
- **Lời thoại trình bày:**
  > "Vai trò thứ ba là **Tài Xế Giao Hàng (Driver)** với 6 nhóm chức năng trên ứng dụng di động: Đăng ký bằng SĐT & nộp hồ sơ eKYC (CCCD, GPLX, Xe), Check-in khuôn mặt Liveness 2 bước mỗi ca, Bật Radar nhận đơn bắn 20 giây đổ chuông ngầm hoặc nhận từ hàng chờ, Chỉ đường Google Maps & gọi Shop/Khách 1 chạm, Chụp ảnh POD chạy ngầm & hủy đơn kiểm soát tối đa 5 lần/ngày, và Quản lý ví PayOS 80% kèm thống kê thu nhập."

### Slide 12 — Hình Ảnh Thực Tế: Đăng Ký eKYC, Check-in FaceID & Bắn Đơn 20 Giây (Driver)
- **Ảnh minh họa:** `07_mobile_dang_ky_tai_xe_ekyc.png`, `09_mobile_checkin_khuon_mat_liveness.png`, `06_mobile_popup_moi_nhan_don_20s.png`
- **Lời thoại trình bày:**
  > "Ba màn hình thực tế từ ứng dụng `mobile-driver`: quy trình đăng ký SĐT & giấy tờ eKYC, màn hình xác thực khuôn mặt Liveness 2 bước có trợ sáng, và popup mời nhận đơn Hỏa tốc đếm ngược 20 giây minh bạch thu nhập ròng 80%."

---

## PHẦN 03: BỘ 03 SẢN PHẨM ỨNG DỤNG ĐÃ HOÀN THIỆN

### Slide 13 — Sản Phẩm 01: Ứng Dụng Web Quản Trị & Cổng Giao Dịch Chủ Shop
- **Ảnh minh họa:** `15_ung_dung_web_portal.jpg`
- **Lời thoại trình bày:**
  > "Tổng hợp ở góc độ sản phẩm: Sản phẩm 01 là **Web Application** gồm 39 trang React/TypeScript tối ưu Code Splitting `React.lazy`, cập nhật realtime STOMP WebSocket cho toàn bộ nghiệp vụ từ Shop, Kho WMS, Xe tải TMS tới Kế toán, CSKH và Admin."

### Slide 14 — Sản Phẩm 02: Ứng Dụng Di Động Hiện Trường Bưu Cục (Mobile App PWA)
- **Ảnh minh họa:** `16_mobile_app_buu_ta_shipper.jpg`, `16_mobile_app_ban_do_lo_trinh.jpg`, `16_mobile_app_faceid_checkin.jpg`
- **Lời thoại trình bày:**
  > "Sản phẩm 02 là **Mobile App PWA** giúp Bưu tá tuyến và Tài xế xe tải quét mã vạch bằng camera điện thoại, tối ưu lộ trình giao nhận VRP, thu tiền PayOS VietQR tại cửa và chấm công Live FaceID + GPS."

### Slide 15 — Sản Phẩm 03: Ứng Dụng Tài Xế Giao Hàng Hỏa Tốc (Native Driver App)
- **Ảnh minh họa:** `10_mobile_radar_ban_do_va_don_cho.png` & `11_mobile_don_dang_giao_goi_1_cham.png`
- **Lời thoại trình bày:**
  > "Sản phẩm 03 là **Native Driver App** phát triển bằng React Native Expo SDK 58 kết nối Go Dispatch (:8085), nổi bật với bản đồ Radar xe máy kèm dải đơn chờ vuốt ngang có khóa bi quan chống trùng đơn, chỉ đường Google Maps, gọi 1 chạm và chụp POD tải ngầm qua Kafka."

---

## PHẦN 04: KIỂM CHỨNG CHẤT LƯỢNG KỸ THUẬT & TỔNG KẾT

### Slide 16 — Kiểm Chứng Chất Lượng Kỹ Thuật & Tổng Kết Hệ Sinh Thái Rikkei Post
- **Ảnh minh họa:** `18_kiem_toan_chat_luong_sonarqube.jpg`
- **Lời thoại trình bày:**
  > "Cuối cùng, toàn bộ sản phẩm đã vượt qua kiểm toán SonarQube (đưa Bugs từ 28 về 0, lỗ hổng bảo mật từ 9 về 0) cùng 195+ bài kiểm thử tự động JUnit, Go Concurrency và Jest Mobile PASS 100%. Xin trân trọng cảm ơn Ban Lãnh đạo, Quý Khách hàng và Đối tác!"
