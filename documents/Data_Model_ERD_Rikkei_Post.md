# TÀI LIỆU THIẾT KẾ CƠ SỞ DỮ LIỆU CODE-FIRST & ORM ENTITY SPECIFICATION
## HỆ THỐNG QUẢN LÝ BƯU CHÍNH & CHUYỂN PHÁT NHANH RIKKEI_POST (PHIÊN BẢN v3.0)

---

| **Thuộc tính** | **Nội dung** |
| :--- | :--- |
| **Dự án** | **Rikkei_Post** - Smart Express Logistics Platform |
| **Tác giả thiết kế** | **Nguyễn Công Hưởng** (Solo Fullstack Lead & Database Architect) |
| **Phương pháp thiết kế** | **Code-First ORM Pattern** (Định nghĩa Entity Java $\rightarrow$ Hibernate tự động sinh Schema CSDL) |
| **Framework ORM** | **Spring Data JPA / Hibernate 6.x** trên nền tảng **Java 21 LTS** & **Spring Boot 4.1.x** |
| **Hệ quản trị CSDL** | **PostgreSQL 15+** |
| **Cấu hình DDL-Auto** | `spring.jpa.hibernate.ddl-auto=update` |
| **Phiên bản tài liệu** | **3.0.0** (Cập nhật đầy đủ 38 Entities, quan hệ, chỉ mục hiệu năng và phân hệ Kế toán/Lương 3P) |
| **Ngày cập nhật** | 27/11/2026 |

---

## 1. SƠ ĐỒ QUAN HỆ THỰC THỂ TỔNG THỂ (MERMAID ERD)

```mermaid
erDiagram
    users ||--o{ user_role : "gán"
    roles ||--o{ user_role : "thuộc về"
    users ||--o{ merchant_addresses : "sở hữu"
    users ||--o{ orders : "tạo (merchant)"
    users ||--o{ merchant_wallets : "sở hữu ví"
    users ||--o{ payroll_records : "nhận lương"
    users ||--o{ attendance_records : "chấm công"
    users ||--o{ payment_vouchers : "lập phiếu"

    merchant_wallets ||--o{ wallet_transactions : "biến động số dư"

    warehouses ||--o{ orders : "bưu cục phụ trách"
    warehouses ||--o{ master_bags : "kho xuất / đích"
    warehouses ||--o{ dispatch_orders : "kho xuất / đích"
    warehouses ||--o{ payment_vouchers : "thuộc bưu cục"

    orders ||--o{ order_tracking_logs : "lịch sử hành trình"
    orders ||--o{ shipper_assignments : "phân công giao nhận"
    orders ||--o{ bag_items : "đóng vào bao"
    orders ||--o{ reconciliation_items : "đối soát"

    master_bags ||--o{ bag_items : "chứa các kiện"
    master_bags ||--o{ dispatch_order_items : "nạp lên xe"

    dispatch_orders ||--o{ dispatch_order_items : "chứa danh sách bao"
    trucks ||--o{ dispatch_orders : "xe vận chuyển"
    users ||--o{ dispatch_orders : "tài xế phụ trách"

    reconciliation_sheets ||--o{ reconciliation_items : "danh sách đơn"
    shippers ||--o{ shipper_cash_submissions : "nộp tiền ca"
```

---

## 2. QUAN HỆ ĐA VAI TRÒ (MANY-TO-MANY USER & ROLE)

Trong hệ thống **Rikkei_Post**, một người dùng có thể sở hữu **nhiều vai trò** (ví dụ: Vừa là Bưu tá `ROLE_SHIPPER` vừa là Nhân viên kho `ROLE_WAREHOUSE_STAFF`, hoặc Vừa là Shop `ROLE_MERCHANT` vừa là Quản trị viên `ROLE_ADMIN`).

```
       +------------------------------------+               +------------------------------------+
       |          Entity: User              |               |          Entity: Role              |
       |          (Table: users)            |               |          (Table: roles)            |
       +------------------------------------+               +------------------------------------+
       | - id: Long (PK, Auto-increment)    | 1           N | - id: Long (PK, Auto-increment)    |
       | - username: String (Unique)        |               | - roleName: String (Unique)        |
       | - password: String                 |               | - description: String              |
       | - fullName: String                 |               +-----------------+------------------+
       | - phoneNumber: String (Unique)     |                                 ^
       | - email: String (Unique)           |                                 | 1
       | - isActive: Boolean                |                                 |
       | - roles: Set<Role>                 |                                 |
       +-----------------+------------------+                                 |
                         | 1                                                  |
                         |          +-------------------------------+         |
                         +--------->|       Table: user_role        |<--------+
                                  N |-------------------------------| N
                                    | - user_id: Long (FK -> users) |
                                    | - role_id: Long (FK -> roles) |
                                    | PRIMARY KEY (user_id, role_id)|
                                    +-------------------------------+
```

---

## 3. DANH MỤC CÁC THỰC THỂ CỐT LÕI (CORE CODE-FIRST ENTITIES)

### 3.1. Phân hệ Bưu gửi & Vận đơn (`Order.java`)
- **Bảng CSDL**: `orders`
- **Chỉ mục hiệu năng (Composite Indexes)**:
  - `idx_orders_tracking_code`: Tra cứu nhanh theo mã vận đơn bưu chính.
  - `idx_orders_merchant_id`: Lọc danh sách đơn hàng theo người gửi.
  - `idx_orders_current_status`: Lọc danh sách theo trạng thái luân chuyển.
  - `idx_orders_routing_code`: Phân luồng chia chọn và gán cửa Chute.
  - `idx_orders_assigned_po`: Tối ưu lọc đơn theo bưu cục phụ trách.
  - `idx_orders_assigned_shipper`: Tối ưu hiển thị đơn hàng trên ứng dụng Shipper.
  - `idx_orders_created_at`: Tối ưu thống kê Dashboard kế toán theo khoảng ngày.
- **Trường dữ liệu quan trọng**:
  - `id`: Long (PK).
  - `tracking_code`: String (Unique, e.g., `RKP261120000001`).
  - `merchant_id`: Long (ID chủ shop).
  - Người gửi: `sender_name`, `sender_phone`, `sender_address`, `sender_province_id`, `sender_ward_name`, `sender_lat`, `sender_lng`.
  - Người nhận: `receiver_name`, `receiver_phone`, `receiver_address`, `receiver_province_id`, `receiver_ward_name`, `receiver_lat`, `receiver_lng`.
  - Trọng lượng & Kích thước: `actual_weight_gram`, `length_cm`, `width_cm`, `height_cm`, `volumetric_weight_gram`, `billable_weight_gram`.
  - Cước phí: `shipping_fee`, `insurance_fee`, `other_surcharge`, `total_fee`, `cod_amount`, `payment_party` (`SENDER`/`RECEIVER`).
  - Lấy hàng: `pickup_type` (`DROP_OFF`/`DOOR_PICKUP`), `pickup_fee`.
  - POD & Ngoại lệ: `pod_photo_url`, `pod_signature_url`, `pod_latitude`, `pod_longitude`, `pod_receiver_name`, `delivery_otp`, `delivery_attempts`, `failure_proof_photo_url`, `rescheduled_delivery_date`.
  - Nghiệp vụ Hoàn hàng & Thu cước Shop: `is_shop_return_fee_collected` (Boolean), `return_fee_paid_method` (`WALLET`/`CASH`), `return_fee_amount` (BigDecimal).
  - Thanh toán & Nộp tiền: `payment_method` (`CASH`/`VIETQR`/`BANK_TRANSFER`), `is_cash_settled` (Boolean), `settled_cash_amount` (BigDecimal), `cash_submission_code`.

### 3.2. Phân hệ Bao tải Gom hàng WMS (`MasterBag.java` & `BagItem.java`)
- **Bảng CSDL**: `master_bags` & `bag_items`
- **Chỉ mục**: `idx_master_bags_code`, `idx_master_bags_seal`, `idx_master_bags_status`.
- **Trường dữ liệu `MasterBag`**:
  - `id`: Long (PK).
  - `bag_code`: String (Unique, e.g., `BAG261127-1001`).
  - `origin_warehouse_id`: Long (FK -> `warehouses`).
  - `dest_warehouse_id`: Long (FK -> `warehouses`).
  - `seal_number`: String (Unique, mã kẹp chì niêm phong).
  - `status`: String (`OPEN`, `SEALED`, `ASSIGNED_TO_DRIVER`, `IN_TRANSIT`, `ARRIVED_AT_HUB`, `UNSEALED`).
  - `assigned_driver_id`, `assigned_driver_name`, `assigned_driver_phone`: Thông tin tài xế nhận bao tải.
  - `assigned_truck_id`, `assigned_truck_plate`: Biển số xe tải chở bao.
  - `dispatched_at`, `arrived_at_hub_at`: Thời gian xuất/nhập kho.
  - `total_items`: Số kiện trong bao.
  - `total_weight_kg`: Tổng cân nặng bao tải.
  - `sealed_by_user_id`, `sealed_at`: Nhân viên niêm phong chì.

### 3.3. Phân hệ Lệnh Điều Vận Xe Tải TMS (`DispatchOrder.java` & `DispatchOrderItem.java`)
- **Bảng CSDL**: `dispatch_orders` & `dispatch_order_items`
- **Chỉ mục**: `idx_dispatch_code`, `idx_dispatch_status`, `idx_dispatch_origin`, `idx_dispatch_dest`, `idx_dispatch_driver`, `idx_dispatch_created_at`.
- **Trường dữ liệu `DispatchOrder`**:
  - `id`: Long (PK).
  - `dispatch_code`: String (Unique, e.g., `DO261127-2969`).
  - `origin_warehouse_id`, `dest_warehouse_id`: FK -> `warehouses`.
  - `driver_id`: FK -> `users` (Tài xế phụ trách).
  - `driver_name`, `driver_phone`: Thông tin tài xế.
  - `truck_id`, `truck_plate`: Xe tải vận chuyển.
  - `status`: String (`PICKED_UP`, `IN_TRANSIT`, `COMPLETED`, `CANCELLED`).
  - `total_bags`, `total_weight_kg`, `total_items`: Tổng tải trọng và kiện.
  - `departure_time`, `completed_time`: Thời gian khởi hành và kết thúc.
- **Trường dữ liệu `DispatchOrderItem`**:
  - `id`: Long (PK).
  - `dispatch_order_id`: FK -> `dispatch_orders`.
  - `master_bag_id`: FK -> `master_bags`.
  - `bag_code`, `seal_number`: Mã bao và seal chì.
  - `status`: String (`LOADED`, `DELIVERED`, `REJECTED`).
  - `is_received_at_dest`: Boolean (Đánh dấu đã được kho đích quét nhập hay chưa).
  - `received_at`: Thời gian kho đích quét nhận.

### 3.4. Phân hệ Kế toán Quản trị & Bảng kê COD (`MerchantWallet.java`, `PaymentVoucher.java`, `ReconciliationSheet.java`)
- **`merchant_wallets`**:
  - `id`: Long (PK).
  - `merchant_id`: Long (Unique).
  - `available_balance`: Số dư khả dụng (dùng cấn trừ cước phát và hoàn hàng).
  - `holding_cod_balance`: Tiền COD đang tạm giữ chờ đối soát.
  - `bank_name`, `bank_account_number`, `bank_account_holder`.
- **`wallet_transactions`**:
  - `transaction_code`, `transaction_type` (`COD_PAYOUT`, `FEE_DEDUCTION`, `WITHDRAWAL`, `DEPOSIT`), `amount`, `balance_after`, `status`.
- **`payment_vouchers`** (Phiếu thu - chi kế toán):
  - `voucher_code`: Mã phiếu dạng `PT-202611-0001` (Thu) hoặc `PC-202611-0001` (Chi).
  - `voucher_type`: `RECEIPT` (Phiếu thu) / `PAYMENT` (Phiếu chi).
  - `category`: Phân loại chi phí (`OPERATING_EXPENSE`, `OFFICE_SUPPLIES`, `VEHICLE_MAINTENANCE`, `FUEL_ALLOWANCE`, `RENTAL`, `SALARY_ADVANCE`, `COD_SETTLEMENT`, `OTHER`).
  - `amount`: Số tiền.
  - `proof_attachment_url`: Link ảnh hóa đơn/chứng từ đính kèm.
  - `status`: `PENDING` (Chờ duyệt), `APPROVED` (Đã duyệt), `REJECTED` (Từ chối).
  - `created_by_user_id`, `approved_by_user_id`, `approved_at`.

### 3.5. Phân hệ Nhân sự & Tính lương 3P Logistics (`PayrollRecord.java` & `AttendanceRecord.java`)
- **`payroll_records`**:
  - `payroll_code`: Mã bảng lương nhân sự dạng `PR-202611-0001`.
  - `month`, `year`, `user_id`, `employee_name`, `role_name`, `warehouse_id`.
  - Sản lượng: `standard_work_days`, `actual_work_days`, `total_work_hours`, `overtime_hours`, `delivered_orders_count`, `picked_orders_count`, `total_trip_km`, `sorted_packages_count`.
  - Cấu trúc 3P: `base_salary_p1` (Lương vị trí P1), `production_salary_p2` (Lương sản lượng P2), `bonus_kpi_p3` (Thưởng hiệu quả P3).
  - Phụ cấp & Khấu trừ: `allowance_fuel`, `allowance_phone`, `allowance_other`, `deduction_debt`, `net_salary` (Thực lĩnh).
  - AI Explain: `ai_explanation_report` (Báo cáo giải trình AI chi tiết), `status` (`DRAFT`, `APPROVED`, `PAID`).
- **`attendance_records`**:
  - `user_id`, `check_in_time`, `check_out_time`, `face_matched` (Boolean), `match_confidence` (Độ khớp FaceID), `gps_lat`, `gps_lng`, `status`.

---

## 4. TỐI ƯU HÓA HIỆU NĂNG CHỈ MỤC CƠ SỞ DỮ LIỆU (DATABASE INDEXING STRATEGY)

Để đáp ứng khối lượng xử lý hàng triệu bưu gửi mỗi ngày và giảm tải cho CPU của máy chủ PostgreSQL, hệ thống thiết lập các chỉ mục tối ưu:

| Bảng CSDL | Tên Index | Các cột được đánh chỉ mục | Mục đích tối ưu |
| :--- | :--- | :--- | :--- |
| `orders` | `idx_orders_tracking_code` | `tracking_code` (Unique) | Tra cứu vận đơn $< 5\text{ms}$ |
| `orders` | `idx_orders_current_status`| `current_status` | Lọc danh sách trạng thái luân chuyển |
| `orders` | `idx_orders_assigned_po`   | `assigned_post_office_id` | Lọc nhanh bưu gửi theo bưu cục quản lý |
| `orders` | `idx_orders_assigned_shipper` | `assigned_shipper_id` | Tải đơn hàng nhanh trên app Bưu tá |
| `orders` | `idx_orders_created_at`    | `created_at` | Truy vấn Dashboard Kế toán theo khoảng ngày |
| `master_bags` | `idx_master_bags_seal`| `seal_number` (Unique) | Bắn súng barcode mã seal kẹp chì |
| `dispatch_orders` | `idx_dispatch_code`| `dispatch_code` (Unique) | Tìm kiếm lệnh điều vận xe tải |
| `payment_vouchers` | `idx_voucher_status` | `status`, `voucher_type` | Phân trang danh sách phiếu duyệt chi |
| `payroll_records` | `idx_payroll_user_period` | `user_id, month, year` | Kiểm tra tránh trùng lặp bảng lương |

---

*Tác giả và Kiến trúc sư CSDL:*
**Nguyễn Công Hưởng** *(Solo Fullstack Lead & Database Architect)*
