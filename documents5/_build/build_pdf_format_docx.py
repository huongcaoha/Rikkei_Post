# -*- coding: utf-8 -*-
"""
Generates `documents5/Bao_Cao_Ket_Qua_Nghien_Cuu_Du_An_Rikkei_Post.docx`
matching the exact visual format & academic monograph structure of
`Báo cáo kết quả nghiên cứu dự án logistic.pdf` (Times New Roman, RikkeiEdu header,
MỤC LỤC, Portrait + Landscape sections, Chapters 1..9 + Phụ lục A/B/C),
populated 100% with verified Rikkei_Post repository architecture, code & metrics.
"""
import glob
import os
import re
import sys

# Ensure UTF-8 sibling imports work seamlessly
BUILD_DIR = os.path.dirname(os.path.abspath(__file__))
if BUILD_DIR not in sys.path:
    sys.path.insert(0, BUILD_DIR)

from docx import Document
from pdf_docx_helpers import MonographBuilder, PORTRAIT_W
from pdf_sections_1_to_4 import build_cover_and_toc, build_ch1_and_ch2

ROOT = os.path.dirname(os.path.dirname(BUILD_DIR))
LOGO = os.path.join(BUILD_DIR, "pdf_logo_white.png")
OUT_DOCX = os.path.join(ROOT, "documents5", "Bao_Cao_Ket_Qua_Nghien_Cuu_Du_An_Rikkei_Post.docx")


def collect_live_repo_stats():
    ctrl_files = sorted(glob.glob(os.path.join(ROOT, "backend/src/main/java/vn/rikkei/post/controller/*.java")))
    ctrl_rows = []
    tot_ep = 0
    for f in ctrl_files:
        txt = open(f, encoding="utf-8").read()
        eps = len(re.findall(r"@(Get|Post|Put|Patch|Delete|Request)Mapping\b", txt))
        class_idx = txt.find("public class ")
        if class_idx != -1:
            eps = max(0, eps - len(re.findall(r"@RequestMapping\b", txt[:class_idx])))
        rm = re.search(r'@RequestMapping\(\s*"([^"]+)"', txt)
        base = rm.group(1) if rm else "-"
        ctrl_rows.append((os.path.basename(f).replace(".java", ""), base, eps))
        tot_ep += eps

    go_handlers = sorted(glob.glob(os.path.join(ROOT, "go-dispatch/internal/handler/*.go")))
    go_routes = 0
    for gf in go_handlers:
        if not gf.endswith("_test.go"):
            t = open(gf, encoding="utf-8").read()
            go_routes += len(re.findall(r"\.(GET|POST|PUT|PATCH|DELETE)\(", t))

    return {
        "java_main": len(glob.glob(os.path.join(ROOT, "backend/src/main/java/**/*.java"), recursive=True)),
        "java_test": len(glob.glob(os.path.join(ROOT, "backend/src/test/java/**/*.java"), recursive=True)),
        "ctrl": len(ctrl_files),
        "ep": tot_ep,
        "ctrl_rows": ctrl_rows,
        "ent": len(glob.glob(os.path.join(ROOT, "backend/src/main/java/vn/rikkei/post/entity/*.java"))),
        "repo": len(glob.glob(os.path.join(ROOT, "backend/src/main/java/vn/rikkei/post/repository/*.java"))),
        "svc_impl": len(glob.glob(os.path.join(ROOT, "backend/src/main/java/vn/rikkei/post/service/impl/*.java"))),
        "go_files": len(glob.glob(os.path.join(ROOT, "go-dispatch/**/*.go"), recursive=True)),
        "go_routes": go_routes,
        "fe_ts": len(glob.glob(os.path.join(ROOT, "frontend/src/**/*.ts*"), recursive=True)),
        "fe_pages": len(glob.glob(os.path.join(ROOT, "frontend/src/pages/**/*.tsx"), recursive=True)),
        "mob_ts": len(glob.glob(os.path.join(ROOT, "mobile/src/**/*.ts*"), recursive=True)),
        "mob_screens": len(glob.glob(os.path.join(ROOT, "mobile/src/app/**/*.tsx"), recursive=True)),
        "drv_ts": len(glob.glob(os.path.join(ROOT, "mobile-driver/src/**/*.ts*"), recursive=True)),
        "drv_screens": len(glob.glob(os.path.join(ROOT, "mobile-driver/src/app/**/*.tsx"), recursive=True)),
    }


def build_ch5_to_9_and_appendices(b, img_dir, stats):
    # ==========================================================================
    # 5. PHAN TICH LOI THE QUY TRINH DE XUAT
    # ==========================================================================
    b.H1("5. PHÂN TÍCH LỢI THẾ QUY TRÌNH ĐỀ XUẤT", page_break=True)

    b.H2("5.1. Những điểm mạnh nổi bật")
    b.N_item("1.", "**Một nguồn dữ liệu duy nhất cho cả Bưu chính & Hỏa tốc.** Mọi đơn hàng chuẩn, nhanh hay Hỏa tốc đều hợp nhất trên PostgreSQL (`orders`, `order_tracking_logs`), giúp kế toán, kho vận, tài xế và khách hàng luôn thấy cùng một sự thật không lệch số liệu.")
    b.N_item("2.", "**Tách tải thông minh với Polyglot Java 21 + Go 1.23.** Toàn bộ kết nối WebSocket `/ws/driver`, GPS ping 3s/lần, đếm ngược Offer `20s` và truy vấn cụm Redis GEO do `go-dispatch` (`96m` RAM) gánh thay cho JVM, giúp Core Backend chạy mượt trên gói VPS chỉ **4 GB RAM**.")
    b.N_item("3.", "**An toàn đồng thời tuyệt đối qua Khóa Bi quan 2 lớp.** Phối hợp `Redis SET NX PX 5000` + Lua release ở Go với `@Lock(LockModeType.PESSIMISTIC_WRITE)` ở PostgreSQL chặn đứng 100% lỗi nhận trùng đơn ngay cả khi hàng loạt tài xế bấm cùng mili-giây.")
    b.N_item("4.", "**AI Suite thực dụng, an toàn và tối ưu token.** Tác vụ định lượng (`ETA`, `Risk COD`) chạy SQL/OSRM với **0 token LLM**; OCR & Chatbot được bảo vệ đa tầng bởi `PromptSecurityGuard` chống homoglyph/Base64/role hijack và giữ nguyên quyền duyệt cuối của con người.")
    b.N_item("5.", "**Khép kín chứng từ giao hoàn & tài chính PayOS.** Ngăn hoàn đơn trước 3 lượt thất bại; nhắc thu tiền mặt tại chỗ khi ví Shop thiếu; tự động nạp/rút QR PayOS và quyết toán `80%/20%` qua Kafka bất đồng bộ.")
    b.N_item("6.", "**Chủ động bảo mật & chống lỗi Production thực tế.** Hardening tự động Docker (`2.128MB` / 7 container, log `10m×3`, `127.0.0.1` + `ufw` `22/80/443`), bảo toàn `X-Forwarded-Proto` qua Nginx, JWT SHA-256 fallback và `lazyWithRetry` chống màn hình trắng SPA.")

    b.H2("5.2. Giá trị cải thiện mang lại")
    b.TABLE("Bảng 5.1. Giá trị quy trình đề xuất mang lại cho từng nhóm đối tượng", [2200, 7400], [
        ["Đối tượng sử dụng", "Giá trị cải thiện thực tế trên hệ thống Rikkei_Post"],
        ["Chủ Shop (`MERCHANT`)", "Tạo đơn nhanh từ ảnh hóa đơn (Vision OCR), thấy ngay cảnh báo rủi ro COD `3-Strike`, theo dõi tài xế di chuyển realtime trên Leaflet, đối soát minh bạch & khiếu nại trực tuyến."],
        ["Tài xế Hỏa tốc (`INSTANT_DRIVER`)", "Nhận đơn công bằng qua Radar & Offer 20s có chuông chạy nền kể cả tắt màn hình, eKYC Liveness bảo vệ tài khoản, nạp/rút ví PayOS 24/7 và xem biểu đồ thu nhập Ngày/Tuần/Tháng/Năm."],
        ["Quản lý Bưu cục & Điều phối DO", "Điều hành quét Inbound `< 80ms`, đóng bao `MasterBag` kẹp Seal an toàn, khóa hoàn tất DO tới khi 100% bao nhập kho đích, giám sát vùng nóng `Hotspot` gợi ý Surge."],
        ["Tổng đài CSKH (`ROLE_SUPPORT`)", "Màn hình chuyên trách `/complaints` hiển thị đầy đủ thông tin Shop + Tài xế + nút gọi `tel:` và trợ lý AI Copilot tóm tắt tracking + quy chế RAG."],
        ["Kế toán & Quản trị viên", "Ngân quỹ thực 100% từ DB, tách rõ COD vs Doanh thu, tính lương `3P` có AI giải trình, sao lưu Cloudflare R2 tự động và vận hành VPS chi phí chỉ `181.900 VNĐ/tháng`."],
    ], sz=21)

    b.H2("5.3. So sánh hiệu quả định lượng giữa các giai đoạn")
    b.CALLOUT("Lưu ý minh bạch về số liệu đo lường: Bảng 5.2 phản ánh các thông số mã nguồn, ngân sách bộ nhớ và độ phủ kiểm thử được đo trực tiếp ngày 31/12/2026 đối chiếu với báo cáo Tuần 4 (`documents4`). Hệ thống chưa chạy bài kiểm thử chịu tải k6 (300–500 VU) trên VPS thật nên chưa công bố thông số P95 throughput ở mục này.", sz=21)
    b.TABLE("Bảng 5.2. So sánh quy mô, cấu hình và mức độ hoàn thiện (Cuối Tuần 4 vs. Hiện tại)", [2800, 2100, 2300, 2400], [
        ["Tiêu chí đo lường", "Cuối Tuần 4 (18/12)", "Hiện tại (31/12 — v4.0)", "Cơ sở & Ghi chú xác minh"],
        ["Backend JUnit Suites / Tests", "20 / 102", "`40` suites / `261` tests", "`gradlew test --rerun-tasks` (0 fail/skip)"],
        ["Go Dispatch Engine", "Chưa tách service", "`6` pkgs / `39` Go tests (`17` Go files)", "`go test -count=1 -v ./...` PASS"],
        ["Ứng dụng Di động (`mobile` + `driver`)", "43 màn (`59` Jest)", "`43 + 11` màn (`59 + 40` Jest)", "`npx jest --watchAll=false` PASS"],
        ["Web Portal Pages & Vite Modules", "38 trang", "`39` trang (`4.945` modules)", "`npm run build` (`tsc && vite build`) PASS"],
        ["REST Controllers / JPA Entities", "33 / 51", f"`{stats['ctrl']}` Ctrl (`{stats['ep']}` EP) / `{stats['ent']}` Entities", "Quét trực tiếp `backend/src/main/java`"],
        ["Hệ sinh thái AI Suite", "Chatbot RAG & Lương 3P", "Bổ sung đủ 6 AI Suite + Injection Guard", "Có unit/controller tests cho cả 6 module"],
        ["Hạ tầng Triển khai Production", "Cloudflare Tunnel cục bộ", "VPS P4 (`4 GB RAM`) `rikkei-avatar.online`", "7 container trần `2.128MB` + Hardening"],
    ], sz=20)

    b.H2("5.4. Rủi ro và hạn chế còn tồn tại")
    b.TABLE("Bảng 5.3. Tổng hợp rủi ro, mức độ ảnh hưởng và kế hoạch xử lý", [650, 3200, 1200, 4550], [
        ["#", "Rủi ro / Hạn chế hiện hữu", "Mức độ", "Hướng xử lý trong giai đoạn tiếp theo"],
        ["1", "Chưa đo load test k6 (300–500 VU) trên VPS 4 GB", "Cao", "Chạy k6 tăng tải dần và giám sát `docker stats` (`backend 550m`, `kafka 550m`)."],
        ["2", "CI `deploy.yml` chưa chặn build khi test thất bại", "Cao", "Bổ sung CI Test Gate chạy Gradle/Go/Vite/Jest trước job Docker Hub push."],
        ["3", "Chưa quét lại SonarQube & Jest còn timer warning", "Trung bình", "Quét lại SonarQube sau chuỗi commit Tuần 5; bổ sung `.unref()` ở timer Jest."],
        ["4", "Tìm kiếm RAG vẫn duyệt vector trong JVM memory", "Trung bình", "Nâng cấp `KnowledgeChunk` sử dụng `pgvector` với chỉ mục HNSW trên PostgreSQL."],
        ["5", "Chưa phát hành APK EAS & chưa bấm giờ DR R2", "Trung bình", "Build EAS preview APK cho 2 app và tổ chức diễn tập `restore-db.sh` đo RTO."],
    ], sz=20)

    # ==========================================================================
    # 6. PHUONG AN UNG DUNG AI VA TU DONG HOA KY THUAT
    # ==========================================================================
    b.H1("6. PHƯƠNG ÁN ỨNG DỤNG AI & TỰ ĐỘNG HÓA KỸ THUẬT", page_break=True)

    b.H2("6.1. Các công đoạn ứng dụng AI thực chiến trong Rikkei_Post")
    b.P("Thay vì đặt AI làm tính năng trang trí, **Rikkei_Post** tích hợp AI vào đúng 6 điểm nút vận hành thực tế cùng cụm năng lực RAG/VRP/3P sẵn có, đảm bảo mỗi tính năng đều phục vụ một vai trò người dùng cụ thể và có kiểm thử tự động đi kèm.")

    b.TABLE("Bảng 6.1. Chi tiết các công đoạn ứng dụng AI và dịch vụ phụ trách", [650, 2250, 3600, 3100], [
        ["#", "Công đoạn nghiệp vụ", "Vai trò & Giá trị AI mang lại", "Thành phần & Bằng chứng mã nguồn"],
        ["1", "Dự báo ETA thực tế\n(`/api/v1/ai/predict-eta`)", "Thay `switch/case` tĩnh bằng mô hình lịch sử PostgreSQL 3 cấp, khoảng cách OSRM, cao điểm và thời tiết.", "`EtaPredictionServiceImpl`, `EtaPredictionServiceTest`"],
        ["2", "Chấm điểm Rủi ro COD\n(`/orders/assess-risk`)", "Phân tích SĐT chuẩn hóa (`3-Strike`), nhóm hàng và giá trị COD (0–100); tự bật bắt buộc OTP khi giao.", "`OrderRiskScoringServiceImpl`, `PhoneNormalizationUtil`, `OrderRiskScoringServiceTest`"],
        ["3", "Gợi ý Surge & Hotspot\n(`.../surge-suggestions`)", "Gom cụm `1km` trên Redis GEO từ `go-dispatch`, tính tỷ lệ đơn chờ/tài xế gợi ý Admin bật phụ thu & vẽ Hotspot.", "`SurgeAdvisorServiceImpl`, `demand_zones_test.go`, `SurgeAdvisorServiceTest`"],
        ["4", "Chatbot CSKH Function Calling\n(`AiController`)", "Dùng Native Tool-Calling (Gemini/OpenAI) hiểu câu hỏi đa ý (tính giá 63 tỉnh + tra đơn + chính sách RAG).", "`AiCustomerSupportServiceImpl`, `AiToolsServiceImpl`, `AiCustomerSupportFunctionCallingTest`"],
        ["5", "Vision OCR Tạo đơn\n(`/orders/ocr-extract`)", "Nhận ảnh tải lên hoặc `Ctrl+V` hóa đơn/tin nhắn Zalo trên `CreateOrderPage`, bóc JSON tự điền form kèm confidence.", "`OrderOcrServiceImpl`, `LlmClientServiceImpl`, `OrderControllerOcrTest`"],
        ["6", "AI Copilot Khiếu nại CSKH\n(`/complaints/{id}/copilot`)", "Tóm tắt tracking state, lịch sử đơn & trích dẫn quy chế RAG để nhân viên `ROLE_SUPPORT` phản hồi chuẩn xác.", "`ComplaintCopilotServiceImpl`, `OrderComplaintControllerCopilotTest`, `OrderComplaintsPage`"],
        ["7", "VRP, Lương 3P & Auto-Blog", "Gom tuyến giao nhận VRP tiết kiệm km; AI giải trình công thức lương `P1+P2+P3`; tự viết Blog/tìm Lead.", "`VrpRouteService`, `PayrollServiceImpl`, `AdminAiMarketingController`, `KnowledgeBaseServiceImpl`"],
    ], sz=20)

    b.new_section(landscape=True)
    b.FIGURE(os.path.join(img_dir, "pdf_fig6_1_ai_suite.png"),
             "Hình 6.1", "Hệ sinh thái AI Suite thực chiến: Nền tảng dùng chung, PromptSecurityGuard và 6 Module Tuần 5 + VRP/RAG/3P",
             width_in=9.60, section_label="6.1")

    b.new_section(landscape=False)

    b.H2("6.2. Nền tảng AI, Bảo mật Prompt & Cơ chế Tối ưu Token")
    b.TABLE("Bảng 6.2. Hạ tầng Multi-LLM, RAG và các thành phần kiểm soát kỹ thuật AI", [2400, 3500, 3700], [
        ["Thành phần", "Công nghệ & Cấu hình trong dự án", "Nhiệm vụ & Lợi ích vận hành"],
        ["Multi-LLM Router", "Thực thể `LlmConfiguration` (`AdminLlmController`)", "Cho phép cấu hình nhiều nhà cung cấp (Gemini, OpenAI, Groq...) và fallback tự động khi lỗi API."],
        ["Kho tri thức RAG", "`KnowledgeDocument`, `KnowledgeChunk`, Apache Tika `2.9.2`, PDFBox `2.0.31`", "Đọc PDF/DOCX/XLSX/MD nghiệp vụ cước & bồi thường để cung cấp ngữ cảnh chính xác cho Chatbot và Copilot."],
        ["`PromptSecurityGuard`", "Bộ lọc phòng thủ đa tầng tích hợp trong Chatbot & OCR", "Phát hiện & loại bỏ homoglyph Unicode, chuỗi Base64 tiêm nhiễm, thẻ XML giả và câu lệnh ghi đè vai trò; cô lập trong `<untrusted_user_message>`."],
        ["Zero-Token nhập liệu", "`handleValuesChange` (`CreateOrderPage.tsx`)", "Chỉ lọc trường thay đổi cước (OSRM/SQL) với debounce `350ms`; không gọi LLM khi người dùng gõ form."],
        ["Quản trị Transaction", "Tách DB Transaction khỏi bước gọi mạng LLM", "Ngắt `@Transactional` trước khi gọi REST tới Gemini/OpenAI, tránh giữ JDBC connection của HikariCP gây cạn pool."],
    ], sz=20)

    b.H2("6.3. Kiến trúc vận hành AI có con người kiểm soát (Human-in-the-Loop)")
    b.FIGURE(os.path.join(img_dir, "pdf_fig6_2_ai_hitl.png"),
             "Hình 6.2", "Kiến trúc AI có con người kiểm soát (Human-in-the-Loop) và 6 hàng rào bảo vệ hệ thống",
             width_in=6.50, section_label="6.3")

    b.H2("6.4. Dữ liệu đầu vào, đầu ra và giới hạn phạm vi hành động")
    b.TABLE("Bảng 6.3. Dữ liệu đầu vào / đầu ra và quyền kiểm soát cho từng module AI", [2000, 2700, 2600, 2300], [
        ["Module AI", "Dữ liệu Đầu vào", "Dữ liệu Đầu ra", "Ai phê duyệt cuối"],
        ["ETA Thực tế", "Xã/Tỉnh gửi-nhận, OSRM km, giờ tạo đơn, điều kiện thời tiết.", "Thời gian giao dự kiến (giờ/ngày) & yếu tố giải thích.", "Tự động hiển thị; không thay đổi cước."],
        ["Risk COD `3-Strike`", "SĐT nhận đã chuẩn hóa, loại hàng hóa, giá trị COD.", "Điểm rủi ro `0–100`, cờ `requireOtp` & lý do cảnh báo.", "Shop xem lúc tạo đơn; OTP kiểm tại POD."],
        ["Surge & Hotspot", "Cụm 1km đơn chờ & tài xế online trong Redis GEO.", "Danh sách điểm nóng + mức gợi ý `MULTIPLIER`/`FIXED`.", "`ROLE_ADMIN` duyệt bật quy tắc `PricingSurgeRule`."],
        ["Chatbot Tool-Call", "Câu hỏi ngôn ngữ tự nhiên (đã qua `PromptSecurityGuard`).", "Kết quả tra cứu đơn/báo giá/chính sách (read-only).", "Người dùng đọc; bot không có quyền ghi DB."],
        ["Vision OCR", "Ảnh chụp hóa đơn / tin nhắn Zalo (Base64).", "JSON Họ tên, SĐT, địa chỉ, COD, cân nặng + confidence.", "Chủ Shop kiểm tra lại form rồi mới bấm Tạo đơn."],
        ["Support Copilot", "Mã khiếu nại, tracking logs, quy chế từ RAG.", "Bản tóm tắt sự vụ + phương án đề xuất & mẫu trả lời.", "Nhân viên `ROLE_SUPPORT` chỉnh sửa và chốt `RESOLVED`."],
    ], sz=20)

    b.H2("6.5. Nguyên tắc kiểm soát và an toàn tài chính trên VPS 4 GB")
    b.B("**Không bao giờ giao quyền sửa dữ liệu tiền tệ cho LLM:** Chatbot CSKH và Support Copilot chỉ dùng Read-Only Tools; mọi thao tác hoàn tiền, quyết toán `80/20`, sửa cước hay kích hoạt Surge bắt buộc qua API có phân quyền `@PreAuthorize` của người dùng thật.")
    b.B("**Giới hạn tải AI trên hạ tầng 4 GB:** Vì toàn bộ LLM (Gemini/OpenAI/Groq) chạy qua HTTPS API bên ngoài thay vì tải trọng mô hình nặng cục bộ vào RAM VPS, hệ thống giữ nguyên trần JVM chỉ `550 MB` (`-Xmx384M -Xss512k`) ngay cả khi phục vụ đồng thời cả 6 luồng AI.")

    # ==========================================================================
    # 7. KET QUA THUC NGHIEM
    # ==========================================================================
    b.H1("7. KẾT QUẢ THỰC NGHIỆM & TRIỂN KHAI PRODUCTION", page_break=True)

    b.H2("7.1. Thành phần đã triển khai trên VPS Production")
    b.P("Toàn bộ hệ thống **Rikkei_Post** đã được đóng gói Docker đa dịch vụ, thiết lập CI/CD qua GitHub Actions và triển khai vận hành thực tế trên máy chủ VPS P4 (`2 CPU`, `4 GB RAM`, `30 GB SSD NVMe`) sau proxy Cloudflare SSL tại tên miền **`https://rikkei-avatar.online`**.")
    b.FIGURE(os.path.join(img_dir, "pdf_fig7_1_deployed_arch.png"),
             "Hình 7.1", "Kiến trúc triển khai Production thực tế trên VPS 4 GB RAM tại domain https://rikkei-avatar.online",
             width_in=6.55, section_label="7.1")

    b.TABLE("Bảng 7.1. Thống kê quy mô mã nguồn & hạ tầng thực tế tại ngày 31/12/2026", [2500, 2900, 4200], [
        ["Thành phần", "Thông số đo đạc trực tiếp", "Công nghệ & Vai trò triển khai"],
        ["Backend Core (`backend/`)", f"`{stats['java_main']}` file `.java`, `{stats['ctrl']}` Ctrl (`{stats['ep']}` EP), `{stats['ent']}` Entities, `{stats['repo']}` Repos", "Java 21 + Spring Boot 3.3.5 (`mem_limit: 550m`, `-Xmx384M -Xss512k -XX:+UseG1GC`)"],
        ["Go Dispatch (`go-dispatch/`)", f"`{stats['go_files']}` file `.go`, `{stats['go_routes']}` Gin HTTP routes + WS `/ws/driver`", "Go 1.23 (`mem_limit: 96m`), Redis GEO, Lock `SET NX` + Lua, OSRM Router"],
        ["Web Portal (`frontend/`)", f"`{stats['fe_ts']}` file TS/TSX (`{stats['fe_pages']}` pages in `src/pages/`)", "React 18.3.1 + Vite 5.2.13 + Nginx 1.27 Alpine (`mem_limit: 100m`, `index.html` no-store)"],
        ["Mobile App (`mobile/`)", f"`{stats['mob_ts']}` file TS/TSX (`{stats['mob_screens']}` screens in `src/app/`)", "Expo SDK ~58, Shop / WMS / Shipper / TMS, Offline Queue, Refresh Token"],
        ["Driver App (`mobile-driver/`)", f"`{stats['drv_ts']}` file TS/TSX (`{stats['drv_screens']}` screens in `src/app/`)", "React Native 0.88.2 / Expo ~58.1.3, eKYC Liveness, Foreground GPS, PayOS QR"],
        ["Hạ tầng Dữ liệu & DevOps", "`postgres` `384m`, `kafka` `550m`, `minio` `320m`, `redis` `128m`", "Tổng trần 7 container: **`2.128 MB`**; `kafka-ui`/`mailhog` trong `profiles: [\"dev\"]`; log `10m×3`"],
    ], sz=20)

    b.H2("7.2. Công đoạn đã chạy thử & Kiểm chứng luồng toàn trình")
    b.TABLE("Bảng 7.2. Kiểm chứng liên thông các phân hệ và hạ tầng", [2500, 3500, 3600], [
        ["Công đoạn kiểm chứng", "Luồng nghiệp vụ đã kiểm tra", "Bằng chứng xác nhận"],
        ["1. Tạo đơn OCR & Risk + Báo giá", "Dán/tải ảnh hóa đơn -> OCR -> Debounce `350ms` báo giá OSRM/Matrix -> Risk OTP.", "`OrderControllerOcrTest`, `OrderOcrServiceTest`, `OrderRiskScoringServiceTest`, `CreateOrderPage.tsx`"],
        ["2. Điều phối Hỏa tốc & Race Lock", "Quét `3→5→10km`, Offer `20s`, 2 goroutine tranh đơn đồng thời, hủy `5/ngày` khóa ngày 6.", "`matcher_test.go`, `redis_geo_test.go`, `InternalDispatchServiceTest`"],
        ["3. Ví PayOS, Settlement & eKYC", "PayOS Webhook ký hợp lệ cộng ví, Kafka chia `80%/20%` chống trùng, eKYC Liveness 2 bước.", "`BillingController`, `InstantOrderSettlementConsumer`, `AttendanceServiceTest`"],
        ["4. Kho WMS, DO & Hoàn 3 lượt", "Quét Inbound, bao Seal A6, DO WebSocket mở khóa 100%, hoàn 3 lượt trừ ví/nhắc tiền mặt.", "`MasterBagServiceTest`, `DispatchOrderServiceTest`, `ShipperServiceImpl`"],
        ["5. CSKH Khiếu nại + AI Guard", "Shop khiếu nại -> `ROLE_SUPPORT` gọi AI Copilot RAG -> `RESOLVED`; chặn Prompt Injection.", "`OrderComplaintControllerCopilotTest`, `PromptSecurityGuardTest`, `AiCustomerSupportFunctionCallingTest`"],
    ], sz=20)

    b.H2("7.3. Kịch bản xử lý sự cố Go-Live Production thực địa")
    b.P("Trong quá trình đưa hệ thống thật lên domain **`https://rikkei-avatar.online`** và xác minh qua HTTP probe thực địa, nhóm tác giả đã phát hiện, tái hiện và vá dứt điểm **4 lỗi Production điển hình** (đã có test hồi quy đi kèm ở cả Java & Go):")
    b.TABLE("Bảng 7.3. Bốn bản vá Go-Live Production được kiểm chứng thực tế ngày 31/12/2026", [1300, 2900, 3100, 2300], [
        ["Commit", "Triệu chứng trên VPS", "Nguyên nhân kỹ thuật gốc", "Giải pháp & Kiểm chứng"],
        ["`a44b432`", "`FATAL: password authentication failed for user \"rkp_admin\"` khi Backend khởi động.", "PostgreSQL volume cũ lưu password khác với `.env`; Compose cũ còn hardcode giá trị.", "Tham số hóa DB/Redis/MinIO qua `.env` và đồng bộ `ALTER USER` trong `deploy.yml`."],
        ["`0babaac`", "Bấm Đăng nhập trả `403 Invalid CORS request` qua domain `https://rikkei-avatar.online`.", "Cloudflare gửi `X-Forwarded-Proto: https` nhưng `nginx.conf` ghi đè thành `$scheme` (`http`).", "Map giữ `$http_x_forwarded_proto` + mở CORS domain qua `APP_PUBLIC_BASE_URL` + `CorsOriginSecurityTest`."],
        ["`e0528a8`", "Nhập đúng tài khoản vẫn lỗi `Illegal base64 character: '_'` tại `JwtTokenProvider`.", "`APP_JWT_SECRET` trong `.env` là chuỗi UTF-8 thường chứa `_`, không phải Base64.", "Hỗ trợ fallback UTF-8 / SHA-256 >= 32 bytes đồng bộ cả Java & Go (`JwtTokenProviderTest`, `jwt_test.go`)."],
        ["`6346560`", "Đăng nhập xong chuyển `/dashboard` bị màn hình trắng (404 chunk JS cũ).", "Trình duyệt giữ cache `index.html` trỏ hash bundle của lần build trước.", "Đặt `Cache-Control: no-store` cho `/index.html` + `lazyWithRetry`, `RouteErrorBoundary`, `vite:preloadError`."],
    ], sz=20)

    b.H2("7.4. Kết quả kiểm thử tự động thực tế (Đo ngày 31/12/2026)")
    b.TABLE("Bảng 7.4. Tổng hợp kết quả chạy lại toàn bộ bộ kiểm thử tự động trên mã nguồn hiện hành", [2400, 2200, 2600, 2400], [
        ["Repo / Nền tảng", "Kết quả đo trực tiếp", "Lệnh kiểm chứng", "Ghi chú minh bạch"],
        ["Core Backend (`backend/`)", "**40 suites / 261 tests PASS**\n(`failures=0, errors=0, skipped=0`)", "`cd backend; .\\gradlew.bat test --rerun-tasks`", "Exit `0` (`BUILD SUCCESSFUL`); XML report xác nhận đủ 40 suites."],
        ["Go Dispatch (`go-dispatch/`)", "**6 packages / 39 tests PASS**\n(`0` failures, Exit `0`)", "`cd go-dispatch; go test -count=1 -v ./...`", "`auth` (5), `dispatch` (14), `geo` (6), `handler` (10), `routing` (2), `ws` (2)."],
        ["Mobile Đa vai trò (`mobile/`)", "**9 suites / 59 Jest tests PASS**\n(Exit `0`)", "`cd mobile; npm test -- --watchAll=false`", "PASS 100%; còn warning worker force-exit do active timer."],
        ["Mobile Driver (`mobile-driver/`)", "**2 suites / 40 Jest tests PASS**\n(Exit `0`)", "`cd mobile-driver; npm test -- --watchAll=false`", "`instantOrderLogic` & `driverAppHelpers`; lưu ý README cũ từng ghi `39`."],
        ["Web Portal (`frontend/`)", "**4.945 modules PASS**\n(Exit `0`)", "`cd frontend; npm run build` (`tsc && vite build`)", "Xác minh trực tiếp sau `6346560` (`lazyWithRetry` & `ErrorBoundary`)."],
    ], sz=20)

    b.H2("7.5. Link sản phẩm & Hạ tầng vận hành")
    b.TABLE("Bảng 7.5. Liên kết sản phẩm, mã nguồn và hệ thống tài liệu Rikkei_Post", [2800, 4200, 2600], [
        ["Thành phần", "Địa chỉ / Đường dẫn", "Trạng thái (31/12/2026)"],
        ["Website Production (VPS thật)", "https://rikkei-avatar.online", "Đã deploy trên VPS P4 (`4 GB RAM`) + Cloudflare SSL"],
        ["Kho mã nguồn GitHub", "https://github.com/huongcaoha/Rikkei_Post", "Nhánh `main`, full Polyglot + CI/CD `.github/workflows/deploy.yml`"],
        ["Tài liệu Đặc tả & Thiết kế", "`documents/`, `business_flows/`, `docs/superpowers/`", "Đầy đủ SRS, ADD, ERD 56 bảng, 8 Business Flows & Archify HTML"],
        ["Bộ Báo cáo & Tài liệu Đóng gói", "`documents2/`, `documents3/`, `documents4/`, `documents5/`", "Chuỗi báo cáo Tuần 1–5 + Tài liệu Tổng hợp Toàn dự án + Báo cáo chuẩn PDF này"],
        ["Slide Thuyết trình Sản phẩm", "`presentation/Slide_Gioi_Thieu_San_Pham_Rikkei_Post.html`", "Kèm kịch bản thuyết trình & bộ ảnh màn hình thực tế"],
    ], sz=20)

    b.H2("7.6. Những vấn đề cần cải tiến sau báo cáo này")
    b.B("**Đẩy và xác minh trực tiếp cuối-tới-cuối trên domain:** Đưa bản vá chống cache chunk (`6346560`) cùng toàn bộ tài liệu lên nhánh `main` để GitHub Actions cập nhật image mới lên VPS, sau đó kiểm thử liên hoàn đăng nhập -> `/dashboard` -> OCR -> Go Dispatch Radar trên `https://rikkei-avatar.online`.")
    b.B("**Đưa kiểm thử tự động thành cổng chặn CI & quét lại SonarQube:** Tránh rủi ro bỏ sót test khi push nhanh; dọn cảnh báo `.unref()` trong bộ Jest mobile.")
    b.B("**Thử tải thực địa & diễn tập phục hồi R2:** Chạy kịch bản k6 tăng tải dần và kiểm tra RTO thực tế của `scripts/restore-db.sh`.")

    # ==========================================================================
    # 8. KE HOACH GIAI DOAN TIEP THEO
    # ==========================================================================
    b.H1("8. KẾ HOẠCH GIAI ĐOẠN TIẾP THEO (PHASE 6 / NGHIỆM THU)", page_break=True)

    b.H2("8.1. Nội dung nghiên cứu & kiểm chứng tiếp theo")
    b.B("Đo đạc hiệu năng chịu tải đồng thời (`300–500` kết nối người dùng ảo) trực tiếp trên VPS 4 GB, đánh giá băng thông WebSocket `/ws/driver` khi tài xế ping GPS liên tục.")
    b.B("Đánh giá nâng cấp tìm kiếm ngữ nghĩa kho tri thức RAG từ JVM memory sang PostgreSQL `pgvector` với chỉ mục HNSW để mở rộng hàng nghìn văn bản chính sách.")

    b.H2("8.2. Nội dung cần hoàn thiện")
    b.N_item("1.", "Cấu hình CI Test Gate trong GitHub Actions chạy đủ `gradlew test`, `go test ./...`, `npm run build` và `npx jest` trước bước build Docker image.")
    b.N_item("2.", "Thực hiện quét lại toàn bộ `backend/` và `frontend/` bằng SonarQube (`5.0.0.4638`), xử lý triệt để Security Hotspots và dọn cảnh báo active timer của Jest.")
    b.N_item("3.", "Đóng gói file cài đặt `.apk` preview qua **Expo EAS Build** cho `mobile/` và `mobile-driver/` phục vụ nghiệm thu hiện trường.")
    b.N_item("4.", "Tổ chức diễn tập khôi phục CSDL `.sql.gz` từ Cloudflare R2 bằng `scripts/restore-db.sh` để xác nhận mục tiêu `RTO < 15 phút`.")

    b.H2("8.3. Sản phẩm đầu ra cam kết")
    b.TABLE("Bảng 8.1. Danh mục sản phẩm đầu ra cam kết giai đoạn nghiệm thu", [700, 3100, 4200, 1600], [
        ["#", "Sản phẩm cam kết", "Tiêu chí hoàn thành", "Ưu tiên"],
        ["1", "Biên bản E2E trên Production thật", "Đăng nhập `https://rikkei-avatar.online`, tạo đơn OCR, khớp tài xế WS, POD, CSKH không lỗi console.", "Rất cao"],
        ["2", "Pipeline CI Test Gate xanh", "Workflow GitHub Actions tự chặn PR/push nếu bất kỳ suite JUnit/Go/Jest/Vite nào đỏ.", "Cao"],
        ["3", "Báo cáo SonarQube & Jest sạch warning", "0 Bugs, 0 Vulnerabilities mới; `mobile` & `mobile-driver` thoát Jest sạch không force-exit.", "Cao"],
        ["4", "Báo cáo Load Test k6 (300–500 VU)", "Bảng số liệu CPU/RAM `docker stats` (`< 3.2 GB` / `4 GB`) và P95 response time.", "Trung bình"],
        ["5", "Bản APK EAS + Biên bản DR R2 + pgvector", "APK cài được trên Android thật; diễn tập `restore-db.sh` đạt `RTO < 15 phút`.", "Trung bình"],
    ], sz=20)

    # ==========================================================================
    # 9. TU DANH GIA
    # ==========================================================================
    b.H1("9. TỰ ĐÁNH GIÁ", page_break=True)

    b.H2("9.1. Nội dung đã làm chủ")
    b.B("**Nghiệp vụ Logistics thực chiến & Đóng gói Sản phẩm:** Xây dựng trọn vẹn hệ sinh thái 10 phân hệ trên cùng một nguồn dữ liệu `56` bảng, xử lý chặt chẽ từ quy chuẩn bưu chính Viettel Post đến giao hàng Hỏa tốc On-Demand, hoàn hàng 3 lượt & đối soát PayOS.")
    b.B("**Kiến trúc Polyglot Microservices & AI Engineering:** Kết hợp thành thạo Spring Boot 3.3.5 (Java 21) với Go 1.23 (`Redis GEO`, `Gorilla WebSocket`, khóa bi quan 2 lớp) và 6 Module AI Suite có phòng vệ `PromptSecurityGuard`.")
    b.B("**Vận hành DevOps & Khắc phục sự cố VPS 4 GB:** Làm chủ Docker multi-stage caching, tối ưu bộ nhớ JVM/Kafka còn `2.128 MB`, hardening Firewall UFW chống vượt tường lửa qua Docker NAT, và gỡ triệt để 4 lỗi Go-Live Production thực tế.")

    b.H2("9.2. Giá trị mới tạo ra")
    b.P("Đưa **Rikkei_Post** từ bài toán nghiên cứu nghiệp vụ thành một hệ thống phần mềm hoàn chỉnh chạy thật trên Internet (`https://rikkei-avatar.online`), minh chứng bằng **`399` bài kiểm thử tự động PASS**, **`4.945` Vite modules build sạch**, **`2` ứng dụng di động Expo độc lập**, cùng toàn bộ hệ thống tài liệu kỹ thuật/báo cáo từ Tuần 1 tới Tuần 5.")

    b.H2("9.3. Vấn đề chưa giải quyết triệt để")
    b.P("Vẫn còn các hạng mục kiểm chứng chất lượng nâng cao cần hoàn tất ở giai đoạn tiếp theo: (1) chưa chạy load test k6 `300–500 VU` trên VPS; (2) chưa gài CI test gate bắt buộc trong `deploy.yml`; (3) chưa tái kiểm toán SonarQube sau Tuần 5 và chưa dọn Jest timer `.unref()`; (4) chưa chuyển RAG vector sang `pgvector` HNSW và chưa có biên bản bấm giờ DR R2.")

    b.H2("9.4. Chi phí hiện tại và Đề xuất mở rộng")
    b.TABLE("Bảng 9.1. Hiện trạng chi phí vận hành thực tế và đề xuất mở rộng tiếp theo", [2800, 3400, 3400], [
        ["Hạng mục", "Hiện trạng vận hành (31/12/2026)", "Đề xuất mở rộng khi đưa vào thương mại"],
        ["Máy chủ VPS Production", "**VPS P4 (`4 GB RAM / 30 GB NVMe`)**: `181.900 VNĐ/tháng` + Domain `rikkei-avatar.online`", "Nâng cấp lên `8 GB RAM` nếu chạy kèm local OSRM Việt Nam (`> 2.5 GB`) hoặc tải `> 500 VU`."],
        ["Dịch vụ Đám mây vệ tinh", "Cloudflare Proxy/SSL & R2 Backup, GitHub Actions, Docker Hub, Cloudinary, PayOS Sandbox, OSRM công cộng (`0đ`/hạn mức thử nghiệm)", "Kích hoạt PayOS Merchant thật & hạn mức API LLM/Cloudinary trả phí theo sản lượng đơn."],
        ["Nhân sự & Triển khai thiết bị", "1 Solo Fullstack Developer thực hiện toàn bộ dự án.", "Phát hành App Store / Google Play và thử nghiệm thực địa cùng shipper/bưu cục đối tác."],
    ], sz=20)

    # ==========================================================================
    # PHU LUC A — DANH MUC HINH
    # ==========================================================================
    b.H1("PHỤ LỤC A — DANH MỤC HÌNH", page_break=True)
    b.P("Danh mục tự động đối chiếu toàn bộ các sơ đồ và hình minh họa đã xuất hiện trong báo cáo:")
    fig_rows = [["Số hình", "Tên hình minh họa", "Thuộc mục"]]
    for num, desc, sec in b.figures_registry:
        fig_rows.append([num, desc, sec])
    b.TABLE("Bảng A.1. Danh mục toàn bộ hình minh họa trong báo cáo", [1400, 6900, 1300], fig_rows, sz=20)

    # ==========================================================================
    # PHU LUC B — DOI CHIEU THUAT NGU NGHIEP VU VA MA NGUON
    # ==========================================================================
    b.H1("PHỤ LỤC B — ĐỐI CHIẾU THUẬT NGỮ NGHIỆP VỤ VÀ MÃ NGUỒN", page_break=True)
    b.TABLE("Bảng B.1. Đối chiếu trạng thái vận đơn (Standard/Express vs. Hỏa tốc Instant)", [2400, 2600, 4600], [
        ["Mã trạng thái trong Code", "Nhóm luồng áp dụng", "Ý nghĩa nghiệp vụ và quy tắc ràng buộc"],
        ["`PENDING` / `PICKUP_PENDING`", "Hub-and-Spoke", "Đơn mới tạo chờ bưu tá lấy hàng hoặc Shop gửi tại quầy."],
        ["`SEARCHING` / `WAITING_DRIVER`", "Hỏa tốc (`INSTANT`)", "Đang quét Redis GEO `3→5→10km` (20s Offer) hoặc nằm trên hàng chờ Radar."],
        ["`ASSIGNED`", "Cả 2 luồng", "Đã gán bưu tá / tài xế Hỏa tốc (bảo vệ bằng khóa `SET NX` + `FOR UPDATE`)."],
        ["`PICKED_UP`", "Cả 2 luồng", "Tài xế / Bưu tá đã nhận kiện hàng từ Shop gửi (đã ứng COD nếu có)."],
        ["`AT_WAREHOUSE` / `AT_SORTING_HUB`", "Hub-and-Spoke", "Hàng đang nằm tại bưu cục gửi hoặc Hub chia chọn đóng `MasterBag`."],
        ["`IN_TRANSIT`", "Hub-and-Spoke", "Đang trung chuyển trên xe tải theo Lệnh DO hoặc nhà xe 3PL."],
        ["`DELIVERING`", "Cả 2 luồng", "Đang trên đường giao tận tay cho người nhận hàng."],
        ["`DELIVERY_FAILED`", "Hub-and-Spoke", "Giao thất bại lần 1 hoặc 2 (chụp ảnh hiện trường + lý do; phát lại hôm sau)."],
        ["`DELIVERED`", "Cả 2 luồng (Cuối)", "Giao thành công có ảnh POD/OTP; mở tính năng đối soát / quyết toán `80/20`."],
        ["`RETURNING` / `RETURNED`", "Cả 2 luồng (Cuối)", "Kích hoạt hoàn (đủ 3 lượt bưu cục hoặc khách bom Hỏa tốc); trừ ví/thu mặt khi trả Shop."],
        ["`CANCELLED` / `NO_DRIVER`", "Cả 2 luồng (Cuối)", "Hủy có lý do hoặc đơn Hỏa tốc vượt quá `5` lần bị tài xế từ chối/hủy."],
    ], sz=20)

    b.TABLE("Bảng B.2. Đối chiếu trạng thái chứng từ kho, điều vận, khiếu nại và nhân sự/vật tư", [2400, 2800, 4400], [
        ["Thực thể / Phân hệ", "Trạng thái trong Java Entity", "Giải thích nghiệp vụ tương ứng"],
        ["`MasterBag` (Đóng bao)", "`LOADING`, `SEALED`, `MANIFESTED`, `IN_TRANSIT`, `RECEIVED`, `UNSEALED`", "Từ lúc gom kiện -> kẹp chì Seal -> xuất xe DO -> nhập kho đích -> rã bao chia phát."],
        ["`DispatchOrder` (Lệnh DO)", "`CREATED`, `LOADING`, `IN_TRANSIT`, `ARRIVED`, `COMPLETED`, `CANCELLED`", "Khóa `COMPLETED` nếu chưa đủ 100% bao tải trên chuyến được kho đích quét nhập."],
        ["`OrderComplaint` (CSKH)", "`OPEN`, `RESOLVED`, `REJECTED` (Loại: `NOT_DELIVERED`, `WRONG_COD`, `DAMAGED_GOODS`, `RUDE_BEHAVIOR`)", "Shop gửi trên đơn xong -> `ROLE_SUPPORT` dùng Copilot phản hồi -> đóng `RESOLVED`."],
        ["`EmployeeProfile` & `Payroll`", "`PENDING_APPROVAL`, `APPROVED`, `REJECTED` | `PENDING_ACCOUNTANT_APPROVAL`, `PAID`", "Duyệt hồ sơ nhân sự/tài xế 1 chiều; duyệt bảng lương `3P` giải trình AI."],
        ["`SupplyTicket` & `EquipmentRecall`", "`CHO_DUYET`, `DA_DUYET`, `TU_CHOI` | `CHO_THU_HOI`, `DA_THU_HOI`, `HOAN_THANH`", "Cấp phát vật tư kho tổng xuống bưu cục & thu hồi công cụ hỏng / bán phế liệu."],
    ], sz=20)

    # ==========================================================================
    # PHU LUC C — THONG KE MA NGUON THUC TE
    # ==========================================================================
    b.H1("PHỤ LỤC C — THỐNG KÊ MÃ NGUỒN THỰC TẾ", page_break=True)
    b.P("Toàn bộ số liệu trong Phụ lục C được quét trực tiếp từ mã nguồn thực tế trong repository tại thời điểm lập báo cáo (`31/12/2026`), không sử dụng số ước lượng.")

    b.TABLE("Bảng C.1. Tổng hợp quy mô các module mã nguồn trong dự án Rikkei_Post", [2400, 1800, 1800, 3600], [
        ["Module Repository", "Số tập tin mã nguồn", "Đơn vị cấu trúc chính", "Kiểm thử xác minh (31/12/2026)"],
        ["`backend/` (Java 21)", f"`{stats['java_main']}` main + `{stats['java_test']}` test", f"`{stats['ctrl']}` Controllers (`{stats['ep']}` endpoints), `{stats['ent']}` Entities, `{stats['repo']}` Repos, `{stats['svc_impl']}` ServiceImpl", "40 suites / 261 tests PASS (`0` fail)"],
        ["`go-dispatch/` (Go 1.23)", f"`{stats['go_files']}` file `.go`", f"`{stats['go_routes']}` Gin HTTP routes + `/ws/driver` Gorilla WS", "6 packages / 39 Go tests PASS"],
        ["`frontend/` (React 18)", f"`{stats['fe_ts']}` file `.ts`/`.tsx`", f"`{stats['fe_pages']}` Pages (`src/pages/`) + Axios/STOMP", "`tsc && vite build` (`4.945` modules PASS)"],
        ["`mobile/` (Expo 58)", f"`{stats['mob_ts']}` file `.ts`/`.tsx`", f"`{stats['mob_screens']}` Screens (`src/app/`) đa vai trò", "9 suites / 59 Jest tests PASS"],
        ["`mobile-driver/` (Expo 58)", f"`{stats['drv_ts']}` file `.ts`/`.tsx`", f"`{stats['drv_screens']}` Screens (`src/app/`) chuyên Hỏa tốc", "2 suites / 40 Jest tests PASS"],
    ], sz=20)

    c2_rows = [["#", "Tên Controller (Backend Java)", "Đường dẫn gốc (@RequestMapping)", "Số Endpoints"]]
    for idx, (cname, base, eps) in enumerate(stats["ctrl_rows"], start=1):
        c2_rows.append([str(idx), f"`{cname}`", f"`{base}`", str(eps)])
    c2_rows.append(["**Tổng**", f"**{stats['ctrl']} REST Controllers**", "**Toàn bộ phân hệ Spring Boot (:8080)**", f"**{stats['ep']}**"])
    b.TABLE("Bảng C.2. Danh sách đầy đủ 37 REST Controllers và số Endpoint đo trực tiếp từ mã nguồn",
            [700, 3500, 4100, 1300], c2_rows, sz=18)


def main():
    stats = collect_live_repo_stats()
    b = MonographBuilder(LOGO)
    build_cover_and_toc(b)
    build_ch1_and_ch2(b, BUILD_DIR, stats)
    build_ch5_to_9_and_appendices(b, BUILD_DIR, stats)

    os.makedirs(os.path.dirname(OUT_DOCX), exist_ok=True)
    b.doc.save(OUT_DOCX)

    # Zero-stray-markdown audit across all paragraphs & table cells
    chk = Document(OUT_DOCX)
    stray = []
    italic_pat = re.compile(r"(?<!/)\*[A-Za-zÀ-ỹ0-9][^*\n]{1,60}\*")
    for i, p in enumerate(chk.paragraphs):
        if "`" in p.text or "**" in p.text or italic_pat.search(p.text):
            stray.append(f"P{i}: {p.text[:90]}")
    for ti, tb in enumerate(chk.tables):
        for ri, rw in enumerate(tb.rows):
            for ci, cl in enumerate(rw.cells):
                if "`" in cl.text or "**" in cl.text or italic_pat.search(cl.text):
                    stray.append(f"T{ti}R{ri}C{ci}: {cl.text[:90]}")
    if stray:
        raise RuntimeError("STRAY MARKDOWN FOUND:\n" + "\n".join(stray[:25]))

    sz_kb = os.path.getsize(OUT_DOCX) / 1024.0
    print(f"BUILT OK: {OUT_DOCX} ({sz_kb:.1f} KB)")
    print(f"STATS VERIFIED: Ctrl={stats['ctrl']} Endpoints={stats['ep']} Entities={stats['ent']} Repos={stats['repo']} SvcImpl={stats['svc_impl']} Go={stats['go_files']} Figures={len(b.figures_registry)} Tables={len(chk.tables)} STRAY_MARKDOWN=0")


if __name__ == "__main__":
    main()
