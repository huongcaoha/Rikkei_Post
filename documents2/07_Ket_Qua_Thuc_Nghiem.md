# 07. KẾT QUẢ THỰC NGHIỆM
**Báo cáo triển khai thực tế, kịch bản kiểm thử và minh chứng vận hành đến ngày 02/12/2026**

---

## 1. Thành phần đã triển khai

Hệ thống **Rikkei_Post** đã được lập trình và đóng gói hoàn chỉnh với quy mô đo đạc trực tiếp từ mã nguồn hiện hành:
- **Backend (`Java 21` + `Spring Boot 3.3.5`):**
  - **49 JPA Entities** (`vn/rikkei/post/entity`): Phủ toàn bộ OMS, WMS, TMS, Shipper, Ví Shop/Nhân viên, Lương 3P, RAG, AI Marketing, CKEditor Post và Lịch sử Backup.
  - **31 REST Controllers** (`vn/rikkei/post/controller`): Cung cấp hệ thống API xác thực JWT Stateless (`jjwt 0.12.5`), đồng bộ WebSocket STOMP (`/ws-logistics`), PayOS VietQR (`vn.payos:payos-java:2.0.1`), Cloudinary (`1.38.0`), Apache Tika (`2.9.2`) + PDFBox (`2.0.31`) và `CloudflareR2Service` (AWS SigV4).
- **Frontend (`React 18.3.1` + `TypeScript 5.4.5` + `Vite 5.2.13` + `Ant Design 5.18.0`):**
  - **38 trang giao diện (`.tsx`)** hỗ trợ code splitting `React.lazy`, bản đồ `Leaflet 1.9.4`, quét mã `html5-qrcode`, sinh mã vạch `JsBarcode` + `qrcode.react`, trình soạn thảo **CKEditor 5 UMD** và quản trị Backup/R2, Kho tri thức RAG, AI Marketing.
- **Hạ tầng Container (`docker-compose.yml`):** PostgreSQL 15 Alpine (port `5433:5432`), Redis 7 Alpine (`6379`), Apache Kafka 3.8.0 KRaft (`9092`) + Kafka UI (`8089`), MinIO (`9000/9001`), MailHog (`1025/8025`), Backend & Nginx Reverse Proxy.

## 2. Công đoạn đã chạy thử

Các công đoạn nghiệp vụ và kỹ thuật sau đã được chạy thử nghiệm trực tiếp trên môi trường local (`:8080`/`:3000`) và kiểm tra đường dẫn triển khai thực tế (`https://huongcaoha.site`):
1. **Chấm công & Tính lương 3P + Chi trả ví tự động:** Chỉnh sửa ngày công thực tế tự động cập nhật tổng giờ làm & các khoản `P1/P2/P3`; Kế toán duyệt bảng lương tạo phiếu chi `PC-SALARY-...` (`INTERNAL_WALLET`) trừ quỹ công ty và cộng thẳng vào ví nhân viên.
2. **Quản lý Bài viết CKEditor 5 + Cloudinary:** Bắt buộc tải ảnh từ máy xem trước (không cho nhập URL thủ công), chỉ upload Cloudinary khi bấm tạo bài, hỗ trợ sửa/xóa bài trực tiếp ở cột `Thao tác` và lọc theo khoảng thời gian tạo bài.
3. **Kho tri thức RAG đa định dạng (PDF/DOCX/XLSX/MD):** Nâng cấp đồng bộ `pdfbox:2.0.31` với `tika-parsers-standard-package:2.9.2`, khắc phục hoàn toàn lỗi `NoSuchMethodError` khi upload tệp `.pdf` và lập chỉ mục chunk vào PostgreSQL.
4. **AI Quét Lead Nguồn Facebook thực tế trong ngày (Zero Simulation):** Gỡ bỏ toàn bộ nút/dữ liệu mô phỏng; chỉ lọc bài đăng nguồn Facebook trong ngày qua `Serper` + `Gemini Grounding` + `Google News RSS` (`site:facebook.com ... when:1d`).
5. **Sao lưu CSDL PostgreSQL & Đồng bộ Cloudflare R2:** Kích hoạt sao lưu trực tiếp trên menu Admin `Sao lưu CSDL (Cloudflare R2)` (`/admin/backups`), tạo file `.sql.gz`, kiểm tra kết nối S3 bucket `rikkei-post` và tải về xác thực định dạng gzip.

## 3. Kịch bản kiểm thử

| Loại kiểm thử | Phạm vi & Kịch bản thực hiện | Công cụ / Lệnh kiểm chứng |
| :--- | :--- | :--- |
| **Backend Unit & Integration Tests (13 Suites / 46 Test Cases)** | Kiểm chứng `AttendanceServiceTest` (3), `AuthAndCleanupServiceTest` (2), `CloudinaryAndLlmServiceTest` (4), `DispatchServiceTest` (5), `KnowledgeBasePdfUploadTest` (2), `MasterBagServiceTest` (4), `PayrollRealCalculationAndAdjustmentTest` (5), `PostServiceManagementTest` (6), `PricingServiceTest` (4), `ShipperServiceTest` (1), `SocialDiscoveryAndR2BackupTest` (3), `SupplyRecallIntegrityTest` (5), `SupplyTicketDateFilterTest` (2). | `cd backend; .\gradlew test --no-daemon --console=plain` |
| **Frontend TypeScript & Production Build** | Kiểm tra type-check `tsc` toàn bộ 38 trang/component và đóng gói Vite `dist/` (tách chunk CKEditor UMD, Ant Design, Leaflet). | `cd frontend; npm run build` |
| **E2E Browser Automation (Playwright)** | Đăng nhập Admin, kiểm tra `/admin/ai-marketing` không còn nút `Mô Phỏng Thảo Luận Mới`, bấm `Quét Bài Đăng Thực Tế Hôm Nay`, kiểm tra `platform === 'FACEBOOK'`; kiểm tra `/admin/backups` kết nối R2, bấm `Sao Lưu CSDL & Đẩy Lên R2 Ngay` và tải file `.sql.gz`. | Kịch bản Playwright `verify_ai_and_r2.py` trên `:3000`/`:8080` + kiểm tra `https://huongcaoha.site/admin/ai-marketing` |

## 4. Kết quả thực tế

Toàn bộ kết quả dưới đây được ghi nhận **trực tiếp từ đầu ra lệnh kiểm chứng thực thi ngày `02/12/2026`**:
1. **Kiểm thử Backend (`.\gradlew test --no-daemon --console=plain`):**
   - Trạng thái: **`BUILD SUCCESSFUL`** (exit code `0`).
   - Tổng hợp từ báo cáo XML `build/test-results/test/TEST-*.xml`: **`13` test suites, `46` test cases đạt `100%` (`failures=0`, `errors=0`, `skipped=0`)**.
2. **Đóng gói Frontend (`npm run build`):**
   - Trạng thái: **`✓ built in 2m 54s`** (exit code `0`, `✓ 4940 modules transformed`, `0` lỗi TypeScript).
3. **Kiểm thử E2E AI Marketing (lọc nguồn Facebook) & Backup Cloudflare R2:**
   - Trên `/admin/ai-marketing`: Nút mô phỏng trả về `False` (đã loại bỏ hoàn toàn); API `POST /api/v1/admin/ai-marketing/social-leads/scan` trả về HTTP **`200`**; truy vấn `GET /api/v1/admin/ai-marketing/social-leads` sau khi dọn DB ghi nhận **`12` bản ghi, toàn bộ có `platform: 'FACEBOOK'` và `status: 'AI_DRAFTED'`** (`{'FACEBOOK': 12}`); kiểm tra trực tiếp `https://huongcaoha.site/admin/ai-marketing` trả về HTTP **`200`** với nhãn `Chỉ lọc bài nguồn Facebook trong ngày`, **`0` page errors / console errors**.
   - Trên `/admin/backups`: Trạng thái hiển thị **`Đã kết nối S3`** tới bucket **`rikkei-post`**; API `POST /api/v1/admin/backup/trigger` trả về HTTP **`200`**; bucket R2 ghi nhận **`4` object**, tệp mới nhất `rkp_logistics_backup_20261202_114342.sql.gz` dung lượng **`1.02 MB`** (`1,066,634` bytes); API tải xuống `/api/v1/admin/backup/r2/download` trả về HTTP **`200`** với header gzip hợp lệ **`1f8b`**.

## 5. Link sản phẩm

| Thành phần | Đường dẫn truy cập / Lưu trữ | Trạng thái ghi nhận |
| :--- | :--- | :--- |
| **Hệ thống Web Production** | `https://huongcaoha.site` (Quản trị AI Marketing: `https://huongcaoha.site/admin/ai-marketing`) | Đã kiểm chứng HTTP `200`, `0` lỗi console JS. |
| **Môi trường phát triển Local** | Frontend `http://localhost:3000` — Backend API `http://localhost:8080` | Đã chạy thử nghiệm E2E toàn trình thành công. |
| **Kho mã nguồn & Tài liệu gốc** | [documents/README.md](file:///d:/My_Project/Logistics_research_project/documents/README.md), [business_flows/README.md](file:///d:/My_Project/Logistics_research_project/business_flows/README.md) | Sẵn sàng trên workspace `d:\My_Project\Logistics_research_project`. |
| **Kịch bản hạ tầng Container** | [docker-compose.yml](file:///d:/My_Project/Logistics_research_project/docker-compose.yml) | Khởi chạy PostgreSQL, Redis, Kafka, MinIO, MailHog. |

## 6. Những vấn đề cần cải tiến

1. **Bộ lọc ngữ nghĩa bài đăng Facebook (`isRelevantDeliveryPost`):** Qua kết quả quét thực tế `12` bài Facebook từ Google News RSS, bên cạnh các bài liên quan vận chuyển vẫn xuất hiện bài rao bán hàng có chữ *"Ship hàng online toàn quốc"*, tin cảnh báo giả mạo shipper hoặc lịch trực cấp cứu có từ *"vận chuyển"*. Cần bổ sung tầng phân loại ý định bằng LLM/Keyword âm tính để loại nhiễu và chỉ giữ bài của **người đang tìm bên giao hàng uy tín**.
2. **Nâng cấp PgVector native thay cho Cosine Similarity trong JVM RAM:** Cần cài extension `pgvector` trên PostgreSQL Production và chuyển cột vector từ JSON text sang kiểu `vector(N)` kèm HNSW index để bảo đảm tốc độ truy vấn khi kho tài liệu mở rộng.
3. **Chưa chạy Load Test quy mô lớn (500 VU) & Giám sát tập trung:** Chưa thực hiện bài kiểm thử tải nặng trên server thật để đo P95 latency khi đồng thời có nhiều bưu tá đẩy ảnh POD và xe tải cập nhật WebSocket.
