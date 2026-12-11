# Design Spec: Bộ 3 Tài liệu Nghiệp vụ, Use Case Đa vai trò & Biểu đồ Tuần tự Toàn dự án (`documents3/`)

**Date:** 2026-12-11  
**Author:** Nguyễn Công Hưởng (Solo Fullstack Lead, Microservices & AI Architect)  
**Target Directory:** `d:\My_Project\Logistics_research_project\documents3\`  
**Reference Sources:** `32` REST Controllers, `49` JPA Entities, `38` Frontend Pages, `business_flows/`, `documents/`, `docs/superpowers/`

---

## 1. Intent & Why

Hoàn thiện bộ hồ sơ thiết kế chuẩn kỹ thuật doanh nghiệp đặt tại `documents3/` song hành cùng Báo cáo Tuần 3, cung cấp **3 tệp `.docx` độc lập** phục vụ trình bày, kiểm toán kiến trúc, nghiệm thu đào tạo và bàn giao vận hành toàn bộ hệ thống **Rikkei_Post**:
1. **Thiết kế Nghiệp vụ Toàn bộ Dự án (`Thiet_Ke_Nghiep_Vu_Toan_Bo_Du_An_Rikkei_Post.docx`):** Tài liệu quy chuẩn đầy đủ 10 phân hệ nghiệp vụ, công thức, ràng buộc State Machine và mô hình `49` JPA Entities.
2. **Sơ đồ Use Case của Tất cả Các Role (`So_Do_Use_Case_Cac_Role_Rikkei_Post.docx`):** Phủ toàn bộ **11 vai trò nghiệp vụ thực tế** trong hệ thống (`ROLE_ADMIN`, `ROLE_BRANCH_MANAGER`, `ROLE_POST_OFFICE_MANAGER`, `ROLE_WAREHOUSE_STAFF`, `ROLE_ACCOUNTANT`, `ROLE_INVENTORY_MANAGER`, `ROLE_DISPATCHER`, `ROLE_TRUCK_DRIVER`, `ROLE_SHIPPER`, `ROLE_SECURITY_GUARD` / `ROLE_SECURITY`, `ROLE_MERCHANT` / `ROLE_CUSTOMER`), quy định chặt chẽ **mỗi Role là 1 Sơ đồ Use Case riêng biệt** kèm bảng đặc tả Use Case ID, Actor, Mô tả và Quyền hạn (`@PreAuthorize`).
3. **Biểu đồ Tuần tự của Các Chức năng (`Bieu_Do_Tuan_Tu_Cac_Chuc_Nang_Rikkei_Post.docx`):** Phủ toàn bộ **18 nhóm chức năng trọng tâm** trải dài hết `32` REST Controllers (`Auth & Role Overview`, `Staff & Dynamic Role`, `Location & Route & Topology`, `OMS/Pricing/OpenAPI`, `WMS Sorting & MasterBag Seal`, `TMS DispatchOrder & WebSocket`, `Manifest & 3PL Carrier`, `Shipper Last-Mile & 3-Attempt Return`, `PayOS VietQR & Cash Reconciliation`, `Accountant Withdrawals D/M/Y & Idempotent Guard`, `FaceID + Geofence Attendance`, `Payroll 3P + AI Explanation + Auto Wallet Credit`, `Payment Vouchers & Treasury`, `Supply Warehouses + Recall + ScrapSale`, `Chatbot CSKH Hybrid Tool Calling & VRP`, `RAG Tika + PDFBox`, `Multi-LLM + CKEditor Cloudinary + AI Social Facebook`, `Cloudflare R2 Backup/Restore & Notifications`), **mỗi chức năng là 1 Sơ đồ Tuần tự UML (`sequenceDiagram`) riêng biệt**.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- Xuất bản **3 file `.docx` + 3 file `.md` nguồn** trong `documents3/` với cấu trúc trang bìa doanh nghiệp, bảng thông tin hồ sơ, mục lục tổng hợp, header/footer đánh số trang (`Trang X / Y`, bỏ trang bìa), các bảng kẻ zebra có lặp tiêu đề (`tblHeader`) & chống ngắt dòng (`cantSplit`).
- Mọi sơ đồ Mermaid (`Use Case` dùng `flowchart LR` với Actor & oval stadium nodes `(["..."])` + `<<include>>`/`<<extend>>`; `Sequence` dùng UML `sequenceDiagram`; `Nghiệp vụ` dùng `flowchart TB` & `stateDiagram-v2`) được render sang **PNG độ phân giải cao (Playwright Chromium + Mermaid v11, viewport tự giãn chống cắt xén)**.
- Kiểm tra trực quan các sơ đồ PNG và kiểm tra cấu trúc XML `.docx` trước khi kết luận hoàn tất.

### Non-Goals
- Không sửa code Java/TypeScript hoặc làm thay đổi hành vi runtime của hệ thống.
- Không xóa hoặc ghi đè `Bao_Cao_Nghien_Cuu_Tuan_3_Rikkei_Post.docx` vừa hoàn thành trong `documents3/`.

### Anti-Goals
- Không gộp chung nhiều role vào 1 sơ đồ Use Case hay gộp nhiều chức năng vào 1 sơ đồ Tuần tự (phải bảo đảm 1 Role = 1 Use Case Diagram; 1 Chức năng = 1 Sequence Diagram).
- Không dùng tên Entity/Controller/Endpoint giả định không có trong mã nguồn thực tế (`49 Entities`, `32 Controllers`, `38 Pages`).
- Không để ảnh sơ đồ bị cắt chữ, quá nhỏ, hoặc dính cú pháp Markdown thô trong Word.

---

## 3. Deliverable Mapping (`documents3/`)

| STT | File `.docx` mục tiêu | File `.md` nguồn | Cấu trúc & Số lượng Sơ đồ |
| :---: | :--- | :--- | :--- |
| **1** | `Thiet_Ke_Nghiep_Vu_Toan_Bo_Du_An_Rikkei_Post.docx` | `Thiet_Ke_Nghiep_Vu_Toan_Bo_Du_An_Rikkei_Post.md` | 10 Phần thiết kế nghiệp vụ toàn trình (`Hub-and-Spoke`, `RBAC`, `OMS/Pricing`, `WMS/TMS`, `Last-Mile`, `COD/Withdrawals`, `3P Payroll/FaceID`, `Supply/Recall`, `AI/RAG/R2`, `49 Entities + State Machine`), **5 sơ đồ kiến trúc & máy trạng thái**. |
| **2** | `So_Do_Use_Case_Cac_Role_Rikkei_Post.docx` | `So_Do_Use_Case_Cac_Role_Rikkei_Post.md` | 11 Chương chuyên biệt cho **11 Role**, **mỗi Role 1 Sơ đồ Use Case độc lập** (tổng **11 sơ đồ Use Case**). |
| **3** | `Bieu_Do_Tuan_Tu_Cac_Chuc_Nang_Rikkei_Post.docx` | `Bieu_Do_Tuan_Tu_Cac_Chuc_Nang_Rikkei_Post.md` | 18 Chương chuyên biệt cho **18 Chức năng toàn hệ thống (`32` Controllers)**, **mỗi Chức năng 1 Biểu đồ Tuần tự UML độc lập** (tổng **18 sơ đồ Tuần tự**). |
