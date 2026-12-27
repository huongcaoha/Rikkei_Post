# DANH SÁCH 20 ẢNH CHỤP MÀN HÌNH CHUẨN CHO SLIDE GIỚI THIỆU SẢN PHẨM RIKKEI POST v4.0

> **Hướng dẫn sử dụng cực nhanh:**
> 1. Bạn chỉ cần chụp màn hình các giao diện thực tế của dự án theo bảng dưới đây và lưu vào thư mục:
>    `d:\My_Project\Logistics_research_project\presentation\images\`
> 2. Đặt **đúng tên file** như cột **Tên file chuẩn** bên dưới.
> 3. File HTML (`Slide_Gioi_Thieu_San_Pham_Rikkei_Post.html`) đã được lập trình **tự động nhận diện mọi đuôi ảnh phổ biến** (`.png`, `.jpg`, `.jpeg`, `.webp`). Ví dụ: bạn lưu `01_trang_chu_cong_khach_hang.png` hay `01_trang_chu_cong_khach_hang.jpg` đều tự động lên hình ngay lập tức mà **không cần sửa code HTML**!
> 4. Khi bấm vào bất kỳ ảnh nào trên Slide, hệ thống sẽ mở **Lightbox phóng to toàn màn hình** để khách hàng quan sát rõ từng chi tiết UI. Nếu ảnh nào chưa kịp chụp, Slide vẫn hiển thị khung hướng dẫn thẩm mỹ để bạn thuyết trình bình thường.

---

## Bảng Tổng Hợp 20 File Ảnh Theo Đúng Thứ Tự Hành Trình Demo

| STT | Tên file chuẩn (Lưu trong `presentation/images/`) | Xuất hiện tại Slide | Thiết bị / Khung | Tài khoản & Màn hình cần mở để chụp | Nội dung trạng thái cần thấy rõ trên ảnh |
| :-: | :--- | :-: | :-: | :--- | :--- |
| **01** | `01_trang_chu_cong_khach_hang.png` | **Slide 01** (Trang bìa) | 💻 Web Browser | Trang chủ Website công khai (`http://localhost:3000`) | Banner thương hiệu **Rikkei Post**, ô tra cứu mã vận đơn công khai và các gói dịch vụ Bưu chính & Hỏa tốc. |
| **02** | `02_dashboard_tong_quan_he_thong.png` | **Slide 02** (Tổng quan 2 Động cơ) | 💻 Web Browser | Đăng nhập `ROLE_ADMIN` → **Tổng quan (Dashboard)** | Các thẻ KPI tổng sản lượng đơn hàng, doanh thu, biểu đồ tỷ trọng đơn Bưu chính & Hỏa tốc thời gian thực. |
| **03** | `03_shop_tao_don_hoa_toc_17k.png` | **Slide 03** (Shop Tạo đơn Hỏa tốc) | 💻 Web Browser | Đăng nhập `ROLE_MERCHANT` (Chủ Shop) → **Tạo đơn hàng mới** | Chọn tab **Hỏa tốc**, chọn 2 địa chỉ để hệ thống **tự động tính km trên bản đồ** (không còn ô tự điền km) và khung **Ước tính Cước phí Động** hiển thị mức cước tối thiểu **17.000 đ** (hoặc cao hơn theo km). |
| **04** | `04_admin_quan_ly_gia_ship_surge.png` | **Slide 04** (Quản trị Giá & Surge) | 💻 Web Browser | Đăng nhập `ROLE_ADMIN` → **Quản lý Giá cước Hỏa tốc** | Cấu hình giá sàn tối thiểu **17.000 VNĐ**, đơn giá 5.000đ/km và danh sách quy tắc nhân hệ số **Surge Pricing** (Mưa bão, Giờ cao điểm, Lễ Tết). |
| **05** | `05_ban_do_theo_doi_lo_trinh_live_gps.png` | **Slide 05** (Live GPS Tracking) | 💻 Web Browser | Chủ Shop hoặc Khách nhận → **Chi tiết đơn Hỏa tốc / Tra cứu hành trình** | Bản đồ trực tuyến hiển thị đường lộ trình, vị trí tài xế di chuyển realtime qua WebSocket kèm **ảnh đại diện khuôn mặt thật**, tên & SĐT tài xế. |
| **06** | `06_mobile_popup_moi_nhan_don_20s.png` | **Slide 06** (Go Dispatch & Bắn đơn 20s) | 📱 Mobile App | App Tài xế (`mobile-driver`) khi có đơn Hỏa tốc mới bắn tới | **Popup mời nhận đơn đếm ngược 20 giây** (đang đổ nhạc chuông), hiển thị rõ địa chỉ lấy/giao, cước phí, khối lượng và 2 nút **Từ chối / Nhận đơn ngay**. |
| **07** | `07_mobile_dang_ky_tai_xe_ekyc.png` | **Slide 07** (Tuyển dụng & eKYC) | 📱 Mobile App | App Tài xế → Màn hình **Đăng ký Tài xế Hỏa tốc** | Form đăng ký dùng **Số điện thoại** (không cần username), bộ chọn lịch **DatePicker ngày sinh** và các ô tải ảnh CCCD 2 mặt + Bằng lái xe. |
| **08** | `08_admin_2_tab_nhan_su_duyet_ekyc.png` | **Slide 07** (Quản lý Nhân sự 2 Tab) | 💻 Web Browser | Đăng nhập `ROLE_ADMIN` → **Quản lý Hồ sơ Nhân sự** | Hiển thị rõ **2 Tab tách biệt** (*Nhân viên Bưu cục* & *Tài xế Hỏa tốc*), trạng thái duyệt 1 chiều bất biến, cập nhật ảnh mẫu Check-in và nút **Khóa / Mở khóa** tài khoản. |
| **09** | `09_mobile_checkin_khuon_mat_liveness.png` | **Slide 08** (FaceID Liveness 2 Bước) | 📱 Mobile App | App Tài xế → Bấm bật nhận đơn → Màn hình **Check-in vào ca** | Khung ngắm camera hình **Oval kiểu Shopee**, thanh tiến trình xác thực Liveness 2 bước (nhìn thẳng + thử thách chuyển động) chống chụp lại ảnh cũ. |
| **10** | `10_mobile_radar_ban_do_va_don_cho.png` | **Slide 09** (Radar Xe máy & Đơn chờ) | 📱 Mobile App | App Tài xế → Tab **Radar** (Đang bật trực tuyến) | Thanh bật/tắt nhỏ gọn phía trên, bản đồ đường phố OpenFreeMap sắc nét hiển thị **icon Xe máy**, và **dải thẻ Đơn chờ vuốt ngang** ở dưới cùng màn hình. |
| **11** | `11_mobile_don_dang_giao_goi_1_cham.png` | **Slide 10** (Giao đơn & Gọi 1 Chạm) | 📱 Mobile App | App Tài xế → Tab **Đơn đang giao** | Thẻ địa chỉ Shop và Khách nhận đều có nút **Gọi điện 1 chạm**, nút **Chỉ đường (mở Google Maps)** và bảng hướng dẫn **Tài xế ứng trước tiền COD** thu lại của bên trả cước. |
| **12** | `12_mobile_chup_anh_pod_xac_nhan_giao.png` | **Slide 11** (Chụp POD Kafka & Hủy đơn) | 📱 Mobile App | App Tài xế → Bước **Chụp ảnh xác nhận Đã giao hàng** (hoặc Modal Hủy đơn) | Giao diện chụp ảnh bằng chứng giao hàng cho khách kèm hộp thoại xác nhận chống bấm nhầm trước khi hoàn tất đơn. |
| **13** | `13_mobile_lich_su_thong_ke_thu_nhap.png` | **Slide 12** (Lịch sử & Thu nhập) | 📱 Mobile App | App Tài xế → Tab **Lịch sử** | Bộ lọc thống kê thu nhập theo **Ngày / Tuần / Tháng / Năm**, tổng doanh thu ròng, số đơn hoàn thành và danh sách lịch sử các chuyến giao hàng. |
| **14** | `14_mobile_vi_tai_xe_nap_payos_qr.png` | **Slide 13** (Ví Tài xế PayOS) | 📱 Mobile App | App Tài xế → Tab **Ví Tài xế** → Nạp tiền | Hiển thị số dư ví khả dụng, mã **QR động PayOS VietQR** nạp tiền tự động không cần kế toán duyệt tay và lịch sử biến động số dư. |
| **15** | `15_ke_toan_doi_soat_quy_cong_ty.png` | **Slide 13** (Quỹ Công ty & Đối soát) | 💻 Web Browser | Đăng nhập `ROLE_ACCOUNTANT` → **Tài chính & Đối soát COD** | Số dư **Tài khoản Quỹ Công ty** (tự động cộng 20% chiết khấu đơn hỏa tốc), danh sách giao dịch PayOS và phê duyệt đối soát COD cho Shop. |
| **16** | `16_shop_gui_khieu_nai_don_hang.png` | **Slide 14** (Shop Khiếu nại Đơn) | 💻 Web Browser | Đăng nhập `ROLE_MERCHANT` → Đơn đã hoàn thành → **Khiếu nại** | Modal gửi khiếu nại với danh sách chủ đề (*Tài xế chưa giao hàng*, *Thái độ bất lịch sự*, *Thu thêm tiền / Thiếu tiền thừa*...) hoặc màn hình xem kết quả đã xử lý. |
| **17** | `17_support_xu_ly_khieu_nai_cskh.png` | **Slide 14** (Trung tâm CSKH `ROLE_SUPPORT`) | 💻 Web Browser | Đăng nhập `ROLE_SUPPORT` → **Quản lý Khiếu nại Đơn hàng** | Bảng danh sách khiếu nại kèm chi tiết **Thông tin Chủ Shop, Khách nhận, Tài xế** và khung nhập kết quả xử lý chuyển trạng thái **Đã xử lý (RESOLVED)**. |
| **18** | `18_wms_dong_bao_master_bag_tem_a6.png` | **Slide 15** (WMS Master Bag & Tem A6) | 💻 Web Browser | Đăng nhập `ROLE_WAREHOUSE_STAFF` → **Đóng bao Master Bag** | Màn hình quét gom kiện vào bao tải theo kho đích, khóa mã kẹp chì **SEAL** và bản xem trước **Tem nhãn nhiệt A6** (gồm Barcode 128 + QR Code). |
| **19** | `19_tms_dieu_van_xe_tai_va_buu_ta.png` | **Slide 16** (TMS Xe tải & Bưu tá) | 💻 Web / Mobile | Đăng nhập `ROLE_TRUCK_DRIVER` hoặc `ROLE_SHIPPER` → **Cổng tác nghiệp** | Giao diện Tài xế xe tải quét camera nạp bao lên chuyến xe đường trục hoặc Cổng tác nghiệp 7 nhóm đơn của Bưu tá bưu cục. |
| **20** | `20_ai_chatbot_rag_va_sao_luu_r2.png` | **Slide 18** (Trợ lý AI RAG & Cloud R2) | 💻 Web Browser | Mở cửa sổ **Trợ lý AI CSKH** góc phải dưới (hoặc trang Sao lưu R2 Admin) | Khung hội thoại Chatbot AI trả lời thông minh về hành trình vận đơn & chính sách cước phí bằng tiếng Việt tự nhiên. |

---

## Mẹo Chụp Ảnh Đẹp Nhất Cho Buổi Thuyết Trình Khách Hàng
- **Đối với giao diện Web (`01`–`05`, `08`, `15`–`20`):** Mở trình duyệt ở độ phân giải `1920x1080` (zoom `100%`), ẩn thanh Bookmark để khung hình rộng và chuyên nghiệp (`Win + Shift + S`).
- **Đối với giao diện App Tài xế (`06`, `07`, `09`–`14`):** Chụp màn hình trực tiếp trên điện thoại đang mở **Expo Go** (tỷ lệ dọc điện thoại `9:19.5` hoặc `9:16`). Khung giả lập Smartphone trên Slide đã được thiết kế chuẩn tỷ lệ màn hình điện thoại dọc nên ảnh lắp vào sẽ vừa khít như thiết kế Figma thực thụ!
