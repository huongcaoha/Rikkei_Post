# CHIẾN LƯỢC LƯU TRỮ ĐÁM MÂY, SAO LƯU & PHỤC HỒI THẢM HỌA (CLOUD STORAGE & DR v4.0)
**Hệ thống Bưu chính & Giao hàng Hỏa tốc Thông minh Rikkei_Post**

---

## 1. Kiến trúc Lưu trữ Tách biệt 2 Tầng Đám mây (Zero Local File Dependency)

Để đảm bảo hệ thống vận hành chuẩn Production (stateless containers, có thể mở rộng ngang mà không mất ảnh khi xóa/tạo lại container), toàn bộ tài nguyên tệp của **Rikkei_Post** được phân tách hoàn toàn lên 2 dịch vụ đám mây chuyên dụng:

| Loại dữ liệu | Dịch vụ Đám mây | Cơ chế Tải lên & Phục vụ |
| :--- | :--- | :--- |
| **Ảnh POD giao/hoàn hàng, Ảnh CCCD/GPLX tài xế, Ảnh chuẩn FaceID & Avatar** | **Cloudinary CDN** | Upload bất đồng bộ siêu tốc qua **Apache Kafka** (`/api/v1/media/upload-async` & `/api/v1/media/upload-base64-async`), trả URL HTTPS ngay lập tức `< 20ms`, phân phối qua mạng lưới CDN toàn cầu. |
| **Bản sao lưu Cơ sở dữ liệu PostgreSQL (`.sql.gz`)** | **Cloudflare R2 (S3 API)** | Cron Job tự động chạy hàng đêm (`01:00 AM`) trích xuất `pg_dump`, nén `gzip -9`, ký chuẩn AWS SigV4 đẩy thẳng lên R2 với **0 VNĐ phí băng thông tải ra (Zero Egress Fee)**. |

---

## 2. Mục tiêu Khôi phục Thảm họa (RPO & RTO)

| Chỉ số | Mục tiêu Cam kết | Giải pháp Kỹ thuật |
| :--- | :--- | :--- |
| **RPO (Recovery Point Objective)** | `< 1 giờ` | Tự động sao lưu định kỳ + Trigger sao lưu tức thời từ giao diện Quản trị viên (`AdminBackupManagementPage`) |
| **RTO (Recovery Time Objective)** | `< 15 phút` | Kịch bản khôi phục tự động `scripts/restore-db.sh` nạp lại toàn bộ 56 bảng PostgreSQL |
| **Toàn vẹn dữ liệu** | `SHA-256 Verified` | Kiểm tra mã băm và lưu đối chiếu trực tiếp trong bảng `backup_histories` |

---

## 3. Luồng Upload Đa phương tiện Chạy ngầm qua Kafka (`Cloudinary`)

```mermaid
sequenceDiagram
    participant App as Mobile Driver / Web
    participant API as MediaController (:8080)
    participant Kafka as Kafka Topic (media-upload)
    participant Worker as MediaUploadKafkaConsumer
    participant CDN as Cloudinary Cloud

    App->>API: POST /api/v1/media/upload-base64-async (Ảnh POD / Hồ sơ)
    API->>API: Validate định dạng & kích thước <= 10MB + Sinh publicId & expectedUrl
    API->>Kafka: Enqueue MediaUploadTaskEvent (Base64 payload)
    API-->>App: 200 OK (< 20ms) { url: expectedUrl, queued: true }
    Kafka->>Worker: Tiêu thụ sự kiện chạy ngầm
    Worker->>CDN: Upload binary bytes với đúng publicId & overwrite=true
    CDN-->>Worker: Lưu trữ hoàn tất trên HTTPS CDN
```

---

## 4. Quy trình Sao lưu & Phục hồi CSDL trên VPS (`Cloudflare R2`)

### Sao lưu tự động hàng đêm hoặc kích hoạt từ Admin Portal
- Quản trị viên có thể theo dõi dung lượng, trạng thái và kích hoạt sao lưu ngay trên trang **`/admin/backups`** (`BackupController` / `AdminBackupManagementPage`).
- Trên máy chủ Linux/VPS, cài đặt lịch tự động lúc `01:00 AM`:
  ```bash
  chmod +x scripts/backup-db.sh scripts/restore-db.sh scripts/install-cron-backup.sh
  ./scripts/install-cron-backup.sh
  ```
