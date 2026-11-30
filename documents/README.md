# DANH MỤC & TỔNG QUAN TÀI LIỆU DỰ ÁN RIKKEI_POST
## SMART LOGISTICS & EXPRESS DELIVERY PLATFORM (PHIÊN BẢN v3.0)

---

| **Thuộc tính** | **Nội dung** |
| :--- | :--- |
| **Dự án** | **Rikkei_Post** - Smart Express Logistics Platform |
| **Tác giả & Kiến trúc sư** | **Nguyễn Công Hưởng** (Solo Fullstack Lead, Microservices & AI Architect) |
| **Thư mục lưu trữ** | `d:\My_Project\Logistics_research_project\documents\` |
| **Phiên bản tài liệu** | **3.0.0** (Cập nhật toàn diện sau nghiệm thu 7 Sprints & Trọn bộ Báo cáo Nghiên cứu Thực tế Tuần 1 file .docx) |
| **Ngày cập nhật** | 27/11/2026 |

---

## 1. MỤC LỤC DANH MỤC HỒ SƠ TÀI LIỆU

Dưới đây là bảng tổng hợp toàn bộ các tài liệu kỹ thuật, đặc tả, báo cáo nghiên cứu và kịch bản cơ sở dữ liệu đã được hoàn thiện 100% trong thư mục `documents/`:

| STT | Tên Tệp Tin | Định dạng | Phiên bản | Nội dung & Mục đích tài liệu |
| :---: | :--- | :---: | :---: | :--- |
| 1 | **[Bao_Cao_Tong_Hop_Nghien_Cuu_Thuc_Te_Viettel_Post_Tuan_1.docx](file:///d:/My_Project/Logistics_research_project/documents/Bao_Cao_Tong_Hop_Nghien_Cuu_Thuc_Te_Viettel_Post_Tuan_1.docx)** | Word (.docx) | v1.0 - Master | **Báo Cáo Tổng Hợp Kết Quả Nghiên Cứu Thực Tế Viettel Post (Tuần 1)**: Tài liệu Master bao quát toàn diện 8 chương về Mạng lưới Hub-and-Spoke 3 chặng, Công nghệ Mega Hub, Quy chuẩn tem nhiệt A6 & Barcode Code 128, Dòng tiền COD, Quy chế chuyển hoàn 3 lần phát, Cơ chế Lương 3P và Thư viện nguồn tham khảo chính thức Viettel Post. |
| 2 | **[Chuyen_De_1_Mang_Luoi_Hub_Spoke_Va_Cong_Nghe_Chia_Chon_Mega_Hub.docx](file:///d:/My_Project/Logistics_research_project/documents/Chuyen_De_1_Mang_Luoi_Hub_Spoke_Va_Cong_Nghe_Chia_Chon_Mega_Hub.docx)** | Word (.docx) | v1.0 | **Báo Cáo Chuyên Đề 1**: Nghiên cứu sâu mô hình Hub-and-Spoke 3 chặng (First-mile, Middle-mile Linehaul, Last-mile), Công nghệ Cross-belt Sorter (30.000 kiện/h), Matrix Sorter, DWS cân đo thể tích tự động, quy trình đóng bao Master Bag và niêm phong kẹp chì seal. |
| 3 | **[Chuyen_De_2_Quy_Chuan_Ma_Van_Don_Tem_Nhiet_Va_Routing_Code.docx](file:///d:/My_Project/Logistics_research_project/documents/Chuyen_De_2_Quy_Chuan_Ma_Van_Don_Tem_Nhiet_Va_Routing_Code.docx)** | Word (.docx) | v1.0 | **Báo Cáo Chuyên Đề 2**: Nghiên cứu quy chuẩn bưu chính QCVN 1:2015/BTTTT, cấu trúc Tracking Code RKP..., Barcode Code 128, QR Code, Nền tảng mã bưu chính quốc gia Vpostcode, tem nhãn nhiệt khổ A6 và thuật toán sinh Routing Code 3 cấp phân luồng cửa Chute. |
| 4 | **[Chuyen_De_3_Quan_Ly_Dong_Tien_COD_Doi_Soat_Va_Quy_Che_Chuyen_Hoan.docx](file:///d:/My_Project/Logistics_research_project/documents/Chuyen_De_3_Quan_Ly_Dong_Tien_COD_Doi_Soat_Va_Quy_Che_Chuyen_Hoan.docx)** | Word (.docx) | v1.0 | **Báo Cáo Chuyên Đề 3**: Nghiên cứu quản trị dòng tiền thu hộ COD, thanh toán VietQR NAPAS 247, quy trình bưu tá quyết toán ca, đối soát cấn trừ ví Shop, quy chế phát thất bại tối đa 3 lần và cỗ máy trạng thái chuyển hoàn tự động trừ ví shop/thu tiền mặt. |
| 5 | **[Chuyen_De_4_Quan_Tri_Nhan_Su_Va_Dong_Co_Tinh_Luong_3P_Logistics.docx](file:///d:/My_Project/Logistics_research_project/documents/Chuyen_De_4_Quan_Tri_Nhan_Su_Va_Dong_Co_Tinh_Luong_3P_Logistics.docx)** | Word (.docx) | v1.0 | **Báo Cáo Chuyên Đề 4**: Nghiên cứu công nghệ chấm công FaceID nhận diện khuôn mặt kết hợp định vị Geofence GPS, mô hình lương 3P (P1 Vị trí + P2 Sản lượng + P3 Hiệu suất KPI SLA) và ứng dụng Spring AI 2.0 tự động sinh báo cáo giải trình lương minh bạch. |
| 6 | **[Tai_Lieu_Dac_Ta_SRS.docx](file:///d:/My_Project/Logistics_research_project/documents/Tai_Lieu_Dac_Ta_SRS.docx)** | Word (.docx) | v3.0 | **Tài liệu Đặc tả Yêu cầu Phần mềm (SRS)** hoàn chỉnh chuẩn doanh nghiệp (bìa, mục lục, bảng biểu, sơ đồ nghiệp vụ chuẩn IEEE 830 / ISO 29148). |
| 7 | **[Ke_Hoach_Nghien_Cuu_Va_Trien_Khai_Logistics_4_Tuan_DETAILS.xlsx](file:///d:/My_Project/Logistics_research_project/documents/Ke_Hoach_Nghien_Cuu_Va_Trien_Khai_Logistics_4_Tuan_DETAILS.xlsx)** | Excel (.xlsx) | v3.0 - DETAILS | **File Sheet Kế hoạch Nghiên cứu & Triển khai Logistics 4 tuần (BẢN CHI TIẾT ĐẦY ĐỦ - DETAILS)**: Gồm 7 sheet chi tiết chuyên sâu: Executive Roadmap, Tuần 1 khảo sát chi tiết từng ngày kèm link Viettel Post & văn bản pháp luật, Tuần 2 thiết kế chi tiết 38 Entity CSDL & logic nghiệp vụ, Tuần 3 lập trình phát triển & test E2E, Tuần 4 DevOps Production, Ma trận phân công RACI & KPI, Danh mục 9 nguồn tư liệu chính thức. |
| 8 | **[Ke_Hoach_Nghien_Cuu_Va_Trien_Khai_Logistics_4_Tuan.xlsx](file:///d:/My_Project/Logistics_research_project/documents/Ke_Hoach_Nghien_Cuu_Va_Trien_Khai_Logistics_4_Tuan.xlsx)** | Excel (.xlsx) | v3.0 - SUMMARY | **File Sheet Kế hoạch Nghiên cứu Logistics 4 tuần (BẢN TỔNG QUÁT GẠCH ĐẦU DÒNG)**: Gồm 6 sheet tóm tắt các gạch đầu dòng công việc trọng tâm, chuẩn nhận diện màu sắc bưu chính. |
| 9 | **[Ke_Hoach_Nghien_Cuu_Logistics_4_Tuan.md](file:///d:/My_Project/Logistics_research_project/documents/Ke_Hoach_Nghien_Cuu_Logistics_4_Tuan.md)** | Markdown | v3.0 | Bản kế hoạch nghiên cứu 4 tuần trình bày theo các gạch đầu dòng công việc, tổng hợp chi tiết toàn bộ các đường link tài liệu tham khảo chính thức của Viettel Post. |
| 10 | **[SRS_Rikkei_Post.md](file:///d:/My_Project/Logistics_research_project/documents/SRS_Rikkei_Post.md)** | Markdown | v3.0 | Đặc tả yêu cầu phần mềm chi tiết: 7 phân hệ cốt lõi, mô hình Hub-and-Spoke 3 chặng, quy trình 3 lần giao thất bại & chuyển hoàn thu cước shop/tiền mặt shipper, quản lý bao tải WMS & kẹp chì seal, lệnh điều vận xe tải TMS DO với WebSocket real-time, Dashboard kế toán 100% Real DB và trợ lý AI giải trình lương 3P. |
| 11 | **[Architecture_Design_Rikkei_Post.md](file:///d:/My_Project/Logistics_research_project/documents/Architecture_Design_Rikkei_Post.md)** | Markdown | v3.0 | Thiết kế kiến trúc hệ thống tổng thể: Event-Driven Kafka & WebSocket STOMP, Code-First ORM Hibernate, Frontend React.lazy Code Splitting, Leaflet GIS Map, Singleton AudioContext, PayOS Open API và Spring AI 2.0. |
| 12 | **[Data_Model_ERD_Rikkei_Post.md](file:///d:/My_Project/Logistics_research_project/documents/Data_Model_ERD_Rikkei_Post.md)** | Markdown | v3.0 | Sơ đồ quan hệ thực thể (Mermaid ERD) và đặc tả chi tiết 38 Entity Code-First, quan hệ Many-to-Many `user_role`, danh mục các trường dữ liệu và chiến lược đánh chỉ mục hiệu năng (Composite Indexes). |
| 13 | **[init_db.sql](file:///d:/My_Project/Logistics_research_project/documents/init_db.sql)** | SQL Script | v3.0 | Kịch bản DDL khởi tạo toàn bộ CSDL PostgreSQL 15+, bao gồm các bảng, khóa chính, khóa ngoại, ràng buộc toàn vẹn, các chỉ mục tối ưu hoá và dữ liệu mẫu (Seed Data) cho tài khoản các vai trò, kho bãi, xe tải, giá cước và ví shop. |
| 14 | **[Sprint_Plan_Rikkei_Post.md](file:///d:/My_Project/Logistics_research_project/documents/Sprint_Plan_Rikkei_Post.md)** | Markdown | v3.0 | Kế hoạch và nhật ký nghiệm thu 7 Sprints (35 User Stories, 260 Story Points) do tác giả Nguyễn Công Hưởng độc lập phát triển và hoàn thiện 100%. |
| 15 | **[Data_Backup_And_Disaster_Recovery_Strategy.md](file:///d:/My_Project/Logistics_research_project/documents/Data_Backup_And_Disaster_Recovery_Strategy.md)** | Markdown | v2.0 | Chiến lược sao lưu và phục hồi thảm họa dữ liệu: RPO < 1 giờ, RTO < 15 phút, sao lưu tự động hàng ngày qua `pg_dump` và đồng bộ Cloudflare R2 miễn phí qua Rclone. |

---

## 2. TỔNG HỢP CÁC BÁO CÁO NGHIÊN CỨU THỰC TẾ TUẦN 1 (ĐỊNH DẠNG .DOCX)

Toàn bộ kết quả nghiên cứu tuần 1 theo mô hình Viettel Post đã được văn bản hóa thành **5 tệp tin Word (.docx)** chuyên nghiệp:

1. **[Bao_Cao_Tong_Hop_Nghien_Cuu_Thuc_Te_Viettel_Post_Tuan_1.docx](file:///d:/My_Project/Logistics_research_project/documents/Bao_Cao_Tong_Hop_Nghien_Cuu_Thuc_Te_Viettel_Post_Tuan_1.docx)** *(45.2 KB)*:
   - Báo cáo tổng hợp bao quát toàn bộ 8 chương nghiên cứu thực tế, tích hợp bảng biểu, sơ đồ luồng bưu gửi, quy chuẩn kỹ thuật và trích dẫn 8 tài liệu tham khảo chính thức của Viettel Post và cơ quan quản lý.
2. **[Chuyen_De_1_Mang_Luoi_Hub_Spoke_Va_Cong_Nghe_Chia_Chon_Mega_Hub.docx](file:///d:/My_Project/Logistics_research_project/documents/Chuyen_De_1_Mang_Luoi_Hub_Spoke_Va_Cong_Nghe_Chia_Chon_Mega_Hub.docx)** *(41.4 KB)*:
   - Nghiên cứu chi tiết cấu trúc mạng lưới Hub-and-Spoke 3 chặng, nguyên lý băng chuyền Cross-belt Sorter (30.000 kiện/h), Matrix Sorter, hệ thống cân đo thể tích DWS, robot tự hành AGV, quy trình đóng bao tải Master Bag và niêm phong kẹp chì seal.
3. **[Chuyen_De_2_Quy_Chuan_Ma_Van_Don_Tem_Nhiet_Va_Routing_Code.docx](file:///d:/My_Project/Logistics_research_project/documents/Chuyen_De_2_Quy_Chuan_Ma_Van_Don_Tem_Nhiet_Va_Routing_Code.docx)** *(40.6 KB)*:
   - Nghiên cứu quy chuẩn bưu gửi QCVN 1:2015/BTTTT, cấu trúc sinh mã Tracking Code RKP..., Barcode 1D Code 128, mã QR Code, tiêu chuẩn tem in nhiệt A6 và thuật toán sinh Routing Code 3 cấp phân luồng cửa Chute.
4. **[Chuyen_De_3_Quan_Ly_Dong_Tien_COD_Doi_Soat_Va_Quy_Che_Chuyen_Hoan.docx](file:///d:/My_Project/Logistics_research_project/documents/Chuyen_De_3_Quan_Ly_Dong_Tien_COD_Doi_Soat_Va_Quy_Che_Chuyen_Hoan.docx)** *(40.9 KB)*:
   - Nghiên cứu quản trị dòng tiền COD, thanh toán VietQR động NAPAS 247, quy định bưu tá quyết toán ca, chu kỳ đối soát cấn trừ ví Shop, quy chế phát thất bại tối đa 3 lần và cỗ máy trạng thái chuyển hoàn tự động trừ ví shop/thu tiền mặt.
5. **[Chuyen_De_4_Quan_Tri_Nhan_Su_Va_Dong_Co_Tinh_Luong_3P_Logistics.docx](file:///d:/My_Project/Logistics_research_project/documents/Chuyen_De_4_Quan_Tri_Nhan_Su_Va_Dong_Co_Tinh_Luong_3P_Logistics.docx)** *(40.7 KB)*:
   - Nghiên cứu công nghệ chấm công FaceID kết hợp định vị GPS Geofence, mô hình lương 3P (Position - Production - Performance) và ứng dụng Spring AI 2.0 tự động sinh báo cáo giải trình minh bạch.

---

*Hồ sơ tài liệu được biên soạn và bảo chứng bởi:*
**Nguyễn Công Hưởng** *(Solo Fullstack Lead, Microservices & AI Architect)*
