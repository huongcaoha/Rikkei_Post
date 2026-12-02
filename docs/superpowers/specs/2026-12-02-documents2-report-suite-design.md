# Design Spec: Rikkei_Post 9-Part Research & Implementation Report Suite (`documents2/`)

**Date:** 2026-12-02  
**Author:** Nguyễn Công Hưởng (Solo Fullstack Lead, Microservices & AI Architect)  
**Target Directory:** `d:\My_Project\Logistics_research_project\documents2\`  
**Reference Materials:** `documents/`, `business_flows/`, `backend/`, `frontend/`, `docker-compose.yml`

---

## 1. Intent & Why

Establish a clean, standardized 9-document R&D report suite inside `documents2/` summarizing the research, As-Is analysis, To-Be redesign, competitive advantage analysis, AI agent architecture, empirical results, next-week roadmap, and self-assessment for the **Rikkei_Post** Smart Logistics & Express Delivery Platform. While `documents/` holds legacy sprint specifications and raw Week 1 Viettel Post Word monographs (dated 27/11/2026), the system has substantially expanded through 02/12/2026 (49 JPA entities, 31 REST controllers, 38 frontend pages, Payroll 3P auto-disbursement to employee wallet, CKEditor 5 + Cloudinary blog management, Apache Tika 2.9.2 / PDFBox 2.0.31 RAG Knowledge Base, Facebook-only real-time AI lead discovery, and Cloudflare R2 S3-compatible backup/restore deployed at `https://huongcaoha.site`).

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- Produce **exactly 9 cohesive documents** numbered `01_` through `09_` inside `documents2/`, mapping 1:1 to all 9 required sections and every nested subsection requested by the user.
- Provide **paired Markdown (`.md`) + Word (`.docx`)** files (`01_...md` / `01_...docx` through `09_...md` / `09_...docx`) so every report is version-controllable in Git with native Mermaid diagrams AND immediately presentable/printable in Microsoft Word.
- Ground every claim, software version, entity count, endpoint, workflow, AI mechanism, and test metric strictly in verified project artifacts and observed codebase behavior.

### Non-Goals
- Do not alter backend Java, frontend TypeScript, or database schema code.
- Do not modify or delete existing files in `documents/` or `business_flows/`.
- Do not clutter `documents2/` with auxiliary build scripts or stray scratch artifacts (keep helper generation script in `scripts/generate_documents2_docx.py`).

### Anti-Goals
- Repeating stale numbers from earlier drafts without verification (e.g., citing `38 Entities` when `backend/src/main/java/vn/rikkei/post/entity/` contains `49`, or citing `Spring Boot 4.1.x` when `backend/build.gradle` uses `org.springframework.boot:3.3.5`).
- Fabricating production revenue/latency/user metrics that were not measured, or masking unimplemented/pending items (e.g., native PgVector extension vs. JSON float-array cosine similarity, auto-posting comments to Facebook vs. human-in-the-loop drafting).
- Leaving empty `TBD` placeholders or broken Mermaid/DOCX layouts.

---

## 3. Approaches Considered

| Approach | Description | Trade-offs | Decision |
| :--- | :--- | :--- | :--- |
| **1. Markdown Only (9 `.md`)** | Write 9 Markdown documents with embedded Mermaid diagrams. | Easy Git diffing and rich Mermaid rendering in IDEs/GitHub, but requires manual export before submitting Word reports to stakeholders. | Rejected |
| **2. Word Only (9 `.docx`)** | Write Python generator scripts producing 9 `.docx` files directly. | Printable Word output matching `documents/*.docx`, but binary files cannot be cleanly diffed, reviewed, or rendered in IDE preview. | Rejected |
| **3. Paired `.md` + Deterministic `.docx` Suite (Chosen)** | Author 9 canonical `.md` reports (including Mermaid diagrams) in `documents2/`, render Mermaid diagrams to crisp PNGs via Playwright Chromium + Mermaid.js, and compile all 9 `.md` files into styled `.docx` files via `scripts/generate_documents2_docx.py` (`python-docx`). | Generates 18 files (`9 .md` + `9 .docx`) for the 9 topics and adds a small Python build step, but guarantees single-source consistency, visual diagrams in both formats, and zero manual reformatting. | **Selected** |

---

## 4. Architecture & Deliverable Structure

### 4.1 Exact File Mapping (`documents2/`)

| Doc # | Base Filename | Required Section & Subsections Covered |
| :---: | :--- | :--- |
| **01** | `01_Thong_Tin_Nghien_Cuu.{md,docx}` | **Thông tin nghiên cứu**: Họ tên (**Nguyễn Công Hưởng**), Nghiệp vụ/lĩnh vực nghiên cứu (Logistics chuyển phát nhanh Hub-and-Spoke, WMS/TMS/Last-Mile/COD/3P & AI Logistics), Tuần báo cáo (Tổng kết mở rộng Tuần 1–2 / Kỳ báo cáo 25/11–02/12/2026), Giai đoạn nghiên cứu (Nghiên cứu chuyên sâu, Thực nghiệm & Chuẩn hóa AI/Production). |
| **02** | `02_Nghien_Cuu_Chuyen_Sau_Nghiep_Vu.{md,docx}` | **Nghiên cứu chuyên sâu nghiệp vụ**: Nội dung nghiệp vụ đã nghiên cứu (6 trụ cột + mở rộng RAG/AI/Backup); Quy tắc, đối tượng, dữ liệu và các tình huống nghiệp vụ (49 JPA Entities, định giá volumetric `(D×R×C)/6000`, Routing Code 3 cấp, Master Bag Seal, 3-attempt fail -> RETURNING & trừ ví/thu tiền mặt, Lương 3P tự động + ví nhân viên); Kiến thức chuyên môn đã làm chủ; Nguồn tài liệu và minh chứng (`documents/`, QCVN 1:2015/BTTTT, Vpostcode, Thông tư 22/2017/TT-BTTTT, Viettel Post & VLA, codebase links). |
| **03** | `03_Phan_Tich_Quy_Trinh_Hien_Tai.{md,docx}` | **Phân tích quy trình hiện tại**: Mô tả quy trình vận hành thủ công/truyền thống tại các đơn vị chuyển phát vừa và nhỏ (tạo đơn rời rạc, đối soát COD Excel cuối tuần, phân tuyến bưu tá bằng kinh nghiệm, chấm công giấy & tính lương 3P thủ công, CSKH & tìm khách hàng thủ công, backup cục bộ); Sơ đồ quy trình (Mermaid flowchart As-Is); Những bất cập, hạn chế cụ thể ở từng khâu. |
| **04** | `04_De_Xuat_Quy_Trinh_Moi.{md,docx}` | **Đề xuất quy trình mới**: Mục tiêu cải tiến định lượng và định tính; Mô tả quy trình đề xuất **Rikkei_Post End-to-End** (First-Mile OMS/Excel/E-commerce -> WMS Master Bag + Seal + Tem A6 -> TMS Dispatch Order WebSocket -> Last-Mile VRP + POD GPS + OTP + PayOS VietQR -> Chuyển hoàn 3 lần tự động -> Kế toán Real DB + Lương 3P tự động chi ví -> RAG/AI Marketing/Backup R2); Sơ đồ quy trình (Mermaid flowchart & sequence To-Be); Bảng đối chiếu các điểm thay đổi so với hiện tại. |
| **05** | `05_Phan_Tich_Loi_The_Quy_Trinh_De_Xuat.{md,docx}` | **Phân tích lợi thế quy trình đề xuất**: Những điểm mạnh nổi bật (Kiến trúc Code-First 49 Entities, Event-Driven Kafka + STOMP WebSocket, React.lazy Bundle Optimization, AudioContext Singleton & Stale-Closure Fix, Tài chính Real DB chống sai lệch); Giá trị cải thiện; Bảng so sánh hiệu quả với quy trình hiện tại (chỉ phân tách rõ số đo từ code/kiểm thử thực tế vs. ước lượng vận hành tham chiếu); Rủi ro và hạn chế còn tồn tại (phụ thuộc kết nối mạng/LLM quota, giới hạn tìm kiếm RSS, cold start...). |
| **06** | `06_Phuong_An_Ung_Dung_AI.{md,docx}` | **Phương án ứng dụng AI**: Các công đoạn ứng dụng AI (CSKH Tool Calling, RAG Kho tri thức đa định dạng, VRP Solver tối ưu tuyến phát, AI Giải trình Lương 3P, AI Auto-Blogging 06:00, AI Social Lead Discovery nguồn Facebook); Mô hình AI/Agent đề xuất (Multi-provider `LlmClientServiceImpl`: Gemini + Google Search Grounding, OpenAI, DeepSeek, Anthropic + Serper + Local Fallback + `PromptSecurityGuard`); Kiến trúc và cách thức vận hành (Mermaid Architecture Diagram); Dữ liệu đầu vào/đầu ra chi tiết từng công đoạn; Cơ chế kiểm soát của con người (Human-in-the-loop duyệt lương, duyệt bình luận AI trước khi đăng Facebook, Prompt Injection guard, whitelist tool). |
| **07** | `07_Ket_Qua_Thuc_Nghiem.{md,docx}` | **Kết quả thực nghiệm**: Thành phần đã triển khai (Java 21 + Spring Boot 3.3.5 + React 18 + PostgreSQL 15 + Redis 7 + Kafka 3.8.0 + MinIO + PayOS + Cloudinary + Cloudflare R2 + 31 Controllers + 38 Pages); Công đoạn đã chạy thử; Kịch bản kiểm thử (13 JUnit 5 suites + Playwright E2E scripts ở scratch workspace); Kết quả thực tế ghi nhận trực tiếp từ các lệnh kiểm chứng trong phiên (`./gradlew test`, `npm run build`, `verify_ai_and_r2.py`, kiểm tra `https://huongcaoha.site`); Link sản phẩm (`https://huongcaoha.site`, local `:3000`/`:8080`, API & docs links); Những vấn đề cần cải tiến (lọc ngữ nghĩa bài bán hàng/tin tức khi quét Facebook, PgVector native indexing, rate-limit, auto-deploy CI/CD). |
| **08** | `08_Ke_Hoach_Tuan_Tiep_Theo.{md,docx}` | **Kế hoạch tuần tiếp theo**: Nội dung nghiên cứu tiếp theo (PgVector native HNSW index & semantic reranking, AI Vision kiểm tra đóng gói/OCR vận đơn, tích hợp Facebook Graph API chính thống / Webhook sàn TMĐT thời gian thực); Nội dung cần hoàn thiện (bộ lọc AI intent classifier loại tin rác/bán lẻ trong Social Discovery, Load/Stress test k6/JMeter 500 VU, CI/CD GitHub Actions tự động hóa Production); Sản phẩm đầu ra cam kết kèm tiêu chí nghiệm thu rõ ràng. |
| **09** | `09_Tu_Danh_Gia.{md,docx}` | **Tự đánh giá**: Nội dung đã làm chủ (nghiệp vụ bưu chính 3 chặng, Code-First 49 entities, tài chính COD/3P Payroll, tích hợp Payment/CDN/R2/AI/Security); Giá trị mới tạo ra; Vấn đề chưa giải quyết (nêu trung thực các giới hạn về PgVector, AI social intent precision, load test production); Đề xuất hỗ trợ kinh phí: tách bạch rõ **(a) hiện trạng chi phí gói Free Tier giai đoạn R&D** (Cloudflare R2 Free 10GB, Cloudinary Free, Gmail SMTP, Gemini/LLM key cá nhân) và **(b) bảng dự toán đề xuất minh bạch ở dạng kịch bản tham khảo cho giai đoạn hoàn thiện 1 tháng & Pilot vận hành (quy mô mục tiêu ~500–1.000 đơn/ngày, ~500 VU load test), ghi rõ đây là dự toán ước tính theo đơn giá công khai tham khảo của nhà cung cấp chứ không phải số liệu kế toán lịch sử**. |

### 4.2 Design Calls & Technical Pipeline
- **Diagram Rendering (`mermaid` -> `.png`)**: Use headless Chromium via Playwright (`playwright.sync_api`) loading Mermaid CDN/bundle (or fallback clean vector renderer via Pillow/SVG if offline) to render every Mermaid code block inside each `.md` file into a high-DPI `.png` stored temporarily in `scratch/diagrams_doc2/`, then embed directly into the matching `.docx` section so Word readers see sharp diagrams rather than raw Mermaid source code.
- **DOCX Typography & Branding**: Reuse `generate_srs_docx.py` visual palette (Calibri body, Consolas inline code, Navy `#1F4E78` H1, Steel `#2E75B6` H2, `#EEF4FA` header shading, callout boxes, page numbering footer, structured header metadata banner matching `documents/` corporate style).
- **Clean Repo Hygiene**: Temporary rendered diagram PNGs stay in `<appDataDir>/scratch/` (not in `documents2/`) so `documents2/` holds strictly the **9 `.md` + 9 `.docx`** deliverables (`18` files total).

---

## 5. Verification Strategy

1. **Automated Unit, Build & Live E2E Proof (for Document 07 claims)**:
   - Run `cd backend; .\gradlew test --no-daemon --console=plain` and capture exact test suite count and build duration.
   - Verify frontend bundle (`cd frontend; npm run build`, already verified exit 0 in this session or re-run if needed) and verify live E2E endpoints using existing `verify_ai_and_r2.py` in `<appDataDir>/brain/4b0b0f98-9895-4406-8094-d0957910cc8a/scratch/verify_ai_and_r2.py` + `https://huongcaoha.site/admin/ai-marketing` HTTP `200` check; cite strictly observed tool outputs.
2. **DOCX Generator Verification**: Run `python scripts/generate_documents2_docx.py` cleanly with exit code 0 (using Playwright Chromium + Mermaid.js to render Mermaid blocks to PNG, with automatic fallback card/outline rendering if external CDN is unavailable).
3. **Content & Deliverable Audit**:
   - Confirm `documents2/` contains all 18 expected files (`01`..`09` in `.md` and `.docx`).
   - Open every generated `.docx` using `python-docx` to verify non-zero paragraphs, tables, embedded images (for docs with Mermaid diagrams), and presence of every required subsection heading.
   - Check every `.md` file for zero `TBD`, zero stale inaccurate versions (`Spring Boot 4.1` -> `3.3.5`, `38 Entities` -> `49 Entities`), and accurate `file:///` / workspace-relative links.
