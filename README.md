# RIKKEI_POST — HỆ SINH THÁI BƯU CHÍNH HUB-AND-SPOKE & GIAO HÀNG HỎA TỐC THÔNG MINH (v4.0)

> **Nền tảng Logistics Hợp nhất (Unified Logistics & On-Demand Instant Delivery Platform)**  
> Kết hợp mô hình **Bưu cục Hub-and-Spoke 3 chặng** (chuẩn Viettel Post / QCVN 1:2015/BTTTT) với **Điều phối Giao hàng Hỏa tốc Thời gian thực** (chuẩn GrabExpress / ShopeeFood), ứng dụng kiến trúc **Polyglot Microservices (Java 21 Spring Boot + Go 1.23 Dispatch Engine)**, **React Web Portal**, **React Native / Expo Mobile Driver App**, **Redis GEO + Khóa bi quan 2 lớp**, **Apache Kafka KRaft**, **PayOS VietQR**, **Cloudinary / Cloudflare R2** và **6 luồng AI/RAG thực chiến**.

---

## 👤 TÁC GIẢ & KIẾN TRÚC SƯ HỆ THỐNG
- **Nguyễn Công Hưởng** — *Solo Fullstack Lead, Polyglot Microservices & AI Architect*

---

## 📊 QUY MÔ KỸ THUẬT THỰC TẾ TRONG REPOSITORY

| Thành phần | Công nghệ cốt lõi | Quy mô mã nguồn & Kiểm thử |
| :--- | :--- | :--- |
| **Core Backend (`backend/`)** | Java 21, Spring Boot 3.3.5, Spring Data JPA/Hibernate, Spring Security JWT, STOMP WebSocket, Kafka, PayOS, Cloudinary, R2 Backup | **56 JPA Entities**, **37 REST Controllers**, **54 Repositories**, **150+ JUnit Tests** |
| **Go Dispatch Engine (`go-dispatch/`)** | Go 1.23, Gin, Gorilla WebSocket, Redis GEO (`GEOSEARCH`), Distributed Lock (`SET NX` + Lua), OSRM Routing, Kafka Producer | **16 Go files** (`internal/dispatch`, `geo`, `ws`, `routing`, `kafka`, `auth`, `handler`) |
| **Web Portal (`frontend/`)** | React 18, TypeScript, Vite, Ant Design 5, Tailwind CSS, Leaflet GIS, STOMP WebSocket, `React.lazy` Code Splitting | **39 Pages** cho 13+ vai trò (Shop, Kho WMS, Xe tải TMS, Kế toán, CSKH `ROLE_SUPPORT`, Admin, AI) |
| **Mobile Driver App (`mobile-driver/`)** | React Native 0.88, Expo SDK 58, Expo Router, Camera eKYC, Background Location Foreground Service, Looping Audio Ringtone | **11 Screens**, **39 Jest Unit Tests**, chạy mượt trên Android / iOS / Expo Go |

---

## 🏛️ KIẾN TRÚC TỔNG THỂ HỆ SINH THÁI

```mermaid
flowchart TB
    subgraph Clients["TẦNG ỨNG DỤNG ĐA KÊNH (OMNICHANNEL CLIENTS)"]
        FE["🌐 React Web Portal (:3000 / :80)<br/>Shop OMS • WMS Kho • TMS Xe tải<br/>Kế toán • CSKH (ROLE_SUPPORT) • Admin & AI"]
        MD["📱 Mobile Driver App (Expo SDK 58)<br/>eKYC FaceID • Radar Đơn chờ • Chuông & Chạy ngầm<br/>Chỉ đường Google Maps • Gọi Shop/Khách • POD • Ví PayOS"]
    end

    subgraph Services["TẦNG VI DỊCH VỤ (POLYGLOT MICROSERVICES)"]
        BE["☕ Spring Boot Core Backend (:8080)<br/>OMS/WMS/TMS • Định giá Động & Surge (min 17k)<br/>Ví PayOS • Lương 3P • Khiếu nại CSKH • AI/RAG"]
        GO["⚡ Go Dispatch Service (:8085)<br/>Bán kính 3→5→10km • Xác nhận 20s • Đơn chờ Radar<br/>Khóa bi quan Redis SET NX • Hủy đơn & Khóa ngày"]
    end

    subgraph Infra["TẦNG DỮ LIỆU, SỰ KIỆN & ĐÁM MÂY"]
        PG[("🐘 PostgreSQL 15 (:5433)<br/>56 Bảng • PESSIMISTIC_WRITE")]
        RD[("🔴 Redis 7 (:6379)<br/>GEO Index • Distributed Lock • Cache")]
        KF[["📨 Apache Kafka 3.8 KRaft (:9092)<br/>instant-order-completed • media-upload"]]
        EXT["☁️ Dịch vụ Đám mây & Bản đồ<br/>OSRM Routing • PayOS NAPAS 247<br/>Cloudinary Async POD • Cloudflare R2 Backup"]
    end

    FE <-->|"REST + STOMP WebSocket"| BE
    FE <-->|"Live Driver GPS & Route"| GO
    MD <-->|"Auth • eKYC • Ví PayOS • Lịch sử • Upload POD"| BE
    MD <-->|"WS GPS_PING / ORDER_OFFER 20s + REST Claim/Cancel"| GO
    GO <-->|"Internal Secret REST (/api/v1/internal/dispatch)"| BE
    BE <--> PG
    BE <--> RD
    GO <--> RD
    GO --> KF
    BE <--> KF
    BE <--> EXT
    GO <--> EXT
```

---

## ✨ CÁC NHÓM TÍNH NĂNG NỔI BẬT

1. **Đặt đơn Đa dịch vụ & Định giá Động tự động (`OMS`)**:
   - Hỗ trợ bưu gửi tiêu chuẩn/nhanh theo mạng lưới bưu cục **Hub-and-Spoke** và **Giao hàng Hỏa tốc (`INSTANT`)** kết nối thẳng tài xế gần nhất (không qua kho bưu cục).
   - Tự động đo khoảng cách đường bộ qua bản đồ OSRM/Leaflet (loại bỏ nhập tay), áp dụng giá sàn Hỏa tốc tối thiểu **17.000 VNĐ**, cộng đơn giá km tiếp theo (`5.000đ/km`) và tự động nhân/cộng **Phụ thu động (Surge Pricing)** theo thời tiết mưa bão, lễ Tết, giờ cao điểm.
2. **Điều phối Hỏa tốc Thời gian thực & Khóa bi quan 2 lớp (`go-dispatch`)**:
   - Quét tài xế trực tuyến bằng **Redis GEO** theo bán kính mở rộng `3km → 5km → 10km`.
   - Bắn popup mời nhận đơn có **đếm ngược 20 giây** (hiển thị rõ tên hàng, khối lượng, tiền ứng COD, thu nhập ròng 80%) kèm bước xác nhận chống bấm nhầm; nếu từ chối hoặc hết 20s tự động chuyển tài xế khác.
   - Đơn chưa có tài xế trong `3km` tự động đưa vào **Hàng chờ khu vực** hiển thị bằng ghim cam trên bản đồ Radar và thanh thẻ vuốt ngang dưới đáy màn hình.
   - **Khóa bi quan 2 lớp (Double-Layer Pessimistic Lock)**: kết hợp `Redis SET NX PX` + Lua script ở tầng Go và `@Lock(LockModeType.PESSIMISTIC_WRITE)` (`SELECT ... FOR UPDATE`) ở PostgreSQL, đảm bảo 100% không bao giờ xảy ra lỗi 2 tài xế cùng bấm nhận 1 đơn trong cùng 1 mili-giây.
3. **Ứng dụng Tài xế Hỏa tốc Chuyên nghiệp (`mobile-driver`)**:
   - **Đăng ký bằng SĐT** + tải giấy tờ CCCD/GPLX/Xe lên Cloudinary; Admin xét duyệt 1 chiều chặt chẽ và cấp ảnh chuẩn FaceID.
   - **Check-in khuôn mặt eKYC 2 bước** (kiểu Shopee Driver / Ngân hàng: thử thách chuyển động Liveness, tự xoay chiều EXIF, khử nhiễu & bù sáng Gamma môi trường thiếu sáng) bắt buộc mỗi lần bật ca nhận đơn.
   - **Đổ nhạc chuông liên tục & Chạy ngầm khi tắt màn hình**: sử dụng Android Foreground Service (`expo-location` + `expo-task-manager`), `expo-audio` lặp chuông + rung và `SYNC_CLOCK` theo đồng hồ thực ngay cả khi khóa màn hình.
   - **Tác nghiệp Giao / Hoàn / Hủy chặt chẽ**: mở nhanh chỉ đường Google Maps, nút **Gọi Shop** & **Gọi Khách** 1 chạm, cơ chế tài xế ứng trước COD, chụp ảnh POD tải ngầm qua Kafka Base64 lên Cloudinary, thương lượng phí hoàn hàng khi khách bom.
   - **Kiểm soát Hủy đơn chống gian lận**: cho phép hủy đơn vừa nhận (`ASSIGNED`) kèm lý do; đơn quay về hàng đợi tìm tài xế mới và **tự động hủy đơn nếu quá 5 lần bị tài xế hủy** (hiển thị toàn bộ lịch sử lý do cho Shop). Mỗi tài xế chỉ được hủy tối đa **5 lần/ngày**; lần thứ 6 **tự động khóa nhận đơn đến 00:00 ngày hôm sau** và tự mở lại khi sang ngày mới.
4. **Khai thác Kho `WMS`, Điều vận Xe tải `TMS` & Vật tư**:
   - Quét mã vạch liên tục `< 80ms`, đóng bao **Master Bag**, khóa **Seal kẹp chì**, in tem nhiệt A6, lập lệnh điều vận xe tải (**DO**) liên Hub và quản lý cấp phát/thu hồi vật tư thiết bị.
5. **Tài chính Ví PayOS Tự động, Kế toán Ngân quỹ & Lương 3P**:
   - Nạp ví tài xế trực tuyến qua **PayOS VietQR** (tự động cộng số dư qua Webhook), tự động khấu trừ 20% chiết khấu về quỹ công ty hoặc cộng 80% cước online qua Kafka Consumer mà không cần kế toán duyệt tay.
   - Dashboard Kế toán 100% dữ liệu thực, đối soát COD Shop và động cơ tính lương **3P Logistics** có AI giải trình chi tiết.
6. **Khiếu nại Sau giao hàng & Trung tâm Tổng đài CSKH (`ROLE_SUPPORT`)**:
   - Chủ Shop gửi khiếu nại trên các đơn đã hoàn thành (*chưa giao hàng, bất lịch sự, thu thừa tiền, hư hỏng...*).
   - Nhân viên **`ROLE_SUPPORT`** có cổng làm việc riêng hiển thị đầy đủ thông tin Shop, Người nhận, Tài xế & biển số xe kèm nút gọi điện trực tiếp để xác minh và cập nhật kết quả **Đã xử lý (`RESOLVED`)** phản hồi minh bạch cho khách hàng.
7. **Hệ sinh thái 6 Luồng AI & RAG + Sao lưu Thảm họa Cloudflare R2**:
   - Chatbot CSKH Tool-Calling & Kho tri thức RAG, VRP tối ưu lộ trình, Dự báo ETA, Giải trình lương 3P, AI Marketing & Multi-LLM Fallback; Cron sao lưu tự động `pg_dump` nén `.sql.gz` đẩy lên Cloudflare R2.

---

## 📂 DANH MỤC TÀI LIỆU KỸ THUẬT & BỘ SLIDE THUYẾT TRÌNH

### 1. Tài liệu Đặc tả & Kiến trúc (`documents/` & Gốc dự án)
- 📘 **[Tài liệu Đặc tả Yêu cầu Phần mềm Toàn diện (SRS v4.0 - Markdown)](file:///d:/My_Project/Logistics_research_project/documents/SRS_Rikkei_Post.md)**
- 📙 **[Bản Word Đặc tả Hệ thống Chính thức (`Tai_Lieu_Dac_Ta_SRS.docx`)](file:///d:/My_Project/Logistics_research_project/Tai_Lieu_Dac_Ta_SRS.docx)** *(đồng bộ tại `documents/Tai_Lieu_Dac_Ta_SRS.docx`)*
- 🏛️ **[Tài liệu Thiết kế Kiến trúc Hệ thống Hybrid (`Architecture_Design_Rikkei_Post.md`)](file:///d:/My_Project/Logistics_research_project/documents/Architecture_Design_Rikkei_Post.md)**
- 🗄️ **[Thiết kế Cơ sở Dữ liệu 56 Thực thể ORM (`Data_Model_ERD_Rikkei_Post.md`)](file:///d:/My_Project/Logistics_research_project/documents/Data_Model_ERD_Rikkei_Post.md)**
- 🛡️ **[Chiến lược Sao lưu & Phục hồi Thảm họa Cloudflare R2 (`Data_Backup_And_Disaster_Recovery_Strategy.md`)](file:///d:/My_Project/Logistics_research_project/documents/Data_Backup_And_Disaster_Recovery_Strategy.md)**
- 🔄 **[Bộ 08 Sơ đồ Luồng Nghiệp vụ Chi tiết (`business_flows/`)](file:///d:/My_Project/Logistics_research_project/business_flows/README.md)**

### 2. README Chi tiết Từng Dịch vụ
- ☕ **[Core Backend README (`backend/README.md`)](file:///d:/My_Project/Logistics_research_project/backend/README.md)**
- ⚡ **[Go Dispatch Engine README (`go-dispatch/README.md`)](file:///d:/My_Project/Logistics_research_project/go-dispatch/README.md)**
- 🌐 **[React Web Portal README (`frontend/README.md`)](file:///d:/My_Project/Logistics_research_project/frontend/README.md)**
- 📱 **[Mobile Driver App README (`mobile-driver/README.md`)](file:///d:/My_Project/Logistics_research_project/mobile-driver/README.md)**

### 3. Gói Slide HTML Giới thiệu Sản phẩm cho Khách hàng (`presentation/`)
- 🎬 **[Slide HTML Trình chiếu Sản phẩm (`presentation/Slide_Gioi_Thieu_San_Pham_Rikkei_Post.html`)](file:///d:/My_Project/Logistics_research_project/presentation/Slide_Gioi_Thieu_San_Pham_Rikkei_Post.html)**
- 🎤 **[Kịch bản Thuyết trình Chi tiết (`presentation/Kich_Ban_Thuyet_Trinh_San_Pham.md`)](file:///d:/My_Project/Logistics_research_project/presentation/Kich_Ban_Thuyet_Trinh_San_Pham.md)**
- 📸 **[Danh sách Ảnh Chụp Thực tế Cần Bỏ Vào `presentation/images/` (`presentation/DANH_SACH_ANH_CAN_CHUP.md`)](file:///d:/My_Project/Logistics_research_project/presentation/DANH_SACH_ANH_CAN_CHUP.md)**

---

## 🚀 HƯỚNG DẪN KHỞI CHẠY HỆ THỐNG (2 CHẾ ĐỘ)

### Chế độ A: Chạy Hybrid Dev Trực tiếp trên Máy (Khuyên dùng khi Phát triển & Demo App Mobile)

Chế độ này chỉ chạy các container hạ tầng nền trên Docker, còn 4 ứng dụng chạy trực tiếp trên máy host để sửa code/reload tức thì mà không tốn thời gian build lại Docker image:

#### Bước 1: Bật hạ tầng nền (PostgreSQL `:5433`, Redis `:6379`, Kafka `:9092`, Kafka UI `:8089`)
```powershell
docker compose --profile dev up -d postgres redis kafka kafka-ui
```

#### Bước 2: Chạy Spring Boot Core Backend (`:8080`)
```powershell
cd backend
$env:GO_DISPATCH_URL="http://localhost:8085"
.\gradlew.bat bootRun
```

#### Bước 3: Chạy Go Dispatch Microservice (`:8085`)
```powershell
cd go-dispatch
$env:OSRM_BASE_URL="https://router.project-osrm.org"
$env:REDIS_ADDR="localhost:6379"
$env:REDIS_PASSWORD="rkp_redis_2026"
$env:KAFKA_BROKERS="localhost:9092"
$env:BACKEND_BASE_URL="http://localhost:8080"
go run ./cmd/server
```

#### Bước 4: Chạy Giao diện Web Portal (`:3000`)
```powershell
cd frontend
npm install
npm run dev
```

#### Bước 5: Chạy Mobile Driver App trên Expo Go (Điện thoại thật cùng mạng Wi-Fi)
```powershell
cd mobile-driver
npm install
npx expo start -c
```
> **💡 Mẹo kết nối Điện thoại (Expo Go) khi đổi mạng Wi-Fi:**
> 1. Đảm bảo điện thoại và máy tính bắt **cùng 1 mạng Wi-Fi** (chế độ mạng Private) và đã mở Firewall Windows cho cổng `8080, 8085`:
>    ```powershell
>    netsh advfirewall firewall add rule name="RikkeiPost 8080-8085" dir=in action=allow protocol=TCP localport=8080,8085
>    ```
> 2. `mobile-driver` đã có cơ chế **tự động nhận diện địa chỉ IP LAN** từ `debuggerHost` của Expo Go nên thông thường bạn không cần sửa tay IP. Nếu dùng mạng đặc biệt cần chỉ định cứng IP (ví dụ `192.168.1.50`), chỉ cần tạo/sửa file `mobile-driver/.env`:
>    ```env
>    EXPO_PUBLIC_API_BASE_URL=http://192.168.1.50:8080/api/v1
>    EXPO_PUBLIC_DISPATCH_HTTP_URL=http://192.168.1.50:8085
>    EXPO_PUBLIC_DISPATCH_WS_URL=ws://192.168.1.50:8085/ws/driver
>    ```

---

### Chế độ B: Triển khai Production Full Docker Compose

Đóng gói và chạy đồng bộ toàn bộ hạ tầng + `backend` + `go-dispatch` + `frontend` Nginx:

```powershell
# Kích hoạt BuildKit để tận dụng bộ nhớ đệm Gradle/Go/npm cache mount tăng tốc build
$env:DOCKER_BUILDKIT=1
$env:COMPOSE_DOCKER_CLI_BUILD=1

docker compose up -d --build
```
*(Tùy chọn: nếu muốn tự host máy chủ bản đồ OSRM Việt Nam offline tại cổng `:5000`, thêm `--profile local-osrm` vào lệnh `docker compose`).*

### Bảng Cổng Dịch vụ (Service Ports)
| Dịch vụ | Địa chỉ truy cập | Ghi chú |
| :--- | :--- | :--- |
| **Web Portal (Dev / Prod)** | `http://localhost:3000` / `http://localhost:80` | Shop, Admin, Kho WMS, Xe tải TMS, Kế toán, CSKH |
| **Spring Boot Core API** | `http://localhost:8080` | REST `/api/v1/*` & STOMP WS `/ws-logistics` |
| **Go Dispatch API & WS** | `http://localhost:8085` | REST `/api/v1/driver/*` & Driver WS `/ws/driver` |
| **Kafka Web UI** | `http://localhost:8089` | Giám sát topics & consumer groups |
| **PostgreSQL 15** | `localhost:5433` | DB: `rkp_logistics`, User: `rkp_admin` |
| **Redis 7** | `localhost:6379` | GEO index, Offer state & Distributed Locks |

---

## ☁️ HƯỚNG DẪN TRIỂN KHAI LÊN VPS MỚI QUA GITHUB ACTIONS CI/CD (VPS 4 GB RAM / 30 GB NVMe)

Hệ thống đã cấu hình sẵn quy trình CI/CD tự động trong [`.github/workflows/deploy.yml`](file:///d:/My_Project/Logistics_research_project/.github/workflows/deploy.yml):
1. Khi bạn push code lên nhánh `main`, **GitHub Actions** (`ubuntu-latest`) sẽ tự đăng nhập Docker Hub, **build sẵn 3 Docker image** (`rkp-backend`, `rkp-frontend`, `rkp-go-dispatch`) và push lên Docker Hub.
2. Tiếp đó, job `deploy-to-vps` sẽ **SSH vào VPS**, đồng bộ `docker-compose.yml` và [`scripts/vps-harden.sh`](file:///d:/My_Project/Logistics_research_project/scripts/vps-harden.sh), chạy tối ưu bảo mật/log, **pull các image dựng sẵn** về và chạy container bằng Docker Compose (**VPS không phải tự build lại code Java/React/Go**).

> **Lưu ý cấu hình định mức trên VPS 4 GB:**
> - Toàn bộ 7 container production (`postgres`, `redis`, `kafka`, `minio`, `backend`, `frontend`, `go-dispatch`) đã được giới hạn tổng `mem_limit` ở mức **2128 MB (~2.08 GB)** và `KAFKA_HEAP_OPTS="-Xmx384m -Xms256m"`.
> - Không bật `--profile dev` (`kafka-ui`, `mailhog`) và không bật `--profile local-osrm` trực tiếp trên VPS 4 GB (giữ nguyên `OSRM_BASE_URL=https://router.project-osrm.org`).

### Bước 1: Cài đặt Docker & tạo Swap trên VPS mới (chỉ làm 1 lần đầu)

SSH vào VPS Ubuntu/Debian mới thuê bằng quyền `root` (hoặc user có `sudo` không yêu cầu mật khẩu):

```bash
ssh root@<VPS_IP>
```

Cập nhật hệ điều hành và cài đặt Docker Engine + Docker Compose v2 plugin:

```bash
apt-get update && apt-get upgrade -y
curl -fsSL https://get.docker.com | sh
systemctl enable docker
systemctl start docker

# Kiểm tra phiên bản Docker & Docker Compose v2
docker --version
docker compose version
```

Tạo thêm **Swap 2 GB** làm vùng đệm an toàn khi các container JVM (`kafka`, `backend`) khởi động đồng thời:

```bash
fallocate -l 2G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
sysctl vm.swappiness=10
echo 'vm.swappiness=10' >> /etc/sysctl.conf
free -h
```

*(Khuyên dùng)* Tạo khóa SSH dành riêng cho GitHub Actions để không phải lưu mật khẩu `root` lên GitHub Secrets:

```bash
ssh-keygen -t ed25519 -C "github-actions-deploy" -f ~/.ssh/rkp_deploy -N ""
cat ~/.ssh/rkp_deploy.pub >> ~/.ssh/authorized_keys
chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys

# In Private Key để dán vào GitHub Secret VPS_SSH_KEY
cat ~/.ssh/rkp_deploy
```

### Bước 2: Khởi tạo file biến môi trường `.env` Production trên VPS

Ngay trên VPS, tạo thư mục `/root/rkp_project` và tệp `.env` chứa thông số thật của hệ thống (thay thế các giá trị `<...>` bằng mật khẩu/key production của bạn):

```bash
mkdir -p /root/rkp_project
cat <<'EOF' > /root/rkp_project/.env
# Khóa toàn bộ cổng nội bộ (5433, 6379, 9092, 9000, 9001, 8080, 8085) về localhost
DOCKER_BIND_IP=127.0.0.1
DOCKER_USERNAME=<dockerhub_username>
FRONTEND_PORT=80

# Thông số DB, Redis & JWT/Internal Secret (bắt buộc đổi sang chuỗi mạnh cho Production; tránh ký tự '$' trong .env)
POSTGRES_DB=rkp_logistics
POSTGRES_USER=rkp_admin
POSTGRES_PASSWORD=<mat_khau_postgres_manh>
REDIS_PASSWORD=<mat_khau_redis_manh>
APP_JWT_SECRET=<chuoi_jwt_secret_base64_it_nhat_64_ky_tu>
APP_SEED_DEMO_PASSWORD=<mat_khau_tai_khoan_seed_demo_hoac_de_mac_dinh_Password@123>
INTERNAL_API_SECRET=<chuoi_internal_secret_rieng>

# Dùng máy chủ định tuyến OSRM công cộng để tiết kiệm RAM/SSD
OSRM_BASE_URL=https://router.project-osrm.org

# Tích hợp dịch vụ ngoài (Mail SMTP, PayOS VietQR, OAuth2, Cloudflare R2)
SPRING_MAIL_HOST=smtp.gmail.com
SPRING_MAIL_PORT=587
SPRING_MAIL_USERNAME=<email_smtp>
SPRING_MAIL_PASSWORD=<app_password_smtp>
PAYOS_CLIENT_ID=<payos_client_id>
PAYOS_API_KEY=<payos_api_key>
PAYOS_CHECKSUM_KEY=<payos_checksum_key>
GOOGLE_CLIENT_ID=<google_client_id>
GITHUB_CLIENT_ID=<github_client_id>
GITHUB_CLIENT_SECRET=<github_client_secret>
R2_ACCOUNT_ID=<r2_account_id>
R2_ACCESS_KEY_ID=<r2_access_key_id>
R2_SECRET_ACCESS_KEY=<r2_secret_access_key>
R2_BUCKET_NAME=rikkei-post
R2_PUBLIC_URL_PREFIX=<r2_public_url_prefix>
EOF
chmod 600 /root/rkp_project/.env
```

### Bước 3: Khai báo GitHub Secrets trên Repository

Trên GitHub, vào **Settings → Secrets and variables → Actions → New repository secret** và thêm các biến sau:

| Tên Secret | Bắt buộc | Giá trị cần điền |
| :--- | :---: | :--- |
| `DOCKER_USERNAME` | Có | Tên tài khoản Docker Hub của bạn |
| `DOCKER_PASSWORD` | Có | Password hoặc Access Token Docker Hub |
| `VPS_HOST` | Có | Địa chỉ IP công khai của VPS |
| `VPS_USERNAME` | Có | Tên user SSH trên VPS (khuyên dùng `root`) |
| `VPS_SSH_KEY` | Có *(hoặc dùng `VPS_PASSWORD`)* | Toàn bộ nội dung Private Key vừa in ở Bước 1 (`-----BEGIN OPENSSH PRIVATE KEY----- ...`) |
| `VPS_PASSWORD` | Tùy chọn | Mật khẩu SSH VPS (chỉ cần nếu không dùng `VPS_SSH_KEY`) |
| `VPS_PORT` | Tùy chọn | Cổng SSH nếu VPS không dùng cổng mặc định `22` |
| `VITE_API_BASE_URL` | Tùy chọn | **Nên để trống / không tạo**, để Frontend mặc định gọi `/api/v1` qua Nginx cùng domain |

### Bước 4: Kích hoạt Deploy tự động & Kiểm tra vận hành trên VPS

Từ máy cá nhân, đẩy code lên nhánh `main` (hoặc vào tab **Actions → CI/CD Pipeline - Rikkei Post Logistics → Run/Re-run all jobs** trên GitHub):

```bash
git push origin main
```

Trong quá trình deploy, workflow sẽ tự động chạy [`scripts/vps-harden.sh`](file:///d:/My_Project/Logistics_research_project/scripts/vps-harden.sh) để cấu hình **Docker log rotation** (`max-size: 10m`, `max-file: 3`), gắn `DOCKER_BIND_IP=127.0.0.1` và bật **UFW chỉ mở cổng `22`, `80`, `443`**. Sau khi GitHub Actions báo xanh, SSH lại vào VPS kiểm tra:

```bash
cd /root/rkp_project

# 1. Kiểm tra đủ 7 container production đã Up và mức tiêu thụ RAM thực tế
docker compose ps
docker stats --no-stream

# 2. Kiểm tra cấu hình log rotation toàn cục của Docker
cat /etc/docker/daemon.json

# 3. Kiểm tra tường lửa UFW (chỉ cho phép 22, 80, 443) và socket đang bind về 127.0.0.1
ufw status verbose
ss -tlnp

# 4. Kiểm tra HTTP/Nginx trả lời trên cổng 80
curl -I http://localhost/

# 5. Xem log realtime nếu cần kiểm tra khởi động Spring Boot / Go Dispatch
docker compose logs -f --tail=100 backend go-dispatch frontend
```

### Bước 5: Gắn Tên miền, HTTPS (`443`) & Trỏ Mobile Driver App lên VPS

Vì mọi cổng nội bộ (`8080`, `8085`, `5433`, `6379`, `9092`, `9000`, `9001`) đã được khóa về `127.0.0.1` và chặn bởi UFW, cả Web Portal lẫn Mobile Driver App đều kết nối thống nhất qua **Nginx trên cổng `80` / `443`** ([`frontend/nginx.conf`](file:///d:/My_Project/Logistics_research_project/frontend/nginx.conf)):
- Trỏ bản ghi DNS `A` của tên miền (ví dụ `rikkeipost.vn`) về `<VPS_IP>`, rồi bật Proxy + SSL trên Cloudflare (hoặc cấu hình Nginx/Certbot trên host VPS chuyển tiếp `443` về `http://127.0.0.1:80`).
- Cập nhật biến kết nối cho Mobile Driver App (`mobile-driver/.env`) khi build/chạy với server thật:

```env
EXPO_PUBLIC_API_BASE_URL=https://rikkeipost.vn/api/v1
EXPO_PUBLIC_DISPATCH_HTTP_URL=https://rikkeipost.vn
EXPO_PUBLIC_DISPATCH_WS_URL=wss://rikkeipost.vn/ws/driver
```

- *(Tùy chọn)* Nếu muốn bật thêm cron tự động backup CSDL PostgreSQL ban đêm trên VPS (có thể bật `ENABLE_OFFSITE_BACKUP=true` trong `scripts/backup-db.sh` nếu dùng `rclone` đẩy lên Cloudflare R2/S3), chép thư mục `scripts/` từ máy cá nhân lên VPS rồi cài cron:

```bash
# Chạy trên máy cá nhân (từ thư mục gốc dự án)
scp -r scripts root@<VPS_IP>:/root/rkp_project/

# Sau đó chạy trên VPS
ssh root@<VPS_IP> "sed -i 's/\r$//' /root/rkp_project/scripts/*.sh && chmod +x /root/rkp_project/scripts/*.sh && /root/rkp_project/scripts/install-cron-backup.sh"
```
