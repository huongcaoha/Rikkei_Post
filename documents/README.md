# DANH MỤC TÀI LIỆU KỸ THUẬT DỰ ÁN RIKKEI_POST (`documents/`)

Thư mục này lưu trữ bộ tài liệu đặc tả nghiệp vụ, kiến trúc vi dịch vụ, thiết kế cơ sở dữ liệu và chiến lược an toàn dữ liệu phiên bản mới nhất (**v4.0 — Unified Hub-and-Spoke & Instant Delivery Release**) của dự án **Rikkei_Post**:

1. 📘 **[SRS_Rikkei_Post.md](./SRS_Rikkei_Post.md)** — Tài liệu Đặc tả Yêu cầu Phần mềm toàn diện (13+ vai trò RBAC, OMS, WMS, TMS, Go Dispatch Hỏa tốc, Mobile Driver App, Ví PayOS, Lương 3P, Khiếu nại `ROLE_SUPPORT` & 6 luồng AI/RAG).
2. 📙 **[Tai_Lieu_Dac_Ta_SRS.docx](./Tai_Lieu_Dac_Ta_SRS.docx)** — Bản xuất Word (`.docx`) chính thức phục vụ in ấn, lưu trữ và bàn giao khách hàng/lãnh đạo.
3. 🏛️ **[Architecture_Design_Rikkei_Post.md](./Architecture_Design_Rikkei_Post.md)** — Tài liệu Thiết kế Kiến trúc Polyglot Microservices (Java 21 Spring Boot + Go 1.23 Dispatch + React Web + Expo Mobile + Redis GEO + Khóa bi quan 2 lớp + Kafka KRaft + WebSocket).
4. 🗄️ **[Data_Model_ERD_Rikkei_Post.md](./Data_Model_ERD_Rikkei_Post.md)** — Đặc tả CSDL Code-First ORM gồm đầy đủ **56 thực thể JPA**, sơ đồ ERD Mermaid, máy trạng thái và chiến lược chỉ mục/khóa giao dịch.
5. 🛡️ **[Data_Backup_And_Disaster_Recovery_Strategy.md](./Data_Backup_And_Disaster_Recovery_Strategy.md)** — Chiến lược lưu trữ đa phương tiện Cloudinary & sao lưu tự động CSDL lên Cloudflare R2 (`0đ` phí băng thông chiều ra).
