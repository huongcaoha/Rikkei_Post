# 02. NGHIÊN CỨU CHUYÊN SÂU NGHIỆP VỤ
**Hệ thống Quản lý Bưu chính & Chuyển phát nhanh Thông minh Rikkei_Post**

---

## 1. Nội dung nghiệp vụ đã nghiên cứu

Quá trình nghiên cứu tập trung giải mã toàn bộ vòng đời bưu gửi và quản trị doanh nghiệp chuyển phát theo chuẩn **Viettel Post (VTP)**, bao phủ **6 trụ cột vận hành cốt lõi** đã đúc kết trong [documents/](file:///d:/My_Project/Logistics_research_project/documents/README.md) và mở rộng thêm **2 trụ cột quản trị số & dữ liệu** trong giai đoạn thực nghiệm đến `02/12/2026`:

1. **Mạng lưới Hub-and-Spoke 3 chặng (First-Mile, Middle-Mile Linehaul, Last-Mile):** Phân cấp rõ Bưu cục gốc/phát (`Spoke Post Offices`), Hub trung chuyển cấp tỉnh/vùng (`Provincial Hubs`), và Tổng kho liên miền (`Mega Regional Hubs` kiểu Quang Minh — Tân Bình).
2. **Công nghệ chia chọn WMS & Đóng bao niêm phong:** Quy trình Inbound quét mã vạch tốc độ cao, cân đo thể tích DWS (`Dimensioning - Weighing - Scanning`), gán `Routing Code` 3 cấp để phân cửa xuất (`Chute ID`), gom kiện đóng bao tải tiêu chuẩn (`Master Bag`) và kẹp `Seal` niêm phong chống thất thoát.
3. **Quy chuẩn mã vận đơn, tem nhãn nhiệt A6 & Địa chỉ bưu chính:** Chuẩn hóa mã Tracking `RKP...`, mã vạch 1D `Code 128` + `QR Code` trên khổ tem nhiệt `A6/A7`, kết nối dữ liệu địa giới hành chính (`Province`, `Ward`) và tọa độ GIS (`Leaflet`).
4. **Quản trị dòng tiền thu hộ COD, Thanh toán VietQR & Kế toán ngân quỹ:** Quy trình bưu tá thu COD tiền mặt hoặc VietQR động NAPAS 247 (`PayOS`), nộp tiền kết ca (`ShipperCashSubmission`), bảng kê đối soát (`ReconciliationSheet`) tự cấn trừ cước vào ví Shop (`MerchantWallet`) và hạch toán thu/chi (`PaymentVoucher`).
5. **Xử lý ngoại lệ giao thất bại 3 lần & Chuyển hoàn (`RETURNING`):** Ghi nhận bằng chứng hiện trường có tọa độ GPS, lưu kho chờ phát lại (tối đa 3 lượt), tự động chuyển trạng thái hoàn hàng về Shop và thu cước hoàn (cấn trừ ví Shop hoặc nhắc bưu tá thu tiền mặt).
6. **Quản trị nhân sự, Chấm công FaceID & Lương 3P Logistics:** Cơ chế kiểm tra khuôn mặt (`EmployeeFaceProfile`) kết hợp vùng định vị GPS (`Geofence`), tổng hợp công & sản lượng sang cấu trúc `P1` (vị trí) + `P2` (sản lượng) + `P3` (KPI SLA) và hạch toán chi trả tự động vào ví nhân viên.
7. **Quản trị tri thức RAG & Truyền thông nội dung/Lead:** Bóc tách tài liệu quy chế nội bộ (PDF, DOCX, XLSX, MD) phục vụ tra cứu ngữ nghĩa cho CSKH, kết hợp soạn thảo tin tức chuẩn doanh nghiệp (CKEditor 5 + Cloudinary CDN) và quét nhu cầu giao hàng trên Facebook.
8. **An toàn dữ liệu & Phục hồi thảm họa (DR):** Tự động hóa sao lưu logic PostgreSQL (`pg_dump` + `gzip`) đồng bộ Object Storage tương thích S3 (`Cloudflare R2`).

## 2. Quy tắc, đối tượng, dữ liệu và các tình huống nghiệp vụ

### 2.1. Tập đối tượng dữ liệu cốt lõi (49 JPA Entities — Code-First ORM)
Kiểm chứng trực tiếp tại thư mục [entity/](file:///d:/My_Project/Logistics_research_project/backend/src/main/java/vn/rikkei/post/entity), mô hình dữ liệu thực tế hiện gồm **49 thực thể JPA** (mở rộng từ bộ 38 thực thể thiết kế ban đầu), phân nhóm chặt chẽ:

| Nhóm nghiệp vụ | Các Entity tiêu biểu trong mã nguồn (`backend/.../entity`) | Vai trò & Ràng buộc dữ liệu |
| :--- | :--- | :--- |
| **Định danh & Bảo mật** | `User`, `Role`, `Notification`, `Province`, `Ward`, `MerchantAddress` | Quan hệ N-N `user_role` hỗ trợ 1 nhân sự giữ đa vai trò (`ROLE_ADMIN`, `ROLE_ACCOUNTANT`, `ROLE_WAREHOUSE_STAFF`, `ROLE_SHIPPER`, `ROLE_MERCHANT`). |
| **Đơn hàng & Định giá** | `Order`, `OrderTrackingLog`, `PricingPolicy`, `PricingMatrix`, `EcommerceChannel` | Lưu `trackingCode` duy nhất, ảnh chụp bảng giá tại thời điểm tạo đơn, trọng lượng quy đổi và nhật ký mọi chuyển trạng thái. |
| **Kho WMS & Vật tư** | `Warehouse`, `MasterBag`, `BagItem`, `SupplyWarehouse`, `SupplyItem`, `SupplyInventory`, `PostOfficeSupplyInventory`, `SupplyTicket`, `SupplyTicketItem`, `EquipmentRecallTicket`, `EquipmentRecallItem`, `ScrapSale`, `ScrapSaleItem` | Ràng buộc `MasterBag` sau khi `SEALED` không cho thêm/bớt `BagItem`; kiểm soát tồn kho vật tư (bao tải, seal chì, giấy in nhiệt) và thu hồi phế liệu/thiết bị. |
| **Vận tải TMS & Shipper** | `Truck`, `DeliveryRoute`, `DispatchOrder`, `DispatchOrderItem`, `ShipmentManifest`, `CarrierPartner`, `CarrierTrip`, `ShipperAssignment` | `DispatchOrder` quản lý bao tải nạp lên xe (`DispatchOrderItem`); trạng thái hoàn tất chuyến bị khóa cho đến khi kho đích quét nhận đủ 100% bao. |
| **Tài chính & COD** | `MerchantWallet`, `WalletTransaction`, `ReconciliationSheet`, `ReconciliationItem`, `ShipperCashSubmission`, `PaymentVoucher` | `WalletTransaction` ghi nhận mọi biến động cộng/trừ ví Shop và ví nhân viên, bảo đảm khớp 100% với `PaymentVoucher`. |
| **Nhân sự & Lương 3P** | `EmployeeFaceProfile`, `AttendanceRecord`, `PayrollRecord`, `PayrollAdjustmentItem` | Chấm công hợp lệ khi khớp nhận diện khuôn mặt + tọa độ GPS trong bán kính kho/bưu cục; tự động tính lại `gross`/`net` khi chỉnh sửa công hoặc điều chỉnh mục thưởng/phạt. |
| **AI, Nội dung & Backup** | `LlmConfiguration`, `KnowledgeDocument`, `KnowledgeChunk`, `Post`, `AiAutoBlogLog`, `AiSocialLead`, `BackupHistory` | Lưu đa cấu hình LLM API Key, các đoạn trích vector hóa (`embeddingJson`), bài viết xuất bản, lead Facebook và lịch sử backup cục bộ/Cloudflare R2. |

### 2.2. Các quy tắc tính toán & tình huống nghiệp vụ trọng yếu
- **Quy tắc tính cước động (Dynamic Volumetric Pricing):**
  $$W_{\text{tính cước}} = \max\left(W_{\text{thực}}, \frac{D \times R \times C}{6000}\right)$$
  Tra cứu `PricingMatrix` theo 4 vùng định tuyến: `Nội tỉnh`, `Nội miền`, `Cận miền`, `Liên miền`, kết hợp phụ phí bảo hiểm khai giá và dịch vụ Hỏa tốc/Tiết kiệm.
- **Quy tắc phân luồng Routing Code & Đóng bao:** Tự động sinh mã định tuyến 3 cấp từ địa chỉ nhận để ánh xạ sang cửa xuất (`Chute ID`). Bao `MasterBag` khi đã đóng nắp kẹp `Seal` sẽ khóa cứng; tài xế nhận bao bằng súng bắn mã hoặc Camera qua Lệnh điều vận `DO`.
- **Tình huống ngoại lệ giao hàng (3-Attempt Return & Thu cước hoàn):**
  1. Lượt giao 1 hoặc 2 thất bại $\rightarrow$ Bưu tá chụp ảnh hiện trường (đóng dấu GPS + timestamp), chuyển về kho lưu giữ chờ phát tiếp.
  2. Lượt giao thứ 3 thất bại $\rightarrow$ Cỗ máy trạng thái tự động chuyển `RETURNING`, điều hướng ngược Hub về bưu cục gốc.
  3. Khi bưu tá hoàn trả Shop: Hệ thống kiểm tra số dư `MerchantWallet` của Shop. Nếu đủ số dư $\rightarrow$ tự động khấu trừ cước hoàn; nếu thiếu $\rightarrow$ hiển thị cảnh báo bắt buộc bưu tá **thu tiền mặt trực tiếp** trước khi xác nhận POD trả hàng thành công.
- **Tình huống xác thực đơn giá trị cao:** Với đơn hàng có COD hoặc giá trị khai giá vượt ngưỡng (`> 2.000.000 VNĐ`), hệ thống yêu cầu xác thực OTP 6 số bên cạnh ảnh POD và chữ ký số.
- **Quy tắc Lương 3P & Chi trả ví tự động:** Khi sửa `số ngày công thực tế` hoặc `thông số chấm công/sản lượng`, hệ thống tự động tính `tổng giờ làm` ($8\text{h/ngày}$ chuẩn quy đổi theo tỷ lệ hoặc công thực) và đồng bộ lại cơ cấu lương `P1`, `P2`, `P3`, phụ cấp/khấu trừ ở bảng dưới. Khi Kế toán duyệt bảng lương, hệ thống sinh phiếu chi `PC-SALARY-{payrollCode}` phương thức `INTERNAL_WALLET`, trừ ngân quỹ công ty và gọi `billingService.creditWallet(...)` **cộng thẳng số tiền thực lĩnh vào ví của đúng nhân viên đó**.

## 3. Kiến thức chuyên môn đã làm chủ
- **Chuẩn hóa nghiệp vụ Bưu chính Việt Nam:** Hiểu thấu đáo chuỗi tác nghiệp First-Mile $\rightarrow$ Middle-Mile $\rightarrow$ Last-Mile, nguyên tắc bảo toàn bưu gửi bằng niêm phong seal bao tải và trách nhiệm giải trình ở từng điểm bàn giao (Chain of Custody).
- **Kế toán dòng tiền Logistics (Escrow & COD Clearing):** Làm chủ logic phân tách *Tiền COD giữ hộ trả Shop*, *Doanh thu cước vận chuyển thuần*, *Công nợ nộp ca bưu tá*, *Phiếu chi vận hành* và *Chi phí lương nhân sự* để bảng cân đối ngân quỹ công ty không bị ghi nhận nhầm tiền COD của Shop thành doanh thu.
- **Thiết kế State Machine & Ràng buộc toàn vẹn đa tác nhân:** Xử lý thành thạo trạng thái chuyển tiếp có điều kiện (`SEALED`, `IN_TRANSIT`, `DELIVERY_FAILED`, `RETURNING`, `RETURNED`, `APPROVED/DISBURSED`), ngăn tình trạng đóng chuyến xe khi kho đích chưa quét nhận đủ bao hoặc giải ngân lương trùng lặp.
- **Xử lý đa định dạng & Tìm kiếm ngữ nghĩa (Tika + PDFBox + Cosine Similarity):** Nắm vững tương thích nhị phân giữa `Apache Tika 2.9.2` và `PDFBox 2.0.31` khi bóc tách PDF/DOCX/XLSX phục vụ RAG.

## 4. Nguồn tài liệu và minh chứng

| STT | Nguồn tài liệu / Minh chứng | Đường dẫn / URL tham chiếu | Nội dung đối chiếu thực tế |
| :---: | :--- | :--- | :--- |
| 1 | **Báo cáo tổng hợp & 4 Chuyên đề Viettel Post (Tuần 1)** | [Bao_Cao_Tong_Hop...docx](file:///d:/My_Project/Logistics_research_project/documents/Bao_Cao_Tong_Hop_Nghien_Cuu_Thuc_Te_Viettel_Post_Tuan_1.docx), [Chuyen_De_1..4](file:///d:/My_Project/Logistics_research_project/documents/README.md) | Tham chiếu mạng lưới Hub-and-Spoke, Cross-belt/Matrix Sorter, DWS, COD VietQR, 3-attempt return và Lương 3P. |
| 2 | **Bộ tài liệu kỹ thuật & CSDL nền tảng** | [SRS_Rikkei_Post.md](file:///d:/My_Project/Logistics_research_project/documents/SRS_Rikkei_Post.md), [Data_Model_ERD_Rikkei_Post.md](file:///d:/My_Project/Logistics_research_project/documents/Data_Model_ERD_Rikkei_Post.md), [init_db.sql](file:///d:/My_Project/Logistics_research_project/documents/init_db.sql) | Đặc tả yêu cầu, sơ đồ ERD và kịch bản khởi tạo PostgreSQL. |
| 3 | **Thư viện sơ đồ luồng nghiệp vụ** | [business_flows/README.md](file:///d:/My_Project/Logistics_research_project/business_flows/README.md) (`01_` .. `07_.md`) | Mô hình hóa 7 luồng nghiệp vụ từ tạo đơn đến FaceID, thu hồi vật tư và state machine. |
| 4 | **Cổng thông tin & Tài liệu Viettel Post** | `https://viettelpost.com.vn` (Báo cáo thường niên, Bản cáo bạch VTP, Chính sách COD & Bồi thường) | Tham khảo mô hình tổ chức mạng lưới, chính sách chuyển phát và bồi thường thực tiễn. |
| 5 | **Văn bản pháp quy & Chuẩn Bưu chính VN** | QCVN 1:2015/BTTTT (`mic.gov.vn`), Thông tư 22/2017/TT-BTTTT, Vpostcode (`vpostcode.vn`), Hiệp hội VLA (`vla.com.vn`) | Quy chuẩn chỉ tiêu thời gian toàn trình, bảo đảm an toàn bưu gửi và mã bưu chính 5 ký tự. |
| 6 | **Minh chứng mã nguồn triển khai thực tế** | [OrderServiceImpl.java](file:///d:/My_Project/Logistics_research_project/backend/src/main/java/vn/rikkei/post/service/impl/OrderServiceImpl.java), [MasterBagServiceImpl.java](file:///d:/My_Project/Logistics_research_project/backend/src/main/java/vn/rikkei/post/service/impl/MasterBagServiceImpl.java), [PayrollServiceImpl.java](file:///d:/My_Project/Logistics_research_project/backend/src/main/java/vn/rikkei/post/service/impl/PayrollServiceImpl.java) | Đối chiếu trực tiếp 49 Entity và toàn bộ rule tính cước, đóng bao, chuyển hoàn, lương 3P. |
