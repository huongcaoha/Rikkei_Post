# Design Spec: Báo cáo Nghiên cứu Tuần 3 (`documents3/`)

**Date:** 2026-12-11  
**Author:** Nguyễn Công Hưởng (Solo Fullstack Lead, Microservices & AI Architect)  
**Target Output:** `d:\My_Project\Logistics_research_project\documents3\Bao_Cao_Nghien_Cuu_Tuan_3_Rikkei_Post.docx` (accompanied by canonical source `d:\My_Project\Logistics_research_project\documents3\Bao_Cao_Nghien_Cuu_Tuan_3_Rikkei_Post.md`)  
**Reference Sources:** `documents/`, `documents2/`, `docs/superpowers/`, `backend/`, `frontend/`, `git log` (`03/12/2026 – 11/12/2026`)

---

## 1. Intent & Why

Tổng hợp toàn bộ thành quả nghiên cứu, thiết kế nghiệp vụ, triển khai kỹ thuật, kiểm toán an ninh – chất lượng mã nguồn và kiểm chứng thực nghiệm trong **Tuần 3 (`03/12/2026 – 11/12/2026`)** của dự án **Rikkei_Post** vào **1 file Microsoft Word (`.docx`) hoàn chỉnh** theo chuẩn trình bày đào tạo/nghiên cứu 9 phần của dự án (`01. Thông tin nghiên cứu` → `09. Tự đánh giá`), tiếp nối trực tiếp hồ sơ Tuần 1 (`documents/`) và Tuần 1–2 (`documents2/`).

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- Đóng gói **1 file `.docx` duy nhất** (`documents3/Bao_Cao_Nghien_Cuu_Tuan_3_Rikkei_Post.docx`) + 1 file `.md` nguồn (`documents3/Bao_Cao_Nghien_Cuu_Tuan_3_Rikkei_Post.md`) bao phủ trọn vẹn 9 mục chuẩn báo cáo nghiên cứu cho giai đoạn Tuần 3 (`03/12 – 11/12/2026`).
- Phản ánh chính xác, có dẫn chứng cụ thể từ mã nguồn và đầu ra kiểm chứng đối với **4 trụ cột thực hiện trong Tuần 3**:
  1. Hệ thống Tổng quan Quản trị Đa vai trò (`DashboardController` + `RoleOverviewServiceImpl` cho 12 định danh role / 11 phạm vi nghiệp vụ).
  2. Phân hệ Quản lý Lịch sử Rút tiền & Thống kê Ngày/Tháng/Năm cho Kế toán (`BillingController`, `BillingServiceImpl`, `WalletTransaction`, chống hoàn tiền trùng idempotent, xuất CSV UTF-8 BOM).
  3. Kiểm toán & Khắc phục Chất lượng Mã nguồn SonarQube (`df6c6dc`, `28 → 0 Bugs`, `9 → 0 Vulnerabilities`, `580 → 40 Code Smells`, sửa lỗ hổng bảo mật XXE, CSPRNG `SecureRandom`, ReDoS, bỏ mật khẩu hardcode `S6437`, `@Transactional S2229`, và giảm `S3776`).
  4. Xuất bản Bộ báo cáo Tổng hợp PDF 24 trang (`Bao_Cao_Tong_Hop_Nghien_Cuu_Rikkei_Post.pdf`) và hệ thống tài liệu Superpowers Spec/Plan.
- Chèn **3–4 sơ đồ kiến trúc/luồng nghiệp vụ (Mermaid → PNG độ phân giải cao)** vào file `.docx` cùng trang bìa, mục lục tóm tắt, bảng biểu tiêu chuẩn và footer đánh số trang.

### Non-Goals
- Không chỉnh sửa mã nguồn kinh doanh Java/TypeScript hoặc schema CSDL (chỉ chạy kiểm thử xác minh và xuất báo cáo `.md`/`.docx`).
- Không ghi đè hay xóa các báo cáo Tuần 1 (`documents/`) và Tuần 1–2 (`documents2/`).

### Anti-Goals
- Không bịa số liệu SonarQube sau khi sửa đối với `Security Hotspots` (ghi nhận trung thực API `/api/hotspots/search` trả `403` với `sqp_` token nên cần nghiệm thu thủ công trên Web UI, đồng thời trình bày rõ những hotspot cụ thể đã vá trong code).
- Không dùng lại số liệu cũ của Tuần 2 (`31 Controllers`, `13 test suites`, `46 test cases`) khi mã nguồn hiện hành đã nâng lên `32 Controllers`, `15 test files` và chạy test thực tế ngày `11/12/2026`.
- Không để lọt ký tự Markdown thô, code Mermaid chưa render, hoặc bảng biểu bị vỡ bố cục trong `.docx`.

---

## 3. Approaches Considered

| Approach | Trade-offs | Decision |
| :--- | :--- | :--- |
| **1. Một file `.docx` hoàn chỉnh theo chuẩn 9 mục (`documents3/Bao_Cao_Nghien_Cuu_Tuan_3_Rikkei_Post.{md,docx}`)** | Cấu trúc đồng nhất 100% với `documents2/` nhưng gói gọn trong 1 tệp Word duy nhất đúng yêu cầu nộp báo cáo Tuần 3, dễ đọc và kiểm soát phiên bản qua `.md`. | **Selected** |
| **2. Báo cáo dạng bảng tiến độ Sprint `T3-01..T3-06`** | Ngắn nhưng thiếu phân tích chuyên sâu As-Is/To-Be, kiến trúc bảo mật/SonarQube, ứng dụng AI và tự đánh giá. | Rejected |
| **3. Bộ 9 file `.docx` tách rời như `documents2/`** | Phân tán thành 9 tệp khi người dùng chỉ định rõ kết quả ghi vào file `.docx` (số ít). | Rejected |

---

## 4. Technical Design & Verification Plan

- **Generator Script:** Tạo script chuyên biệt `scripts/generate_week3_report_docx.py` (tái sử dụng cấu hình theme Navy `#1F4E78` + Accent `#B91C1C` / `#2E75B6`, banner trang bìa chuyên nghiệp, mục lục tổng quan, công thức toán học sạch, callout minh bạch, bảng kẻ viền zebra + lặp header, header/footer đánh số trang và Playwright+Mermaid PNG rendering với Pillow fallback).
- **Live Verification Evidence (`11/12/2026`):** Chạy `cd backend; .\gradlew test --no-daemon --console=plain` và `cd frontend; npm run build` trước khi viết Mục 07 để đưa kết quả chạy thật mới nhất vào báo cáo.
- **DOCX Output Check:** Kiểm tra file `.docx` bằng `python-docx` (đếm đoạn văn, bảng, hình ảnh nhúng, kiểm tra toàn bộ 9 đề mục lớn, không còn raw `mermaid`/`$$`/`**`) và xuất thêm bản kiểm tra thị giác qua Word/LibreOffice hoặc Chrome HTML preview nếu khả dụng.
