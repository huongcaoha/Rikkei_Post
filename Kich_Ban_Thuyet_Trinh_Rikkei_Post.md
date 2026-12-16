# KỊCH BẢN THUYẾT TRÌNH BÁO CÁO NGHIÊN CỨU & TRIỂN KHAI DỰ ÁN RIKKEI_POST (1 THÁNG)

> **Tài liệu đồng bộ 1-1 với bộ slide offline:** `Bao_Cao_Ket_Qua_Nghien_Cuu_Rikkei_Post.html` (`16` Slides)  
> **Đối tượng báo cáo:** Ban Lãnh đạo  
> **Người trình bày:** Nguyễn Công Hưởng — Solo Fullstack Lead, Microservices & AI Architect  
> **Phạm vi dữ liệu:** Tổng hợp trực tiếp từ mã nguồn, báo cáo nghiên cứu và kết quả kiểm chứng trong workspace `d:\My_Project\Logistics_research_project`

---

## THÔNG TIN TỔNG QUAN BUỔI BÁO CÁO

| Hạng mục | Thông tin chi tiết |
| :--- | :--- |
| **Tên dự án** | **Rikkei_Post** — Nền tảng Quản lý Bưu chính & Chuyển phát nhanh Thông minh |
| **Người thực hiện & Trình bày** | **Nguyễn Công Hưởng** (Solo Fullstack Lead, Microservices & AI Architect) |
| **Đối tượng tiếp nhận** | **Ban Lãnh đạo** |
| **Chu kỳ nghiên cứu & triển khai** | **20/11/2026 – 15/12/2026** (`45` Git commits trên nhánh `main`: `0e186b3` → `5b5e54a`) |
| **Quy mô bộ slide & thời lượng** | **16 Slides** — **28.0 phút trình bày + 10.0 phút Q&A** (Tổng **~38 phút**) |
| **Môi trường Production đã triển khai** | `huongcaoha.site` (Đóng gói Docker Compose `8` services, CI/CD GitHub Actions) |

---

## BẢNG PHÂN BỔ THỜI GIAN TOÀN BUỔI BÁO CÁO (16 SLIDES — 28.0 PHÚT)

| Slide | Tiêu đề Slide (Khớp 1-1 với bộ Slide HTML) | Thời lượng | Trọng tâm thông điệp |
| :---: | :--- | :---: | :--- |
| **1** | **Rikkei_Post: Báo cáo Kết quả Nghiên cứu & Triển khai (1 Tháng)** | `1.0 phút` | Chào mừng, định vị dự án và 4 chỉ số quy mô tổng thể |
| **2** | **Bối cảnh Nghiên cứu & Lộ trình 4 Tuần (45 Commits)** | `1.5 phút` | Chuẩn tham chiếu Viettel Post, QCVN và nhịp độ 4 tuần |
| **3** | **Phân tích Hiện trạng (As-Is) vs. Giải pháp Số hóa (To-Be)** | `1.5 phút` | Giải quyết 6 điểm nghẽn vận hành rời rạc bằng nền tảng hợp nhất |
| **4** | **Kiến trúc Tổng thể & Hạ tầng Container Tinh gọn** | `2.0 phút` | Stack Java 21 / Spring Boot 3.3.5 / React 18.3.1 & Docker 8 services |
| **5** | **Mạng lưới Hub-and-Spoke 3 Chặng & Dữ liệu Hành chính Chuẩn** | `1.5 phút` | Topology 3 tầng vùng–tỉnh–bưu cục & 34 tỉnh/3.321 xã phường |
| **6** | **Phân hệ OMS: Tạo đơn, Định giá Động & Tem nhãn Nhiệt A6** | `2.0 phút` | Công thức thể tích, 4 vùng cước, tem A6 & 5 Open API TMĐT |
| **7** | **Quản lý Kho WMS & Điều vận Xe tải TMS Real-time** | `2.0 phút` | Quét Inbound `<80ms`, khóa Seal MasterBag & khóa hoàn thành DO 100% |
| **8** | **Last-Mile Shipper, POD Điện tử, PayOS VietQR & Hoàn hàng 3 Lượt** | `2.0 phút` | Mobile 4 tab, POD OTP/GPS, VietQR NAPAS 247 & hoàn hàng 3 lượt |
| **9** | **Quản trị Vật tư, Tuyến đường Chuyên biệt & Phân quyền 12 Vai trò** | `1.5 phút` | Kho vật tư, thu hồi thiết bị, tách tuyến xe máy/tải & RBAC 12 vai trò |
| **10** | **Tài chính Kế toán 100% Real DB & Kiểm duyệt Rút tiền** | `2.0 phút` | Tách bạch quỹ COD vs doanh thu, báo cáo Ngày/Tháng/Năm & hoàn ví idempotent |
| **11** | **Nhân sự Chấm công FaceID + GPS & Động cơ Lương 3P Tự động** | `2.0 phút` | FaceID `dHash+NCC+PixelDiff >= 70%`, Geofence `800m` & chi lương 3P vào ví |
| **12** | **Hệ sinh thái 6 Ứng dụng AI Thực dụng & An ninh LLM** | `2.5 phút` | 6 luồng AI thực chiến, Guardrails chống Injection & Multi-LLM Fallback |
| **13** | **Cloud Storage, CDN & Chiến lược Sao lưu Phục hồi Thảm họa (R2)** | `1.5 phút` | Cron `01:00 AM`, AWS SigV4 đẩy Cloudflare R2 `0đ` egress, `RPO < 1h`, `RTO < 15m` |
| **14** | **Kiểm toán SonarQube, Chất lượng Mã nguồn & Kết quả Thực nghiệm** | `2.0 phút` | SonarQube `28→0` Bugs, `9→0` Vulnerabilities, `52/52` JUnit PASS, Vite & E2E |
| **15** | **Tự đánh giá Trung thực: Hạn chế Còn tồn tại & Hiện trạng Chi phí** | `1.5 phút` | 4 điểm cần nâng cấp minh bạch & so sánh `0đ` R&D vs dự toán Pilot |
| **16** | **Kế hoạch Kỳ tới & Kiến nghị Ban Lãnh đạo** | `1.5 phút` | 5 sản phẩm cam kết kỳ tới & 3 kiến nghị phê duyệt từ Ban Lãnh đạo |
| **—** | **Tổng thời lượng trình bày (chưa gồm 10 phút Q&A)** | **`28.0 phút`** | **Đồng bộ 100% với Slide Deck & Speaker Notes** |

---

## CHI TIẾT KỊCH BẢN THUYẾT TRÌNH TỪNG SLIDE (SLIDE 01 → SLIDE 16)

---

### Slide 1: Rikkei_Post: Báo cáo Kết quả Nghiên cứu & Triển khai (1 Tháng)

- **Thời lượng dự kiến:** `1.0 phút`
- **Mục tiêu thông điệp (Key Takeaway):** Khẳng định trong đúng 1 tháng nghiên cứu và phát triển độc lập (`20/11/2026 – 15/12/2026`), dự án **Rikkei_Post** đã đi trọn vẹn từ khảo sát nghiệp vụ bưu chính đến một hệ thống phần mềm chạy thực tế trên Production (`huongcaoha.site`) với quy mô kỹ thuật được kiểm chứng đầy đủ.

#### Lời dẫn thuyết trình chi tiết (Verbatim Speaking Script)
> "Kính thưa Ban Lãnh đạo,
>
> Hôm nay tôi xin phép báo cáo kết quả nghiên cứu và triển khai thực tế dự án **Rikkei_Post — Nền tảng Quản lý Bưu chính & Chuyển phát nhanh Thông minh** sau 1 tháng thực hiện, từ ngày 20/11 đến ngày 15/12/2026.
>
> Điểm cốt lõi tôi muốn nhấn mạnh ngay ở phần mở đầu là: **Rikkei_Post** không dừng lại ở một bản mô hình lý thuyết hay giao diện trình diễn tĩnh. Sau 1 tháng làm việc liên tục, dự án đã hoàn thiện cả hai trụ cột: thứ nhất là **bộ tri thức nghiên cứu, đặc tả và chuẩn hóa nghiệp vụ** bám sát mô hình vận hành bưu chính thực tế; và thứ hai là **một hệ thống phần mềm khép kín đã triển khai lên môi trường Production** tại địa chỉ `huongcaoha.site`.
>
> Chỉ trong 4 tuần, nền tảng đạt quy mô **49 thực thể cơ sở dữ liệu (JPA Entities)**, **32 REST Controllers**, **38 trang giao diện** phân tách theo vai trò, và đã vượt qua **52/52 ca kiểm thử tự động JUnit** với tỷ lệ thành công **100%** được ghi nhận vào ngày 15/12/2026."

#### Ghi chú trình chiếu & Điểm nhấn thị giác (Visual Cue)
- Mở **Slide 1** ở chế độ toàn màn hình (`F`).
- Hướng ánh nhìn của Ban Lãnh đạo vào **4 thẻ KPI Hero** nổi bật ở trung tâm slide: `49 Entities`, `32 Controllers`, `38 Pages`, `52/52 Tests PASS`.
- Chỉ nhẹ vào thông tin chu kỳ `20/11 – 15/12/2026` và tên miền triển khai thực tế `huongcaoha.site`.

#### Câu chuyển tiếp (Transition)
> "Để Ban Lãnh đạo thấy rõ cách khối lượng công việc này được tổ chức trong 1 tháng, tôi xin chuyển sang Slide 2 để trình bày bối cảnh nghiên cứu và lộ trình 4 tuần."

---

### Slide 2: Bối cảnh Nghiên cứu & Lộ trình 4 Tuần (45 Commits)

- **Thời lượng dự kiến:** `1.5 phút`
- **Mục tiêu thông điệp (Key Takeaway):** Chứng minh tính kỷ luật, chuẩn mực ngành bưu chính Việt Nam và tiến độ phát triển thực tế qua lịch sử `45` git commits trong 4 tuần.

#### Lời dẫn thuyết trình chi tiết (Verbatim Speaking Script)
> "Kính thưa Ban Lãnh đạo, để thiết kế đúng bài toán chuyển phát nhanh tại Việt Nam ngay từ ngày đầu, tôi lựa chọn nghiên cứu đối chiếu trực tiếp mô hình vận hành của **Viettel Post (VTP)** kết hợp với các quy chuẩn quốc gia bắt buộc như **QCVN 1:2015/BTTTT**, hệ thống mã bưu chính **Vpostcode** và **Thông tư 22/2017/TT-BTTTT**.
>
> Toàn bộ quá trình 1 tháng được chia làm 4 chặng rất rõ ràng với **45 Git commits** trên nhánh `main`, từ commit khởi tạo `0e186b3` ngày 23/11 đến commit hoàn thiện cấu hình Docker `5b5e54a` ngày 15/12/2026:
> - **Tuần 1 (đến 27/11):** Tập trung khảo sát nghiệp vụ, hoàn thành 5 báo cáo chuyên đề Word, tài liệu đặc tả SRS, thiết kế kiến trúc, sơ đồ ERD, `init_db.sql` và 7 luồng nghiệp vụ chuẩn.
> - **Tuần 2 (đến 02/12):** Dồn lực lập trình Fullstack từ lõi OMS/WMS/TMS đến tài chính, tích hợp PayOS, Cloudflare R2, hệ sinh thái AI/RAG và đóng gói bộ 9 báo cáo nghiên cứu kèm bản PDF tổng hợp 24 trang.
> - **Tuần 3 & 4 (03/12 – 15/12):** Mở rộng Dashboard quản trị theo vai trò, nâng cấp phân hệ kiểm duyệt rút tiền cho Kế toán, thực hiện kiểm toán chất lượng mã nguồn bằng SonarQube tại commit `df6c6dc`, xuất bản báo cáo Tuần 3 và xác minh toàn bộ hệ thống kiểm thử."

#### Ghi chú trình chiếu & Điểm nhấn thị giác (Visual Cue)
- Chỉ dọc theo **biểu đồ SVG Timeline 4 Tuần** từ trái sang phải (Khảo sát → Đặc tả SRS/ERD → Fullstack & AI → SonarQube & Production).
- Nhấn mạnh thẻ mốc **`45` Commits** và các chuẩn ngành (`Viettel Post`, `QCVN 1:2015/BTTTT`, `Vpostcode`, `Thông tư 22/2017/TT-BTTTT`).

#### Câu chuyển tiếp (Transition)
> "Từ nền tảng khảo sát đó, câu hỏi đầu tiên đặt ra là: quy trình truyền thống đang vướng ở đâu và Rikkei_Post giải quyết cụ thể những điểm nghẽn nào? Xin mời Ban Lãnh đạo xem bảng đối chiếu tại Slide 3."

---

### Slide 3: Phân tích Hiện trạng (As-Is) vs. Giải pháp Số hóa (To-Be)

- **Thời lượng dự kiến:** `1.5 phút`
- **Mục tiêu thông điệp (Key Takeaway):** Thể hiện rõ giá trị chuyển đổi số thực chất: biến 6 điểm đứt gãy rời rạc (Excel, Zalo, bảng kê giấy, đối soát chậm) thành một dòng chảy dữ liệu thời gian thực có khóa kiểm soát.

#### Lời dẫn thuyết trình chi tiết (Verbatim Speaking Script)
> "Khi khảo sát quy trình truyền thống **As-Is** tại các bưu cục và đơn vị chuyển phát quy mô vừa và nhỏ, tôi nhận thấy 6 điểm nghẽn lớn gây thất thoát chi phí và rủi ro vận hành — được trình bày ở cột bên trái, đối chiếu trực tiếp với giải pháp **To-Be** của Rikkei_Post ở cột bên phải:
> 1. **Tiếp nhận đơn:** Trước đây Shop gửi Excel hoặc nhắn Zalo dễ sai cước thể tích; nay Rikkei_Post tự động tính trọng lượng quy đổi, gán Routing Code 3 cấp và mở Open API cho sàn thương mại điện tử.
> 2. **Khai thác kho WMS:** Trước đây đóng bao dán giấy tay không có niêm phong số; nay mỗi bao `MasterBag` đều có mã `Seal` kẹp chì khóa chỉnh sửa và tem A6.
> 3. **Điều vận TMS:** Thay cho bảng kê giấy không có trạng thái trực tuyến, hệ thống đồng bộ WebSocket STOMP thời gian thực và khóa cứng không cho tài xế kết thúc chuyến nếu kho đích chưa quét đủ 100% số bao.
> 4. **Giao hàng Last-Mile:** Thay vì tự sắp tuyến thủ công và nhắn Zalo khi giao lỗi, Shipper có thuật toán tối ưu tuyến VRP, ảnh POD đóng dấu GPS và cơ chế tự động chuyển hoàn sau 3 lượt thất bại.
> 5. **Tài chính COD & Lương 3P:** Thay vì đối soát Excel cuối tuần và chuyển khoản tay, kế toán tách bạch tiền thu hộ COD với doanh thu thật và duyệt chi lương 3P tự động vào ví nhân viên.
> 6. **An toàn dữ liệu:** Thay vì sao lưu cục bộ dễ mất trắng khi hỏng server, hệ thống tự động nén, băm SHA-256 và đẩy lên Cloudflare R2."

#### Ghi chú trình chiếu & Điểm nhấn thị giác (Visual Cue)
- Rà tay theo **bảng đối chiếu 2 cột (As-Is bên trái vs. To-Be bên phải)** gồm 6 hàng điểm nghẽn.
- Nhấn mạnh cụm từ khóa hành động ở cột To-Be: **Seal khóa số**, **Khóa 100% bao đích**, **Hoàn 3 lượt**, **Real DB & Ví**, **R2 Offsite**.

#### Câu chuyển tiếp (Transition)
> "Để gánh trọn vẹn 6 chuyển đổi nghiệp vụ này một cách ổn định và tiết kiệm tài nguyên hạ tầng, kiến trúc hệ thống đã được thiết kế như thế nào? Tôi xin trình bày tại Slide 4."

---

### Slide 4: Kiến trúc Tổng thể & Hạ tầng Container Tinh gọn

- **Thời lượng dự kiến:** `2.0 phút`
- **Mục tiêu thông điệp (Key Takeaway):** Làm rõ sự lựa chọn công nghệ thực tế, ổn định (Java 21 + Spring Boot 3.3.5 + React 18.3.1) và kiến trúc Docker Compose 8 dịch vụ gọn nhẹ (`650m` RAM giới hạn cho Backend, Kafka KRaft không cần Zookeeper).

#### Lời dẫn thuyết trình chi tiết (Verbatim Speaking Script)
> "Kính thưa Ban Lãnh đạo, trên Slide 4 là kiến trúc 4 tầng thực tế đang vận hành của **Rikkei_Post**, được truy xuất trực tiếp từ `backend/build.gradle`, `frontend/package.json` và `docker-compose.yml`:
> - **Tầng Giao diện (Frontend):** Xây dựng bằng **React 18.3.1**, **TypeScript 5.4.5**, **Vite 5.2.13**, **Ant Design 5.18.0** và **Tailwind CSS 3.4.4**; tích hợp bản đồ số **Leaflet 1.9.4**, quét mã camera **`html5-qrcode 2.3.8`**, sinh mã vạch **`JsBarcode`** và giao tiếp thời gian thực qua **`@stomp/stompjs`**.
> - **Tầng Nghiệp vụ (Backend):** Chạy **Java 21 LTS** trên **Spring Boot 3.3.5** và **Gradle 8.14.3**. Bảo mật xác thực dùng JWT Stateless `jjwt 0.12.5`, kết hợp `RateLimitingFilter` và WebSocket STOMP tại `/ws-logistics`.
> - **Tầng Dữ liệu & Bất đồng bộ:** Dùng **PostgreSQL 15** với HikariCP pool 20 kết nối, **Redis 7** làm Cache và Distributed Lock, cùng **Apache Kafka 3.8.0 chế độ KRaft** giúp loại bỏ hoàn toàn Zookeeper để tiết kiệm bộ nhớ.
> - **Tầng Tích hợp Ngoài:** Kết nối trực tiếp **PayOS Java SDK 2.0.1** (VietQR), **Cloudinary**, **Cloudflare R2** (qua AWS Signature V4 tự cài đặt), **Spring Mail** và tầng **Multi-LLM REST**.
>
> Toàn bộ hạ tầng được đóng gói trong **Docker Compose 8 dịch vụ** — gồm 6 container hạ tầng và 2 container ứng dụng, trong đó container `backend` được giới hạn chặt ở mức **`650 MB` RAM** (`-Xmx512M`) và `frontend` Nginx ở **`100 MB` RAM**, cho phép triển khai linh hoạt ngay trên VPS chi phí thấp qua pipeline CI/CD GitHub Actions."

#### Ghi chú trình chiếu & Điểm nhấn thị giác (Visual Cue)
- Chỉ lần lượt từ trên xuống dưới theo **Sơ đồ SVG Kiến trúc 4 Tầng** (Frontend → Backend → Data/Kafka KRaft → External Services).
- Nhấn vào khối **Docker Compose `8` Services** và các thông số giới hạn bộ nhớ (`backend: 650m`, `frontend: 100m`, `Kafka 3.8.0 KRaft — Zero Zookeeper`).

#### Câu chuyển tiếp (Transition)
> "Trên nền tảng kiến trúc kỹ thuật đó, bài toán đầu tiên cần chuẩn hóa là cấu trúc mạng lưới bưu cục và dữ liệu địa giới hành chính. Mời Ban Lãnh đạo theo dõi Slide 5."

---

### Slide 5: Mạng lưới Hub-and-Spoke 3 Chặng & Dữ liệu Hành chính Chuẩn

- **Thời lượng dự kiến:** `1.5 phút`
- **Mục tiêu thông điệp (Key Takeaway):** Khẳng định dữ liệu mạng lưới vận hành và bản đồ hành chính của Rikkei_Post đã được chuẩn hóa ở mức độ dữ liệu thực tế toàn quốc (`34` Tỉnh/Thành và `3.321` Xã/Phường).

#### Lời dẫn thuyết trình chi tiết (Verbatim Speaking Script)
> "Kính thưa Ban Lãnh đạo, đúng theo chuẩn vận hành chuyển phát nhanh toàn trình, Rikkei_Post mô hình hóa mạng lưới **Hub-and-Spoke 3 chặng** xuyên suốt từ Bắc vào Nam:
> - **Chặng 1 — Bưu cục Phát sinh (Spoke Post Offices):** Nơi tiếp nhận đơn từ Shop và phát hàng Last-Mile, được khởi tạo sẵn tại các điểm trọng yếu như Cầu Giấy, Hai Bà Trưng (Hà Nội), Hải Châu (Đà Nẵng), Bến Nghé Quận 1, Tân Bình (TP.HCM) và Ninh Kiều (Cần Thơ).
> - **Chặng 2 — Kho Trung chuyển Tỉnh (Provincial Hubs):** Gom và điều tiết hàng cấp vùng như Quang Minh (Hà Nội), Hòa Khánh (Đà Nẵng), Tân Bình (TP.HCM) và Trà Nóc (Cần Thơ).
> - **Chặng 3 — Đại Trung tâm Vùng (Regional Mega Hubs):** Gồm 3 đầu mối công suất lớn là **Sóc Sơn** (Miền Bắc — sức chứa 300.000 kiện), **Hòa Khánh** (Miền Trung — 200.000 kiện) và **Sóng Thần** (Miền Nam — 350.000 kiện), cùng đội xe mẫu từ `1.25 tấn` đến `8 tấn`.
>
> Đặc biệt, toàn bộ hệ thống định tuyến và tính cước chạy trên bộ dữ liệu hành chính chuẩn gồm **34 Tỉnh/Thành phố** và **3.321 Xã/Phường** nạp tự động từ `provinces_34.json` và `wards_3321.json` trong `DataInitializer`, bảo đảm tính đồng nhất tuyệt đối từ khâu tạo đơn đến báo cáo vùng."

#### Ghi chú trình chiếu & Điểm nhấn thị giác (Visual Cue)
- Chỉ vào **Sơ đồ SVG Hình chữ S mạng lưới Việt Nam** kết nối 3 Mega Hubs (`Sóc Sơn 300k` ↔ `Hòa Khánh 200k` ↔ `Sóng Thần 350k`) tỏa xuống các Provincial Hubs và Spoke Post Offices.
- Đọc nhấn mạnh 2 huy hiệu dữ liệu: **`34` Tỉnh/Thành phố** và **`3.321` Xã/Phường**.

#### Câu chuyển tiếp (Transition)
> "Khi mạng lưới và địa giới đã chuẩn hóa, đơn hàng được khởi tạo và định giá như thế nào? Tôi xin đi vào phân hệ đầu tiên của chuỗi vận hành: Phân hệ OMS tại Slide 6."

---

### Slide 6: Phân hệ OMS: Tạo đơn, Định giá Động & Tem nhãn Nhiệt A6

- **Thời lượng dự kiến:** `2.0 phút`
- **Mục tiêu thông điệp (Key Takeaway):** Làm rõ tính chính xác và minh bạch trong định giá cước (chống thất thu cước hàng cồng kềnh), tự động hóa phân tuyến và sẵn sàng kết nối sàn thương mại điện tử qua Open API.

#### Lời dẫn thuyết trình chi tiết (Verbatim Speaking Script)
> "Tại phân hệ Quản lý Đơn hàng (**OMS**), ngay khi Shop tạo đơn lẻ, nhập hàng loạt bằng file **Excel (`xlsx`)** hoặc đồng bộ qua Open API, hệ thống thực thi tự động 4 cơ chế nghiệp vụ cốt lõi:
>
> Thứ nhất là **Định giá động chống thất thu thể tích**: trọng lượng tính cước luôn lấy giá trị lớn hơn giữa cân nặng thực tế và trọng lượng quy đổi $(D \times R \times C) / 6000$. Cước được tính theo **4 vùng địa lý**: Nội tỉnh (`16.000đ` / 500g đầu gói Tiêu chuẩn), Nội vùng (`26.000đ`), Liên vùng gần (`32.000đ`) và Liên vùng xa (`38.000đ`); gói Hỏa tốc từ `24.000đ` đến `49.000đ`. Ngoài ra, `PricingPolicy` tự động cộng phụ phí hàng cồng kềnh (trên `2.000g`, cạnh dài nhất trên `40cm` hoặc tổng 3 chiều trên `80cm`), bảo hiểm `0,5%` cho đơn trên 1 triệu đồng và miễn phí lấy hàng tận nơi `15.000đ` khi Shop gửi từ `5` đơn trở lên.
>
> Thứ hai là **Mã vận đơn & Tem nhãn nhiệt A6**: hệ thống sinh mã vận đơn `RKP...` duy nhất, tự động gán **Routing Code 3 cấp** và **Chute ID** (cửa chia chọn), xuất bản in **tem nhiệt khổ A6** tích hợp song song mã vạch **Code 128** và **QR Code**.
>
> Thứ ba là **Mở cổng kết nối TMĐT (`EcommerceOpenApiController`)**: cung cấp **5 endpoint** chuẩn hóa dưới đường dẫn `/api/v1/ecommerce/open/*`, trong đó `orders/create`, `tracking/{trackingCode}` và `orders/{trackingCode}/cancel` xác thực bằng `X-API-KEY` cho các sàn đối tác, còn `ping` và `shipping-rate` cho phép kiểm tra kết nối và ước tính cước nhanh. Toàn bộ hành trình đơn được trực quan hóa trên bản đồ **Leaflet GIS**."

#### Ghi chú trình chiếu & Điểm nhấn thị giác (Visual Cue)
- Chỉ vào **công thức tính trọng lượng quy đổi** và bảng **4 vùng giá cước** (`16k–38k` Standard / `24k–49k` Express).
- Hướng mắt Ban Lãnh đạo sang **Mockup Tem nhiệt A6 SVG** bên phải slide (hiển thị rõ `RKP...`, `Routing Code 3 cấp`, `Chute ID`, mã vạch `Code 128` và `QR Code`).

#### Câu chuyển tiếp (Transition)
> "Sau khi đơn hàng được dán tem A6 và rời khỏi tay Shop, toàn bộ kiện hàng sẽ đi vào kho chia chọn và lên xe tải trục. Mời Ban Lãnh đạo chuyển sang Slide 7 để xem cách WMS và TMS kiểm soát chặt chẽ chặng trung chuyển này."

---

### Slide 7: Quản lý Kho WMS & Điều vận Xe tải TMS Real-time

- **Thời lượng dự kiến:** `2.0 phút`
- **Mục tiêu thông điệp (Key Takeaway):** Nhấn mạnh kỷ luật kiểm soát thất thoát tại kho và trên đường vận chuyển bằng công nghệ quét tốc độ cao (`<80ms`), niêm phong `Seal` và khóa cứng điều kiện hoàn thành chuyến xe (`100%` xác nhận tại kho đích).

#### Lời dẫn thuyết trình chi tiết (Verbatim Speaking Script)
> "Kính thưa Ban Lãnh đạo, thất thoát kiện hàng thường xảy ra ở khâu giao nhận giữa kho và xe tải đường dài. Rikkei_Post giải quyết triệt để khâu này bằng chuỗi liên kết chặt chẽ giữa **WMS** và **TMS**:
> - **Tại Kho Chia chọn (WMS):** Nhân viên dùng súng quét USB hoặc camera trình duyệt (`html5-qrcode`) để quét nhập kho với mục tiêu độ trễ dưới **`80ms`**. Trên Frontend, chúng tôi đã xử lý triệt để lỗi kỹ thuật `stale-closure` bằng `useRef` và chuẩn hóa `AudioContext Singleton` để phát tiếng bíp phản hồi tức thì không bị nghẽn âm thanh khi quét liên tục. Các đơn cùng tuyến được gom vào bao tải **`MasterBag`** và niêm phong bằng mã **`Seal` kẹp chì duy nhất** — ngay khi chuyển trạng thái `SEALED`, hệ thống **khóa cứng** không cho phép sửa hay rút đơn ra khỏi bao.
> - **Tại Điều vận Xe tải (TMS):** Điều phối viên tạo lệnh điều vận **`DispatchOrder` (`DO...`)**, quét mã nạp từng bao tải lên xe (`LOADED_ON_TRUCK` → `IN_TRANSIT`). Mọi biến động trạng thái được phát sóng tức thời qua **WebSocket STOMP (`/ws-logistics`)** tới màn hình điều phối và cổng tài xế.
> - **Khóa an toàn 100% tại kho đích:** Một quy tắc kiểm soát rất quan trọng đã được cài cứng và kiểm chứng trong `DispatchServiceTest`: **tài xế tuyệt đối không thể bấm hoàn thành chuyến (`COMPLETE`)** nếu kho đích chưa quét xác nhận đủ **100%** số bao tải (`is_received_at_dest`). Nhờ vậy, không bao giờ xảy ra tình trạng xe báo về bến nhưng hàng vẫn còn sót trên thùng xe hoặc thất lạc dọc đường."

#### Ghi chú trình chiếu & Điểm nhấn thị giác (Visual Cue)
- Di chuyển con trỏ theo **Sơ đồ luồng SVG WMS → TMS** gồm 5 bước nối tiếp: `Inbound (<80ms)` → `MasterBag + Seal (SEALED Lock)` → `DispatchOrder (DO...)` → `STOMP /ws-logistics` → `Destination Scan 100% Lock`.
- Nhấn mạnh điểm nhấn đỏ/xanh ở bước cuối: **Khóa cứng `is_received_at_dest = 100%`**.

#### Câu chuyển tiếp (Transition)
> "Khi bao tải đã cập bến bưu cục phát cuối cùng, trách nhiệm được chuyển giao cho lực lượng Shipper Last-Mile. Xin mời Ban Lãnh đạo theo dõi Slide 8."

---

### Slide 8: Last-Mile Shipper, POD Điện tử, PayOS VietQR & Hoàn hàng 3 Lượt

- **Thời lượng dự kiến:** `2.0 phút`
- **Mục tiêu thông điệp (Key Takeaway):** Cho thấy hệ thống đã khép kín trải nghiệm giao hàng chặng cuối: chống tranh chấp bằng POD đa lớp, thu COD không tiền mặt qua PayOS VietQR và bảo vệ cước hoàn tự động sau 3 lần giao thất bại.

#### Lời dẫn thuyết trình chi tiết (Verbatim Speaking Script)
> "Slide 8 trình bày phân hệ **Shipper Last-Mile**, nơi quyết định trực tiếp trải nghiệm người nhận và dòng tiền COD về công ty:
> - **Giao diện Mobile Web tối ưu thao tác hiện trường:** Gồm 4 tab trực quan: *Lấy hàng*, *Đang giao*, *Đã xong* và *Lấy đơn trả shop*.
> - **Chứng từ giao hàng điện tử (POD) chống chối bỏ:** Khi giao thành công, Shipper bắt buộc thu thập **ảnh chụp hiện trường có đóng dấu Watermark GPS + thời gian**, **chữ ký số** của người nhận, và đặc biệt đối với các đơn hàng giá trị cao trên **`2.000.000 VNĐ`**, hệ thống yêu cầu xác thực thêm mã **OTP 6 chữ số** mới cho phép hoàn tất giao hàng.
> - **Thanh toán VietQR động qua PayOS (`SDK 2.0.1`):** Người nhận có thể quét mã **VietQR chuẩn NAPAS 247** sinh động theo từng đơn hàng để chuyển khoản COD trực tiếp, giảm rủi ro Shipper giữ quá nhiều tiền mặt và hỗ trợ chốt ca tức thì.
> - **Máy trạng thái Hoàn hàng 3 lượt:** Nếu giao không thành công, ở **lượt 1 và lượt 2**, bưu tá bắt buộc chụp ảnh có tọa độ GPS để đưa hàng về lưu bưu cục phát lại. Ngay tại **lượt thất bại thứ 3**, hệ thống tự động chuyển trạng thái sang **`RETURNING`** và kiểm tra ngay số dư khả dụng trong **`MerchantWallet`**. Nếu ví Shop đủ tiền, hệ thống tự động trừ phí hoàn; nếu ví không đủ, hệ thống bật **cảnh báo bắt buộc thu tiền mặt** trước khi Shipper được hoàn tất POD trả hàng cho Shop."

#### Ghi chú trình chiếu & Điểm nhấn thị giác (Visual Cue)
- Chỉ vào **3 khối tính năng POD & PayOS** bên trái (GPS Watermark + Chữ ký + OTP `> 2M VNĐ` + PayOS VietQR NAPAS 247).
- Chỉ vào **Sơ đồ SVG Máy trạng thái Hoàn hàng 3 lượt** bên phải: `Lượt 1 & 2 (Ảnh GPS + Lưu kho)` → `Lượt 3 (Auto RETURNING)` → `Kiểm tra MerchantWallet (Trừ ví hoặc Thu tiền mặt)`.

#### Câu chuyển tiếp (Transition)
> "Bên cạnh luồng bưu kiện chính, một doanh nghiệp bưu chính vận hành ổn định còn cần quản lý chặt vật tư, phân tách loại tuyến phương tiện và phân quyền rõ ràng cho từng vị trí nhân sự. Nội dung này được trình bày ở Slide 9."

---

### Slide 9: Quản trị Vật tư, Tuyến đường Chuyên biệt & Phân quyền 12 Vai trò

- **Thời lượng dự kiến:** `1.5 phút`
- **Mục tiêu thông điệp (Key Takeaway):** Khẳng định Rikkei_Post bao quát cả công tác hậu cần nội bộ (thiết bị, thu hồi tài sản hỏng), tách luồng phương tiện và quản trị truy cập chi tiết tới **12 định danh vai trò**.

#### Lời dẫn thuyết trình chi tiết (Verbatim Speaking Script)
> "Kính thưa Ban Lãnh đạo, tại Slide 9, chúng tôi hoàn thiện 3 mảnh ghép quản trị vận hành nội bộ thường bị bỏ quên ở các hệ thống giao hàng đơn giản:
> 1. **Quản trị Vật tư & Thiết bị Bưu cục:** Hệ thống thiết lập sẵn 2 kho vật tư trung tâm tại Hà Nội (`KVT_HN_01`) và TP.HCM (`KVT_SGN_01`) với **7 danh mục thiết bị chuẩn** như máy in nhiệt `Xprinter XP-420B`, máy quét `Datalogic 2D`, cân điện tử `100kg`, bao PP `50kg`, băng keo, đồng phục và xe đẩy `300kg`. Phiếu xuất nhập chuyển từ `CHO_XAC_NHAN` sang `COMPLETED` sẽ khóa bất biến, đồng thời hỗ trợ quy trình thu hồi thiết bị hỏng (`CHO_THU_HOI` → `DA_THU_HOI`) có kiểm chứng toàn vẹn dữ liệu trong `SupplyRecallIntegrityTest`.
> 2. **Tách biệt 2 loại tuyến đường chuyên biệt:** Hệ thống phân tách rõ tuyến phát xe máy nội thành (`MOTORBIKE_DELIVERY`) với tuyến vận chuyển xe tải trục liên tỉnh (`TRUCK_TRANSFER`), giúp tính đúng định mức năng suất và định tuyến VRP.
> 3. **Tổng quan Phân quyền theo 12 định danh vai trò (`RoleOverviewServiceImpl`):** Cổng `/api/v1/dashboard/overview` tự động điều chỉnh thẻ KPI, danh sách việc cần làm và lối tắt thao tác tương ứng với đúng quyền hạn của từng người dùng trong **12 vai trò** — từ `ROLE_ADMIN`, `ROLE_BRANCH_MANAGER`, `ROLE_ACCOUNTANT`, `ROLE_POST_OFFICE_MANAGER` đến `ROLE_DISPATCHER`, `ROLE_WAREHOUSE_STAFF`, `ROLE_TRUCK_DRIVER`, `ROLE_SHIPPER`, `ROLE_SECURITY_GUARD` và `ROLE_MERCHANT`."

#### Ghi chú trình chiếu & Điểm nhấn thị giác (Visual Cue)
- Chỉ vào 3 thẻ nội dung chính trên slide: **Kho Vật tư (`7` thiết bị, Thu hồi tài sản)**, **Tuyến đường Kép (`MOTORBIKE_DELIVERY` vs `TRUCK_TRANSFER`)** và **Lưới huy hiệu `12` Vai trò RBAC**.

#### Câu chuyển tiếp (Transition)
> "Bây giờ, tôi xin phép mời Ban Lãnh đạo đi vào hai phân hệ giữ vai trò sống còn về mặt tài chính và nhân sự của doanh nghiệp: Kế toán Tài chính tại Slide 10 và Nhân sự Lương 3P tại Slide 11."

---

### Slide 10: Tài chính Kế toán 100% Real DB & Kiểm duyệt Rút tiền

- **Thời lượng dự kiến:** `2.0 phút`
- **Mục tiêu thông điệp (Key Takeaway):** Bảo đảm 100% số liệu tài chính truy vấn trực tiếp từ sổ cái Real DB, tách bạch tuyệt đối tiền COD giữ hộ cho Shop với doanh thu cước của công ty, và chống hoàn tiền trùng khi từ chối lệnh rút tiền.

#### Lời dẫn thuyết trình chi tiết (Verbatim Speaking Script)
> "Thưa Ban Lãnh đạo, rủi ro lớn nhất trong tài chính chuyển phát nhanh là nhầm lẫn giữa **tiền thu hộ COD của Shop** và **doanh thu cước thật của công ty**. Trong Rikkei_Post, `AccountantDashboardPage` và `BillingServiceImpl` tổng hợp **100% từ cơ sở dữ liệu thật (Real DB)** với công thức tách bạch rành mạch 7 dòng tiền:
> - Tổng tiền mặt toàn thời gian tại quỹ công ty và vốn chủ thực có;
> - Tổng tiền **COD đã thu** và phần **COD đang giữ hộ Shop** (`holdingCodBalance`);
> - **Doanh thu cước vận chuyển thực nhận** (`shippingFee + insuranceFee`);
> - Trừ đi các **Phiếu chi (`PaymentVoucher`) đã duyệt** và **Quỹ lương 3P đã giải ngân**.
>
> Trong Tuần 3, tôi đã nâng cấp chuyên sâu **Phân hệ Quản lý & Kiểm duyệt Rút tiền cho Kế toán**:
> - Hỗ trợ tổng hợp và lọc lịch sử rút tiền theo **Ngày, Tháng, Năm**, kèm biểu đồ phân rã đủ 12 tháng và từng ngày trong tháng, gắn thông tin chủ tài khoản/ngân hàng và xuất báo cáo **CSV chuẩn UTF-8 BOM** để mở trực tiếp trên Excel không lỗi font tiếng Việt.
> - Đặc biệt, xử lý triệt để cơ chế **Idempotent Reject Refund** (hoàn ví đúng một lần duy nhất): khi Kế toán chuyển một giao dịch rút tiền từ `PENDING` sang `REJECTED`, hệ thống tự động hoàn lại tiền vào `availableBalance` của Shop và trừ lại `totalWithdrawn`; nếu giao dịch đã từng bị từ chối hoặc thất bại trước đó, hệ thống chặn ngay thao tác lặp để tuyệt đối không xảy ra lỗi hoàn tiền hai lần."

#### Ghi chú trình chiếu & Điểm nhấn thị giác (Visual Cue)
- Chỉ vào **Sơ đồ tách bạch dòng tiền Real DB** (COD giữ hộ vs Doanh thu cước vs Chi phí Voucher & Lương 3P).
- Chỉ vào **khối Nâng cấp Tuần 3**: Thống kê Ngày/Tháng/Năm, CSV UTF-8 BOM và hộp nhấn mạnh **Idempotent Reject Refund (`PENDING → REJECTED` hoàn ví 1 lần duy nhất)**.

#### Câu chuyển tiếp (Transition)
> "Song hành với dòng tiền doanh thu và công nợ Shop là bài toán quản trị con người và chi phí lương. Xin mời Ban Lãnh đạo xem cách Rikkei_Post tự động hóa chấm công và tính lương 3P tại Slide 11."

---

### Slide 11: Nhân sự Chấm công FaceID + GPS & Động cơ Lương 3P Tự động

- **Thời lượng dự kiến:** `2.0 phút`
- **Mục tiêu thông điệp (Key Takeaway):** Triển khai chấm công chống gian lận không cần phần cứng đắt tiền (FaceID thuật toán kép + Geofence `800m` + xóa ảnh tạm trên thiết bị tức thì, lưu dấu vết kiểm toán trên máy chủ) và tự động hóa hoàn toàn bảng lương 3P kết nối trực tiếp tới ví nhân viên.

#### Lời dẫn thuyết trình chi tiết (Verbatim Speaking Script)
> "Kính thưa Ban Lãnh đạo, để giải quyết tình trạng chấm công hộ hoặc chấm công từ xa ngoài bưu cục mà không tốn chi phí đầu tư máy chấm công phần cứng ban đầu, `AttendanceServiceImpl` áp dụng cơ chế xác thực 2 lớp trên nền trình duyệt:
> - **Lớp 1 — Geofencing GPS Haversine:** Thiết bị phải nằm trong bán kính tối đa **`0,8 km` (`800 mét`)** tính từ tọa độ kho bưu cục được phân công.
> - **Lớp 2 — So khớp khuôn mặt FaceID kết hợp 3 chỉ số:** Ảnh chụp trực tiếp (Live Capture) được đưa về ma trận xám `32x32` để chấm điểm tổng hợp từ **`dHash 32x32` (trọng số 40%) + tương quan vùng trung tâm `NCC` (35%) + sai khác điểm ảnh `Pixel Diff` (25%)**, yêu cầu độ tương đồng tối thiểu đạt **`>= 70,0%`** mới hợp lệ. Ảnh tạm trên thiết bị/trình duyệt được xóa tức thì ngay sau khi gửi (`setCapturedPhoto(null)` trong `AttendanceModal`), còn máy chủ chỉ lưu dữ liệu đối chiếu kiểm toán (`checkInPhotoUrl` / `checkOutPhotoUrl` trong `AttendanceRecord`) phục vụ hậu kiểm của HR/Admin.
>
> Dữ liệu công thực tế sẽ đổ thẳng vào **Động cơ Lương 3P (`PayrollServiceImpl`)** theo công thức chuẩn: **`Tổng thu nhập = P1 (Lương vị trí) + P2 (Sản lượng đơn/km/kiện) + P3 (KPI/Chuyên cần) + Phụ cấp - Khấu trừ`**. Khi quản lý điều chỉnh ngày công thực tế trên giao diện, tổng giờ làm và các cấu phần 3P tự động tính lại đồng bộ. Và ngay khi **Kế toán bấm duyệt chi**, hệ thống tự động sinh phiếu chi `PC-SALARY-...` phương thức `INTERNAL_WALLET`, trừ quỹ công ty và **cộng thẳng vào ví cá nhân của từng nhân viên** theo đúng quy trình kiểm toán."

#### Ghi chú trình chiếu & Điểm nhấn thị giác (Visual Cue)
- Chỉ vào **công thức trọng số FaceID** (`40% dHash + 35% NCC + 25% PixelDiff >= 70%`) và huy hiệu **Geofence `<= 800m` Haversine**.
- Chỉ vào **luồng tự động 3 bước**: `Chấm công → Tính lại Lương 3P (P1+P2+P3) → Kế toán duyệt xuất PC-SALARY cộng ví`.

#### Câu chuyển tiếp (Transition)
> "Ngoài nghiệp vụ lõi Logistics và Tài chính – Nhân sự, điểm tạo lợi thế cạnh tranh hiện đại cho Rikkei_Post chính là lớp trí tuệ nhân tạo. Tôi xin trình bày hệ sinh thái 6 ứng dụng AI thực dụng tại Slide 12."

---

### Slide 12: Hệ sinh thái 6 Ứng dụng AI Thực dụng & An ninh LLM

- **Thời lượng dự kiến:** `2.5 phút`
- **Mục tiêu thông điệp (Key Takeaway):** Khẳng định Rikkei_Post đưa AI vào 6 bài toán tạo giá trị đo được, có lớp bảo mật chống Prompt Injection, kiểm soát con người (Human-in-the-Loop) và khả năng dự phòng ngoại tuyến `Local Fallback` không phụ thuộc một nhà cung cấp LLM duy nhất.

#### Lời dẫn thuyết trình chi tiết (Verbatim Speaking Script)
> "Kính thưa Ban Lãnh đạo, quan điểm thiết kế AI của dự án là **thực dụng, kiểm chứng được và không để AI tự ý bịa số liệu hay hành động vượt quyền**. Rikkei_Post triển khai **6 ứng dụng AI** gắn trực tiếp vào vận hành:
> 1. **Trợ lý CSKH Hybrid Router + Tool Calling:** Mọi câu hỏi đều đi qua lớp khiên **`PromptSecurityGuard`** chặn tấn công Prompt Injection/Jailbreak. Với các câu hỏi tra đơn hay báo giá, hệ thống ưu tiên gọi **4 Backend Tools truy vấn PostgreSQL thật** (`executeTrackOrderTool`, `executeGetMyOrdersTool`, `executeSearchPolicyAndGuidesTool`, `executeCalculateShippingFeeTool`) nên tuyệt đối không bịa mã vận đơn hay giá cước.
> 2. **Kho tri thức RAG Đa định dạng:** Tích hợp **Apache Tika 2.9.2** và **Apache PDFBox 2.0.31** để bóc tách file PDF, DOCX, XLSX, Markdown; cắt đoạn `600 ký tự` gối đầu `100 ký tự`, tính điểm bằng **Cosine Similarity cộng trọng số từ khóa `+0.08`** và cache trên Redis.
> 3. **Tối ưu tuyến phát VRP (`VrpSolverServiceImpl`):** Dùng thuật toán **Nearest Neighbor + 2-Opt Heuristic** trên khoảng cách Haversine (giả định tốc độ nội đô `25 km/h`, `6 phút/điểm dừng`) để rút ngắn quãng đường cho Shipper.
> 4. **AI Giải trình Lương 3P:** Diễn giải minh bạch từng dòng công, thưởng, phạt giúp nhân viên hiểu rõ bảng lương trước khi thắc mắc Kế toán.
> 5. **AI Auto-Blogging định kỳ `06:00 AM`:** Tự động viết bài truyền thông theo ngày lễ và tin Logistics kết hợp xuất bản ảnh Cloudinary.
> 6. **AI Quét Lead Facebook thực tế trong ngày (Zero Simulation):** Tôi đã gỡ bỏ hoàn toàn chức năng mô phỏng dữ liệu giả; hệ thống chỉ quét bài thực tế nguồn Facebook trong ngày (`site:facebook.com when:1d`) qua `Serper`, `Gemini Grounding` và `Google News RSS`, tạo bản nháp ở trạng thái `AI_DRAFTED` để nhân viên Marketing kiểm duyệt trước khi phản hồi thủ công.
>
> Toàn bộ 6 ứng dụng dùng chung lớp điều phối **`LlmClientServiceImpl`** hỗ trợ linh hoạt **Gemini, OpenAI, DeepSeek, Anthropic** và tự động chuyển về **Local Deterministic Fallback** nếu API gặp sự cố hoặc hết hạn mức."

#### Ghi chú trình chiếu & Điểm nhấn thị giác (Visual Cue)
- Chỉ vào **Sơ đồ SVG Luồng AI + Guardrails**: `User → PromptSecurityGuard → Router → (4 DB Tools / RAG Tika+PDFBox / Multi-LLM) → Local Fallback`.
- Nhấn vào lưới **6 thẻ AI thực dụng** và dòng cam kết **Human-in-the-Loop & Zero Simulation**.

#### Câu chuyển tiếp (Transition)
> "Để toàn bộ dữ liệu giao dịch, ảnh chứng từ và hệ thống AI vận hành an toàn trước rủi ro sự cố máy chủ, lớp lưu trữ đám mây và sao lưu phục hồi thảm họa đã được xây dựng như thế nào? Xin mời Ban Lãnh đạo xem Slide 13."

---

### Slide 13: Cloud Storage, CDN & Chiến lược Sao lưu Phục hồi Thảm họa (R2)

- **Thời lượng dự kiến:** `1.5 phút`
- **Mục tiêu thông điệp (Key Takeaway):** Trình bày giải pháp lưu trữ tối ưu chi phí (`0 VNĐ` phí tải ra egress nhờ Cloudflare R2), tự cài đặt chuẩn ký AWS Signature V4 nhẹ gọn và đạt mục tiêu phục hồi thảm họa rõ ràng (`RPO < 1 giờ`, `RTO < 15 phút`).

#### Lời dẫn thuyết trình chi tiết (Verbatim Speaking Script)
> "Tại Slide 13, tôi xin báo cáo hạ tầng lưu trữ đối tượng và chiến lược bảo toàn dữ liệu (**Disaster Recovery**):
> - **Chiến lược Ảnh & CDN với Cloudinary:** Trên trình soạn thảo bài viết CKEditor 5 UMD, hệ thống áp dụng cơ chế *preview-first* bắt buộc chọn ảnh từ máy và chỉ upload lên Cloudinary khi Admin xác nhận lưu bài, tránh rác tài nguyên lưu trữ.
> - **Sao lưu CSDL Offsite với Cloudflare R2:** Hằng đêm vào lúc **`01:00 AM`** (theo cron `0 0 1 * * ?`) hoặc bất cứ lúc nào Admin kích hoạt tại màn hình `/admin/backups`, `BackupServiceImpl` thực hiện `pg_dump`, nén **Gzip**, tính mã kiểm tra toàn vẹn **SHA-256**, rồi đẩy thẳng lên bucket **`rikkei-post`** của **Cloudflare R2** (`LOCAL_AND_R2`) bằng giao thức **AWS Signature V4** được tự cài đặt trong `CloudflareR2Service.java` mà không phụ thuộc SDK nặng nề.
> - **Giá trị tài chính & An toàn:** Khác với Amazon S3 tính phí băng thông tải ra, **Cloudflare R2 miễn phí 100% phí Egress (`0 VNĐ`)** khi tải file phục hồi dữ liệu. Hệ thống thiết lập mục tiêu phục hồi thảm họa với **RPO dưới 1 giờ** và **RTO dưới 15 phút**, cho phép kiểm tra trạng thái kết nối, đồng bộ hoặc tải về trực tiếp ngay trên giao diện Admin."

#### Ghi chú trình chiếu & Điểm nhấn thị giác (Visual Cue)
- Chỉ dọc theo **Sơ đồ Pipeline DR SVG**: `Cron 01:00 AM / Admin Trigger` → `pg_dump + Gzip + SHA-256` → `AWS SigV4` → `Cloudflare R2 (rikkei-post, 0đ Egress)`.
- Nhấn vào 2 chỉ số cam kết nổi bật: **`RPO < 1h`** và **`RTO < 15m`**.

#### Câu chuyển tiếp (Transition)
> "Một hệ thống nhiều tính năng cần được chứng minh bằng kỷ luật kỹ thuật và kết quả kiểm thử khách quan. Tôi xin trình bày toàn bộ bằng chứng kiểm toán mã nguồn và thực nghiệm tại Slide 14."

---

### Slide 14: Kiểm toán SonarQube, Chất lượng Mã nguồn & Kết quả Thực nghiệm

- **Thời lượng dự kiến:** `2.0 phút`
- **Mục tiêu thông điệp (Key Takeaway):** Cung cấp bằng chứng định lượng 100% xác thực: SonarQube sạch `0` Bugs / `0` Vulnerabilities, `52/52` JUnit tests PASS ngày `15/12/2026`, Frontend `4.940` modules `0` lỗi TypeScript, và E2E Playwright xác nhận Production `huongcaoha.site` chạy ổn định.

#### Lời dẫn thuyết trình chi tiết (Verbatim Speaking Script)
> "Kính thưa Ban Lãnh đạo, toàn bộ chất lượng kỹ thuật của Rikkei_Post được kiểm chứng qua 4 lớp độc lập:
> 1. **Kiểm toán Mã nguồn SonarQube (commit `df6c6dc`):** Sau khi rà soát và khắc phục triệt để các lỗi bảo mật như thay `Random` bằng `SecureRandom`, vô hiệu hóa XXE trên XML parser, sửa ReDoS, bỏ mật khẩu hardcode `S6437` trong Java, sửa `@Transactional S2229` và loại bỏ cấu hình CORS `http://` không mã hóa, kết quả cải thiện ngoạn mục: **Bugs giảm từ `28` về `0`**, **Vulnerabilities giảm từ `9` về `0`**, và **Code Smells giảm mạnh `93,1%` từ `580` xuống còn `40`**.
> 2. **Kiểm thử Tự động Backend (JUnit 5 — chạy ngày `15/12/2026`):** Toàn bộ **`15` bộ kiểm thử với `52` test cases đều đạt `PASS 100%`** (`0` lỗi, `0` bỏ qua) trong thời gian `1 phút 2,77 giây` — phủ trọn từ tính cước, MasterBag, Dispatch, Shipper, Thu hồi vật tư, Role Overview đến Hoàn tiền rút ví Kế toán và Backup R2.
> 3. **Build Production Frontend (`02/12/2026`):** Lệnh `tsc && vite build` biên dịch thành công **`4.940` modules** với **`0` lỗi TypeScript**, chia tách chunk tối ưu cho 38 trang.
> 4. **Kiểm thử E2E Playwright & Production:** Xác thực trang `/admin/ai-marketing` trên `huongcaoha.site` trả HTTP **`200`**, `0` lỗi console, `12/12` lead quét được đúng nguồn `FACEBOOK`; trang `/admin/backups` kết nối thành công R2 bucket `rikkei-post` với `4` bản sao lưu (bản mới nhất `1,02 MB`, tải xuống mã HTTP `200`, đúng định dạng nén gzip `1f8b`)."

#### Ghi chú trình chiếu & Điểm nhấn thị giác (Visual Cue)
- Chỉ vào **Biểu đồ cột SVG Before/After SonarQube** (`28 → 0 Bugs`, `9 → 0 Vulnerabilities`, `580 → 40 Code Smells`).
- Chỉ vào **Biểu đồ tròn / huy hiệu `52/52` JUnit PASS (`15/12/2026`)**, thẻ `4.940` Vite modules (`02/12/2026`) và kết quả E2E Playwright `huongcaoha.site HTTP 200`.

#### Câu chuyển tiếp (Transition)
> "Bên cạnh những kết quả đã đạt được, với tinh thần báo cáo trung thực và cầu thị trước Ban Lãnh đạo, tôi xin phép trình bày thẳng thắn những hạn chế còn tồn tại và bức tranh chi phí thực tế tại Slide 15."

---

### Slide 15: Tự đánh giá Trung thực: Hạn chế Còn tồn tại & Hiện trạng Chi phí

- **Thời lượng dự kiến:** `1.5 phút`
- **Mục tiêu thông điệp (Key Takeaway):** Minh bạch 100% trước Ban Lãnh đạo về 4 giới hạn kỹ thuật chưa hoàn tất ở quy mô lớn và tách bạch rạch ròi giữa chi phí R&D hiện tại (`0 VNĐ`) với dự toán đề xuất cho kiểm thử tải và Pilot.

#### Lời dẫn thuyết trình chi tiết (Verbatim Speaking Script)
> "Thưa Ban Lãnh đạo, qua quá trình kiểm thử thực tế, dự án vẫn còn **4 hạn chế kỹ thuật** cần tiếp tục hoàn thiện trong giai đoạn tới, kèm 1 lưu ý kiểm toán:
> 1. **Nhiễu nội dung khi quét Facebook không qua Graph API:** Kết quả quét thực tế `12` bài từ Google News RSS vẫn còn lẫn một số tin rao bán hàng lẻ hoặc tin tức chứa chữ *'ship'* hay *'vận chuyển'*, cần bổ sung tầng phân loại ý định bằng LLM.
> 2. **Lưu trữ Vector RAG:** Hiện đang lưu `embeddingJson` dạng văn bản và tính tương đồng trong RAM/Redis; hoạt động nhanh với vài trăm tài liệu nhưng cần chuyển sang **`pgvector` HNSW native** trên PostgreSQL trước khi kho tri thức lên tới hàng chục nghìn trang.
> 3. **Chưa chạy Load Test `300–500 VU` & Diễn tập DR trực tiếp trên VPS:** Hiện container Backend giới hạn `650 MB` RAM và chưa có báo cáo đo TPS/P95 ở tải cao hay biên bản diễn tập `restore` trực tiếp trên VPS thật.
> 4. **Kết nối phần cứng công nghiệp:** Mới dừng ở súng quét barcode USB và Camera Web, chưa tích hợp máy cân DWS hay PLC băng chuyền. Ngoài ra, một số Security Hotspots còn lại trên SonarQube chưa truy vấn được qua API do token `sqp_` trả HTTP `403`, cần rà soát trực tiếp trên giao diện Web UI.
>
> Về **chi phí**, toàn bộ giai đoạn R&D vừa qua tiêu tốn **`0 VNĐ/tháng`** nhờ tận dụng Free Tier (R2 mới dùng `~4,06 MB / 10 GB`). Để bước sang giai đoạn kế tiếp, tôi dự toán hai phương án ngân sách: **`~940.000 VNĐ/tháng`** cho đợt kiểm thử tải 500 VU trong 1 tháng (VPS 4 vCPU/8GB `~600k`, LLM `~300k`, tên miền `~40k`), hoặc **`~3,3 – 4,7 triệu VNĐ/tháng`** cho vận hành Pilot thực tế 500–1.000 đơn/ngày."

#### Ghi chú trình chiếu & Điểm nhấn thị giác (Visual Cue)
- Chỉ vào **4 thẻ Hạn chế trung thực** bên trái (ghi chú thêm SonarQube Hotspot HTTP `403` cần duyệt UI).
- Chỉ vào **Bảng đối chiếu Chi phí** bên phải: `0 VNĐ/tháng (R&D)` vs `~940.000 VNĐ/tháng (Load Test 500 VU)` vs `~3,3 – 4,7 triệu VNĐ/tháng (Pilot 500–1.000 đơn/ngày)`.

#### Câu chuyển tiếp (Transition)
> "Từ những điểm còn tồn tại và dự toán vừa nêu, tôi xin khép lại phần trình bày bằng kế hoạch cam kết cho kỳ tới và 3 kiến nghị cụ thể gửi Ban Lãnh đạo tại Slide 16."

---

### Slide 16: Kế hoạch Kỳ tới & Kiến nghị Ban Lãnh đạo

- **Thời lượng dự kiến:** `1.5 phút`
- **Mục tiêu thông điệp (Key Takeaway):** Đưa ra lộ trình hành động có tiêu chí nghiệm thu rõ ràng (5 sản phẩm cam kết) và 3 đề xuất quyết định cụ thể để Ban Lãnh đạo xem xét phê duyệt bước chuyển sang giai đoạn Pilot.

#### Lời dẫn thuyết trình chi tiết (Verbatim Speaking Script)
> "Kính thưa Ban Lãnh đạo, bước sang giai đoạn tiếp theo, dự án cam kết bàn giao **5 sản phẩm kỹ thuật có tiêu chí nghiệm thu cụ thể**:
> 1. **Bộ lọc 2 pha LLM Intent Classifier** trong `AiSocialOutreachServiceImpl` cùng unit test loại nhiễu tin bán lẻ/thời sự trên `/admin/ai-marketing`.
> 2. **Báo cáo Load Test `300–500 VU`** bằng k6/JMeter đo rõ TPS và P95 latency cho luồng tạo đơn, quét WMS, WebSocket và Dashboard Kế toán.
> 3. **Migration sang `pgvector` HNSW** trên PostgreSQL kèm benchmark truy vấn và giữ 100% test RAG tiếp tục PASS.
> 4. **Siết chặt CI/CD Test Gate** trên GitHub Actions, tự động chặn merge nếu `gradlew test` hoặc `npm run build` thất bại, đồng thời nghiệm thu nốt Security Hotspots trên SonarQube UI.
> 5. **Diễn tập Phục hồi Thảm họa thực tế (DR Drill Log):** Tải bản `.sql.gz` từ R2 về PostgreSQL sạch và xác minh toàn vẹn bảng `orders`, `payroll_records`, `merchant_wallets` trong ngưỡng **RTO `< 15 phút`**.
>
> Trên cơ sở đó, tôi xin kính trình Ban Lãnh đạo **3 kiến nghị phê duyệt**:
> - **Thứ nhất:** Phê duyệt ngân sách kiểm thử tải `~940.000 VNĐ` cho tháng hoàn thiện kỹ thuật và/hoặc gói Pilot `~3,3 – 4,7 triệu VNĐ/tháng` khi triển khai thử nghiệm 500–1.000 đơn/ngày.
> - **Thứ hai:** Cho phép triển khai **Pilot nội bộ tại 1 bưu cục mẫu** với 5 nhóm tài liệu hướng dẫn vận hành (Shop, WMS, Tài xế, Shipper, Kế toán).
> - **Thứ ba:** Định hướng lộ trình đăng ký **Facebook Graph API / Fanpage doanh nghiệp** và khảo sát tích hợp **cân DWS** khi mở rộng quy mô.
>
> Tôi xin trân trọng cảm ơn sự lắng nghe của Ban Lãnh đạo và kính mời các anh/chị đặt câu hỏi phản biện."

#### Ghi chú trình chiếu & Điểm nhấn thị giác (Visual Cue)
- Chỉ vào **danh sách 5 Sản phẩm cam kết** bên trái và **3 Kiến nghị phê duyệt** đóng khung nổi bật bên phải.
- Giữ màn hình ở Slide 16 khi mở đầu phiên **10 phút Q&A**.

#### Câu chuyển tiếp (Transition)
> *(Chuyển sang phiên Q&A 10 phút với Ban Lãnh đạo)*: "Dạ, tôi đã sẵn sàng tiếp nhận và giải đáp các câu hỏi của Ban Lãnh đạo liên quan đến nghiệp vụ, kiến trúc kỹ thuật, bảo mật hay bài toán chi phí triển khai."

---

## CHUẨN BỊ HỎI ĐÁP CÙNG BAN LÃNH ĐẠO (EXECUTIVE Q&A — 10 PHÚT)

Dưới đây là **5 câu hỏi phản biện trọng tâm** dự kiến từ Ban Lãnh đạo cùng câu trả lời ngắn gọn, dựa 100% trên dữ liệu và mã nguồn thực tế của dự án:

---

### Q1. Tại sao tính năng AI quét khách hàng tiềm năng trên Facebook hiện vẫn có tin nhiễu, và hướng xử lý dứt điểm là gì?

- **Bối cảnh thực tế trong dự án:** Hiện tại hệ thống không dùng dữ liệu mô phỏng giả (đã gỡ bỏ hoàn toàn nút mô phỏng trên `/admin/ai-marketing`), mà quét bài đăng thực tế trong ngày trên Facebook (`site:facebook.com ... when:1d`) qua `Serper`, `Gemini Grounding` và `Google News RSS` trong `AiSocialOutreachServiceImpl.java`. Kết quả kiểm thử ngày `02/12/2026` thu về `12` bản ghi `100%` nguồn `FACEBOOK` trạng thái `AI_DRAFTED`, nhưng vẫn lọt một số bài rao bán hàng lẻ hoặc tin cảnh báo có từ khóa *"ship hàng"* / *"vận chuyển"*.
- **Gợi ý trả lời Ban Lãnh đạo:**
  > "Thưa Ban Lãnh đạo, nguyên nhân gốc là ở Phase 1, bộ lọc `isRelevantDeliveryPost` mới lọc theo từ khóa dương tính mà chưa có quyền truy cập Facebook Graph API trực tiếp. Để giải quyết triệt để mà vẫn đảm bảo an toàn, chúng tôi đã thiết kế giải pháp **Lọc 2 Pha** cho kỳ tới (ghi nhận tại `documents2/08_Ke_Hoach_Tuan_Tiep_Theo.md` và `09_Tu_Danh_Gia.md`): Pha 1 dùng từ khóa phủ định để loại ngay tin bán vàng bạc/thời trang/tin cảnh báo; Pha 2 đưa qua **LLM Intent Classifier** chấm điểm xác suất `0–100%` xem tác giả có thực sự đang *cần tìm đơn vị giao hàng* hay không trước khi lưu `ai_social_leads`. Đồng thời, nhân viên Marketing luôn là người duyệt và phản hồi thủ công (Human-in-the-Loop), tuyệt đối không để AI tự spam bình luận."
- **Nguồn trích dẫn repo:** `backend/src/main/java/vn/rikkei/post/service/impl/AiSocialOutreachServiceImpl.java`, `documents2/07_Ket_Qua_Thuc_Nghiem.md`, `documents2/08_Ke_Hoach_Tuan_Tiep_Theo.md`, `documents2/09_Tu_Danh_Gia.md`.

---

### Q2. Backend đang giới hạn RAM `650m` trong Docker Compose, liệu có chịu được tải khi triển khai thật cho nhiều bưu cục và bưu tá đồng thời không?

- **Bối cảnh thực tế trong dự án:** Trong `docker-compose.yml`, container `backend` đang đặt `mem_limit: 650m` (`-Xmx512M -Xms256M`), `frontend` là `100m`, cùng PostgreSQL `15-alpine` (`HikariCP` max pool 20 / min idle 5), Redis 7 và Kafka 3.8.0 KRaft (đã bỏ Zookeeper để tiết kiệm RAM). Tuy nhiên, dự án **chưa chạy Load Test `300–500 VU`** trên `huongcaoha.site`.
- **Gợi ý trả lời Ban Lãnh đạo:**
  > "Thưa Ban Lãnh đạo, mức `650 MB` RAM hiện tại được cấu hình tối ưu cho giai đoạn R&D và chạy thử nghiệm đơn lẻ nhằm tiết kiệm tài nguyên VPS, nhưng chúng tôi không chủ quan khẳng định hệ thống sẽ tự động chịu tải lớn khi chưa đo đạc. Vì vậy, trong `documents2/08_Ke_Hoach_Tuan_Tiep_Theo.md` và `09_Tu_Danh_Gia.md`, tôi đã tách riêng một kịch bản **1 tháng hoàn thiện & Load Test (`~940.000 VNĐ/tháng`)** để nâng cấp lên VPS `4 vCPU / 8 GB RAM`, chạy kịch bản **k6/JMeter 300–500 VU** đồng thời trên các luồng nặng nhất là quét mã WMS, phát sóng WebSocket STOMP `/ws-logistics`, upload ảnh POD và truy vấn Dashboard Kế toán, nhằm xác định chính xác ngưỡng TPS, P95 latency và tinh chỉnh pool HikariCP/JVM trước khi Pilot đại trà."
- **Nguồn trích dẫn repo:** `docker-compose.yml`, `backend/src/main/resources/application.yml`, `documents2/08_Ke_Hoach_Tuan_Tiep_Theo.md`, `documents2/09_Tu_Danh_Gia.md`.

---

### Q3. Vì sao dự án chọn Cloudflare R2 tự cài AWS Signature V4 thay vì AWS S3, và chi phí Pilot 3,3–4,7 triệu/tháng gồm những gì?

- **Bối cảnh thực tế trong dự án:** `CloudflareR2Service.java` tự triển khai giao thức ký **AWS Signature V4** bằng `HttpClient` chuẩn Java 21 (không cần kéo bộ AWS SDK nặng nề) để upload/download file `.sql.gz` lên bucket `rikkei-post`. Hiện tại chi phí R&D là `0 VNĐ/tháng` (mới dùng `~4,06 MB` trong gói Free Tier `10 GB`), và dự toán Pilot 500–1.000 đơn/ngày là `~3.300.000 – 4.700.000 VNĐ/tháng`.
- **Gợi ý trả lời Ban Lãnh đạo:**
  > "Thưa Ban Lãnh đạo, lý do lớn nhất chọn **Cloudflare R2** thay cho AWS S3 là **chi phí băng thông tải ra (Egress) bằng `0 VNĐ`**. Khi doanh nghiệp lưu ảnh POD hàng ngày và thực hiện diễn tập hoặc khôi phục CSDL từ Cloud, S3 sẽ tính phí truyền tải ra rất cao theo GB, trong khi R2 hoàn toàn miễn phí băng thông này và cho phép dùng chuẩn S3 API tương thích 100%. Về dự toán Pilot `~3,3 – 4,7 triệu VNĐ/tháng` cho quy mô `500–1.000 đơn/ngày`, chi phí gồm 5 khoản minh bạch trong `documents2/09_Tu_Danh_Gia.md`: VPS 8 vCPU/16GB (`1,2–1,8 triệu`), LLM API Tokens (`0,8–1,2 triệu`), Search API Serper (`~1,25 triệu` gói 50.000 queries dùng nhiều tháng), R2/Cloudinary nếu vượt Free Tier (`0–400 nghìn`) và phân bổ tên miền (`~40 nghìn/tháng`, SSL Let's Encrypt `0 đồng`)."
- **Nguồn trích dẫn repo:** `backend/src/main/java/vn/rikkei/post/service/backup/CloudflareR2Service.java`, `backend/src/main/java/vn/rikkei/post/service/impl/BackupServiceImpl.java`, `documents2/09_Tu_Danh_Gia.md`.

---

### Q4. Hệ thống làm thế nào để đảm bảo không nhầm lẫn tiền thu hộ COD của Shop với doanh thu công ty, và tránh lỗi Kế toán hoàn tiền trùng khi từ chối rút tiền?

- **Bối cảnh thực tế trong dự án:** Phân hệ Tài chính (`BillingServiceImpl.java`, `AccountantDashboardPage.tsx`, `AccountantWithdrawalServiceTest.java`) tính toàn bộ số dư từ Real DB, tách biệt rõ `Holding COD` với `Shipping Revenue`, tính `netPayout = totalCod - totalShippingFee - totalInsuranceFee`, và khóa trạng thái giao dịch rút tiền trong `updateWithdrawalStatus`.
- **Gợi ý trả lời Ban Lãnh đạo:**
  > "Thưa Ban Lãnh đạo, nguyên tắc kế toán trong `BillingServiceImpl.java` tách bạch tiền COD thu hộ và doanh thu cước ngay từ lúc đối soát: trên `MerchantWallet`, tiền Shop chỉ nằm ở `holdingCodBalance` khi tạo bảng kê (`REC-...`) và chuyển sang `availableBalance` sau khi đối soát xong phần thuần `netPayout` (đã trừ cước vận chuyển và bảo hiểm — đây mới là phần ghi nhận doanh thu công ty). Với nghiệp vụ kiểm duyệt rút tiền nâng cấp ở Tuần 3, phương thức `updateWithdrawalStatus` chạy trong `@Transactional` sẽ kiểm tra cờ `isRejectedOrFailed`: nếu giao dịch đã ở trạng thái `REJECTED` hoặc `FAILED` trước đó, hệ thống ném ngoại lệ chặn ngay lập tức; chỉ giao dịch `PENDING` mới được hoàn lại `availableBalance` và trừ `totalWithdrawn` **đúng 1 lần duy nhất (idempotent)**. Cơ chế này đã được kiểm chứng tự động bằng 3 test case trong `AccountantWithdrawalServiceTest`."
- **Nguồn trích dẫn repo:** `backend/src/main/java/vn/rikkei/post/service/impl/BillingServiceImpl.java`, `backend/src/test/java/vn/rikkei/post/service/AccountantWithdrawalServiceTest.java`, `frontend/src/pages/AccountantDashboardPage.tsx`.

---

### Q5. Chấm công bằng FaceID trên Web có dễ bị gian lận bằng cách đứng ở nhà giơ ảnh chụp qua camera không?

- **Bối cảnh thực tế trong dự án:** `AttendanceServiceImpl.java` kết hợp kiểm tra tọa độ GPS Haversine (`MAX_ALLOWED_DISTANCE_KM = 0.8` km / `800m`), đối soát khuôn mặt 3 thành phần (`0.40 * dHash 32x32 + 0.35 * Center NCC + 0.25 * PixelDiff >= 70.0%`), yêu cầu ảnh Live Capture trực tiếp (`AttendanceModal.tsx` xóa ảnh tạm trên bộ nhớ trình duyệt ngay sau khi gửi qua `setCapturedPhoto(null)`, còn `AttendanceRecord` lưu `checkInPhotoUrl`/`checkOutPhotoUrl` trên PostgreSQL phục vụ hậu kiểm HR/Admin), được kiểm thử trong `AttendanceServiceTest.java` và đặc tả tại `business_flows/04_faceid_attendance_verification.md`.
- **Gợi ý trả lời Ban Lãnh đạo:**
  > "Thưa Ban Lãnh đạo, để ngăn chặn gian lận chấm công từ xa hoặc chấm hộ, `AttendanceServiceImpl.java` kết hợp **hàng rào kép GPS + Sinh trắc học**: trước khi so khớp khuôn mặt, hệ thống bắt buộc kiểm tra khoảng cách **Haversine** từ thiết bị tới tọa độ kho bưu cục được phân công — nếu vượt quá bán kính **`800 mét` (`0,8 km`)**, hệ thống từ chối ngay. Tại kho, giao diện chỉ mở **Camera trực tiếp (Live Capture)**, không cho tải ảnh có sẵn từ thư viện, rồi chấm điểm đồng thời cả cấu trúc đường nét (`dHash 32x32` 40%), tương quan độ sáng vùng trung tâm (`NCC` 35%) và sai khác điểm ảnh (`25%`) với ngưỡng **`>= 70,0%`**. Ảnh tạm trên thiết bị/trình duyệt được xóa tức thì ngay sau khi gửi (`setCapturedPhoto(null)`), còn máy chủ chỉ lưu dữ liệu đối chiếu kiểm toán (`AttendanceRecord`) phục vụ hậu kiểm của HR/Admin. Ở giai đoạn mở rộng tiếp theo, chúng tôi có thể bổ sung thêm kiểm tra chớp mắt/quay đầu (Liveness Detection) nếu quy mô bưu cục tăng cao."
- **Nguồn trích dẫn repo:** `backend/src/main/java/vn/rikkei/post/service/impl/AttendanceServiceImpl.java`, `frontend/src/components/AttendanceModal.tsx`, `backend/src/test/java/vn/rikkei/post/service/AttendanceServiceTest.java`, `business_flows/04_faceid_attendance_verification.md`.

---
*Hết kịch bản thuyết trình — Tài liệu được biên soạn khớp 1-1 với `Bao_Cao_Ket_Qua_Nghien_Cuu_Rikkei_Post.html`.*
