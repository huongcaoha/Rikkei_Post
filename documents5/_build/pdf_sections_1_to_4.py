# -*- coding: utf-8 -*-
"""
Chapters 1 .. 4 of the Rikkei_Post Academic Research Report (PDF-format DOCX).
All metrics, code entities, endpoints, and operational behaviors are grounded
100% in the actual verified Rikkei_Post repository (HEAD 6346560 / ff367df).
"""
import os
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Inches
from pdf_docx_helpers import H1_BLUE, BRAND_RED, BLACK, HDR_GRAY


def build_cover_and_toc(b):
    # ---- Trang bìa (Cover Page - Header & Footer suppressed) ----
    p_logo = b.doc.add_paragraph()
    p_logo.alignment = WD_ALIGN_PARAGRAPH.CENTER
    b._p_space(p_logo, before=60, after=200, line=240)
    p_logo.add_run().add_picture(b.logo_path, width=Inches(2.15))

    p1 = b.doc.add_paragraph()
    p1.alignment = WD_ALIGN_PARAGRAPH.CENTER
    b._p_space(p1, before=60, after=80, line=260)
    b.add_run(p1, "BÁO CÁO NGHIÊN CỨU", sz=32, bold=True, color=H1_BLUE)

    p2 = b.doc.add_paragraph()
    p2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    b._p_space(p2, before=20, after=80, line=276)
    b.add_run(p2, "SỐ HOÁ VÀ HỢP NHẤT QUY TRÌNH VẬN HÀNH BƯU CHÍNH\nHUB-AND-SPOKE VÀ GIAO HÀNG HỎA TỐC THỜI GIAN THỰC",
              sz=34, bold=True, color=H1_BLUE)

    p3 = b.doc.add_paragraph()
    p3.alignment = WD_ALIGN_PARAGRAPH.CENTER
    b._p_space(p3, before=10, after=180, line=260)
    b.add_run(p3, "Từ khảo sát mô hình thực tế đến kiến trúc Polyglot Microservices, AI Suite & Go-Live VPS",
              sz=27, italic=True, color=H1_BLUE)

    p4 = b.doc.add_paragraph()
    p4.alignment = WD_ALIGN_PARAGRAPH.CENTER
    b._p_space(p4, before=40, after=140, line=280)
    b.add_run(p4, "RIKKEI_POST", sz=48, bold=True, color=BRAND_RED)

    p5 = b.doc.add_paragraph()
    p5.alignment = WD_ALIGN_PARAGRAPH.CENTER
    b._p_space(p5, before=0, after=420, line=260)
    b.add_run(p5, "Nghiên cứu nghiệp vụ · Phân tích quy trình hiện tại · Đề xuất quy trình mới · Phương án ứng dụng AI & Vận hành Production",
              sz=23, italic=True, color=BLACK)

    meta_lines = [
        ("Người thực hiện: ", "Nguyễn Công Hưởng"),
        ("Lĩnh vực nghiên cứu: ", "Logistics — Bưu chính Hub-and-Spoke & Giao hàng Hỏa tốc On-Demand"),
        ("Chu kỳ báo cáo: ", "Tuần 1 – Tuần 5 (23/11/2026 – 31/12/2026) — Tổng hợp toàn dự án"),
        ("Giai đoạn nghiên cứu: ", "Giai đoạn 5 — Hoàn thiện Polyglot, 6 AI Suite, Đóng gói & Go-Live VPS 4 GB"),
        ("Sản phẩm: ", "Hệ thống Rikkei_Post — Web Portal (39 trang), Mobile Đa vai trò (43 màn hình), Mobile Driver (11 màn hình), Backend Java 21 (37 Controllers / 56 Entities), Go Dispatch (17 Go files)"),
        ("Số liệu chốt đến: ", "31/12/2026 (https://rikkei-avatar.online)"),
    ]
    for lbl, val in meta_lines:
        mp = b.doc.add_paragraph()
        mp._p.get_or_add_pPr().append(b.doc._body._body.xpath(".")[0].nsmap and __import__("docx.oxml", fromlist=["parse_xml"]).parse_xml(
            '<w:ind xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" w:left="920"/>'
        ))
        b._p_space(mp, before=30, after=55, line=276)
        b.add_run(mp, lbl, sz=25, bold=True, color=BLACK)
        b.add_run(mp, val, sz=25, bold=False, color=BLACK)

    p_date = b.doc.add_paragraph()
    p_date.alignment = WD_ALIGN_PARAGRAPH.CENTER
    b._p_space(p_date, before=520, after=0, line=260)
    b.add_run(p_date, "Tháng 12/2026", sz=26, bold=True, color=BLACK)

    b.page_break()
    b.add_toc_section()


def build_ch1_and_ch2(b, img_dir, stats):
    # ==========================================================================
    # 1. THONG TIN NGHIEN CUU
    # ==========================================================================
    b.H1("1. THÔNG TIN NGHIÊN CỨU", page_break=True)

    b.H2("1.1. Họ tên")
    b.P("Nguyễn Công Hưởng, tác giả duy nhất của báo cáo và toàn bộ hệ thống **Rikkei_Post**, đảm nhiệm trọn vẹn từ khảo sát quy trình nghiệp vụ thực tế, thiết kế kiến trúc hệ thống, thiết kế CSDL Code-First ORM, lập trình dịch vụ lõi Java Spring Boot (`backend/`), động cơ điều phối thời gian thực Go (`go-dispatch/`), cổng Web Portal (`frontend/`), hai ứng dụng di động React Native Expo (`mobile/`, `mobile-driver/`), tích hợp hệ sinh thái AI/RAG và vận hành CI/CD lên máy chủ VPS thực tế.")

    b.H2("1.2. Nghiệp vụ / lĩnh vực nghiên cứu")
    b.P("**Lĩnh vực:** Logistics — Chuỗi cung ứng chuyển phát nhanh bưu chính **Hub-and-Spoke 3 chặng** (tham chiếu mô hình Viettel Post / QCVN 1:2015/BTTTT) kết hợp dịch vụ **Giao hàng Hỏa tốc Thời gian thực On-Demand** trên cùng một nền tảng hợp nhất.")
    b.P("**Vấn đề nghiên cứu:** Trong thực tế thị trường Việt Nam, các nền tảng vận hành tách biệt hai mảng: hệ thống bưu chính truyền thống giải quyết tốt hàng liên tỉnh qua Hub trung chuyển nhưng thiếu điều phối tài xế theo tọa độ GPS thời gian thực; ngược lại các app giao nhanh nội đô lại thiếu quy trình đóng bao Master Bag, lệnh điều vận xe tải liên vùng, kiểm soát hoàn hàng 3 lượt, quản trị kho vật tư và tính lương 3P. Nếu quản lý rời rạc bằng Excel/Zalo hoặc tách hệ thống khác CSDL, doanh nghiệp gặp sai cước, thất thoát thu hộ COD, chồng chéo trạng thái và không có dữ liệu tập trung để ứng dụng AI.")

    b.P("**Câu hỏi nghiên cứu:**", after=50)
    b.N_item("1.", "Mô hình vận hành đầy đủ từ đầu đến cuối của hệ thống Logistics kết hợp Hub-and-Spoke và Giao Hỏa tốc gồm những phân hệ nào, ai tác nghiệp trên kênh nào, quy tắc khóa dữ liệu ra sao để không phát sinh sai sót?")
    b.N_item("2.", "Làm thế nào chuẩn hóa vòng đời vận đơn hợp nhất (`Order`), công thức tính cước đa dịch vụ (`PricingMatrix` 6 nấc vs. giá sàn Hỏa tốc `17.000đ` + phụ thu `Surge`), và khóa bi quan 2 lớp (`Redis SET NX` + `PostgreSQL PESSIMISTIC_WRITE`) để chặn triệt để tình trạng hai tài xế nhận trùng một đơn?")
    b.N_item("3.", "Làm thế nào thiết kế kiến trúc **Polyglot Microservices (Java 21 + Go 1.23)** cùng hạ tầng Docker (`PostgreSQL`, `Redis`, `Kafka`, `MinIO`) chạy ổn định, an toàn trên gói VPS giới hạn **4 GB RAM / 30 GB NVMe** với chi phí tối ưu?")
    b.N_item("4.", "AI có thể can thiệp vào những khâu nào (ETA, Risk COD `3-Strike`, Surge/Hotspot, Chatbot Tool-Calling, Vision OCR, Support Copilot) mà vẫn bảo vệ trước **Prompt Injection**, tiết kiệm token (`0 token` khi gõ form) và giữ quyền quyết định cuối ở con người?")

    b.P("**Phạm vi:** 10 phân hệ nghiệp vụ khép kín trên một nguồn dữ liệu duy nhất gồm: (1) Đặt đơn OMS & TMĐT Open API; (2) Định giá động & Surge; (3) Điều phối Hỏa tốc Go Dispatch; (4) Mobile Đa vai trò & Mobile Driver App; (5) Kho bãi WMS Master Bag & Seal; (6) Điều vận Xe tải TMS & 3PL; (7) Bưu tá Last-Mile, ngoại lệ 3 lượt & Ma trận COD 4 tổ hợp; (8) Ví tài xế PayOS VietQR, Kế toán Real DB & Lương 3P; (9) Khiếu nại `ROLE_SUPPORT` & Kho Vật tư/Thu hồi; (10) CMS, AI/RAG Suite & Sao lưu thảm họa Cloudflare R2.")

    b.P("**Phương pháp nghiên cứu:**", after=45)
    b.N_item("1.", "**Nghiên cứu tài liệu & doanh nghiệp tham chiếu:** Khảo sát báo cáo thường niên Viettel Post, quy chuẩn QCVN 1:2015/BTTTT, biên soạn SRS chuẩn IEEE 830, 4 chuyên đề nghiệp vụ, thiết kế ERD Code-First và 8 đặc tả quy trình nghiệp vụ (`business_flows/`).")
    b.N_item("2.", "**Phân tích & mô hình hóa đa tầng:** Sử dụng biểu đồ xương cá (Ishikawa), ma trận truy vết Bất cập → Mục tiêu → Giải pháp, sơ đồ Swimlane đa vai trò và kiến trúc Polyglot.")
    b.N_item("3.", "**Hiện thực hóa & kiểm thử tự động đa nền tảng:** Xây dựng mã nguồn thực chạy trên `backend/`, `go-dispatch/`, `frontend/`, `mobile/`, `mobile-driver/`, viết và chạy trực tiếp `399` bài kiểm thử tự động (JUnit 5, Go race/unit tests, Jest) và `4.945` module production build.")
    b.N_item("4.", "**Triển khai thực địa & xử lý sự cố Production:** Đóng gói CI/CD qua GitHub Actions lên VPS thật (`https://rikkei-avatar.online`), hardening UFW/Log/Port và xử lý trực tiếp 4 nhóm sự cố go-live thực tế.")

    b.H2("1.3. Chu kỳ báo cáo")
    b.P("Báo cáo tổng kết kết quả toàn trình **5 Tuần (23/11/2026 – 31/12/2026)**, chốt số liệu mã nguồn và kết quả kiểm thử tự động chạy lại ngày **31/12/2026** (commit snapshot `6346560` và tài liệu tổng hợp `ff367df`).")

    b.H2("1.4. Giai đoạn nghiên cứu")
    b.P("Dự án trải qua **5 Tuần triển khai liên tiếp** từ khảo sát nghiệp vụ đến hoàn chỉnh kiến trúc Polyglot & vận hành thực tế trên Internet:")
    b.B("**Tuần 1 (đến 27/11/2026):** Khảo sát mô hình Viettel Post, 6 trụ cột bưu chính, chuẩn mã vận đơn RKP, tem nhiệt A6, quy trình COD và lương 3P Logistics.")
    b.B("**Tuần 1–2 (25/11 – 02/12/2026):** Biên soạn SRS chuẩn IEEE 830, ERD Code-First (`38 → 56` Entities), triển khai 7 phân hệ cốt lõi, WebSocket STOMP, PayOS VietQR, RAG AI và chiến lược Backup Cloudflare R2.")
    b.B("**Tuần 3 (03/12 – 11/12/2026):** Chuẩn hóa Dashboard đa vai trò `13+` RBAC, rút tiền kế toán, khắc phục lỗi & Code Smells qua SonarQube, biên soạn bộ 4 tài liệu thiết kế hướng đối tượng `documents3/`.")
    b.B("**Tuần 4 (12/12 – 18/12/2026):** Phát triển ứng dụng di động `mobile/` (`43` màn hình), ma trận COD 4 tổ hợp khi giao/hoàn, đóng bao Master Bag niêm phong chặt, Refresh Token Rotation & Audio Singleton.")
    b.B("**Tuần 5 (19/12 – 31/12/2026):** Tách microservice `go-dispatch` (Go 1.23 + Redis GEO), xây dựng `mobile-driver` (`11` màn hình), tích hợp PayOS Webhook `80/20`, eKYC Liveness 2 bước, Khiếu nại `ROLE_SUPPORT`, **6 Module AI Suite thực chiến** và đưa hệ thống lên VPS 4 GB tại **`https://rikkei-avatar.online`**.")

    b.TABLE("Bảng 1.1. Thông tin thực hiện và phạm vi tổng hợp dự án Rikkei_Post", [2600, 7000], [
        ["Hạng mục", "Nội dung xác minh tại mã nguồn"],
        ["Người thực hiện", "Nguyễn Công Hưởng — Solo Fullstack Lead, Microservices & AI Architect"],
        ["Quy mô mã nguồn", f"{stats['ctrl']} Controllers ({stats['ep']} endpoints), {stats['ent']} JPA Entities, {stats['repo']} Repositories, {stats['go_files']} Go files ({stats['go_routes']} routes), {stats['fe_pages']} trang Web, {stats['mob_screens']} + {stats['drv_screens']} màn hình Mobile"],
        ["Hạ tầng & Domain", "VPS P4 (4 GB RAM / 30 GB NVMe · 181.900 VNĐ/tháng) · Domain https://rikkei-avatar.online · Cloudflare SSL & R2"],
        ["Kiểm chứng cuối (31/12)", "40/261 JUnit PASS · 6/39 Go PASS · 9/59 Mobile Jest PASS · 2/40 Driver Jest PASS · Vite 4.945 modules PASS"],
    ])

    # ==========================================================================
    # 2. NGHIEN CUU CHUYEN SAU NGHIEP VU
    # ==========================================================================
    b.H1("2. NGHIÊN CỨU CHUYÊN SÂU NGHIỆP VỤ", page_break=True)

    b.H2("2.1. Nội dung nghiệp vụ đã nghiên cứu")
    b.H3("2.1.1. Đối tượng phục vụ và bối cảnh thị trường")
    b.P("Hệ thống **Rikkei_Post** không giới hạn ở một mô hình vận chuyển đơn lẻ mà hợp nhất bốn nhu cầu vận hành điển hình của doanh nghiệp chuyển phát và bán lẻ hiện đại tại Việt Nam:")
    b.TABLE("Bảng 2.1. Bốn mô hình vận hành logistics mà Rikkei_Post phục vụ", [2500, 3400, 3700], [
        ["Mô hình vận hành", "Đặc điểm vận chuyển", "Nhu cầu giải quyết trên Rikkei_Post"],
        ["Chuyển phát liên tỉnh (Hub-and-Spoke)", "Mạng lưới 3 cấp (SPOKE → HUB → REGIONAL_HUB), tuyến xe tải đường trục.", "Quét nhập kho <80ms, đóng Master Bag kẹp Seal, Lệnh DO xe tải, đối soát COD."],
        ["Giao hàng Hỏa tốc nội đô (Instant)", "Kết nối thẳng Shop tới Khách nhận trong nội thành, bỏ qua khâu lưu kho.", "Quét tài xế Redis GEO 3→5→10km, Offer 20s, khóa bi quan chống nhận trùng, GPS 3s."],
        ["Hợp tác nhà xe đối tác (3PL Carrier)", "Thuê xe ngoài hoặc ghép tuyến liên tỉnh khi vượt tải đội xe nội bộ.", "Quản lý `CarrierPartner`, `CarrierTrip`, theo dõi SLA giao đúng giờ từng chuyến."],
        ["Bán lẻ đa kênh & Shop TMĐT", "Tạo đơn lẻ, tải Excel hàng loạt, chụp ảnh chat/hóa đơn hoặc API sàn TMĐT.", "Vision OCR tự điền form, Open API Token/Webhook, theo dõi hành trình & khiếu nại."],
    ])

    b.H3("2.1.2. Chuỗi giá trị chuyển phát: ba dòng chảy song song")
    b.P("Mỗi vận đơn (`Order`) khi khởi tạo sẽ kích hoạt đồng thời **ba dòng chảy song song** và toàn bộ hệ thống đảm bảo tính đồng bộ xuyên suốt trên một nguồn dữ liệu:")
    b.B("**Dòng hàng:** Tách làm 2 tuyến hợp nhất — tuyến Hub-and-Spoke đi qua 3 chặng (lấy hàng -> đóng bao Master Bag -> trung chuyển DO liên Hub -> mở bao chia Chute -> bưu tá giao 3 lượt / chuyển hoàn); tuyến Hỏa tốc đi thẳng từ Shop tới người nhận qua tài xế `INSTANT`.")
    b.B("**Dòng thông tin:** Vận đơn (`RKP...`), `Routing Code`, Lệnh DO, Phiếu đóng bao, trạng thái Real-time STOMP WebSocket + `/ws/driver`, ảnh POD trên Cloudinary qua Kafka và nhật ký `OrderTrackingLog`.")
    b.B("**Dòng tiền:** Tiền thu hộ COD + Cước vận chuyển (hoặc phí hoàn hàng 4 tổ hợp), Ví tài xế nạp **PayOS VietQR** quyết toán tự động `80% / 20%`, Quỹ công ty tách bạch COD/Doanh thu cước và Bảng kê đối soát Shop.")

    # Section break to Landscape for Hình 2.1
    b.new_section(landscape=True)
    b.FIGURE(os.path.join(img_dir, "pdf_fig2_1_value_chain.png"),
             "Hình 2.1", "Chuỗi giá trị chuyển phát hợp nhất: Dòng hàng, Dòng thông tin và Dòng tiền (Hub-and-Spoke & Hỏa tốc)",
             width_in=9.75, section_label="2.1.2")

    # Back to Portrait
    b.new_section(landscape=False)
    b.H3("2.1.3. Các bên liên quan và nhu cầu")
    b.P("Hệ sinh thái Rikkei_Post kết nối đồng bộ đội ngũ tác nghiệp nội bộ đa vai trò với nhóm khách hàng, đối tác vận tải và các dịch vụ đám mây bên ngoài:")
    b.FIGURE(os.path.join(img_dir, "pdf_fig2_2_stakeholders.png"),
             "Hình 2.2", "Các bên liên quan trong hệ sinh thái Rikkei_Post và nhu cầu nghiệp vụ từng bên",
             width_in=6.50, section_label="2.1.3")

    b.H3("2.1.4. Mạng lưới Hub-and-Spoke, Địa giới 3 cấp và Điều phối Hỏa tốc")
    b.P("Cấu trúc mạng lưới của Rikkei_Post kết hợp chặt chẽ phân tầng **bưu cục Spoke – Hub – Regional Hub** với hệ tọa độ địa giới 3 cấp (`Province` · `Ward`) và **vòng quét địa lý động trên Redis GEO**:")
    b.B("**Mạng lưới Hub-and-Spoke:** Đơn tiêu chuẩn/nhanh đi từ bưu cục Spoke gửi (VD: `SPOKE_HN_CG`), gom bao về Hub điều phối miền (`HUB_DN_CENTRAL`, `HUB_SGN_SOUTH`...), trung chuyển xe tải theo `DeliveryRoute` tới bưu cục phát.")
    b.B("**Vùng điều phối Hỏa tốc (`go-dispatch`):** Tài xế trực tuyến gửi GPS mỗi 3s lên Redis GEO; hệ thống quét vòng tròn đồng tâm `3km -> 5km -> 10km` với popup Offer `20s`, đồng thời gom cụm đơn chờ theo lưới `1km` để cảnh báo điểm nóng (Hotspot) và đề xuất phụ thu `Surge`.")

    # Landscape for Hình 2.3
    b.new_section(landscape=True)
    b.FIGURE(os.path.join(img_dir, "pdf_fig2_3_network.png"),
             "Hình 2.3", "Mạng lưới bưu cục REGIONAL_HUB → HUB → SPOKE, tuyến điều vận DO và vòng quét Hỏa tốc 3→5→10km",
             width_in=9.75, section_label="2.1.4")

    # Portrait again
    b.new_section(landscape=False)
    b.H3("2.1.5. Mười phân hệ nghiệp vụ đã nghiên cứu và triển khai")
    b.TABLE("Bảng 2.2. Mười phân hệ nghiệp vụ cốt lõi trong hệ thống Rikkei_Post", [600, 2600, 3200, 3200], [
        ["#", "Phân hệ nghiệp vụ", "Câu hỏi nghiên cứu trọng tâm", "Thành phần & Cơ chế giải quyết"],
        ["1", "Cổng Khách hàng OMS & TMĐT", "Tạo đơn từ Web, Excel, Ảnh chụp hay Sàn TMĐT ra sao? Định tuyến thế nào?", "`OrderController`, `CreateOrderPage` (OCR + Debounce 350ms), `EcommerceOpenApiController`"],
        ["2", "Định giá Đa dịch vụ & Surge", "Chuẩn hóa cước Standard/Express 6 nấc và Hỏa tốc sàn 17.000đ + Surge thế nào?", "`PricingController` (ma trận 6 nấc), `InstantPricingController` (OSRM + `PricingSurgeRule`)"],
        ["3", "Điều phối Hỏa tốc Thời gian thực", "Làm sao ghép tài xế gần nhất, chống nhận trùng 2 người cùng 1 mili-giây?", "`go-dispatch` (Go 1.23, Redis GEO `3→5→10km`, 20s Offer, Lock `SET NX` + `FOR UPDATE`)"],
        ["4", "Mobile Tài xế Hỏa tốc & eKYC", "Chống chạy hộ tài khoản, đổ chuông và giữ GPS ngay cả khi tắt màn hình?", "`mobile-driver/` (11 màn hình, eKYC Liveness 2 bước, Foreground Location, `expo-audio`)"],
        ["5", "Khai thác Kho bãi WMS & Seal", "Quét nhanh hàng nghìn bưu gửi và chống tráo kiện khi liên vùng ra sao?", "`WmsSortingController`, `MasterBagController` (Inbound <80ms, Seal chì, Tem nhiệt A6)"],
        ["6", "Điều vận Đội xe TMS & 3PL", "Kiểm soát xe tải trung chuyển không bỏ sót bao tải ở kho trung gian?", "`DispatchOrderController`, `ShipmentManifestController`, `CarrierController` (WebSocket DO)"],
        ["7", "Bưu tá Last-Mile & Hoàn 3 lượt", "Xử lý giao thất bại 3 lần và trả hàng hoàn khi Shop hết ví thế nào?", "`ShipperController` (4 tab, POD GPS/OTP, Ma trận COD 4 tổ hợp, nhắc thu mặt tại chỗ)"],
        ["8", "Ví PayOS, Kế toán Real DB & 3P", "Tự động hóa nạp/trừ 80/20 tài xế và minh bạch ngân quỹ + lương 3P?", "`BillingController` (PayOS Webhook), `InstantSettlementKafkaConsumer`, `PayrollController`"],
        ["9", "Khiếu nại CSKH & Kho Vật tư", "Xử lý sau giao hàng cho `ROLE_SUPPORT` và kiểm soát vật tư/phế liệu?", "`OrderComplaintController` (`OrderComplaintsPage`), `SupplyController` (Cấp phát, Thu hồi, Phế liệu)"],
        ["10", "CMS, Media Kafka, AI Suite & DR", "Upload ảnh nhanh, 6 AI Suite an toàn trước Injection & sao lưu thảm họa?", "`MediaController` (Kafka Base64 <20ms), `AiController` + `PromptSecurityGuard`, `BackupController` (R2)"],
    ], sz=20)

    b.H2("2.2. Quy tắc, đối tượng, dữ liệu và các tình huống nghiệp vụ")
    b.H3("2.2.1. Đối tượng (tác nhân) và phạm vi quyền (13+ Vai trò RBAC)")
    b.P("Hệ thống thiết kế cơ chế phân quyền đa vai trò (`Many-to-Many` giữa `User` và `Role` qua bảng `user_role`) kết hợp ràng buộc cấp dữ liệu (`Warehouse`, `Province`, trạng thái duyệt hồ sơ `EmployeeProfile`), bảo vệ tại tầng API bằng `@PreAuthorize` và JWT HMAC-SHA256.")

    b.TABLE("Bảng 2.3. Chi tiết 13+ vai trò và phạm vi dữ liệu được phép truy cập", [2350, 2900, 4350], [
        ["Mã Vai trò (Role)", "Phạm vi dữ liệu", "Công việc điển hình trong hệ thống"],
        ["`ROLE_ADMIN`", "Toàn hệ thống (mọi Hub/Spoke, bảng giá, LLM, DR)", "Cấu hình mạng lưới, bảng giá Surge, duyệt nhân sự/tài xế 2 tab, quản lý RAG/LLM, Backup Cloudflare R2"],
        ["`ROLE_BRANCH_MANAGER`", "Các bưu cục trong Chi nhánh Tỉnh phụ trách", "Theo dõi doanh thu/sản lượng chi nhánh, phê duyệt điều động và bảng lương cấp tỉnh"],
        ["`ROLE_POST_OFFICE_MANAGER`", "Bưu cục Hub/Spoke được phân công", "Điều phối shipper/kho, duyệt nhập/xuất phiếu, lập lương 3P Hub, đề xuất cấp vật tư"],
        ["`ROLE_WAREHOUSE_STAFF`", "Khu vực chia chọn / đóng bao tại bưu cục mình", "Quét Inbound `< 80ms`, định tuyến Chute, đóng bao `MasterBag`, kẹp `Seal`, in tem nhiệt A6"],
        ["`ROLE_DISPATCHER`", "Các lệnh điều vận DO và xe tải được giao", "Lập lệnh DO xe tải trung chuyển giữa các kho/Hub, giám sát tiến độ bàn giao bao Real-time"],
        ["`ROLE_TRUCK_DRIVER`", "Các chuyến DO / Manifest phân công cho mình", "Nhận lệnh qua WebSocket, quét nạp/hạ bao bằng Camera/Barcode, hoàn tất khi 100% bao nhập đích"],
        ["`ROLE_SHIPPER`", "Các đơn Lấy / Giao / Hoàn được giao theo ca", "Tác nghiệp 4 tab, chụp POD GPS/OTP, thu tiền mặt/VietQR PayOS, nộp ca & xử lý hoàn 3 lượt"],
        ["`ROLE_INSTANT_DRIVER`", "Đơn Hỏa tốc Radar + Ví & Lịch sử cá nhân", "eKYC Liveness 2 bước, bật Radar 20s, giao Hỏa tốc, nạp/rút ví PayOS QR, thống kê Ngày/Tuần/Tháng/Năm"],
        ["`ROLE_SUPPORT`", "Toàn bộ phiếu khiếu nại & thông tin đơn liên quan", "Truy cập `/complaints`, xem Khách hàng + Tài xế (`tel:` gọi ngay), chạy AI Copilot và đóng `RESOLVED`"],
        ["`ROLE_ACCOUNTANT`", "Quỹ công ty, COD, Phiếu chi, Bảng kê & Ví", "Theo dõi Dashboard Real DB 100%, duyệt yêu cầu rút tiền, phiếu thu/chi `PaymentVoucher`, đối soát"],
        ["`ROLE_INVENTORY_MANAGER`", "Kho vật tư tổng & Tồn vật tư bưu cục", "Duyệt phiếu xuất vật tư, thu hồi thiết bị hỏng (`EquipmentRecallTicket`), duyệt bán phế liệu `ScrapSale`"],
        ["`ROLE_SECURITY_GUARD`", "Cổng kiểm soát ra/vào kho bưu cục", "Chấm công FaceID và kiểm soát phương tiện / chứng từ ra vào cổng bưu cục"],
        ["`ROLE_MERCHANT`", "Đơn hàng, Ví Shop & Khiếu nại của Shop mình", "Đặt đơn lẻ/Excel/Vision OCR, in tem A6, xem hành trình/lý do hủy HT, đối soát COD, gửi khiếu nại"],
    ], sz=20)

    b.TABLE("Bảng 2.4. Ma trận phân quyền nghiệp vụ tổng hợp (V = Được phép, X = Bị chặn, O = Theo phạm vi)", [2800, 1100, 1300, 1100, 1100, 1100, 1100], [
        ["Nhóm Chức năng", "Admin", "QL Bưu cục", "Kho / DO", "Shipper / HT", "Support", "Kế toán"],
        ["Cấu hình Giá, Surge, LLM, Backup R2", "V (Toàn bộ)", "X", "X", "X", "X", "X"],
        ["Duyệt Nhân sự & Tài xế Hỏa tốc (2 Tab)", "V (1 chiều)", "X", "X", "X", "X", "X"],
        ["Đóng MasterBag, Lệnh DO, Quét Inbound", "V", "O (Kho mình)", "V", "X", "X", "X"],
        ["Nhận đơn Radar HT / Giao POD 4 tab", "X", "X", "X", "V (Đơn giao)", "X", "X"],
        ["Ngân quỹ Real DB, Rút tiền, PaymentVoucher", "V", "O (Xem)", "X", "O (Ví mình)", "X", "V"],
        ["Xem & Giải quyết Khiếu nại + AI Copilot", "V", "O (Khu vực)", "X", "X", "V", "X"],
    ], sz=20)

    b.H3("2.2.2. Dữ liệu nghiệp vụ — mô hình khái niệm (56 Code-First Entities)")
    b.P("Toàn bộ cơ sở dữ liệu PostgreSQL 15 được định nghĩa bằng **56 Class Entity JPA** (`Code-First ORM`), gom gọn thành hai phần bổ trợ cho nhau: Phần 1 bao gồm mạng lưới, định danh, đơn hàng OMS, định giá, kho bãi và vận tải (`26` Entities); Phần 2 bao gồm giao nhận Last-Mile, đối soát ví PayOS, nhân sự FaceID/3P, kho vật tư và AI/RAG/Backup (`30` Entities).")
    b.FIGURE(os.path.join(img_dir, "pdf_fig2_4_erd_p1.png"),
             "Hình 2.4", "Mô hình dữ liệu khái niệm — Phần 1: Định danh, Mạng lưới, Đơn hàng OMS, Định giá, Kho WMS và Vận tải TMS",
             width_in=6.50, section_label="2.2.2")
    b.FIGURE(os.path.join(img_dir, "pdf_fig2_5_erd_p2.png"),
             "Hình 2.5", "Mô hình dữ liệu khái niệm — Phần 2: Giao nhận, Ví PayOS/COD, Nhân sự 3P, Kho Vật tư và AI/RAG/DR",
             width_in=6.50, section_label="2.2.2")

    b.H3("2.2.3. Quy tắc nghiệp vụ trọng yếu")
    b.P("**(a) Vòng đời vận đơn hợp nhất.** Hệ thống điều phối song song hai luồng trạng thái trên cùng bảng `orders`: luồng Hub-and-Spoke truyền thống đi qua kho/bao/xe tải trung chuyển và phát lại tối đa 3 lần; luồng Giao Hỏa tốc (`INSTANT`) đi thẳng từ tìm kiếm GPS -> hàng chờ Radar -> nhận đơn với khóa bi quan -> giao/hoàn tức thì.")
    b.FIGURE(os.path.join(img_dir, "pdf_fig2_6_lifecycle.png"),
             "Hình 2.6", "Vòng đời vận đơn hợp nhất theo 2 nhánh Hub-and-Spoke và Giao hàng Hỏa tốc (INSTANT + Go Dispatch)",
             width_in=6.50, section_label="2.2.3")

    b.TABLE("Bảng 2.5. Quy tắc kiểm soát chuyển trạng thái & toàn vẹn thao tác", [800, 2200, 3800, 2800], [
        ["Mã QT", "Đối tượng / Trạng thái", "Quy tắc ràng buộc bắt buộc", "Thành phần thực thi"],
        ["QT-01", "Giao thất bại & Chuyển hoàn", "Chặn chuyển `RETURNING` nếu chưa đủ 3 lượt giao thất bại (đối với đơn bưu cục); mỗi lần bắt buộc ảnh + lý do.", "`ShipperServiceImpl`"],
        ["QT-02", "Hoàn tất Lệnh điều vận DO", "Khoá nút Hoàn tất chuyến xe tải nếu còn bất kỳ `MasterBag` nào trên chuyến chưa được kho đích quét nhập.", "`DispatchOrderServiceImpl`"],
        ["QT-03", "Nhận đơn Hỏa tốc (Race Lock)", "Khoá `Redis SET NX PX 5000` kết hợp `@Lock(PESSIMISTIC_WRITE)`; xung đột trả `409 Conflict` ngay lập tức.", "`go-dispatch` + `InternalDispatchService`"],
        ["QT-04", "Giới hạn hủy đơn Tài xế HT", "Tài xế chỉ hủy đơn `ASSIGNED` kèm lý do (`<= 5 lần/ngày`); lần 6 khóa tới `00:00` hôm sau; đơn >5 lần hủy tự động `CANCELLED`.", "`DriverCancelLimitUtils` + `go-dispatch`"],
        ["QT-05", "Xác nhận POD Giá trị cao / Rủi ro", "Đơn có rủi ro AI cao (`requireOtp`) bắt buộc nhập đúng mã OTP 6 số + ảnh POD mới cho phép `DELIVERED`.", "`OrderRiskScoringServiceImpl`"],
    ], sz=20)

    b.P("**(b) Tiếp nhận đơn, gán bưu cục & Routing Code.** Đơn hàng tạo từ Cổng Shop (lẻ / Excel / Vision OCR / Open API) đều đi qua bộ lọc kiểm tra địa giới 3 cấp (`Province`, `Ward`), tự động sinh mã vận đơn chuẩn **RKP** (`TrackingCodeUtil`), tính `Routing Code` ánh xạ cửa xuất `Chute ID`, đồng thời chấm điểm rủi ro bom hàng (`0–100`).")
    b.P("**(c) Công thức tính cước đa dịch vụ.** Hệ thống áp dụng đồng bộ hai công thức định giá tùy loại dịch vụ (`STANDARD`/`EXPRESS` theo `PricingMatrix` 6 nấc vs. `INSTANT` theo OSRM km + giá sàn `17.000 VNĐ` + `PricingSurgeRule`).")

    # Landscape for Hình 2.7
    b.new_section(landscape=True)
    b.FIGURE(os.path.join(img_dir, "pdf_fig2_7_pricing.png"),
             "Hình 2.7", "Cấu thành cước vận chuyển đa dịch vụ (Standard/Express 6 nấc vs. Instant sàn 17.000đ + Surge)",
             width_in=9.75, section_label="2.2.3")

    # Back to Portrait
    b.new_section(landscape=False)
    b.TABLE("Bảng 2.6. Tham số công thức tính cước và phân chia doanh thu", [1800, 3800, 4000], [
        ["Thành phần", "Cơ chế & Công thức chuẩn", "Tham số & Kiểm soát thực tế"],
        ["Trọng lượng tính cước", "`MAX(Trọng lượng thực, (Dài × Rộng × Cao) / 6000)`", "Chuẩn quy đổi IATA/Bưu chính áp cho hàng cồng kềnh"],
        ["Cước Standard / Express", "Ma trận 6 nấc (`PricingMatrix`) theo Nội tỉnh / Nội miền / Cận miền / Liên miền", "Đồng bộ cố định qua `DataInitializer`"],
        ["Cước Hỏa tốc (`INSTANT`)", "`MAX(17.000đ, Giá mở cửa + OSRM_km × đơn giá km)`", "Nếu OSRM gián đoạn tự fallback `Haversine × 1.3`"],
        ["Phụ thu động (`Surge`)", "`WEATHER` / `PEAK_HOUR` / `HOLIDAY` / `CUSTOM` (`MULTIPLIER` hoặc `FIXED_ADD`)", "Admin bật trực tiếp hoặc theo gợi ý cụm `1km` AI"],
        ["Phân bổ doanh thu Hỏa tốc", "`80%` thu nhập Tài xế  |  `20%` hoa hồng Công ty", "Quyết toán tự động qua Kafka `instant-order-completed`"],
    ], sz=20)

    b.TABLE("Bảng 2.7. Bốn tổ hợp thu tiền COD & cước vận chuyển khi giao / hoàn", [2200, 2600, 2400, 2400], [
        ["Tổ hợp thanh toán", "Tiền thu của Người nhận", "Quyết toán khi Giao thành công", "Quyết toán khi Hoàn trả Shop (Lần 3)"],
        ["Shop trả cước · Không COD", "0 đ (đã thanh toán trước)", "Cộng công giao cho Bưu tá", "Trừ ví Shop phí hoàn (thiếu ví -> nhắc thu mặt)"],
        ["Shop trả cước · Có COD", "Thu đúng `Tiền COD`", "Nộp quỹ ca -> giải ngân COD vào Ví Shop", "Không thu COD; trừ ví Shop phí hoàn 2 chiều"],
        ["Người nhận trả cước · Không COD", "Thu đúng `Tổng cước`", "Trừ 20% công ty / ghi nhận cước thu ca", "Shop chịu cước đi + cước hoàn (ví hoặc mặt)"],
        ["Người nhận trả cước · Có COD", "Thu `Tiền COD + Tổng cước`", "Tách bạch COD giải ngân Shop vs. doanh thu cước", "Trừ ví Shop cước phát sinh trước POD hoàn"],
    ], sz=20)

    b.P("**(d) Điều phối xe tải DO & Giao Hỏa tốc.** Trong vận hành Hub-and-Spoke, lệnh DO gom các bao `MasterBag` cùng tuyến; khi tài xế xe tải hoàn tất, 100% bao trên xe phải có phiếu nhập kho đích. Trong vận hành Hỏa tốc (`go-dispatch`), tài xế chịu kỷ luật hủy tối đa **5 lần/ngày**; đơn chưa ai nhận trong `3km` tự động hiện ghim cam trên bản đồ Radar cho tài xế ở xa chủ động nhận.")
    b.P("**(e) Kho bưu cục, Đóng bao & Vật tư.** Mọi thao tác quét Inbound `< 80ms`, gom bao `MasterBag` niêm phong `Seal` chì đều in nhãn nhiệt A6; song song, kho vật tư cấp phát bao/dây chì/giấy in và quản lý thu hồi thiết bị hỏng (`SupplyController`).")
    b.P("**(f) Dòng tiền thu hộ COD, Ví PayOS VietQR & Ngân quỹ Kế toán Real DB.** Toàn bộ tiền thu hộ, nạp ví QR PayOS Webhook 24/7, phiếu thu/chi và lương 3P kết nối thống nhất về Dashboard Kế toán truy vấn 100% từ PostgreSQL.")

    b.FIGURE(os.path.join(img_dir, "pdf_fig2_8_moneyflow.png"),
             "Hình 2.8", "Dòng tiền thu hộ COD, ví PayOS VietQR (80/20), hoàn hàng 4 tổ hợp và ngân quỹ Kế toán Real DB",
             width_in=6.50, section_label="2.2.3")

    b.TABLE("Bảng 2.8. Các bước nghiệp vụ tài chính, đối soát & lương 3P", [1100, 2600, 5900], [
        ["Mã bước", "Nghiệp vụ tài chính", "Quy tắc thực thi trong mã nguồn"],
        ["TC-01", "Nạp/Rút Ví Tài xế (`DriverWalletTopup`)", "PayOS NAPAS 247 sinh VietQR động; Webhook xác thực chữ ký cộng số dư tức thì; rút tự động không duyệt tay."],
        ["TC-02", "Quyết toán Tự động 80/20", "Kafka `InstantSettlementKafkaConsumer` đối chiếu idempotency trước khi khấu trừ 20% ví (tiền mặt) hoặc cộng 80% (online)."],
        ["TC-03", "Nộp tiền ca Bưu tá (`ShipperCashSubmission`)", "Tổng hợp COD + cước thu tại chỗ theo chuyến, đối chiếu chuyển khoản VietQR / tiền mặt cuối ca."],
        ["TC-04", "Bảng kê Đối soát Shop (`ReconciliationSheet`)", "Gom đơn hoàn tất chưa đối soát, tính thực trả (`Σ COD − Σ cước − Σ phí hoàn + chiết khấu`), chống kẹt 2 bảng kê."],
        ["TC-05", "Ngân quỹ Real DB & Lương 3P", "Dashboard Kế toán tính thật từ CSDL + duyệt `PaymentVoucher`; Lương 3P (`P1+P2+P3`) có AI giải trình minh bạch."],
    ], sz=20)

    b.CALLOUT("Công thức thực trả cho Shop & Chia doanh thu Hỏa tốc:\n• Thực trả Shop = Σ Tiền thu hộ COD − Σ Cước chưa trả − Σ Phí hoàn hàng (nếu có).\n• Quyết toán Tài xế Hỏa tốc = +80% Cước (nếu khách trả Online) hoặc −20% Hoa hồng Công ty (nếu tài xế thu tiền mặt).", sz=22)

    b.P("**(g) Thống kê, Thông báo & Cảnh báo Chủ động.** Mọi thay đổi trạng thái đơn hàng, Lệnh DO xe tải, nhận đơn/hủy đơn Hỏa tốc, hay cập nhật khiếu nại đều đẩy đồng thời qua **STOMP WebSocket (`/ws-logistics`)**, **Gorilla WebSocket (`/ws/driver`)** và **Push Notification** kèm ngưỡng giám sát rủi ro.")
    b.TABLE("Bảng 2.9. Cơ chế thông báo thời gian thực và cảnh báo vận hành", [2400, 2600, 4600], [
        ["Sự kiện nghiệp vụ", "Kênh truyền dẫn", "Đối tượng nhận & Hành động xử lý"],
        ["Bắn đơn Hỏa tốc mới (20s)", "Gorilla WS `/ws/driver` + `expo-audio`", "Tài xế Hỏa tốc trong bán kính 3→5→10km (đổ chuông lặp kể cả tắt màn hình)"],
        ["Tài xế Hỏa tốc huỷ lần 6", "WS Event `DRIVER_LOCKED`", "Khóa nhận đơn tới 00:00 hôm sau; Shop xem chi tiết lý do trên TrackOrderPage"],
        ["Đơn bưu cục giao thất bại lần 3", "STOMP + Push + OrderTrackingLog", "Tự động kích hoạt `RETURNING`, cảnh báo ví Shop nếu số dư không đủ trả phí hoàn"],
        ["Kho đích xác nhận đủ 100% bao DO", "STOMP `/topic/dispatch-orders/{id}`", "Tự động mở nút Hoàn tất chuyến trên giao diện Tài xế xe tải không cần F5"],
        ["Khiếu nại mới / Xử lý `RESOLVED`", "REST + AI Copilot + Web Portal", "Nhân viên `ROLE_SUPPORT` nhận hồ sơ tại `/complaints`, phản hồi minh bạch cho Shop"],
    ], sz=20)

    b.H3("2.2.4. Mười sáu tình huống nghiệp vụ & sự cố thực tế đã phân tích")
    b.TABLE("Bảng 2.10. Mười sáu tình huống ngoại lệ, tranh chấp đồng thời và Go-Live đã giải quyết", [700, 3100, 5800], [
        ["#", "Tình huống phát sinh", "Cách xử lý chuẩn hóa trong hệ thống Rikkei_Post"],
        ["1", "Hai tài xế Hỏa tốc bấm nhận cùng 1 đơn lúc ms", "Khóa Redis `SET NX PX 5000` + Lua release & `SELECT ... FOR UPDATE`; 1 thành công, 1 nhận `409 Conflict`."],
        ["2", "Tài xế cố tình nhận rồi hủy đơn liên tục", "Chọn lý do bắt buộc; đếm `X/5 lần/ngày`; lần thứ 6 khóa đến `00:00` ngày mai (`DriverCancelLimitUtils`)."],
        ["3", "Đơn Hỏa tốc bị hơn 5 tài xế từ chối/hủy", "Hệ thống tự động hủy hoàn (`NO_DRIVER`/`CANCELLED`), hiển thị danh sách lý do hủy cho Chủ Shop."],
        ["4", "Tài xế tắt màn hình điện thoại bỏ túi khi chờ đơn", "Android Foreground Location (`expo-task-manager`), `expo-audio` chạy nền và đồng hồ thực `SYNC_CLOCK`."],
        ["5", "Mượn tài khoản tài xế chạy hộ (Gian lận danh tính)", "Bắt buộc Check-in eKYC khuôn mặt Liveness 2 bước (xoay EXIF + bù sáng Gamma) trước khi bật Radar."],
        ["6", "Tài xế quên kết thúc chuyến DO hoặc sót bao tải", "Khóa nút Hoàn tất chuyến cho tới khi 100% bao MasterBag được kho đích xác nhận nhập."],
        ["7", "Khách bom hàng 3 lần chuyển hoàn nhưng ví Shop hết tiền", "Báo nhắc Shipper trên tab `[Trả Shop]` thu tiền mặt cước hoàn tại chỗ trước khi cho chụp POD hoàn."],
        ["8", "Khách hàng gửi khiếu nại tài xế bất lịch sự / sai COD", "Shop khiếu nại trên đơn `DELIVERED`/`RETURNED`; `ROLE_SUPPORT` dùng AI Copilot xử lý -> `RESOLVED`."],
        ["9", "Đơn hàng có dấu hiệu SĐT chuyên bom hàng COD cao", "AI Risk Scoring (`3-Strike`) chấm điểm 0–100, tự động bật `requireOtp` bắt buộc xác nhận OTP tại `PodModal`."],
        ["10", "Người dùng gõ form tạo đơn liên tục gây lag & tốn token AI", "Lọc trường ảnh hưởng cước + debounce `350ms` (`CreateOrderPage`), dùng SQL/OSRM (0 token); OCR chỉ chạy khi dán ảnh."],
        ["11", "Kẻ tấn công chèn câu lệnh Prompt Injection vào chat/ảnh OCR", "`PromptSecurityGuard` loại homoglyph Unicode, Base64, XML tags giả danh; cô lập vào `<untrusted_user_message>`."],
        ["12", "Upload ảnh POD / CCCD nặng gây đơ app mobile", "API `/upload-base64-async` kiểm tra & trả URL dự kiến `< 20ms`, đẩy Kafka để consumer tải lên Cloudinary ngầm."],
        ["13", "Mất đồng bộ mật khẩu PostgreSQL giữa `.env` và Volume cũ", "Tham số hóa Compose `${POSTGRES_PASSWORD}` & bước tự đồng bộ `ALTER USER` trong `deploy.yml` (`a44b432`)."],
        ["14", "Lỗi `403 Invalid CORS request` qua Cloudflare HTTPS", "Nginx map giữ nguyên `X-Forwarded-Proto`; Spring Boot nhận `rikkei-avatar.online` trong `SecurityConfig` (`0babaac`)."],
        ["15", "Lỗi `Illegal base64 character: '_'` ở JWT secret khi login", "Hỗ trợ đồng bộ fallback UTF-8 / SHA-256 >= 32 bytes giữa `JwtTokenProvider.java` và `go-dispatch` (`e0528a8`)."],
        ["16", "Màn hình trắng sau khi đăng nhập vì Cache chunk SPA cũ", "Nginx đặt `no-store` cho `/index.html`, kết hợp `lazyWithRetry`, `RouteErrorBoundary` & `vite:preloadError` (`6346560`)."],
    ], sz=20)

    b.H2("2.3. Kiến thức chuyên môn đã làm chủ")
    b.P("Qua 5 tuần nghiên cứu và triển khai thực tế, tác giả đã làm chủ toàn diện cả **kiến thức nghiệp vụ Logistics** (mạng lưới Hub-and-Spoke 3 chặng, công thức quy đổi `6000`, ma trận 6 nấc & giá sàn Hỏa tốc `17k` + `Surge`, kiểm soát hoàn hàng 3 lượt, 4 tổ hợp thu COD, PayOS VietQR `80/20`, lương `3P`, kho vật tư/thu hồi) lẫn **kỹ năng kỹ thuật chuyên sâu Polyglot & AI Production** (Java 21 Spring Boot, Go 1.23 Redis GEO/Goroutines, khóa bi quan 2 lớp, Apache Kafka KRaft, eKYC Liveness chống giả mạo, AI Function Calling + `PromptSecurityGuard`, tối ưu Docker/JVM cho VPS 4 GB, Firewall UFW khắc phục Docker NAT & xử lý sự cố Production).")

    b.H2("2.4. Nguồn tài liệu và minh chứng toàn dự án")
    b.P("Toàn bộ hồ sơ phân tích, đặc tả, thiết kế và báo cáo qua các giai đoạn đều được lưu trữ có hệ thống ngay trong kho mã nguồn GitHub (`documents/`, `documents2/`, `documents3/`, `documents4/`, `documents5/`, `business_flows/`, `docs/superpowers/`, `presentation/`):")
    b.TABLE("Bảng 2.11. Tổng hợp hệ thống tài liệu nguồn của dự án Rikkei_Post", [2300, 3900, 3400], [
        ["Thư mục / Nhóm", "Các tập tin tiêu biểu đã biên soạn", "Nội dung cốt lõi được kế thừa & đối chiếu"],
        ["`documents/` (v4.0)", "`SRS_Rikkei_Post.md`, `Tai_Lieu_Dac_Ta_SRS.docx`, `Architecture_Design_Rikkei_Post.md`, `Data_Model_ERD_Rikkei_Post.md`, `Data_Backup_And_Disaster_Recovery_Strategy.md`, `init_db.sql`, `Chuyen_De_1..4.docx`, `Ke_Hoach_4_Tuan (.md/.xlsx)`", "Đặc tả chuẩn IEEE 830, kiến trúc Polyglot, 56 Entities ERD, 4 chuyên đề Viettel Post & chiến lược DR Cloudflare R2"],
        ["`business_flows/`", "8 file quy trình (`01_end_to_end` .. `08_instant_delivery_and_support_complaint_flow.md`) + `README.md` + 3 biểu đồ HTML Archify", "Chuỗi luồng vận hành khép kín, Master Bag/Seal, DO, FaceID Anti-Spoof, Kho vật tư, Phân quyền 13 roles & Hỏa tốc/CSKH"],
        ["`documents2/` (Tuần 1–2)", "9 phần báo cáo (`.md` & `.docx` từ `01` đến `09`) + `Bao_Cao_Tong_Hop_Nghien_Cuu_Rikkei_Post.pdf`", "Nền tảng phân tích AS-IS / TO-BE, VRP/RAG/3P giai đoạn đầu và kết quả kiểm chứng Core Platform"],
        ["`documents3/` (Tuần 3)", "`Bao_Cao_Nghien_Cuu_Tuan_3.docx`, `Thiet_Ke_Nghiep_Vu_Toan_Bo_Du_An.docx`, `So_Do_Use_Case_Cac_Role.docx`, `Bieu_Do_Tuan_Tu_Cac_Chuc_Nang.docx`", "Hệ thống Use Case đa vai trò, Sequence Diagrams và tổng quan quy trình nghiệp vụ v3"],
        ["`documents4/` & `documents5/`", "`Bao_Cao_Nghien_Cuu_Tuan_4.docx`, `Bao_Cao_Nghien_Cuu_Tuan_5.docx`, `Tai_Lieu_Tong_Hop_Toan_Bo_Du_An_Rikkei_Post.docx` & Báo cáo này", "Tiến hóa Mobile 43 màn, Go Dispatch + 6 AI Suite + Go-Live VPS 4 GB & báo cáo tổng kết chuẩn PDF"],
        ["`docs/superpowers/` & `presentation/`", "5 Spec thiết kế + 6 Plan triển khai (`2026-12-02` → `2026-12-30`) + Slide HTML + Ảnh UI + Service `README.md`", "Thiết kế chi tiết Instant Delivery, AI Suite 6 modules, Hướng dẫn Deploy VPS 5 bước trong `README.md`"],
    ], sz=19)

    # ==========================================================================
    # 3. PHAN TICH QUY TRINH HIEN TAI (AS-IS)
    # ==========================================================================
    b.H1("3. PHÂN TÍCH QUY TRÌNH HIỆN TẠI (AS-IS)", page_break=True)

    b.H2("3.1. Mô tả quy trình hiện trạng trước khi hợp nhất hoàn chỉnh")
    b.P("Trước khi hoàn thiện phiên bản v4.0 trên kiến trúc Polyglot và 6 AI Suite (cũng như ở thực trạng doanh nghiệp chuyển phát truyền thống trước số hóa), vận hành bộc lộ nhiều điểm nghẽn nối tiếp ở cả khâu nghiệp vụ, trí tuệ nhân tạo lẫn hạ tầng máy chủ:")
    b.B("**Ở tầng tạo đơn & tính cước (B1–B2):** Chủ Shop nhập tay từng trường từ ảnh tin nhắn Zalo/hóa đơn giấy; dự báo ETA dùng `switch/case` tĩnh theo cùng/khác tỉnh; chưa chấm điểm rủi ro SĐT bom hàng; gõ form liên tục dễ kích hoạt tính toán thừa.")
    b.B("**Ở tầng điều phối & giao nhận (B3–B6):** Trước khi tách `go-dispatch` & `mobile-driver`, hệ thống chỉ chạy bưu cục Hub-and-Spoke, thiếu điều phối bán kính `3→5→10km`, thiếu hàng chờ Radar, thiếu khóa bi quan 2 lớp nên dễ gặp race condition; tài xế tắt màn hình dễ mất ping GPS.")
    b.B("**Ở tầng CSKH, tài chính & bảo mật AI (B7–B10):** Chatbot trước Tuần 5 chỉ bắt từ khóa cứng (chưa hiểu đa ý bằng Native Function Calling), chưa có lớp `PromptSecurityGuard` chống tiêm nhiễm lệnh; nhân viên `ROLE_SUPPORT` chưa có Copilot tóm tắt tracking + RAG khi xử lý khiếu nại.")
    b.B("**Ở tầng hạ tầng VPS 4 GB & Go-Live (B11–B13):** Giai đoạn chạy Cloudflare Tunnel trên máy cá nhân thiếu ổn định 24/7; cấu hình Compose ban đầu chưa giới hạn RAM `kafka`/`postgres`/`minio` (`-Xss2M` JVM dư thừa), cổng nội bộ mở `0.0.0.0` vượt tường lửa `ufw`, và vướng 4 lỗi thực địa lúc go-live (sai pass PG volume, `403 CORS` do mất `X-Forwarded-Proto`, lỗi ký tự `_` ở JWT và màn hình trắng do cache chunk `index.html`).")

    b.H2("3.2. Sơ đồ quy trình hiện tại & Điểm nghẽn tài chính/hạ tầng")
    b.FIGURE(os.path.join(img_dir, "pdf_fig3_1_asis_ops.png"),
             "Hình 3.1", "Mô hình hiện trạng trước khi hợp nhất hoàn chỉnh hệ sinh thái Polyglot & AI Suite (As-Is B1–B13)",
             width_in=6.50, section_label="3.2")
    b.FIGURE(os.path.join(img_dir, "pdf_fig3_2_asis_money.png"),
             "Hình 3.2", "Điểm nghẽn dòng tiền đối soát, bảo mật cấu hình và proxy trước bản vá Go-Live Production",
             width_in=6.50, section_label="3.2")

    b.H2("3.3. Biểu đồ xương cá & Bảng tổng hợp bất cập")
    b.P("Áp dụng phương pháp phân tích nguyên nhân gốc rễ (Ishikawa 4 nhánh: **Con người**, **Quy trình**, **Công cụ/AI**, **Hạ tầng VPS**), mọi điểm nghẽn được hệ thống hóa trực quan ở Hình 3.3 và Bảng 3.1.")

    b.new_section(landscape=True)
    b.FIGURE(os.path.join(img_dir, "pdf_fig3_3_ishikawa.png"),
             "Hình 3.3", "Biểu đồ xương cá (Ishikawa) phân tích nguyên nhân gốc rễ các bất cập As-Is trước Rikkei_Post v4.0",
             width_in=9.75, section_label="3.3")

    b.new_section(landscape=False)
    b.TABLE("Bảng 3.1. Tổng hợp bất cập trước khi hoàn thiện hệ sinh thái hợp nhất", [900, 2500, 3100, 3100], [
        ["Mã Bất cập", "Khía cạnh hiện trạng", "Nguyên nhân gốc rễ", "Rủi ro vận hành / Go-Live"],
        ["B1–B2", "Tạo đơn tay & ETA tĩnh", "Chưa có Vision OCR bóc ảnh; ETA dùng nhánh cứng không theo OSRM/giờ cao điểm.", "Mất thời gian nhập liệu, sai lệch thời gian giao dự kiến."],
        ["B3–B4", "Thiếu Hỏa tốc thời gian thực", "Chưa tách Go Redis GEO (`3→5→10km`); chưa có khóa `SET NX` + `FOR UPDATE`.", "Không đáp ứng giao nhanh tức thời; nguy cơ nhận trùng đơn."],
        ["B5–B6", "Hoàn 3 lượt & Ví Shop/Tài xế", "Quy trình giấy rời rạc dễ mất dấu hoàn hàng và hụt cước khi ví Shop thiếu tiền.", "Thất thoát cước hoàn và chậm quyết toán `80/20`."],
        ["B7–B8", "Chatbot từ khóa & Thiếu Copilot", "Bắt chuỗi cứng, chưa Function Calling; thiếu RAG Copilot cho `ROLE_SUPPORT`.", "Trả lời sai tuyến đường, CSKH đọc log khiếu nại chậm."],
        ["B9–B10", "An toàn AI & Chống bom hàng", "Chưa có `PromptSecurityGuard`; chưa chấm điểm rủi ro SĐT `3-Strike` bật OTP.", "Nguy cơ lộ prompt/tool khi bị chèn lệnh và thất bại giao COD cao."],
        ["B11–B13", "Hạ tầng VPS 4 GB & Go-Live", "Chưa đặt trần RAM 2.128MB, Docker NAT vượt UFW, lỗi PG/CORS/JWT/chunk.", "Nguy cơ sập OOM trên VPS 4 GB, lộ cổng DB, tắc đăng nhập `https`."],
    ], sz=20)

    # ==========================================================================
    # 4. DE XUAT QUY TRINH MOI (TO-BE)
    # ==========================================================================
    b.H1("4. ĐỀ XUẤT QUY TRÌNH MỚI (TO-BE)", page_break=True)

    b.H2("4.1. Mục tiêu cải tiến & Ma trận truy vết giải pháp")
    b.P("Quy trình đề xuất (**Rikkei_Post v4.0 Unified Hybrid Platform**) giải quyết triệt để từng điểm nghẽn `B1–B13` theo nguyên tắc truy vết 1-1 từ bất cập đến mục tiêu và cơ chế kỹ thuật thực tế trong mã nguồn:")
    b.TABLE("Bảng 4.1. Ma trận truy vết từ Bất cập (B) đến Mục tiêu (M) và Giải pháp Kiến trúc (G)", [900, 3200, 2200, 3300], [
        ["Mục tiêu", "Ý nghĩa vận hành đạt được", "Giải quyết bất cập", "Cơ chế kỹ thuật tương ứng"],
        ["M1", "Tạo đơn nhanh đa kênh & cước động chuẩn xác", "B1, B2", "Vision OCR `OrderOcrServiceImpl`, Debounce `350ms`, OSRM + Surge 17k+"],
        ["M2", "Điều phối Hỏa tốc độ trễ thấp, 0% trùng đơn", "B3, B4", "`go-dispatch` Redis GEO (`3→5→10km`), Offer `20s`, Lock 2 lớp NX+DB"],
        ["M3", "Khép kín WMS/TMS, hoàn 3 lượt & 4 tổ hợp COD", "B5, B6", "`MasterBag` Seal A6, DO WebSocket, Tab Trả Shop nhắc thu mặt"],
        ["M4", "Tài chính PayOS 80/20 & eKYC chống chạy hộ", "B7", "PayOS VietQR Webhook, Kafka Settlement, Check-in FaceID Liveness 2 bước"],
        ["M5", "AI thực chiến an toàn Prompt & CSKH nhanh", "B8, B9, B10", "`PromptSecurityGuard`, Native Tools, Risk `3-Strike` OTP, Copilot CSKH"],
        ["M6", "Go-Live ổn định, bảo mật trên VPS 4 GB NVMe", "B11–B13", "7 Container trần `2.128MB`, `vps-harden.sh`, sửa CORS/JWT/PG/Chunk SPA"],
    ], sz=20)

    b.FIGURE(os.path.join(img_dir, "pdf_fig4_1_traceability.png"),
             "Hình 4.1", "Truy vết từ Bất cập (B) đến Mục tiêu (M) và Giải pháp Kiến trúc Thiết kế (G)",
             width_in=6.55, section_label="4.1")

    b.H2("4.2. Mô tả quy trình đề xuất")
    b.H3("4.2.1. Mô hình giải pháp tổng thể 3 tầng")
    b.FIGURE(os.path.join(img_dir, "pdf_fig4_2_architecture_solution.png"),
             "Hình 4.2", "Mô hình giải pháp tổng thể 3 tầng: Đa kênh sử dụng, 10 Phân hệ hợp nhất và Nền tảng dữ liệu dùng chung",
             width_in=6.50, section_label="4.2.1")

    b.new_section(landscape=True)
    b.H3("4.2.2. Quy trình tổng quan theo 7 giai đoạn khép kín")
    b.FIGURE(os.path.join(img_dir, "pdf_fig4_3_stages.png"),
             "Hình 4.3", "Tổng quan quy trình đề xuất theo 7 giai đoạn khép kín trên một nguồn dữ liệu duy nhất",
             width_in=9.50, section_label="4.2.2")

    b.new_section(landscape=False)
    b.H3("4.2.3. Đường ống kiểm soát chung 6 bước & Khóa bi quan 2 lớp")
    b.P("Mọi thao tác thay đổi trạng thái đơn hàng hoặc dòng tiền trong Rikkei_Post đều bắt buộc đi qua **Đường ống kiểm soát 6 bước** thống nhất, tách bạch trách nhiệm giữa xác thực JWT, kỷ luật vai trò, quy tắc nghiệp vụ, khóa đồng thời và đẩy sự kiện bất đồng bộ qua Kafka:")
    b.FIGURE(os.path.join(img_dir, "pdf_fig4_4_guard_pipeline.png"),
             "Hình 4.4", "Đường ống kiểm soát chung 6 bước & Cơ chế khóa bi quan 2 lớp cho mọi thao tác nghiệp vụ",
             width_in=6.50, section_label="4.2.3")

    b.H2("4.3. Sơ đồ quy trình đề xuất trọng tâm (Swimlane)")
    b.H3("4.3.1. Điều phối Hỏa tốc Go Dispatch, Khóa bi quan 2 lớp & Kỷ luật hủy đơn")
    b.FIGURE(os.path.join(img_dir, "pdf_fig4_5_instant_lock.png"),
             "Hình 4.5", "Quy trình đề xuất — Điều phối Hỏa tốc Go Dispatch, Offer 20s, Khóa bi quan 2 lớp & Kỷ luật hủy 5 lần/ngày",
             width_in=6.55, section_label="4.3.1")
    b.CALLOUT("Điểm thiết kế (H4.5): Việc đặt Redis Lock (NX PX 5000 + Lua) trước khi gọi sang PostgreSQL FOR UPDATE giúp loại bỏ toàn bộ request dư thừa ngay ở tầng Go (<1ms), chỉ cho phép duy nhất tài xế thắng cuộc tiến vào cập nhật ASSIGNED trong DB; đồng thời bộ đếm X/5 lần hủy trong ngày chặn lạm dụng hủy đơn.", sz=21)

    b.H3("4.3.2. Phát hàng 3 lượt, Chuyển hoàn trừ ví / Thu tiền mặt & Ma trận COD")
    b.FIGURE(os.path.join(img_dir, "pdf_fig4_6_cod_return.png"),
             "Hình 4.6", "Quy trình đề xuất — Phát hàng 3 lượt thất bại, Chuyển hoàn về Shop & Đối soát 4 tổ hợp COD",
             width_in=6.55, section_label="4.3.2")

    b.H2("4.4. Các điểm thay đổi cốt lõi so với hiện trạng")
    b.TABLE("Bảng 4.2. So sánh tổng thể quy trình trước và sau đề xuất theo từng khâu", [2000, 3200, 3400, 1000], [
        ["Khâu nghiệp vụ", "Hiện trạng trước hợp nhất", "Sau hoàn thiện Rikkei_Post v4.0", "Giải quyết"],
        ["Tạo đơn & Báo giá", "Nhập tay form dài; ETA tĩnh; gõ form tính lại thiếu lọc.", "OCR ảnh bằng Gemini Vision + Debounce `350ms` + ETA lịch sử & OSRM.", "B1, B2"],
        ["Điều phối Hỏa tốc", "Chỉ có luồng bưu cục 3 chặng; thiếu Radar địa lý.", "`go-dispatch` Go 1.23 quét Redis GEO `3→5→10km`, Offer `20s`, Radar.", "B3, B4"],
        ["An toàn nhận đơn & Hủy", "Dễ đụng độ khi 2 người bấm cùng lúc; thiếu kỷ luật hủy.", "Khóa 2 lớp (`SET NX` + `FOR UPDATE`), hủy quá `5 lần/ngày` khóa tới `00:00`.", "B4"],
        ["Kho WMS & Vận tải DO", "Ghi sổ rời; tài xế xe tải có thể quên hạ bao tại đích.", "Inbound `<80ms`, `MasterBag` Seal A6, DO WebSocket khóa nút xong tới khi đủ 100%.", "B5"],
        ["Phát 3 lượt & Hoàn 4-Case", "Dễ trả thiếu hoặc quên trừ cước hoàn khi Shop thiếu tiền ví.", "Bắt buộc 3 lượt mới `RETURNING`; `[Trả Shop]` trừ ví hoặc nhắc thu tiền mặt.", "B6"],
        ["Ví Tài xế & eKYC", "Chờ duyệt tay nạp/rút; nguy cơ mượn tài khoản chạy hộ.", "PayOS VietQR Webhook + Settlement `80/20` + eKYC Liveness 2 bước.", "B7"],
        ["Chatbot, Risk & CSKH AI", "Bot bắt từ khóa cứng; thiếu Copilot & phòng thủ AI.", "Native Tools + `PromptSecurityGuard` + Risk `3-Strike` OTP + Support Copilot.", "B8–B10"],
        ["Triển khai VPS Production", "Chạy Tunnel máy cá nhân; cấu hình RAM & Proxy chưa chuẩn.", "CI/CD GitHub Actions -> VPS 4 GB (`2.128MB`), UFW, sửa CORS/JWT/PG/Chunk.", "B11–B13"],
    ], sz=20)
