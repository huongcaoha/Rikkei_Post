# -*- coding: utf-8 -*-
exec(open(r"d:\My_Project\Logistics_research_project\documents5\_build\build_part1.py", encoding="utf-8").read())

# ===================== MỤC LỤC =====================
H3("CẤU TRÚC 9 NỘI DUNG BÁO CÁO NGHIÊN CỨU TUẦN 5")
table([1300, 8348], [
    ["Mục", "Nội dung trọng tâm Tuần 5"],
    ["Phần 01", "01. THÔNG TIN NGHIÊN CỨU"],
    ["Phần 02", "02. NGHIÊN CỨU CHUYÊN SÂU NGHIỆP VỤ (HỎA TỐC, AI SUITE & VPS PRODUCTION)"],
    ["Phần 03", "03. PHÂN TÍCH QUY TRÌNH HIỆN TẠI (AS-IS TRƯỚC TUẦN 5)"],
    ["Phần 04", "04. ĐỀ XUẤT QUY TRÌNH MỚI (TO-BE TRIỂN KHAI TUẦN 5)"],
    ["Phần 05", "05. PHÂN TÍCH LỢI THẾ QUY TRÌNH ĐỀ XUẤT"],
    ["Phần 06", "06. PHƯƠNG ÁN ỨNG DỤNG AI & TỰ ĐỘNG HÓA KỸ THUẬT"],
    ["Phần 07", "07. KẾT QUẢ THỰC NGHIỆM (XÁC MINH NGÀY 31/12/2026)"],
    ["Phần 08", "08. KẾ HOẠCH TIẾP THEO (HOÀN THIỆN CHẤT LƯỢNG & MỞ RỘNG)"],
    ["Phần 09", "09. TỰ ĐÁNH GIÁ"],
])

# ===================== 01 =====================
H1("01. THÔNG TIN NGHIÊN CỨU")
H2("1. Họ tên & Vai trò")
B("**Người thực hiện nghiên cứu & phát triển:** Nguyễn Công Hưởng")
B("**Vai trò trong dự án:** Solo Fullstack Lead, Microservices & AI Architect (nghiên cứu nghiệp vụ, thiết kế Polyglot Microservices, triển khai AI Suite, lập trình Backend/Frontend/Mobile/Go, viết test tự động và vận hành CI/CD trên VPS thực tế).")
B("**Tài khoản quản trị & liên hệ:** admin_rikkei / huongcaoha1994@gmail.com")
B("**Kho mã nguồn & Hệ thống Production:** https://github.com/huongcaoha/Rikkei_Post | https://rikkei-avatar.online")

H2("2. Nghiệp vụ / lĩnh vực nghiên cứu trọng tâm Tuần 5")
P("Tiếp nối Tuần 4 (Mobile Expo đa vai trò, luồng tiền COD/cước, kiểm soát đóng bao, Refresh Token), Tuần 5 chuyển dịch Rikkei_Post lên **kiến trúc Polyglot Microservices (Java + Go)**, tích hợp **hệ sinh thái 6 module AI thực chiến** và **đưa hệ thống lên VPS thật (`https://rikkei-avatar.online`)** qua GitHub Actions CI/CD:")
B("**1. Nền tảng Giao hàng Hỏa tốc Thời gian thực (`go-dispatch` + `mobile-driver` + PayOS VietQR):** xây dựng microservice bằng Go 1.23 (`Gin`, `Gorilla WebSocket`, `Redis GEO`, `Kafka`, `OSRM`) cùng ứng dụng riêng `mobile-driver` (11 màn hình, chạy ngầm GPS 3s, chuông lặp 20s) và khóa bi quan 2 lớp chống nhận trùng đơn.")
B("**2. Hệ sinh thái 6 Module AI Thực chiến & Bảo mật Prompt:** triển khai dự báo ETA lịch sử (PostgreSQL + OSRM + giờ cao điểm + thời tiết), chấm điểm rủi ro hoàn hàng `3-Strike` & tự bật OTP, gợi ý phụ thu Surge & bản đồ Hotspot Radar, Chatbot CSKH Native Function Calling chống Prompt Injection (`PromptSecurityGuard`), OCR ảnh hóa đơn bằng Gemini Vision và AI Copilot tóm tắt khiếu nại cho `ROLE_SUPPORT`.")
B("**3. Tối ưu Hạ tầng VPS 4 GB RAM / 30 GB NVMe & Hardening tự động:** thêm `go-dispatch` vào pipeline `deploy.yml`, tinh chỉnh JVM `-Xmx384M -Xss512k` (`mem_limit: 550m`) và `KAFKA_HEAP_OPTS=-Xmx384m -Xms256m` (`550m`), trần tổng 7 container production ở `2128 MB`, tách `kafka-ui`/`mailhog` vào `profiles: [\"dev\"]`, xoay vòng log `10m × 3`, khóa cổng nội bộ `127.0.0.1` và bật Firewall `ufw` chỉ mở `22, 80, 443`.")
B("**4. Xử lý sự cố Go-Live thực địa trên `https://rikkei-avatar.online`:** xử lý đồng bộ mật khẩu `postgres`/`redis` giữa `.env` và volume hiện có, sửa lỗi `403 Invalid CORS request` qua Cloudflare SSL (`X-Forwarded-Proto`), sửa lỗi `Illegal base64 character: '_'` ở `JwtTokenProvider` đồng bộ với Go, và tối ưu lọc trường + debounce `350ms` trên `CreateOrderPage`.")

H2("3. Tuần báo cáo & Giai đoạn nghiên cứu")
B("**Kỳ báo cáo:** Tuần 5 (19/12/2026 – 31/12/2026).")
B("**Tiến độ trên lộ trình 5 tuần phát triển:**")
table([1500, 4200, 1600, 2348], [
    ["Tuần", "Trọng tâm", "Thời gian", "Trạng thái 31/12/2026"],
    ["Tuần 1", "Khảo sát mô hình Viettel Post, 6 trụ cột bưu chính", "Đến 27/11", "Hoàn thành"],
    ["Tuần 1–2", "SRS, ERD, 7 phân hệ, RAG/AI Marketing, Backup R2", "25/11 – 02/12", "Hoàn thành"],
    ["Tuần 3", "Dashboard đa vai trò, kế toán rút tiền D/M/Y, SonarQube", "03/12 – 11/12", "Hoàn thành"],
    ["Tuần 4", "Mobile Expo (43 màn hình), COD/cước/ví, kiểm soát bao tải, Refresh Token & Push", "12/12 – 18/12", "Hoàn thành"],
    ["Tuần 5 (Kỳ này)", "Go Dispatch + Mobile Driver, PayOS/eKYC/CSKH, 6 Module AI Suite, VPS 4 GB & Go-Live rikkei-avatar.online", "19/12 – 31/12", "Hoàn thành triển khai & go-live VPS; tối ưu CI gate/load test chuyển tiếp (Mục 08)"],
])

# ===================== 02 =====================
H1("02. NGHIÊN CỨU CHUYÊN SÂU NGHIỆP VỤ (HỎA TỐC, AI SUITE & VPS PRODUCTION)")
H2("1. Nội dung nghiệp vụ & kiến trúc đã nghiên cứu trong Tuần 5")
B("**1. Điều phối Giao hàng Hỏa tốc (`INSTANT`) & Khóa bi quan 2 lớp.** Khác luồng bưu cục 3 chặng, đơn Hỏa tốc kết nối trực tiếp tài xế gần nhất qua Redis GEO (`3km → 5km → 10km`) kèm popup đếm ngược `20s`. Để chống race condition khi nhiều tài xế bấm nhận cùng 1 mili-giây trên Radar, hệ thống phối hợp `Redis SET dispatch:lock:order:{id} owner NX PX 5000` (kèm Lua script nhả khóa nguyên tử) ở tầng Go với `@Lock(LockModeType.PESSIMISTIC_WRITE)` (`findByIdForUpdate`) ở PostgreSQL.")
B("**2. Kỷ luật hủy đơn, Ví tài xế PayOS VietQR & eKYC Liveness 2 bước.** Tài xế chỉ được hủy đơn vừa nhận tối đa `5 lần/ngày`; lần thứ 6 tự động khóa nhận đơn đến `00:00` ngày hôm sau (`DriverCancelLimitUtils`), còn đơn quá 5 lần bị hủy tự động hủy hoàn. Tài xế bắt buộc check-in khuôn mặt Liveness (`AttendanceController`) trước ca, nạp ví qua PayOS VietQR Webhook (`DriverWalletTopup`), và quyết toán tự động `80%` tài xế / `20%` hoa hồng công ty qua Kafka `instant-order-completed` (`InstantOrderSettlementConsumer`).")
B("**3. Hệ sinh thái 6 Module AI thực chiến gắn vào quy trình thật.** Chuyển AI từ chatbot hỏi-đáp đơn thuần sang giải quyết đúng điểm nghẽn: dự báo ETA đa nhân tố (`EtaPredictionServiceImpl`), chấm điểm bom hàng `3-Strike` & tự bật OTP (`OrderRiskScoringServiceImpl`), gợi ý Surge & Hotspot (`SurgeAdvisorServiceImpl`), Chatbot Tool-Calling hiểu đa ý kèm chống Prompt Injection (`AiCustomerSupportServiceImpl` + `PromptSecurityGuard`), OCR ảnh hóa đơn (`OrderOcrServiceImpl`) và AI Copilot xử lý khiếu nại cho `ROLE_SUPPORT` (`ComplaintCopilotServiceImpl`).")
B("**4. Vận hành VPS 4 GB RAM / 30 GB NVMe an toàn dưới Reverse Proxy Cloudflare.** Nghiên cứu bài toán giới hạn bộ nhớ container (`JAVA_OPTS`, `KAFKA_HEAP_OPTS`, `mem_limit`), bẫy **Docker NAT đi vòng qua Firewall `ufw`** (buộc phải bind cổng nội bộ về `127.0.0.1` và proxy đầy đủ `/api/v1/driver/`, `/ws/driver` qua Nginx), và cơ chế xử lý `X-Forwarded-Proto` + tương thích `APP_JWT_SECRET` giữa Java và Go.")

H2("2. Đối tượng, quy tắc & cấu phần mới trong Tuần 5")
H3("2.1. Tổng hợp 6 Module AI Suite & Guardrails An toàn")
table([2200, 2700, 2500, 2248], [
    ["Module AI", "Dữ liệu & Thuật toán", "Quy tắc an toàn / Kiểm soát", "Thành phần chính"],
    ["1. Dự báo ETA\n(`/ai/predict-eta`)", "Lịch sử đơn PostgreSQL (3 cấp xã/tỉnh), khoảng cách OSRM, khung giờ cao điểm, thời tiết", "OSRM timeout chặt + fallback `Haversine × 1.3`; không gọi LLM (0 token)", "`EtaPredictionServiceImpl`\n`EtaPredictionServiceTest`"],
    ["2. Risk Scoring COD\n(`/orders/assess-risk`)", "Chuẩn hóa SĐT (`PhoneNormalizationUtil` + index), tỷ lệ giao/hoàn lịch sử, COD & mặt hàng", "Điểm `0–100`; tự bật `requireOtp`, ép kiểm tra OTP ở `PodModal`; ẩn risk ở trang track công khai", "`OrderRiskScoringServiceImpl`\n`OrderRiskScoringServiceTest`"],
    ["3. Surge & Hotspot\n(`/pricing/instant/surge-suggestions`)", "Cụm 1km trên Redis GEO (`go-dispatch`), tỷ lệ đơn chờ / tài xế trực tuyến", "Giới hạn bán kính an toàn; lọc điểm `(0,0)`; **Admin duyệt** trước khi bật Surge", "`SurgeAdvisorServiceImpl`\n`handler/http.go` (`/demand-zones`)"],
    ["4. Chatbot CSKH Tool-Calling", "Gemini/OpenAI Native Function Calling tra cứu 63 tỉnh, giá Standard/Instant, tracking", "`PromptSecurityGuard`: lọc homoglyph Unicode, payload Base64, thẻ XML; tách khung `<untrusted_user_message>`", "`AiCustomerSupportServiceImpl`\n`AiToolsServiceImpl`"],
    ["5. OCR Hóa đơn\n(`/orders/ocr-extract`)", "Gemini/OpenAI Vision đọc ảnh hóa đơn/chat (`Upload` / `Ctrl+V`) tự điền `CreateOrderPage`", "Chỉ chạy khi dán/tải ảnh (0 token khi gõ form); làm sạch placeholder tiêm nhiễm; Shop kiểm tra lại trước khi gửi", "`OrderOcrServiceImpl`\n`OrderControllerOcrTest`"],
    ["6. Support Copilot\n(`/complaints/{id}/copilot`)", "Tổng hợp chi tiết khiếu nại + nhật ký state tracking + đối chiếu kho tri thức RAG", "Ngắt `@Transactional` trước khi gọi LLM I/O tránh giữ connection DB; nhân viên `ROLE_SUPPORT` duyệt cuối", "`ComplaintCopilotServiceImpl`\n`OrderComplaintControllerCopilotTest`"],
])

H3("2.2. Thực thể mới & Cấu phần hạ tầng bổ sung Tuần 5")
table([2700, 6948], [
    ["Thực thể / Thành phần", "Vai trò & Quy tắc kiểm soát chính"],
    ["`InstantPricingConfig` & `PricingSurgeRule`", "Cấu hình giá sàn Hỏa tốc tối thiểu `17.000đ`, đơn giá km, quy tắc phụ thu động (`WEATHER`, `HOLIDAY`, `PEAK_HOUR`, `CUSTOM`)"],
    ["`DriverWalletTopup`", "Lịch sử nạp ví tài xế qua PayOS VietQR Webhook tự động cộng số dư + đối soát"],
    ["`EmployeeProfile` & `OrderComplaint`", "Hồ sơ nhân sự/eKYC định danh 1 chiều; quản lý khiếu nại Shop (`OPEN` → `RESOLVED`) qua `ROLE_SUPPORT`"],
    ["`go-dispatch/` (Go 1.23)", "17 file Go (`cmd/server`, `internal/{auth,client,config,dispatch,geo,handler,kafka,routing,ws}`), port `:8085`, `mem_limit: 96m`"],
    ["`mobile-driver/` (Expo SDK 58)", "11 màn hình chuyên biệt cho Tài xế Hỏa tốc: Radar bản đồ, Foreground GPS 3s, Offer 20s, eKYC, Ví PayOS"],
    ["`scripts/vps-harden.sh` & `deploy.yml`", "Log rotation Docker (`10m × 3`), `DOCKER_BIND_IP=127.0.0.1`, `ufw` chỉ mở `22, 80, 443`, đồng bộ mật khẩu PG/Redis theo `.env`"],
])

H2("3. Kiến thức chuyên môn đã làm chủ & Nguồn minh chứng")
B("**Kiến trúc Polyglot Microservices:** phối hợp Spring Boot (`@Pessimistic Write`, JPA, Kafka Consumer, RAG) với Go Engine độ trễ thấp (`Redis GEO`, `Gorilla WebSocket`, concurrency goroutines).")
B("**AI Engineering & AI Security thực chiến:** thiết kế Tool-Calling đa ý, Multimodal Vision OCR, bảo vệ trước Prompt Injection (homoglyph/Base64/role-hijack) và quản lý transaction boundary không giữ DB connection khi chờ LLM.")
B("**DevOps & Cloud Security trên VPS 4 GB:** tinh chỉnh JVM heap/thread stack (`-Xmx384M -Xss512k`), xử lý Docker NAT bypass `ufw`, preserve `X-Forwarded-Proto` sau Cloudflare SSL, và đồng bộ khóa JWT/DB đa dịch vụ.")
B("**Minh chứng mã nguồn (chuỗi commit Tuần 5):** `f21b276` (26/12), `9b13235` (27/12), `d6fddbe` → `154af76` (30/12 — 6 module AI Suite), `cf117b1` → `e0528a8` (31/12 — VPS 4 GB, Nginx/UFW, Go-Live `rikkei-avatar.online`).")

# ===================== 03 =====================
H1("03. PHÂN TÍCH QUY TRÌNH HIỆN TẠI (AS-IS TRƯỚC TUẦN 5)")
H2("1. Mô tả hiện trạng trước khi nâng cấp Tuần 5")
P("Kết thúc Tuần 4 (18/12/2026), hệ thống đã vận hành tốt luồng bưu cục truyền thống trên Web & Mobile Expo (`mobile/`), tuy nhiên khi mở rộng sang **giao hàng Hỏa tốc**, **ứng dụng AI thực chiến** và **đưa lên VPS production**, 4 điểm nghẽn lớn đã lộ rõ:")
B("**1. Chưa có động cơ điều phối Hỏa tốc thời gian thực.** Toàn bộ đơn vẫn đi theo bưu cục Hub-and-Spoke; chưa có microservice Go quét tài xế quanh bán kính thực tế qua Redis GEO, chưa có app chuyên dụng cho tài xế chạy ngầm GPS và nhận đơn 20s.")
B("**2. AI & định giá vẫn mang tính tĩnh/từ khóa.** Dự báo ETA chỉ dùng `switch/case` tĩnh; Chatbot CSKH dựa vào khớp từ khóa cứng (thậm chí gán cứng tuyến mẫu trong một số hàm); Shop vẫn phải nhập tay hóa đơn từ ảnh chat; chưa có cảnh báo rủi ro COD và AI hỗ trợ tổng đài viên khiếu nại.")
B("**3. Chưa triển khai trên VPS thật & chưa tối ưu RAM.** Hệ thống Web còn phụ thuộc Cloudflare Tunnel từ máy cá nhân (`huongcaoha.site`); cấu hình Compose cũ chưa đặt giới hạn RAM cho `kafka`/`postgres`/`minio`, `-Xss2M` của JVM gây lãng phí stack, `kafka-ui`/`mailhog` chưa tách khỏi profile production.")
B("**4. Các sự cố thực tế phát sinh khi Go-Live lần đầu trên VPS.** Khi đưa lên VPS thật (`rikkei-avatar.online`), hệ thống gặp ngay các lỗi cấu hình thực địa: lệch password PostgreSQL giữa `.env` và `docker-compose.yml` (`FATAL: password authentication failed`), Nginx ghi đè `X-Forwarded-Proto` thành `http` làm Spring Security chặn `403 Invalid CORS request`, và `APP_JWT_SECRET` chứa ký tự `_` gây lỗi `Illegal base64 character: '_'` lúc đăng nhập.")

H2("2. Sơ đồ hiện trạng bất cập trước Tuần 5 (As-Is)")
IMGP(IMG + r"\fig1_asis.png", "Hình 1: Hiện trạng và các điểm nghẽn trước Tuần 5 (chưa có Go Dispatch/AI Suite thực chiến và các sự cố Go-Live VPS)", 6.5)

H2("3. Tổng hợp bất cập & Rủi ro vận hành")
table([2300, 3800, 3548], [
    ["Khía cạnh trước Tuần 5", "Bất cập cụ thể", "Rủi ro vận hành / Go-Live"],
    ["Điều phối giao nhanh", "Chưa có Go Dispatch, chưa có Redis GEO & Lock 2 lớp, chưa có `mobile-driver`.", "Không đáp ứng được giao Hỏa tốc theo thời gian thực; nguy cơ 2 tài xế nhận trùng 1 đơn."],
    ["AI & Nghiệp vụ thông minh", "ETA tĩnh; Bot bắt keyword cứng; chưa có Risk COD 3-Strike, OCR ảnh & Copilot CSKH.", "Tư vấn sai tuyến, tốn công nhập đơn, dễ bị bom hàng COD giá trị cao, CSKH xử lý chậm."],
    ["Hạ tầng VPS & Bảo mật", "Chạy Tunnel máy cá nhân; thiếu `go-dispatch` trong `deploy.yml`; Kafka/DB chưa giới hạn RAM; cổng nội bộ mở `0.0.0.0`.", "Quá tải RAM trên VPS 4 GB, đầy đĩa log trên 30 GB NVMe, lộ cổng DB/Redis/Kafka ra Internet."],
    ["Tương thích Production", "Compose hardcode pass DB/Redis; Nginx đè `X-Forwarded-Proto`; `JwtTokenProvider` kén Base64 chuẩn; `CreateOrderPage` tính lại mọi phím gõ.", "Crash khởi động Backend, tắc đăng nhập `403 CORS` / `Illegal base64`, lag UI khi gõ form."],
])

# ===================== 04 =====================
H1("04. ĐỀ XUẤT QUY TRÌNH MỚI (TO-BE TRIỂN KHAI TUẦN 5)")
H2("1. Mục tiêu nâng cấp Tuần 5")
B("**1. Kiến trúc Polyglot hoàn chỉnh:** Java 21 xử lý nghiệp vụ lõi, tài chính, AI/RAG; Go 1.23 xử lý định vị Redis GEO, WebSocket tài xế, OSRM và khóa phân tán độ trễ thấp.")
B("**2. AI Suite thực chiến có kiểm soát:** thay thế các nhánh tĩnh bằng mô hình lịch sử PostgreSQL + Vision OCR + Tool-Calling an toàn trước Prompt Injection, đồng thời bảo đảm **0 token LLM thừa** khi gõ form.")
B("**3. Tự động hóa CI/CD & VPS 4 GB Ready:** chỉ cần push nhánh `main`, GitHub Actions build 3 image (`backend`, `frontend`, `go-dispatch`), harden VPS (log rotation + UFW + `127.0.0.1` + đồng bộ password Postgres) và khởi chạy an toàn trên `https://rikkei-avatar.online`.")

H2("2. Mô tả quy trình mới (To-Be) theo 5 chặng vận hành")
B("**Chặng 1 — Tạo đơn thông minh (`CreateOrderPage`):** Shop có thể tải ảnh hoặc nhấn `Ctrl+V` dán ảnh hóa đơn/tin nhắn để **Gemini Vision OCR** điền form tự động; khi chỉnh form, bảng tính cước chỉ lọc đúng trường giá với debounce `350ms` (không tốn token LLM); hệ thống đồng thời chấm điểm rủi ro bom hàng (`0–100`), gợi ý/tự bật **OTP giao hàng** và tính **ETA lịch sử + OSRM**.")
B("**Chặng 2 — Điều phối Hỏa tốc & Surge (`go-dispatch` + `mobile-driver`):** Đơn `INSTANT` được quét tài xế qua **Redis GEO** (`3km → 5km → 10km`), phát chuông popup `20s` lên ứng dụng `mobile-driver`, bảo vệ bằng khóa bi quan 2 lớp (`Redis SET NX` + `PostgreSQL PESSIMISTIC_WRITE`). Khi tỷ lệ đơn chờ/tài xế tăng cao theo cụm `1km`, hệ thống gợi ý Admin bật Surge và hiển thị ghim nóng Hotspot trên Radar tài xế.")
B("**Chặng 3 — Kiểm soát giao nhận, Ví PayOS & Khiếu nại:** Tài xế check-in **eKYC Liveness 2 bước**, nạp ví **PayOS VietQR** tự động cộng tiền qua Webhook, giao xong chụp ảnh POD upload ngầm qua **Kafka Base64 → Cloudinary**, hệ thống tự quyết toán `80%/20%`. Nếu có khiếu nại, nhân viên `ROLE_SUPPORT` dùng **AI Copilot** tóm tắt tracking + chính sách RAG để phản hồi chuẩn xác.")
B("**Chặng 4 — Tư vấn CSKH đa ý chống Prompt Injection:** Khách hàng hỏi Chatbot bằng ngôn ngữ tự nhiên (gồm nhiều yêu cầu trong 1 câu); `PromptSecurityGuard` làm sạch đầu vào, LLM gọi đúng tool nội bộ (`OrderService`, `PricingService`, `InstantPricingService`, `EtaPredictionService`) để trả lời chính xác 63 tỉnh thành.")
B("**Chặng 5 — Deploy & Hardening VPS 4 GB (`rikkei-avatar.online`):** Pipeline `deploy.yml` chạy `scripts/vps-harden.sh` khóa cổng nội bộ về `127.0.0.1`, bật UFW (`22, 80, 443`), cấu hình xoay vòng log `10m × 3`, đồng bộ mật khẩu PostgreSQL theo `.env`, giữ nguyên `X-Forwarded-Proto: https` từ Cloudflare qua Nginx và chấp nhận `APP_JWT_SECRET` linh hoạt trên cả Java & Go.")

H2("3. Sơ đồ kiến trúc To-Be & Hệ sinh thái AI Suite Tuần 5")
IMGP(IMG + r"\fig2_tobe.png", "Hình 2: Kiến trúc Polyglot Microservices & VPS 4 GB (rikkei-avatar.online) triển khai trong Tuần 5", 6.5)
IMGP(IMG + r"\fig3_flow.png", "Hình 3: Hệ sinh thái 6 Module AI Thực chiến cùng lớp phòng thủ Prompt Injection & Go-Live VPS", 6.5)

H2("4. So sánh các điểm thay đổi cốt lõi trước và sau Tuần 5")
table([2200, 3300, 4148], [
    ["Hạng mục", "Trước Tuần 5 (18/12)", "Sau nâng cấp Tuần 5 (31/12)"],
    ["Kiến trúc dịch vụ", "1 Backend Spring Boot + 1 Mobile App (`mobile/`)", "Polyglot: Spring Boot + `go-dispatch` (Go 1.23) + `mobile/` (43 màn) + `mobile-driver/` (11 màn)"],
    ["Nghiệp vụ Hỏa tốc & Tài chính", "Chưa có điều phối tức thời & ví PayOS", "Redis GEO 3→5→10km, Lock 2 lớp, Surge 17k+, PayOS VietQR, Kafka settlement 80/20, eKYC Liveness, CSKH Khiếu nại"],
    ["Trí tuệ nhân tạo (AI)", "ETA switch tĩnh, Bot keyword cứng, RAG đơn thuần", "6 Module AI Suite: ETA lịch sử/OSRM, Risk 3-Strike, Surge/Hotspot, Tool-Calling + Guard, Vision OCR, Support Copilot"],
    ["Môi trường triển khai", "Cloudflare Tunnel trên máy cá nhân (`huongcaoha.site`)", "VPS P4 thật (`2 vCPU, 4 GB RAM, 30 GB NVMe`) tại domain `https://rikkei-avatar.online` qua GitHub Actions"],
    ["Tối ưu & Bảo mật VPS", "Chưa giới hạn Kafka/PG/MinIO; cổng mở mặc định; `-Xss2M`", "Tổng trần 7 container `2128 MB`; `KAFKA_HEAP_OPTS`; `profiles: [\"dev\"]`; log `10m×3`; bind `127.0.0.1` + UFW (`22, 80, 443`)"],
    ["Tương thích Auth & Proxy", "CORS cứng `huongcaoha.site`; Nginx đè `X-Forwarded-Proto`; JWT kén Base64", "Nginx preserve `X-Forwarded-Proto`; CORS động + `rikkei-avatar.online`; JWT hỗ trợ Base64 + UTF-8/SHA-256 đồng bộ Java & Go"],
])

# ===================== 05 =====================
H1("05. PHÂN TÍCH LỢI THẾ QUY TRÌNH ĐỀ XUẤT")
H2("1. Những điểm mạnh nổi bật")
B("**1. Tách tải hợp lý giữa Java 21 và Go 1.23 trên VPS 4 GB:** Toàn bộ luồng GPS ping 3s/lần, đếm ngược offer 20s và tính cụm GEO do `go-dispatch` (chỉ giới hạn `96m` RAM) gánh thay cho JVM Spring Boot, giúp Backend ổn định dưới ngưỡng `550m` (`-Xmx384M -Xss512k`).")
B("**2. Bảo mật đa tầng từ hạ tầng đến tầng AI (Defense-in-Depth):** Từ UFW + `127.0.0.1` binding + Nginx rate limit (`/api/v1/auth/` `5r/s`) → CORS + JWT linh hoạt → `PromptSecurityGuard` chống tiêm nhiễm lệnh AI → Pessimistic Lock 2 lớp bảo toàn tiền & đơn hàng.")
B("**3. AI tối ưu chi phí vận hành (Token-aware & Human-in-the-Loop):** Các tác vụ chạy thường xuyên (tính cước, dự báo ETA, chấm điểm rủi ro) dùng truy vấn/thống kê PostgreSQL + OSRM (`0` token LLM); chỉ OCR ảnh, Chatbot và Support Copilot mới gọi LLM khi người dùng chủ động kích hoạt, kèm debounce `350ms` trên `CreateOrderPage`.")

H2("2. Giá trị cải thiện mang lại")
B("**Vận hành hiện trường & CSKH:** Khép kín cả giao bưu cục lẫn giao Hỏa tốc; nhân viên `ROLE_SUPPORT` giảm mạnh thời gian đọc log thủ công nhờ AI Copilot; Shop tạo đơn nhanh từ ảnh chụp chat/hóa đơn.")
B("**Chi phí hạ tầng thực tế:** Toàn bộ hệ sinh thái Polyglot + PostgreSQL + Redis + Kafka + MinIO chạy gọn trên gói VPS 4 GB RAM (`181.900 VNĐ/tháng`) nhờ tách `profiles: [\"dev\"]`, dùng OSRM công cộng và chuẩn hóa heap.")
B("**Độ tin cậy triển khai:** Mọi thay đổi từ cấu hình `.env` đến domain HTTPS sau Cloudflare đều được tự động kiểm tra/đồng bộ ngay trong pipeline deploy.")

H2("3. So sánh hiệu quả định lượng Tuần 4 vs. Tuần 5")
NOTE("Nguyên tắc minh bạch: Mọi số liệu Tuần 5 dưới đây được đo trực tiếp trên mã nguồn và kết quả chạy test thực tế ngày 31/12/2026 (`gradlew test --rerun-tasks`, `go test -count=1 -v ./...`, `npx jest`, `git diff --shortstat`). Số liệu Tuần 4 lấy từ báo cáo `documents4`.")
table([3000, 2000, 2200, 2448], [
    ["Tiêu chí đo lường", "Cuối Tuần 4 (18/12)", "Cập nhật Tuần 5 (31/12)", "Ghi chú xác minh (31/12/2026)"],
    ["Backend JUnit Suites / Tests", "20 / 102", "`%s` / `%s`" % (BE_SUITES, BE_TESTS), "`gradlew.bat test --rerun-tasks`, 0 fail/error"],
    ["Go Dispatch Suites / Tests", "Chưa có service", "`%s` / `%s`" % (GO_PKGS, GO_TESTS), "`go test -count=1 -v ./...`, 100% PASS"],
    ["Mobile (`mobile/`) Jest Suites / Tests", "9 / 59", "`9` / `%s`" % MOB_TESTS, "`npx jest --no-cache`, 100% PASS"],
    ["Mobile Driver (`mobile-driver/`) Jest", "Chưa có app", "`2` / `%s`" % MOBDRV_TESTS, "`npx jest --no-cache`, 100% PASS"],
    ["Màn hình Mobile (Expo + Driver)", "43 + 0", "`43` + `11` (`54`)", "Đếm `mobile/src/app` & `mobile-driver/src/app`"],
    ["Trang Web Portal (`frontend/src/pages`)", "38", "`39`", "Thêm `OrderComplaintsPage`, nâng cấp `CreateOrderPage`, `LoginPage`..."],
    ["Backend Ctrl / Entity / Repo / ServiceImpl", "33 / 51 / — / —", "`37` / `56` / `54` / `44`", "Đếm trực tiếp tệp Java trong `backend/src/main/java`"],
    ["Thay đổi mã nguồn Tuần 5 (`8afbc45..HEAD`)", "—", "288 files, +63,715 / −2,659", "`git diff --shortstat 8afbc45 HEAD`"],
])

H2("4. Rủi ro và hạn chế còn tồn tại")
B("**1. Chưa chạy kiểm thử chịu tải thực tế (k6/JMeter 300–500 VU)** trực tiếp trên VPS 4 GB để đo P95 latency khi đồng thời nhiều tài xế ping GPS và Chatbot/OCR xử lý đồng loạt.")
B("**2. Workflow CI (`deploy.yml`) chưa có job chạy unit test bắt buộc trước khi build Docker image** — hiện mới kiểm thử ở máy local trước khi push; cần bổ sung bước CI test gate để chặn deploy khi test đỏ.")
B("**3. Chưa quét lại SonarQube UI** sau khối lượng lớn commit Tuần 5 (AI Suite + Polyglot + Security fixes) và chưa phát hành build Android/iOS APK qua EAS cho người dùng ngoài thử nghiệm nội bộ.")
B("**4. Tìm kiếm tri thức RAG vẫn so khớp vector trong bộ nhớ JVM** (chưa chuyển sang index `pgvector` HNSW), và chưa tổ chức diễn tập khôi phục `.sql.gz` từ Cloudflare R2 có bấm giờ RTO.")
B("**5. Jest trên `mobile` và `mobile-driver`** vẫn còn cảnh báo `worker process failed to exit gracefully` do timer test chưa gọi `.unref()` — dù toàn bộ test cases đều PASS.")

# ===================== 06 =====================
H1("06. PHƯƠNG ÁN ỨNG DỤNG AI & TỰ ĐỘNG HÓA KỸ THUẬT")
H2("1. Các công đoạn ứng dụng AI & tự động hóa triển khai trong Tuần 5")
table([650, 2350, 3400, 3248], [
    ["STT", "Công đoạn", "Bài toán giải quyết thực tế", "Bằng chứng mã nguồn & kiểm thử"],
    ["1", "Multimodal OCR Tạo đơn", "Shop chụp ảnh hóa đơn/tin nhắn khách (`Ctrl+V` hoặc tải ảnh) để AI bóc tách tên, SĐT, địa chỉ, tỉnh/xã, COD, khối lượng tự điền form.", "`OrderOcrServiceImpl`, `OrderOcrServiceTest`, `OrderControllerOcrTest`, `CreateOrderPage.tsx`"],
    ["2", "Chatbot Tool-Calling + Guard", "Hiểu câu hỏi tự nhiên đa ý (tra đơn + tính cước 63 tỉnh/Hỏa tốc + hỏi chính sách) thay cho từ khóa cứng.", "`AiCustomerSupportServiceImpl`, `AiToolsServiceImpl`, `PromptSecurityGuardTest`, `AiCustomerSupportFunctionCallingTest`"],
    ["3", "Dự báo ETA & Risk 3-Strike", "Dự đoán thời gian giao theo lịch sử PG + OSRM + cao điểm + thời tiết; chấm điểm rủi ro SĐT/COD và tự bật OTP.", "`EtaPredictionServiceImpl`, `OrderRiskScoringServiceImpl`, `EtaPredictionServiceTest`, `OrderRiskScoringServiceTest`"],
    ["4", "Surge Advisor & Hotspot", "Phát hiện vùng thiếu tài xế trên Redis GEO (`go-dispatch`), gợi ý phụ thu cho Admin và ghim nóng cho tài xế.", "`SurgeAdvisorServiceImpl`, `SurgeAdvisorServiceTest`, `go-dispatch/internal/handler/demand_zones_test.go`"],
    ["5", "AI Copilot Khiếu nại CSKH", "Tóm tắt lịch sử khiếu nại, tracking state và gợi ý phương án xử lý + mẫu trả lời cho `ROLE_SUPPORT`.", "`ComplaintCopilotServiceImpl`, `OrderComplaintControllerCopilotTest`, `OrderComplaintsPage.tsx`"],
    ["6", "Tự động hóa DevOps & Hardening", "GitHub Actions build 3 image (`backend`, `frontend`, `go-dispatch`), đồng bộ password DB, chạy `vps-harden.sh` log `10m×3` + `ufw` + `127.0.0.1`.", "`.github/workflows/deploy.yml`, `scripts/vps-harden.sh`, `docker-compose.yml`, `CorsOriginSecurityTest`, `JwtTokenProviderTest`"],
])

H2("2. Cơ chế phòng thủ AI & tối ưu chi phí Token")
B("**Chống Prompt Injection đa tầng (`PromptSecurityGuard`):** Làm sạch ký tự Unicode dễ gây nhầm lẫn (homoglyph), chuỗi mã hóa Base64 độc hại, thẻ XML/HTML giả danh system prompt trong cả đầu vào người dùng, lịch sử hội thoại, kết quả trả về từ tool và text trong ảnh OCR.")
B("**Tối ưu Token thực tế (0 token khi gõ form):** Trên `CreateOrderPage`, hàm `handleValuesChange` chỉ lọc các trường ảnh hưởng cước và debounce `350ms` cho các ô số (`PricingService` + `EtaPredictionService` + `OrderRiskScoringService` đều dùng logic/SQL nội bộ); chỉ `extractOrderFromImage` mới gọi Vision LLM khi người dùng chủ động tải/dán ảnh.")

H2("3. Kiểm soát của con người (Human-in-the-Loop)")
B("**Chỉnh giá Surge & Xử lý Khiếu nại:** AI chỉ đóng vai trò **gợi ý** (`SurgeAdvisor`, `ComplaintCopilot`) — `ROLE_ADMIN` quyết định bật/tắt phụ thu và `ROLE_SUPPORT` kiểm tra chứng cứ trước khi chuyển trạng thái `RESOLVED`.")
B("**Tạo đơn OCR & Phê duyệt tài xế:** Kết quả trích xuất ảnh được đổ lên form kèm tag độ tin cậy (`confidence`) để Shop rà soát trước khi bấm **Tạo đơn**; hồ sơ tài xế Hỏa tốc phải qua Admin duyệt (`PENDING_APPROVAL` → `APPROVED`).")

# ===================== 07 =====================
H1("07. KẾT QUẢ THỰC NGHIỆM (XÁC MINH NGÀY 31/12/2026)")
H2("1. Thành phần đã triển khai & cập nhật trong Tuần 5")
B("**Backend (`Java 21` + `Spring Boot 3.3.5`):** mở rộng lên **37 REST Controllers**, **56 JPA Entities**, **54 Repositories**, **44 Service Implementations**; bổ sung 6 module AI Suite, PayOS Webhook + Settlement, eKYC Liveness, `InternalDispatchController` (`PESSIMISTIC_WRITE`), `OrderComplaintController`, CORS linh hoạt + JWT decoder đồng bộ Go.")
B("**Go Dispatch Microservice (`go-dispatch/`, Go 1.23):** **17 file Go** (`Gin`, `Gorilla WS`, `Redis GEO`, `OSRM`, `Kafka Producer`), xử lý điều phối bán kính 3→5→10km, offer 20s, lock 2 lớp và demand zones/hotspots.")
B("**Frontend Web (`frontend/`, React 18 + Vite 5 + Ant Design 5):** **39 pages**, bổ sung `OrderComplaintsPage.tsx`, nâng cấp `CreateOrderPage.tsx` (OCR Vision, Risk alert, ETA, Surge quote, debounce `350ms`), `TrackOrderPage.tsx`, `LoginPage.tsx` và `nginx.conf` (`X-Forwarded-Proto` map + proxy `/api/v1/driver/` & `/ws/driver`).")
B("**Mobile Apps (`mobile/` & `mobile-driver/`, Expo SDK 58):** duy trì **43 màn hình** app đa vai trò và phát triển mới **`mobile-driver/` (11 màn hình)** phục vụ tài xế Hỏa tốc chạy ngầm.")
B("**Hạ tầng & Tài liệu VPS:** `docker-compose.yml` (trần `2128 MB` cho 7 container production + `profiles: [\"dev\"]` + log `10m×3` + `DOCKER_BIND_IP`), `scripts/vps-harden.sh`, `.github/workflows/deploy.yml` (build 3 image + SSH deploy + sync PG password), `README.md` (hướng dẫn deploy VPS 5 bước) và bộ tài liệu/slide thuyết trình `presentation/`.")

H2("2. Các kịch bản kiểm thử & tái hiện sự cố thực tế đã chạy")
table([2800, 4100, 2748], [
    ["Hạng mục kiểm chứng", "Phạm vi & Phương pháp đo", "Lệnh / Bằng chứng (31/12/2026)"],
    ["1. Backend toàn bộ JUnit", "Chạy lại toàn bộ suites từ đầu (gồm 20 suite mới: 6 AI Suite, eKYC, PayOS, CORS `rikkei-avatar.online`, JWT secret chứa `_`).", "`cd backend; .\\gradlew.bat test --rerun-tasks --console=plain`"],
    ["2. Go Dispatch unit & race test", "Chạy toàn bộ 6 package có test: `auth` (5), `dispatch` (14), `geo` (6), `handler` (10), `routing` (2), `ws` (2).", "`cd go-dispatch; go test -count=1 -v ./...`"],
    ["3. Mobile & Driver Jest", "Chạy sạch cache cho `mobile/` (9 suite) và `mobile-driver/` (2 suite: `instantOrderLogic`, `driverAppHelpers`).", "`npx jest --no-cache` (ở từng thư mục)"],
    ["4. Frontend TypeScript + Vite", "Biên dịch TS strict + bundle sản xuất Vite 4944 modules sau chỉnh `CreateOrderPage.tsx` & `LoginPage.tsx`.", "`cd frontend; npm run build` (pass trước các commit Java/Go thuần)"],
    ["5. Kiểm chứng Hạ tầng & Go-Live Live", "Validate `docker-compose.yml` & `deploy.yml` bằng PyYAML; `bash -n` cho `vps-harden.sh` & SSH script; probe HTTP `curl` lên `https://rikkei-avatar.online` phát hiện `403 Invalid CORS request`.", "PyYAML + Git Bash `bash -n` + `curl.exe -sS -D - https://rikkei-avatar.online/...`"],
])

H2("3. Kết quả thực tế ghi nhận")
H3("3.1. Backend & Go Dispatch (đo ngày 31/12/2026)")
B("**Backend JUnit (`backend/`):** `BUILD SUCCESSFUL`; tổng hợp trực tiếp từ `backend/build/test-results/test/TEST-*.xml`: **`%s` test suites**, **`%s` test cases**, `failures = 0`, `errors = 0`, `skipped = 0`." % (BE_SUITES, BE_TESTS))
B("**Go Dispatch (`go-dispatch/`):** **`%s` packages PASS**, **`%s` Go tests PASS**, `0` failures (`internal/auth`: 5, `internal/dispatch`: 14, `internal/geo`: 6, `internal/handler`: 10, `internal/routing`: 2, `internal/ws`: 2)." % (GO_PKGS, GO_TESTS))

H3("3.2. Mobile (mobile/), Mobile Driver (mobile-driver/) & Web (frontend/)")
B("**Mobile App (`mobile/`):** `Test Suites: 9 passed, 9 total`; `Tests: %s passed, %s total` (`mob_exit=0`)." % (MOB_TESTS, MOB_TESTS))
B("**Mobile Driver App (`mobile-driver/`):** `Test Suites: 2 passed, 2 total`; `Tests: %s passed, %s total` (`mobdrv_exit=0`, `instantOrderLogic` & `driverAppHelpers`). Cả hai repo Jest còn warning active timer khi thoát worker." % (MOBDRV_TESTS, MOBDRV_TESTS))
B("**Web Portal (`frontend/`):** `tsc && vite build` biên dịch thành công `4944` modules (`fe_exit=0`).")

H3("3.3. Chuỗi commit tiêu biểu Tuần 5 (19/12 – 31/12/2026)")
table([1300, 1400, 6948], [
    ["Commit", "Ngày", "Nội dung & Phạm vi thay đổi chính"],
    ["`f21b276`", "26/12", "Bổ sung `go-dispatch/`, `mobile-driver/`, PayOS VietQR, eKYC Liveness, Upload Kafka Base64, Internal Lock"],
    ["`9b13235`", "27/12", "Hoàn thiện luồng khiếu nại `ROLE_SUPPORT`, cập nhật báo cáo đặt đơn, tài liệu & slide"],
    ["`9f345c7` → `154af76`", "30/12", "Triển khai & review toàn diện 6 module AI Suite (Function Calling, Vision OCR, ETA, Risk 3-Strike, Surge/Hotspot, Support Copilot)"],
    ["`cf117b1`", "31/12", "Đưa `go-dispatch` vào `deploy.yml`; chỉnh `-Xmx384M -Xss512k` (`550m`); lọc & debounce `350ms` ở `CreateOrderPage`"],
    ["`63af9be`", "31/12", "Giới hạn RAM hạ tầng (trần `2128m`), `KAFKA_HEAP_OPTS`, `profiles: [\"dev\"]`, `scripts/vps-harden.sh` (log `10m×3`, `127.0.0.1`, `ufw`), Nginx proxy driver"],
    ["`179b0a8` – `1cee116`", "31/12", "Cập nhật hướng dẫn deploy VPS chi tiết 5 bước vào `README.md` và bộ slide thuyết trình HTML/ảnh thực tế"],
    ["`a44b432`", "31/12", "Fix lệch mật khẩu PostgreSQL/Redis trong `docker-compose.yml` & thêm bước tự đồng bộ `ALTER USER` trong `deploy.yml`"],
    ["`0babaac`", "31/12", "Fix `403 Invalid CORS request` qua Cloudflare proxy: map `X-Forwarded-Proto` trong Nginx, bổ sung domain `rikkei-avatar.online` trong `SecurityConfig`"],
    ["`e0528a8`", "31/12", "Fix lỗi `Illegal base64 character: '_'` ở `JwtTokenProvider` bằng fallback UTF-8 / SHA-256 đồng bộ Java & Go (`go-dispatch`)"],
])

H2("4. Link sản phẩm & Tài liệu")
table([2700, 4400, 2548], [
    ["Thành phần", "Đường dẫn / Liên kết", "Trạng thái (31/12/2026)"],
    ["Web Production (VPS thật)", "https://rikkei-avatar.online", "Đã deploy lên VPS P4 + Cloudflare SSL (đã vá xong 3 lỗi Go-Live chờ push tái tạo image mới nhất)"],
    ["Kho mã nguồn GitHub", "https://github.com/huongcaoha/Rikkei_Post", "Full Polyglot: Backend, Go Dispatch, Web, 2 Mobile Apps, CI/CD, Scripts"],
    ["Báo cáo Tuần 5", "`documents5/Bao_Cao_Nghien_Cuu_Tuan_5_Rikkei_Post.docx`", "Định dạng Word + 3 sơ đồ kiến trúc"],
    ["Slide Thuyết trình & Tài liệu", "`presentation/Slide_Gioi_Thieu_San_Pham_Rikkei_Post.html` & `README.md`", "Đã cập nhật quy trình vận hành & deploy VPS"],
])

H2("5. Những vấn đề cần cải tiến sau Tuần 5")
B("Đưa chạy test tự động (`gradlew test`, `go test`, `npm run build`, `npx jest`) thành bước kiểm tra bắt buộc trong GitHub Actions trước khi push image Docker Hub.")
B("Chạy quét lại SonarQube & nghiệm thu Security Hotspots sau toàn bộ thay đổi Tuần 5; đồng thời kiểm tra `nginx -t` & end-to-end API/WebSocket trực tiếp trên `https://rikkei-avatar.online` ngay sau lần push mới nhất.")
B("Thực hiện load test bằng `k6` (`300–500 VU`) để kiểm chứng ngưỡng RAM thực tế trên VPS 4 GB khi cả 6 luồng AI và Go Dispatch chịu tải đồng thời.")

# ===================== 08 =====================
H1("08. KẾ HOẠCH TIẾP THEO (HOÀN THIỆN CHẤT LƯỢNG & MỞ RỘNG)")
H2("1. Đối chiếu kế hoạch chuyển tiếp đã nêu ở báo cáo Tuần 4")
table([3300, 1700, 4648], [
    ["Hạng mục chuyển tiếp từ Tuần 4", "Trạng thái 31/12", "Ghi chú thực tế"],
    ["Thuê VPS, triển khai Compose & CI/CD thực tế", "Hoàn thành", "Đã deploy trên VPS P4 (`4 GB RAM, 30 GB NVMe`) tại `https://rikkei-avatar.online` kèm hardening UFW & log rotation"],
    ["1. Chạy lại SonarQube & Hotspots", "Chưa làm", "Chuyển tiếp ưu tiên cao do vừa bổ sung nhiều service mới (Polyglot + AI Suite + Security fixes)"],
    ["2. CI chặn merge / test trước build", "Một phần", "Đã hoàn thiện build/push 3 image & hardening deploy; cần thêm job chạy test trong `.github/workflows/`"],
    ["3. Build EAS preview & test giao diện Mobile", "Một phần", "Đã tách thêm `mobile-driver` (40 Jest tests PASS); chưa build APK EAS phát hành nội bộ"],
    ["4. Load test k6 (300–500 VU)", "Chưa làm", "Ưu tiên thực hiện ngay trên VPS thật sau khi đồng bộ bản vá cuối (`0babaac`, `e0528a8`)"],
    ["5. pgvector HNSW & DR drill R2", "Chưa làm", "Cần nâng cấp tìm kiếm RAG sang `pgvector` và diễn tập khôi phục `.sql.gz` đo RTO"],
    ["Hạng mục phát sinh Tuần 5: Polyglot Go Dispatch, Mobile Driver, 6 AI Suite, Go-Live Fixes", "Hoàn thành", "Bổ sung lớn giúp sản phẩm hoàn chỉnh cả năng lực điều phối tức thời lẫn trí tuệ nhân tạo"],
])

H2("2. Hạng mục ưu tiên cho Tuần 6 / Giai đoạn Nghiệm thu")
table([700, 3000, 4448, 1500], [
    ["STT", "Hạng mục", "Mô tả kỹ thuật chi tiết", "Ưu tiên"],
    ["1", "Xác minh Go-Live bản vá mới & SSL", "Push `0babaac` & `e0528a8` lên `main`; kiểm thử đăng nhập `admin_rikkei`, OCR, Radar Hỏa tốc qua `https://rikkei-avatar.online` và `wss://rikkei-avatar.online/ws/driver`.", "Rất cao"],
    ["2", "CI Test Gate trong GitHub Actions", "Thêm workflow chạy `gradlew test`, `go test ./...`, `npm run build`, `npx jest` trên PR / push trước `deploy.yml`.", "Cao"],
    ["3", "Quét SonarQube & Xử lý dứt điểm", "Quét lại toàn bộ `backend` & `frontend`, xử lý Security Hotspots, sửa cảnh báo timer leaked ở Jest.", "Cao"],
    ["4", "Load Test k6 trên VPS 4 GB", "Chạy kịch bản k6 (`100–300 VU` tăng dần tới `500 VU`), theo dõi `docker stats` (đặc biệt `backend 550m`, `kafka 550m`, `go-dispatch 96m`) và P95 latency.", "Trung bình"],
    ["5", "EAS APK Build, pgvector HNSW & DR Drill", "Build bản APK preview cho `mobile` & `mobile-driver`; nâng cấp RAG HNSW; diễn tập `restore-db.sh` đo RTO.", "Trung bình"],
])

H2("3. Sản phẩm đầu ra cam kết giai đoạn tiếp theo")
B("Biên bản nghiệm thu đăng nhập & luồng nghiệp vụ đầu-cuối (Shop tạo đơn OCR → Go Dispatch khớp tài xế → Giao hàng POD → Ví PayOS → Khiếu nại CSKH) trên domain thật `https://rikkei-avatar.online`.")
B("Báo cáo SonarQube sau Tuần 5 (0 Bugs, 0 Vulnerabilities) và báo cáo chịu tải k6 trên VPS 4 GB.")
B("Bản APK preview (`mobile/` & `mobile-driver/`) và biên bản diễn tập khôi phục dữ liệu từ backup.")

# ===================== 09 =====================
H1("09. TỰ ĐÁNH GIÁ")
H2("1. Nội dung đã làm chủ trong Tuần 5")
B("**1.** Xây dựng thành công kiến trúc **Polyglot Microservices (Java 21 + Go 1.23)** với Redis GEO 3→5→10km, khóa bi quan 2 lớp và ứng dụng tài xế chạy ngầm GPS (`mobile-driver`).")
B("**2.** Hiện thực hóa trọn vẹn **6 Module AI Suite thực chiến** có test đơn vị/tích hợp (ETA lịch sử, Risk 3-Strike COD, Surge Advisor, Bot Tool-Calling + `PromptSecurityGuard`, Gemini Vision OCR, Support Copilot).")
B("**3.** Làm chủ quy trình tối ưu Docker/JVM/Kafka cho **VPS 4 GB RAM**, tự động hóa hardening (`log rotation`, `127.0.0.1` bind, `ufw`), và phân tích – xử lý triệt để chuỗi sự cố thực địa khi go-live Production (DB credentials, `X-Forwarded-Proto`/CORS, JWT secret decoding).")

H2("2. Giá trị mới tạo ra")
B("Đưa Rikkei_Post từ hệ thống chạy thử nghiệm trên máy cá nhân thành **sản phẩm vận hành thực sự trên Internet (`https://rikkei-avatar.online`)**, phục vụ đồng thời cả bưu cục Hub-and-Spoke lẫn giao hàng Hỏa tốc và tổng đài CSKH có AI trợ giúp.")

H2("3. Hạn chế còn tồn tại & Hướng khắc phục")
B("Chưa chạy test tự động trong CI trước khi deploy, chưa chạy lại SonarQube/k6 load test trên VPS thật, tìm kiếm RAG vẫn nằm ở bộ nhớ JVM và 2 repo Jest còn cảnh báo active timer chưa `.unref()`. Các hạng mục này đã được xếp lịch ngay ở Mục 08.")

H2("4. Hiện trạng chi phí Tuần 5 (Thực tế vận hành trên VPS thật)")
P("Trong Tuần 5, dự án đã chuyển từ chạy máy cá nhân sang **thuê hạ tầng thật mức chi phí tối ưu**: gói **VPS P4 (`2 CPU EPYC/Platinum Gen 2`, `4 GB RAM`, `30 GB SSD NVMe`, `300 Mbps`, backup miễn phí hàng ngày) với chi phí `181.900 VNĐ/tháng`** (chưa tính khuyến mãi thêm nếu dùng mã giảm giá) cùng tên miền `rikkei-avatar.online`. Các dịch vụ vệ tinh khác (Cloudflare Proxy/SSL & R2, GitHub Actions, Docker Hub, Cloudinary, Gmail SMTP, PayOS sandbox, OSRM công cộng, Gemini/OpenAI API hạn mức thử nghiệm) vẫn duy trì ở gói miễn phí / chi phí không đáng kể theo tải nghiên cứu.")

# ===================== Header / Footer & Lưu =====================
NEW_HEADER = "Rikkei_Post Smart Logistics  |  Báo cáo Nghiên cứu Tuần 5 (19/12 – 31/12/2026)"
for sec in d.sections:
    for hdr in (sec.header, sec.first_page_header, sec.even_page_header):
        for p in hdr.paragraphs:
            if p.runs:
                p.runs[0].text = NEW_HEADER
                for r in p.runs[1:]:
                    r.text = ""
            elif p.text.strip():
                p.text = NEW_HEADER

os.makedirs(os.path.dirname(OUT), exist_ok=True)
d.save(OUT)
print("saved", OUT)
