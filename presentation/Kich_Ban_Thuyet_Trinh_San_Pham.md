# KỊCH BẢN THUYẾT TRÌNH & DEMO GIỚI THIỆU SẢN PHẨM RIKKEI POST v4.0 (DÀNH CHO KHÁCH HÀNG & ĐỐI TÁC)

- **File Slide trình chiếu:** `presentation/Slide_Gioi_Thieu_San_Pham_Rikkei_Post.html` (20 Slide)
- **Thời lượng chuẩn:** 20 – 25 phút Thuyết trình + 10 phút Live Demo & Hỏi đáp (Q&A)
- **Phím tắt khi đứng thuyết trình:**
  - `F`: Bật chế độ Toàn màn hình
  - `←` / `→` hoặc `Phím cách (Space)`: Chuyển Slide
  - `N`: Bật/tắt ngăn kéo Lời thoại diễn giả ngay dưới chân màn hình
  - `O`: Mở bảng Tổng quan 20 Slide để nhảy nhanh tới bất kỳ tính năng nào khách hàng hỏi
  - `T`: Chuyển đổi giao diện Sáng (Light) / Tối (Dark) phù hợp máy chiếu hội trường
  - **Click chuột vào ảnh giao diện:** Phóng to toàn màn hình (Lightbox) để chỉ rõ từng nút chức năng

---

## PHẦN 1: TẦM NHÌN GIẢI PHÁP & KIẾN TRÚC HỢP NHẤT (SLIDE 01 – 02)

### Slide 01 — Trang bìa: Nền Tảng Bưu Chính Liên Tỉnh & Giao Hàng Hỏa Tốc Thời Gian Thực
- **Ảnh hiển thị:** `01_trang_chu_cong_khach_hang.png`
- **Thời lượng:** 1 phút
- **Lời thoại chuẩn:**
  > "Kính chào Quý Khách hàng và Đối tác! Hôm nay tôi xin trân trọng giới thiệu **Rikkei Post v4.0** — Nền tảng phần mềm Logistics hợp nhất thế hệ mới.
  > Thay vì doanh nghiệp phải mua và vận hành rời rạc một phần mềm bưu cục liên tỉnh riêng, rồi lại phải thuê phát triển một ứng dụng gọi tài xế giao hỏa tốc nội đô riêng, Rikkei Post v4.0 hợp nhất trọn vẹn **hai động cơ vận tải** trên cùng một nền tảng duy nhất: vừa quản lý mạng lưới Bưu cục Hub-and-Spoke toàn quốc, vừa vận hành đội ngũ Tài xế công nghệ giao hàng Hỏa tốc 1–2 giờ như GrabExpress hay ShopeeFood."

### Slide 02 — Kiến Trúc Đa Ngôn Ngữ Polyglot Microservices
- **Ảnh hiển thị:** Sơ đồ SVG Kiến trúc + `02_dashboard_tong_quan_he_thong.png`
- **Thời lượng:** 1.5 phút
- **Lời thoại chuẩn:**
  > "Về mặt kiến trúc cốt lõi để chạy thật trên môi trường Production: hệ thống được thiết kế theo mô hình **Polyglot Microservices**.
  > - Toàn bộ nghiệp vụ lõi, sổ cái tài chính, 56 bảng dữ liệu và phân quyền 13 vai trò được đảm nhiệm bởi **Java 21 và Spring Boot 4.1**.
  > - Riêng luồng định vị GPS liên tục và bắn đơn Hỏa tốc cần tốc độ phản hồi dưới 30 mili-giây được tách thành vi dịch vụ độc lập viết bằng ngôn ngữ **Go 1.23 kết hợp Redis GEO** của Uber và hàng đợi sự kiện **Apache Kafka 3.8**.
  > Ngay từ giây phút Chủ Shop tạo đơn, hệ thống tự động rẽ nhánh thông minh: đơn Thường/Nhanh đi về Bưu cục, còn đơn Hỏa tốc đẩy thẳng tới App Mobile của Tài xế công nghệ."

---

## PHẦN 2: HÀNH TRÌNH CHỦ SHOP & ĐỊNH GIÁ ĐỘNG (SLIDE 03 – 05)

### Slide 03 — Chủ Shop Đặt Đơn Hỏa Tốc: Tự Động Tính Km Bản Đồ & Min Cước 17.000đ
- **Ảnh hiển thị:** `03_shop_tao_don_hoa_toc_17k.png`
- **Thời lượng:** 1.5 phút
- **Điểm nhấn chỉ vào màn hình:** Click phóng to ảnh `03` chỉ vào vùng chọn gói **Hỏa tốc** và khung **Ước tính Cước phí Động 17.000 đ**.
- **Lời thoại chuẩn:**
  > "Hãy bắt đầu từ góc nhìn của Chủ Shop khi đặt đơn Hỏa tốc. Trước đây nếu cho người dùng tự nhập số km thì rất dễ xảy ra gian lận nhập ít km hơn thực tế. Ở Rikkei Post v4.0, chúng tôi đã loại bỏ hoàn toàn ô tự điền khoảng cách — hệ thống tự động đo lộ trình đường đi ngắn nhất trên bản đồ từ tọa độ Shop tới Khách nhận.
  > Mức giá sàn tối thiểu cho đơn Hỏa tốc được khóa ở mức **17.000 VNĐ**, các km vượt tiếp theo nhân tự động theo đơn giá cấu hình, hỗ trợ linh hoạt Shop trả hoặc Khách nhận trả qua Tiền mặt hoặc mã QR PayOS."

### Slide 04 — Quản Trị Giá Ship & Hệ Số Phụ Thu Thời Tiết / Lễ Tết (Admin)
- **Ảnh hiển thị:** `04_admin_quan_ly_gia_ship_surge.png`
- **Thời lượng:** 1 phút
- **Lời thoại chuẩn:**
  > "Khi trời mưa bão lớn, ngập lụt, kẹt xe giờ cao điểm hay dịp nghỉ Lễ Tết, làm sao để thu hút tài xế mở máy chạy đơn? Trên trang Quản trị Admin, ban điều hành có riêng màn hình **Quản lý Giá Ship Hỏa tốc**, cho phép thay đổi mức giá sàn, đơn giá mỗi km và bật/tắt tức thì các hệ số nhân phụ thu **Surge Pricing** (ví dụ x1.3 giờ cao điểm, x1.5 mưa bão, x2.0 dịp Tết) mà không cần đội ngũ IT can thiệp vào mã nguồn."

### Slide 05 — Bản Đồ Trực Tuyến Theo Dõi Lộ Trình Shipper Di Chuyển
- **Ảnh hiển thị:** `05_ban_do_theo_doi_lo_trinh_live_gps.png`
- **Thời lượng:** 1 phút
- **Lời thoại chuẩn:**
  > "Ngay khi đơn hàng có tài xế nhận, cả Chủ Shop lẫn Khách mua hàng đều nhìn thấy trực tiếp chiếc xe máy của tài xế đang di chuyển trên bản đồ đường phố theo thời gian thực qua WebSocket. Đặc biệt, hệ thống hiển thị rõ **ảnh chân dung khuôn mặt thật** của tài xế đã được Admin thẩm định cùng biển số xe, tạo sự tin cậy tuyệt đối. Và toàn bộ nền bản đồ Vector OpenFreeMap này hoàn toàn không tốn phí API Key hàng tháng cho doanh nghiệp."

---

## PHẦN 3: ĐỘNG CƠ ĐIỀU PHỐI GO DISPATCH & APP TÀI XẾ HỎA TỐC (SLIDE 06 – 12)

### Slide 06 — Bắn Đơn Xác Nhận 20 Giây (Đổ Chuông Ngầm Khi Tắt Màn Hình) & Khóa Bi Quan 2 Lớp
- **Ảnh hiển thị:** Sơ đồ khóa 2 lớp + `06_mobile_popup_moi_nhan_don_20s.png`
- **Thời lượng:** 2 phút
- **Lời thoại chuẩn:**
  > "Một điểm rất tinh tế trong nghiệp vụ thực tế: hệ thống **không tự động ép gán đơn** vào tài xế, vì nhỡ kiện hàng cồng kềnh quá sức chở của xe thì sẽ gây kẹt đơn. Thay vào đó, Go Dispatch tìm tài xế gần nhất trong bán kính 3km và bắn **Popup mời nhận đơn trong 20 giây** kèm nhạc chuông reo liên tục cho đến khi tài xế bấm Nhận hoặc Từ chối.
  > Ngay cả khi tài xế mở app xong bấm tắt khóa màn hình bỏ điện thoại vào túi áo, nhờ cơ chế **Foreground Service chạy ngầm và đồng bộ đồng hồ `SYNC_CLOCK`**, máy vẫn đổ chuông báo đơn và đếm giờ chính xác! Nếu tài xế từ chối hoặc hết 20 giây, đơn tự động bắn sang người kế tiếp. Và khi nhiều tài xế cùng bấm nhận 1 đơn chờ trong cùng 1 phần nghìn giây, cơ chế **Khóa bi quan 2 lớp** tại Redis và PostgreSQL đảm bảo 100% không bao giờ có chuyện 1 đơn bị gán cho 2 tài xế."

### Slide 07 — Tuyển Dụng Tài Xế Bằng SĐT & Quản Trị Nhân Sự 2 Tab (Duyệt eKYC 1 Chiều)
- **Ảnh hiển thị:** `07_mobile_dang_ky_tai_xe_ekyc.png` + `08_admin_2_tab_nhan_su_duyet_ekyc.png`
- **Thời lượng:** 1.5 phút
- **Lời thoại chuẩn:**
  > "Trên ứng dụng di động dành cho Tài xế Hỏa tốc phát triển bằng React Native: khâu đăng ký cực kỳ gọn gàng — tài xế dùng thẳng **Số điện thoại làm tài khoản đăng nhập**, chọn ngày sinh qua thẻ lịch chuẩn chống nhập sai, chụp CCCD và bằng lái xe tải thẳng lên đám mây Cloudinary.
  > Ở phía trang Quản trị Admin, mục Nhân sự được tách bạch rõ ràng làm **2 Tab**: một tab cho *Nhân viên Bưu cục*, một tab cho *Tài xế Hỏa tốc*, trang bị nút **Khóa / Mở khóa tài khoản** cho mọi nhân sự trừ Admin. Quy trình xét duyệt eKYC là máy trạng thái 1 chiều bất biến: đã Duyệt thì không thể Từ chối lại, và trạng thái duyệt đồng bộ tức thì về App Tài xế mà không gây nghẽn mạng."

### Slide 08 — Check-in Khuôn Mặt Liveness 2 Bước Kiểu Shopee Chống Gian Lận
- **Ảnh hiển thị:** `09_mobile_checkin_khuon_mat_liveness.png`
- **Thời lượng:** 1.5 phút
- **Lời thoại chuẩn:**
  > "Để chống triệt để tình trạng 2–3 người chạy chung một tài khoản tài xế, hoặc dùng mánh khóe lấy ảnh cũ trên điện thoại khác giơ trước camera để qua mặt hệ thống: mỗi lần tài xế bấm bật nút nhận đơn đều bắt buộc vượt qua bước **Check-in khuôn mặt Liveness 2 bước** tương tự ứng dụng Shopee Driver và ngân hàng số.
  > Hệ thống có thuật toán tự động bù sáng thông minh để nhận diện chuẩn xác ngay cả khi tài xế vào ca ban đêm ở nơi thiếu sáng, đối chiếu trực tiếp với ảnh gốc do Admin cấp."

### Slide 09 — Bản Đồ Radar Xe Máy & Dải Đơn Chờ Vuốt Ngang Có Xác Nhận 2 Bước
- **Ảnh hiển thị:** `10_mobile_radar_ban_do_va_don_cho.png`
- **Thời lượng:** 1.5 phút
- **Lời thoại chuẩn:**
  > "Sau khi Check-in xong, màn hình Radar hiện ra với nút bật/tắt nhỏ gọn phía trên để nhường tối đa không gian cho bản đồ đường phố cùng biểu tượng **Chiếc xe máy** bám sát vị trí thật của tài xế.
  > Nếu tại thời điểm Shop đặt đơn mà bán kính 3km chưa có tài xế nào bật máy, đơn hàng sẽ nằm trong **Danh sách đơn chờ** ở cạnh dưới cùng của màn hình Radar. Tài xế bật app lên sau hoặc ở hơi xa có thể vuốt sang trái, sang phải để lướt xem từng đơn chờ và bấm nhận thủ công kèm hộp thoại xác nhận chống bấm nhầm."

### Slide 10 — Giao Hàng Thực Chiến: Chỉ Đường Google Maps, Gọi 1 Chạm & Ứng Tiền COD
- **Ảnh hiển thị:** `11_mobile_don_dang_giao_goi_1_cham.png`
- **Thời lượng:** 1.5 phút
- **Lời thoại chuẩn:**
  > "Ở màn hình *Đơn đang giao*, mọi thao tác đều tối ưu cho tài xế chạy ngoài đường:
  > - Ngay tại khung địa chỉ của cả **Shop** lẫn **Khách hàng** đều có nút **Gọi điện 1 chạm** chuyển thẳng ra cuộc gọi, và nút **Chỉ đường** tự động mở ứng dụng Google Maps vạch sẵn lộ trình di chuyển.
  > - Về nghiệp vụ tiền thu hộ COD của đơn Hỏa tốc: tài xế sẽ chủ động **ứng trước tiền hàng cho Shop** lúc nhận đồ, sau đó thu lại tiền mặt từ Khách nhận; bên nào chịu phí ship thì hệ thống tự cộng chính xác tiền cước vào số tiền phải thu của bên đó."

### Slide 11 — Chụp Ảnh POD Chạy Ngầm Qua Kafka & Kỷ Luật Hủy Đơn 5 Lần
- **Ảnh hiển thị:** `12_mobile_chup_anh_pod_xac_nhan_giao.png`
- **Thời lượng:** 1.5 phút
- **Lời thoại chuẩn:**
  > "Khi giao hàng cho khách, tài xế bắt buộc phải chụp ảnh thực tế đã giao hàng và bấm xác nhận 2 lớp. Điểm đắt giá về kỹ thuật là bức ảnh đó được đẩy qua **Kafka để upload ngầm lên Cloudinary**, giúp ứng dụng phản hồi hoàn tất ngay lập tức chứ không bắt tài xế đứng chờ loading dưới sóng 4G yếu.
  > Đồng thời hệ thống áp dụng 2 quy tắc kỷ luật thép khi hủy đơn:
  > 1. Tài xế vừa nhận đơn nếu gặp sự cố như xe hỏng, hàng quá khổ sai khai báo... có thể bấm hủy kèm lý do để đơn quay về tìm tài xế khác; nhưng nếu 1 đơn bị **quá 5 lần tài xế hủy**, hệ thống tự động hủy đơn và hiển thị đầy đủ các lý do trước đó cho Shop biết.
  > 2. Mỗi tài xế một ngày chỉ được hủy tối đa **5 lần** — hủy tới **lần thứ 6** sẽ bị **tự động khóa tài khoản đến hết ngày**, sang ngày hôm sau mới mở lại."

### Slide 12 — Lịch Sử Đơn Hàng & Thống Kê Thu Nhập Tài Xế (Ngày / Tuần / Tháng / Năm)
- **Ảnh hiển thị:** `13_mobile_lich_su_thong_ke_thu_nhap.png`
- **Thời lượng:** 1 phút
- **Lời thoại chuẩn:**
  > "Sau mỗi chuyến xe, dữ liệu trên Radar được đồng bộ sạch sẽ ngay lập tức và chuyển sang tab **Lịch sử & Thu nhập**, nơi tài xế theo dõi minh bạch doanh thu và số cuốc xe hoàn thành theo **Ngày, Tuần, Tháng, Năm**."

---

## PHẦN 4: TÀI CHÍNH PAYOS TỰ ĐỘNG & TRUNG TÂM KHIẾU NẠI CSKH (SLIDE 13 – 14)

### Slide 13 — Ví Tài Xế PayOS Tự Động 100% & Đối Soát Chiết Khấu Quỹ Công Ty
- **Ảnh hiển thị:** `14_mobile_vi_tai_xe_nap_payos_qr.png` + `15_ke_toan_doi_soat_quy_cong_ty.png`
- **Thời lượng:** 1.5 phút
- **Lời thoại chuẩn:**
  > "Về bài toán quản lý ví tài xế: chúng tôi tích hợp trực tiếp cổng thanh toán **PayOS VietQR**. Tài xế nạp tiền bằng quét mã QR, rút tiền hay hệ thống khấu trừ chiết khấu đều vận hành **tự động 100% không cần kế toán duyệt thủ công**. Mỗi đơn hoàn thành, 20% tiền chiết khấu tự động cộng thẳng vào **Tài khoản số dư của Công ty** hiển thị trực tiếp trên bảng điều khiển Kế toán."

### Slide 14 — Khiếu Nại Sau Giao Hàng Của Shop & Cổng Nhân Viên Hỗ Trợ (`ROLE_SUPPORT`)
- **Ảnh hiển thị:** `16_shop_gui_khieu_nai_don_hang.png` + `17_support_xu_ly_khieu_nai_cskh.png`
- **Thời lượng:** 1.5 phút
- **Lời thoại chuẩn:**
  > "Nếu một đơn hàng tài xế đã bấm hoàn thành nhưng xảy ra sự cố — như tài xế chưa giao thật, thái độ bất lịch sự, thu thêm tiền hoặc thiếu tiền thừa của khách — Chủ Shop có ngay chức năng **Gửi khiếu nại**.
  > Khiếu nại lập tức đổ về màn hình riêng của đội ngũ trực tổng đài **`ROLE_SUPPORT`**. Tại đây nhân viên hỗ trợ nhìn thấy đầy đủ hồ sơ và SĐT của cả Khách hàng lẫn Tài xế để gọi điện xác minh, sau đó nhập biên bản kết quả xử lý và chuyển trạng thái sang **Đã xử lý** để Chủ Shop theo dõi minh bạch."

---

## PHẦN 5: MẠNG LƯỚI BƯU CHÍNH LIÊN TỈNH, AI RAG & ĐÁM MÂY (SLIDE 15 – 20)

### Slide 15 — Khai Thác Kho WMS: Đóng Bao Master Bag, Kẹp Chì Seal & Tem Nhiệt A6
- **Ảnh hiển thị:** `18_wms_dong_bao_master_bag_tem_a6.png`
- **Thời lượng:** 1 phút
- **Lời thoại chuẩn:**
  > "Quay sang động cơ thứ hai dành cho hàng hóa liên tỉnh Bắc – Trung – Nam: Hệ thống WMS cho phép thủ kho dùng súng mã vạch gom hàng trăm kiện nhỏ cùng tuyến đích vào bao tải tổng **Master Bag**, bấm dây kẹp chì an ninh **SEAL** chống rút ruột và in tem nhiệt khổ A6 tích hợp kép cả Barcode 128 lẫn QR Code."

### Slide 16 — Điều Vận Xe Tải Đường Trục TMS & Bưu Tá Bưu Cục (Quy Tắc 3 Lần & Khóa Nợ COD)
- **Ảnh hiển thị:** `19_tms_dieu_van_xe_tai_va_buu_ta.png`
- **Thời lượng:** 1 phút
- **Lời thoại chuẩn:**
  > "Trưởng bưu cục lập lệnh điều vận cho đội xe tải trực thuộc; tài xế xe tải dùng camera quét nạp bao lên thùng và chỉ hoàn thành được chuyến khi 100% bao tải đã được kho đích quét nhận đủ. Ở chặng phát cuối, bưu tá bưu cục phải phát đủ 3 lần thất bại mới được hoàn hàng (dưới 3 lần phải nhập lại kho bưu cục), và nếu còn nợ tiền COD ca trước chưa nộp thì hệ thống tự khóa không cho lấy đơn mới đi giao."

### Slide 17 — Quản Trị Nhân Sự Bưu Cục: Chấm Công FaceID Geofence, Lương 3P & Kho Vật Tư
- **Thời lượng:** 1 phút
- **Lời thoại chuẩn:**
  > "Toàn bộ hoạt động nội bộ tại bưu cục cũng được số hóa khép kín: nhân viên chấm công khuôn mặt trong bán kính GPS 150m quanh bưu cục, hệ thống tự động tính bảng lương theo mô hình **3P** cuối tháng và quản lý chặt từng chiếc bao tải, dây chì seal, súng mã vạch cấp phát cho nhân viên."

### Slide 18 — Hệ Sinh Thái 6 Luồng Trí Tuệ Nhân Tạo (Spring AI 2.0 + RAG)
- **Ảnh hiển thị:** `20_ai_chatbot_rag_va_sao_luu_r2.png`
- **Thời lượng:** 1 phút
- **Lời thoại chuẩn:**
  > "Đặc biệt, Rikkei Post v4.0 tích hợp sẵn 6 luồng AI trên nền tảng **Spring AI 2.0 và Vector RAG**: nổi bật là Trợ lý ảo CSKH có khả năng truy vấn trực tiếp cơ sở dữ liệu để trả lời vị trí đơn hàng cho khách 24/7, cùng AI OCR đọc ảnh vận đơn, kiểm duyệt hàng cấm, dự báo giờ giao ETA và tối ưu hóa tuyến đường VRP."

### Slide 19 — Hạ Tầng Đám Mây Cloudinary CDN, Sao Lưu Cloudflare R2 & Độ Tin Cậy
- **Thời lượng:** 1 phút
- **Lời thoại chuẩn:**
  > "Toàn bộ hệ thống được thiết kế chuẩn Production: 100% hình ảnh lưu trên **Cloudinary CDN**, cơ sở dữ liệu tự động nén và sao lưu hàng đêm lên **Cloudflare R2** đảm bảo khôi phục thảm họa trong dưới 30 phút, và toàn bộ 4 phân hệ Backend Java, Go Dispatch, Web React và Mobile Driver đều đạt 100% bài kiểm thử tự động."

### Slide 20 — Tổng Kết Giá Trị Thương Mại & Mời Trải Nghiệm Live Demo
- **Thời lượng:** 1 phút
- **Lời thoại chuẩn:**
  > "Tóm lại, với **Rikkei Post v4.0**, Quý Doanh nghiệp sở hữu ngay một siêu nền tảng hợp nhất cả Chuyển phát bưu chính toàn quốc lẫn Giao hàng hỏa tốc công nghệ nội đô — chặt chẽ về dòng tiền, chống gian lận từ gốc và tối ưu tốc độ trải nghiệm người dùng. Ngay bây giờ, xin mời Quý vị cùng theo dõi phần **Demo trực tiếp** trên Web và Điện thoại, cũng như đặt câu hỏi cho đội ngũ chúng tôi. Xin trân trọng cảm ơn!"
