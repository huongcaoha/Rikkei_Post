# 04. ĐỀ XUẤT QUY TRÌNH MỚI (TO-BE)
**Quy trình Vận hành Chuyển phát Nhanh Toàn trình Số hóa & Tích hợp AI trên Nền tảng Rikkei_Post**

---

## 1. Mục tiêu cải tiến

Quy trình mới trên hệ thống **Rikkei_Post** hướng đến **5 mục tiêu cải tiến trọng tâm**:
1. **Số hóa khép kín End-to-End 1 nguồn dữ liệu duy nhất (Single Source of Truth):** Liên thông dữ liệu xuyên suốt từ lúc Shop tạo đơn đến khi bưu tá phát xong, đối soát COD, chấm công và chi lương 3P trên cùng CSDL PostgreSQL (49 Entities).
2. **Tự động hóa phân luồng & Chống thất thoát vật lý:** Áp dụng công thức tính cước tự động, `Routing Code` 3 cấp, đóng bao `Master Bag` niêm phong mã `Seal`, tem nhiệt A6 (`Code 128` + `QR`) và ràng buộc `100%` bao tải phải được kho đích quét nhận mới cho đóng Lệnh điều vận `DO`.
3. **Minh bạch hóa tài chính thời gian thực:** Dashboard kế toán `100% Real DB` tách bạch tiền COD thu hộ, doanh thu cước, phiếu thu/chi (`PaymentVoucher`), ví Shop (`MerchantWallet`) và tự động trừ quỹ công ty cộng thẳng vào ví nhân viên khi Kế toán duyệt bảng lương.
4. **Chuẩn hóa ngoại lệ 3 lần giao thất bại & Hoàn hàng tự động:** Tự động chuyển `RETURNING` ở lần thất bại thứ 3, kèm kiểm tra số dư ví Shop để khấu trừ cước hoàn hoặc nhắc bưu tá thu tiền mặt trước khi hoàn tất POD.
5. **Tăng tốc CSKH, Truyền thông & An toàn dữ liệu bằng AI + Cloud:** Tích hợp RAG đa định dạng (`Tika` + `PDFBox`), Chatbot Tool Calling, VRP Solver, AI Giải trình lương 3P, AI Auto-Blogging (`CKEditor 5` + `Cloudinary`), AI quét lead **nguồn Facebook trong ngày** và sao lưu tự động lên **Cloudflare R2** (`0đ` egress).

## 2. Mô tả quy trình đề xuất

1. **Bước 1 — Tiếp nhận & Tạo đơn thông minh (First-Mile OMS):**
   - Shop tạo đơn lẻ, import Excel hàng loạt hoặc đồng bộ kênh TMĐT (`EcommerceChannel`). Hệ thống tính tự động trọng lượng tính cước $\max(W_{\text{thực}}, (D \times R \times C)/6000)$, sinh mã `RKP...`, sinh `Routing Code` 3 cấp và xuất tem nhiệt A6 (`Code 128` + `QR`).
2. **Bước 2 — Chia chọn, Đóng bao Master Bag & Niêm phong Seal (WMS Hub):**
   - Nhân viên kho quét Inbound tốc độ cao (súng barcode hoặc Camera Web tối ưu stale-closure + `AudioContext` Singleton), gom các kiện cùng tuyến vào `MasterBag`, gắn mã `Seal` duy nhất (`SEALED`), khóa chỉnh sửa nội dung bao và in tem mặt bao A6.
3. **Bước 3 — Điều vận Xe tải Trục & Đồng bộ WebSocket (TMS Middle-Mile):**
   - Điều phối viên lập Lệnh điều vận (`DispatchOrder`), tài xế quét nạp bao lên xe (`Truck`). Tại kho đích, nhân viên quét nhập bao; hệ thống đẩy sự kiện STOMP `/ws-logistics` cập nhật ngay màn hình tài xế và chỉ mở nút *Hoàn thành chuyến* khi đủ `100%` số bao đã được kho đích xác nhận.
4. **Bước 4 — Tối ưu tuyến phát & Giao/Hoàn hàng Last-Mile:**
   - Bưu tá chạy **VRP Solver** sắp xếp lộ trình tối ưu trên bản đồ Leaflet GIS. Khi giao hàng, hệ thống bắt buộc ảnh **POD đóng dấu GPS + Thời gian**, chữ ký điện tử, xác thực **OTP 6 số** (nếu đơn giá trị cao) và sinh mã **VietQR động PayOS** thu COD.
   - Nếu giao thất bại đủ **3 lần**: chuyển sang `RETURNING`, hoàn trả về Shop kèm kiểm tra tự động ví Shop (đủ $\rightarrow$ trừ ví; thiếu $\rightarrow$ cảnh báo thu tiền mặt trước khi xác nhận POD hoàn).
5. **Bước 5 — Kế toán Real DB, Lương 3P Tự động & Chuyển tiền Ví Nhân viên:**
   - Chấm công **FaceID + Geofence GPS** đồng bộ vào bảng lương 3P. Trên form chỉnh sửa bảng lương, sửa `số ngày công thực tế` hoặc thông số sản lượng sẽ **tự động tính lại tổng giờ làm và đồng bộ các khoản `P1/P2/P3`, phụ cấp, khấu trừ** cùng bản giải trình AI. Khi Kế toán bấm duyệt, hệ thống tự động tạo phiếu chi `PC-SALARY-...` (`INTERNAL_WALLET`), trừ ngân quỹ công ty và cộng tiền trực tiếp vào ví nhân viên.
6. **Bước 6 — Vận hành AI Hỗ trợ, Truyền thông & Sao lưu Cloudflare R2:**
   - Admin tải lên tài liệu PDF/DOCX/XLSX vào Kho tri thức RAG; quản lý bài viết qua CKEditor 5 UMD (chỉ upload ảnh xem trước, bấm Tạo mới đẩy Cloudinary CDN) kèm bộ lọc ngày tạo và sửa/xóa trực tiếp; chạy AI quét bài hỏi giao hàng thực tế trên **Facebook trong ngày** (duyệt bình luận trước khi phản hồi) và kích hoạt/hẹn lịch sao lưu `.sql.gz` đẩy lên **Cloudflare R2**.

## 3. Sơ đồ quy trình đề xuất (To-Be Flow & Sequence)

### 3.1. Sơ đồ luồng vận hành hợp nhất To-Be

```mermaid
flowchart TB
    subgraph P1["Chặng Vận chuyển Vật lý (OMS - WMS - TMS - Last-Mile)"]
        S1["1. Tạo đơn OMS/Excel<br/>Dynamic Pricing & Routing Code"] --> S2["2. WMS Hub<br/>Inbound -> Master Bag + Seal"]
        S2 --> S3["3. TMS Dispatch Order<br/>Nạp bao & WebSocket STOMP"]
        S3 --> S4["4. Last-Mile VRP + POD<br/>GPS / OTP / PayOS VietQR"]
    end
    subgraph P2["Chặng Ngoại lệ, Tài chính, Nhân sự & AI/Cloud"]
        D{"Giao thành công?"} -- "Có" --> S5["5. Ví Shop & Ngân quỹ Real DB"]
        D -- "Thất bại lần 3" --> R1["RETURNING: Trừ ví Shop / Thu tiền mặt"] --> S5
        S5 --> S6["6. FaceID -> Lương 3P<br/>Tự chi Ví Nhân viên"]
        S6 --> S7["7. RAG + AI Facebook + Blog<br/>& Backup .sql.gz Cloudflare R2"]
    end
    S4 --> D
```

### 3.2. Sơ đồ tuần tự đồng bộ Đóng bao — Điều vận — Chi lương & Sao lưu

```mermaid
sequenceDiagram
    actor Kho as Kho Xuất / Kho Đích
    actor Tx as Tài xế Linehaul
    participant API as Spring Boot API + WS
    participant KT as Kế toán / Admin
    participant R2 as Cloudflare R2 / Ví

    Kho->>API: Đóng MasterBag + Seal (khóa bao)
    Tx->>API: Quét mã bao nạp lên DispatchOrder
    Kho->>API: Kho đích quét nhận từng bao
    API-->>Tx: STOMP /ws-logistics cập nhật tiến độ (mở Hoàn thành khi đủ 100%)
    KT->>API: Sửa công thực tế -> Auto tính giờ & 3P -> Duyệt lương
    API->>R2: Tạo PC-SALARY (trừ quỹ) + Credit ví nhân viên
    KT->>API: Kích hoạt Backup CSDL (.sql.gz)
    API->>R2: Upload AWS SigV4 PutObject + lưu BackupHistory
```

## 4. Các điểm thay đổi so với hiện tại

| Khía cạnh | Quy trình hiện tại (As-Is) | Quy trình đề xuất (To-Be trên Rikkei_Post) |
| :--- | :--- | :--- |
| **Tạo đơn & Tính cước** | Nhập tay rời rạc, dễ nhầm trọng lượng thể tích. | Tự động $\max(W_{\text{thực}}, D\times R\times C/6000)$, import Excel, tự sinh `RKP...` và `Routing Code`. |
| **Kho WMS & Vận tải** | Bao ghi tay không seal; bảng kê giấy thiếu real-time. | `MasterBag` khóa cứng bằng `Seal`; `DispatchOrder` đồng bộ WebSocket STOMP, khóa hoàn thành nếu thiếu bao. |
| **Last-Mile & Hoàn hàng** | Tự chia tuyến, ghi nhận thất bại qua Zalo, dễ sót phí hoàn. | VRP Solver, POD ảnh GPS + OTP + PayOS VietQR; khóa 3 lần thất bại $\rightarrow$ `RETURNING` tự kiểm tra ví Shop/thu tiền mặt. |
| **Kế toán & Lương 3P** | Tổng hợp Excel thủ công, chi lương tay ngoài hệ thống. | Dashboard Real DB; chỉnh công tự nhảy giờ + 3P; duyệt lương tự động sinh phiếu chi và cộng thẳng vào ví nhân viên. |
| **AI & Truyền thông** | CSKH tra file tay; tìm khách và viết bài thủ công. | Chatbot Tool Calling + RAG (Tika/PDFBox), Auto-Blog 06:00 + CKEditor/Cloudinary, AI quét bài nguồn Facebook trong ngày. |
| **Sao lưu dữ liệu (DR)** | Backup cục bộ trên cùng ổ đĩa máy chủ. | Nén `pg_dump` `.sql.gz` kèm SHA-256 đẩy trực tiếp Cloudflare R2 S3, quản trị & tải trực tiếp trên giao diện Admin. |
