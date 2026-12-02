# 09. TỰ ĐÁNH GIÁ
**Tổng kết năng lực đã làm chủ, giá trị tạo ra, tồn tại trung thực và đề xuất hỗ trợ kinh phí**

---

## 1. Nội dung đã làm chủ

Qua quá trình nghiên cứu nghiệp vụ Viettel Post và trực tiếp kiến trúc, lập trình, triển khai hệ thống **Rikkei_Post** đến ngày `02/12/2026`, bản thân đã làm chủ vững chắc **5 khối kiến thức và kỹ năng cốt lõi**:
1. **Nghiệp vụ Logistics & Tài chính Chuyển phát Toàn trình:** Nắm sâu mô hình **Hub-and-Spoke 3 chặng**, cơ chế định giá cước theo thể tích và vùng địa lý, quy trình đóng bao `MasterBag` kẹp chì `Seal`, vận hành `DispatchOrder`, xử lý giao thất bại 3 lần chuyển hoàn thu cước ví/tiền mặt, hạch toán COD độc lập với doanh thu và cấu trúc lương **3P Logistics**.
2. **Thiết kế Kiến trúc Backend & Cơ sở dữ liệu Quy mô Lớn (`Code-First 49 Entities`):** Thành thạo thiết kế Hibernate/JPA, tối ưu Composite Index, bảo mật JWT Stateless đa vai trò (`user_role` N-N), đồng bộ sự kiện bất đồng bộ qua `Apache Kafka` và thời gian thực qua `WebSocket STOMP`.
3. **Tích hợp Thanh toán, CDN & Lưu trữ Đám mây S3 (`PayOS`, `Cloudinary`, `Cloudflare R2`):** Làm chủ tích hợp VietQR động, upload ảnh qua SDK Cloudinary (cùng quy trình preview trên CKEditor 5) và tự xây dựng giao thức ký **AWS Signature V4** đẩy/tải trực tiếp bản sao lưu `.sql.gz` lên Cloudflare R2 mà không phụ thuộc thư viện nặng cồng kềnh.
4. **Kỹ thuật AI Thực dụng & Xử lý Tài liệu Đa định dạng:** Xây dựng được lớp điều phối đa LLM (`Gemini`, `OpenAI`, `DeepSeek`, `Anthropic` + `Local Fallback`), chống tấn công Prompt Injection, giải quyết triệt để xung đột thư viện nhị phân `Apache Tika 2.9.2` – `PDFBox 2.0.31` khi lập chỉ mục PDF cho RAG, và triển khai AI quét nguồn Facebook thực tế.
5. **Kỹ năng Frontend Tối ưu & Kiểm thử Tự động hóa:** Áp dụng `React.lazy`, `AudioContext Singleton`, sửa `Stale-Closure` trong Camera Scanner, kiểm thử tự động 13 bộ JUnit 5 và kịch bản E2E Playwright trên trình duyệt không đầu.

## 2. Giá trị mới tạo ra

- **Bộ tri thức nghiên cứu & đặc tả chuẩn hóa:** Hoàn thiện bộ tài liệu nghiên cứu Viettel Post (5 file Word `.docx`, bảng kế hoạch 4 tuần, SRS, ERD, `init_db.sql`, 7 luồng `business_flows/` và bộ 9 báo cáo tổng hợp `documents2/`).
- **Nền tảng phần mềm chạy thật khép kín trên Production (`https://huongcaoha.site`):** Không chỉ dừng ở bản prototype giao diện, dự án đã hoàn thiện cả vòng khép kín từ tạo đơn $\rightarrow$ kho $\rightarrow$ xe tải $\rightarrow$ shipper $\rightarrow$ ví shop/nhân viên $\rightarrow$ kế toán Real DB $\rightarrow$ AI CSKH/Marketing $\rightarrow$ Backup Cloudflare R2.
- **Giải quyết các nút thắt kỹ thuật thực tế phát sinh:** Sửa triệt để luồng tự động tính lại bảng lương 3P & cộng tiền ví nhân viên sau duyệt; xử lý lỗi crash/reload của CKEditor khi upload ảnh; xử lý lỗi parse PDF RAG; loại bỏ hoàn toàn dữ liệu mô phỏng giả ở AI Social Lead và giới hạn chuẩn về nguồn Facebook.

## 3. Vấn đề chưa giải quyết

Với tinh thần tự đánh giá thẳng thắn và trung thực:
1. **Độ nhiễu bài đăng khi quét Facebook không qua Graph API:** Kết quả quét thực tế `12` bài nguồn Facebook hiện vẫn lọt một số bài bán hàng online hoặc tin tức chung chứa từ khóa giao hàng. Cần bổ sung bộ lọc AI phân loại ý định (Intent Classifier) ở tuần tiếp theo để nâng tỷ lệ bài đúng nhu cầu thuê vận chuyển.
2. **Vector Store chưa dùng native `pgvector` HNSW trên PostgreSQL:** Cơ chế hiện tại lưu `embeddingJson` dạng text và quét qua cache Redis trong bộ nhớ JVM; tuy hoạt động tốt cho bộ tài liệu vừa phải nhưng cần nâng cấp `pgvector` trước khi kho tài liệu vượt quy mô hàng chục nghìn trang.
3. **Thiếu dữ liệu Load Test chịu tải cao & Diễn tập phục hồi trực tiếp trên VPS:** Chưa có báo cáo đo TPS/P95 ở mức `500` người dùng đồng thời và chưa thực hiện diễn tập `restore-db.sh` tự động trên dữ liệu thật của môi trường VPS.
4. **Chưa tích hợp sâu phần cứng công nghiệp thật (máy cân DWS, băng chuyền Cross-belt PLC):** Tương tác WMS hiện thực nghiệm qua súng quét barcode USB và Camera Web chuẩn hóa trên phần mềm.

## 4. Đề xuất hỗ trợ kinh phí

> **Lưu ý minh bạch:** Toàn bộ số liệu kinh phí dưới đây tách bạch rõ giữa **chi phí đang vận hành thực tế ở mức miễn phí (Free Tier) trong giai đoạn R&D** và **dự toán kịch bản đề xuất mang tính ước tính theo đơn giá công khai tham khảo của nhà cung cấp** cho giai đoạn kiểm thử tải và vận hành thử nghiệm (Pilot) — không phải số liệu kế toán đã chi trước đó.

### 4.1. Hiện trạng chi phí giai đoạn R&D hiện tại (đến 02/12/2026)
- **Cloudflare R2 Storage:** `0 VNĐ/tháng` (đang nằm gọn trong gói Free Tier `10 GB/tháng`, hiện sử dụng `~4.06 MB` cho 4 bản sao lưu `.sql.gz`, `0 VNĐ` phí tải ra egress).
- **Cloudinary CDN, Gmail SMTP, PayOS Sandbox/Dev, LLM API key cá nhân & Google News RSS:** Đang tận dụng hạn mức miễn phí / key R&D nội bộ phục vụ kiểm thử chức năng.

### 4.2. Dự toán đề xuất hỗ trợ cho giai đoạn Tiếp theo (Kiểm thử tải & Pilot 1–3 tháng)

| Hạng mục đề xuất | Mục đích sử dụng trong dự án | Kịch bản 1: Hoàn thiện & Load Test (1 tháng — 500 VU) | Kịch bản 2: Vận hành Pilot (~500–1.000 đơn/ngày / tháng) | Ghi chú đơn giá tham khảo |
| :--- | :--- | :---: | :---: | :--- |
| **1. VPS Cloud Server** | Chạy Docker (`PostgreSQL pgvector`, `Redis`, `Kafka`, `Backend`, `Nginx SSL`) ổn định không nghẽn RAM. | `~600.000 VNĐ` (VPS 4 vCPU / 8 GB RAM) | `~1.200.000 – 1.800.000 VNĐ` (VPS 8 vCPU / 16 GB RAM) | Ước tính theo mặt bằng VPS KVM SSD NVMe phổ thông tại VN. |
| **2. LLM API Tokens** *(Gemini / OpenAI / DeepSeek)* | Phục vụ RAG embedding/query, Chatbot CSKH, giải trình lương 3P, Auto-Blog và bộ lọc AI Intent Facebook. | `~300.000 VNĐ` (~$12) | `~800.000 – 1.200.000 VNĐ` (~$30–$48) | Tùy lưu lượng Chatbot và chạy phân loại bài đăng Facebook hàng ngày. |
| **3. Search API (`Serper.dev`)** | Quét bài đăng Facebook `when:1d` ổn định hơn RSS, hạn chế bị rate-limit HTTP 429. | `0 VNĐ` (dùng 2.500 free queries đầu) | `~1.250.000 VNĐ` (Gói $50 / 50.000 queries dùng nhiều tháng) | Sử dụng khi vượt 2.500 lượt tìm kiếm miễn phí ban đầu. |
| **4. Object Storage & CDN** *(Cloudflare R2 + Cloudinary)* | Lưu bản sao lưu `.sql.gz`, ảnh POD GPS Watermark và ảnh bài viết. | `0 VNĐ` (trong Free Tier 10 GB R2 + Free Cloudinary) | `~0 – 400.000 VNĐ` (nếu vượt 10 GB ảnh POD / tháng) | R2 chỉ tính ~$0.015/GB vượt mức, miễn phí băng thông tải ra. |
| **5. Tên miền & SSL** | Duy trì tên miền `huongcaoha.site` và gia hạn định kỳ (SSL dùng Let's Encrypt miễn phí). | `~350.000 – 500.000 VNĐ / năm` *(tách riêng hoặc ~40.000 VNĐ/tháng)* | `~40.000 VNĐ / tháng` *(phân bổ)* | Let's Encrypt SSL `0 VNĐ`. |
| **Tổng dự toán đề xuất** | **Tổng ngân sách hỗ trợ khuyến nghị** | **`~940.000 VNĐ / tháng`** *(đợt kiểm thử 1 tháng)* | **`~3.300.000 – 4.700.000 VNĐ / tháng`** *(giai đoạn Pilot)* | *Đề xuất cấp theo từng mốc nghiệm thu thực tế tại Mục 08.* |
