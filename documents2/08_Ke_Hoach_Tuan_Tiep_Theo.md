# 08. KẾ HOẠCH TUẦN TIẾP THEO
**Lộ trình nghiên cứu, hoàn thiện kỹ thuật và sản phẩm đầu ra cam kết kỳ tới**

---

## 1. Nội dung nghiên cứu tiếp theo

1. **Tối ưu tìm kiếm Vector quy mô lớn với `pgvector` Native Extension:**
   - Nghiên cứu triển khai image `pgvector/pgvector:pg15` trong `docker-compose.yml`, thiết kế migration chuyển trường `embeddingJson` sang kiểu dữ liệu `vector` gốc của PostgreSQL kết hợp chỉ mục **HNSW (`ivfflat` / `hnsw`)** và chiến lược Hybrid Search (BM25 Full-Text Search Tiếng Việt + Vector Similarity).
2. **Nâng cao độ chính xác AI Social Lead Discovery bằng LLM Intent Classification:**
   - Nghiên cứu bộ lọc 2 pha (Pha 1: Truy vấn nguồn Facebook + loại trừ mẫu bán hàng/tin tức; Pha 2: Batch LLM Classifier chấm điểm xác suất `0–100%` xem tác giả bài đăng có thực sự đang *"cần thuê đơn vị vận chuyển / gửi hàng"* hay không) và tìm hiểu lộ trình tích hợp chính thống **Facebook Graph API / Webhook** cho Fanpage doanh nghiệp.
3. **Ứng dụng AI Thị giác máy tính (Vision / OCR) trong Khai thác kho & POD:**
   - Nghiên cứu tích hợp mô hình đa phương thức (Multimodal Gemini Vision) tự động kiểm tra chất lượng ảnh đóng gói hàng dễ vỡ khi Inbound và đối chiếu chữ/mã vận đơn trên tem nhiệt khi camera quét gặp điều kiện thiếu sáng.
4. **Kỹ thuật kiểm thử tải (Performance & Chaos Engineering):**
   - Nghiên cứu kịch bản **k6 / Apache JMeter** mô phỏng đồng thời 500 luồng quét mã Inbound, WebSocket STOMP broadcast và upload ảnh POD nhằm xác định ngưỡng giới hạn kết nối HikariCP, Redis và dung lượng container (`mem_limit: 650m` trong `docker-compose.yml`).

## 2. Nội dung cần hoàn thiện

| Hạng mục | Mô tả công việc cần hoàn thiện | Mức độ ưu tiên |
| :--- | :--- | :---: |
| **1. Làm sạch & lọc thông minh Lead Facebook** | Bổ sung bộ lọc từ khóa phủ định (loại tin bán vàng bạc/thời trang/tin cảnh báo) và dùng LLM chấm điểm ý định tìm nhà vận chuyển trước khi lưu `ai_social_leads`. | **Cao** |
| **2. Hoàn thiện quy trình CI/CD tự động hóa Production** | Thiết lập workflow GitHub Actions (`.github/workflows/`) tự động chạy `gradlew test`, `npm run build`, đóng gói Docker image và deploy không gián đoạn lên VPS chạy `huongcaoha.site`. | **Cao** |
| **3. Di chuyển lưu trữ ảnh POD thống nhất trên Cloudflare R2 / MinIO** | Chuẩn hóa lifecycle policy xóa/lưu trữ dài hạn ảnh POD và đồng bộ luồng khôi phục thử nghiệm định kỳ từ file `.sql.gz` trên R2 về PostgreSQL staging. | **Trung bình** |
| **4. Hoàn thiện Load Test & Theo dõi log tập trung** | Chạy bài test tải `300–500 VU`, thu thập các endpoint có độ trễ P95 cao (đặc biệt truy vấn dashboard kế toán và thống kê tồn kho vật tư) để tối ưu câu truy vấn JPA. | **Trung bình** |
| **5. Chuẩn hóa tài liệu hướng dẫn vận hành cho từng vai trò** | Biên soạn tài liệu hướng dẫn ngắn (Quick-start Playbook) cho 5 nhóm người dùng: Shop, Nhân viên kho WMS, Tài xế TMS, Shipper Last-Mile và Kế toán. | **Bình thường** |

## 3. Sản phẩm đầu ra cam kết

Trong tuần tiếp theo, dự án cam kết bàn giao **5 sản phẩm cụ thể kèm tiêu chí nghiệm thu rõ ràng**:

1. **Bộ lọc AI Social Intent Classifier cho `AiSocialOutreachServiceImpl`:**
   - *Tiêu chí nghiệm thu:* Có unit test minh họa loại bỏ đúng các bài rao bán lẻ / tin thời sự; tỷ lệ bài đạt yêu cầu tìm đơn vị vận chuyển trong kết quả lưu mới đạt kiểm duyệt thực tế cao hơn rõ rệt so với bản lọc từ khóa đơn thuần; chạy ổn định trên `/admin/ai-marketing`.
2. **Báo cáo Kết quả Kiểm thử Tải (Load Test Report — k6/JMeter):**
   - *Tiêu chí nghiệm thu:* Lưu lại script test và báo cáo thông số TPS, P95 latency, tỷ lệ lỗi HTTP của các API trọng tâm (tạo đơn, quét WMS inbound, dashboard kế toán, chatbot CSKH) ở ngưỡng thử nghiệm mục tiêu.
3. **Kịch bản nâng cấp `pgvector` cho PostgreSQL (`migration` + benchmark truy vấn):**
   - *Tiêu chí nghiệm thu:* Chứng minh khả năng chuyển đổi tìm kiếm chunk sang `pgvector` trong môi trường Docker thử nghiệm và giữ toàn bộ bộ test RAG hiện có tiếp tục PASS.
4. **CI/CD Pipeline hoàn chỉnh trên GitHub Actions:**
   - *Tiêu chí nghiệm thu:* Tự động chạy `.\gradlew test` và `npm run build` khi có commit/PR mới, chặn merge nếu test fail.
5. **Diễn tập khôi phục dữ liệu từ Cloudflare R2 (DR Drill Log):**
   - *Tiêu chí nghiệm thu:* Thực hiện tải một bản `.sql.gz` thực tế từ bucket `rikkei-post` của R2, phục hồi sang PostgreSQL sạch và xác minh toàn vẹn bảng `orders`, `payroll_records`, `merchant_wallets` trong thời gian RTO mục tiêu (`< 15 phút`).
