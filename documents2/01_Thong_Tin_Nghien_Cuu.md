# 01. THÔNG TIN NGHIÊN CỨU
**Dự án: Rikkei_Post — Nền tảng Quản lý Bưu chính & Chuyển phát nhanh Thông minh**

---

## 1. Họ tên
- **Người thực hiện nghiên cứu & phát triển:** **Nguyễn Công Hưởng**
- **Vai trò trong dự án:** Solo Fullstack Lead, Microservices & AI Architect *(độc lập khảo sát nghiệp vụ, thiết kế cơ sở dữ liệu, lập trình Backend/Frontend, tích hợp AI và triển khai hạ tầng Production)*.
- **Tài khoản quản trị & tác giả hồ sơ:** `admin_rikkei` / `huongcaoha1994@gmail.com`.

## 2. Nghiệp vụ / lĩnh vực nghiên cứu
- **Lĩnh vực chính:** Logistics — Chuyển phát nhanh Thương mại Điện tử & Bưu chính Thông minh (**Express Delivery, Last-Mile & 3PL Supply Chain**).
- **Mô hình vận hành tham chiếu thực tế:** Tổng Công ty Cổ phần Bưu chính Viettel (**Viettel Post — Mã CK: VTP**) kết hợp quy chuẩn bưu chính quốc gia (**QCVN 1:2015/BTTTT**, **Vpostcode**, **Thông tư 22/2017/TT-BTTTT**).
- **Phạm vi nghiệp vụ chuyên sâu:**
  1. **Mạng lưới Hub-and-Spoke 3 chặng:** First-Mile (tiếp nhận đơn tại Shop/Drop-off), Middle-Mile Linehaul (điều vận xe tải trục liên tỉnh), Last-Mile (giao tận tay người nhận & hoàn hàng).
  2. **Quản lý kho chia chọn (WMS) & Định tuyến bưu chính:** Định giá cước động theo trọng lượng thực vs. thể tích, sinh mã vận đơn `RKP...`, tem nhiệt A6 Code 128 / QR Code, Routing Code 3 cấp gắn cửa xuất (`Chute ID`), đóng bao tải `Master Bag` niêm phong `Seal` kẹp chì.
  3. **Quản lý vận tải (TMS) & Bưu tá hiện trường (Last-Mile):** Lệnh điều vận xe tải (`Dispatch Order`), đồng bộ trạng thái WebSocket STOMP thời gian thực, bản đồ số Leaflet GIS, tối ưu thứ tự phát (VRP), xác thực giao hàng điện tử POD (ảnh Watermark GPS, chữ ký số, OTP) và quy trình giao thất bại tối đa 3 lần chuyển hoàn (`RETURNING`).
  4. **Tài chính thu hộ COD & Lương 3P Logistics:** Thanh toán VietQR động qua PayOS (NAPAS 247), quyết toán ca bưu tá, đối soát tự động cấn trừ ví Shop (`MerchantWallet`), sổ cái phiếu thu/chi (`PaymentVoucher`), chấm công FaceID + Geofence GPS và cơ cấu lương 3P (`P1 Vị trí + P2 Sản lượng + P3 KPI`) tự động chi trả từ quỹ công ty sang ví nhân viên.
  5. **AI Logistics, Kho tri thức RAG & Khôi phục thảm họa (DR):** Chatbot CSKH Tool Calling chống Prompt Injection, Kho tri thức RAG đa định dạng (`Apache Tika` + `PDFBox`), AI Giải trình Lương 3P, AI Auto-Blogging, AI Quét khách hàng tiềm năng trên Facebook theo ngày và sao lưu CSDL tự động lên Cloudflare R2.

## 3. Tuần báo cáo
- **Kỳ báo cáo:** **Tổng hợp hoàn thiện mở rộng Tuần 1–2 (Kỳ báo cáo ngày 25/11/2026 – 02/12/2026)**.
- **Ngữ cảnh nối tiếp từ hồ sơ [documents/](file:///d:/My_Project/Logistics_research_project/documents/README.md):**
  - Hồ sơ Tuần 1 (chốt ngày `27/11/2026`) đã hoàn tất khảo sát mô hình Viettel Post và nghiệm thu khung 7 Sprint cốt lõi (`SRS`, `Architecture Design`, `Data Model`, `init_db.sql`, 5 chuyên đề `.docx`).
  - Từ `27/11/2026` đến `02/12/2026`, báo cáo tuần này cập nhật toàn bộ quá trình kiểm chứng chuyên sâu, bổ sung tính năng thực chiến và tinh chỉnh hệ thống Production (nâng quy mô thực tế lên **49 JPA Entities**, **31 REST Controllers**, **38 trang Frontend**, đồng bộ tự động chi lương vào ví nhân viên, tích hợp Cloudinary cho CKEditor 5, sửa tương thích RAG PDFBox `2.0.31`, giới hạn AI Social Lead chỉ quét bài Facebook thực tế trong ngày và tích hợp sao lưu/khôi phục trực tiếp Cloudflare R2 trên trang quản trị).

## 4. Giai đoạn nghiên cứu
- **Giai đoạn hiện tại:** **Giai đoạn 3 & 4 song hành — Thực nghiệm trên hệ thống tích hợp, Tinh chỉnh AI/Tài chính & Chuẩn hóa Vận hành Production**.
- **Vị trí trên Lộ trình 4 Tuần ([Ke_Hoach_Nghien_Cuu_Logistics_4_Tuan.md](file:///d:/My_Project/Logistics_research_project/documents/Ke_Hoach_Nghien_Cuu_Logistics_4_Tuan.md)):**

| Giai đoạn | Tên giai đoạn | Thời gian trọng tâm | Trạng thái đến 02/12/2026 |
| :--- | :--- | :---: | :--- |
| **Giai đoạn 1** | Khảo sát & Nghiên cứu nghiệp vụ thực tế Viettel Post | Tuần 1 (đến 27/11) | **Hoàn thành** (5 tài liệu `.docx` Master & Chuyên đề 1–4) |
| **Giai đoạn 2** | Đặc tả SRS, Thiết kế Kiến trúc & Dữ liệu Code-First | Tuần 1–2 | **Hoàn thành** (`SRS`, `Architecture`, `ERD`, `init_db.sql`, `business_flows/`) |
| **Giai đoạn 3** | Lập trình Fullstack, Tích hợp AI/RAG/Payment & Kiểm thử E2E | Tuần 2–3 (đến 02/12) | **Đang thực nghiệm hoàn tất** (13 test suite JUnit, Vite build, E2E live) |
| **Giai đoạn 4** | Vận hành Production, Sao lưu R2 & Tối ưu tải nâng cao | Tuần 4 (tiếp nối) | **Đã lên sóng domain thực tế** (`https://huongcaoha.site`), tiếp tục tối ưu tải & PgVector |
