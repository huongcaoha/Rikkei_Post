-- =============================================================================
-- RIKKEI_POST SMART LOGISTICS & EXPRESS DELIVERY PLATFORM - DATABASE INITIALIZATION
-- Project: Rikkei_Post
-- Author & System Architect: Nguyễn Công Hưởng (Solo Fullstack Lead)
-- Platform: PostgreSQL 15+ / Spring Boot 4.1.x Code-First JPA Compatible
-- Version: 3.0.0 (Updated: 2026-11-27)
-- =============================================================================

-- Enable UUID extension if needed
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================================================
-- 1. PHÂN HỆ XÁC THỰC, NGƯỜI DÙNG & ĐA VAI TRÒ (AUTH & RBAC SCHEMA)
-- =============================================================================

CREATE TABLE IF NOT EXISTS roles (
    id BIGSERIAL PRIMARY KEY,
    role_name VARCHAR(50) NOT NULL UNIQUE,
    description VARCHAR(255) NULL
);

INSERT INTO roles (id, role_name, description) VALUES
(1, 'ROLE_ADMIN', 'Quản trị viên hệ thống tối cao'),
(2, 'ROLE_MERCHANT', 'Chủ shop thương mại điện tử / Khách hàng gửi bưu gửi'),
(3, 'ROLE_SHIPPER', 'Bưu tá giao nhận và tài xế xe tải'),
(4, 'ROLE_WAREHOUSE_STAFF', 'Thủ kho & Nhân viên chia chọn bưu cục/Hub'),
(5, 'ROLE_DISPATCHER', 'Điều phối viên mạng lưới vận tải'),
(6, 'ROLE_ACCOUNTANT', 'Kế toán trưởng & Quản trị tài chính ngân quỹ')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    phone_number VARCHAR(20) NOT NULL UNIQUE,
    email VARCHAR(100) NOT NULL UNIQUE,
    avatar_url VARCHAR(500) NULL,
    assigned_post_office_id BIGINT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone_number);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- Bảng trung gian Many-to-Many giữa User và Role
CREATE TABLE IF NOT EXISTS user_role (
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id BIGINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE IF NOT EXISTS merchant_addresses (
    id BIGSERIAL PRIMARY KEY,
    merchant_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    contact_name VARCHAR(100) NOT NULL,
    contact_phone VARCHAR(20) NOT NULL,
    province_id INT NOT NULL,
    province_name VARCHAR(100) NOT NULL,
    district_id INT NULL,
    district_name VARCHAR(100) NULL,
    ward_id INT NULL,
    ward_name VARCHAR(100) NULL,
    street_address TEXT NOT NULL,
    latitude DECIMAL(10, 7) NULL,
    longitude DECIMAL(10, 7) NULL,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- =============================================================================
-- 2. PHÂN HỆ MẠNG LƯỚI KHO BÃI & BƯU CỤC (WAREHOUSES & POST OFFICES)
-- =============================================================================

CREATE TABLE IF NOT EXISTS warehouses (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(40) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    type VARCHAR(30) NOT NULL CHECK (type IN ('HUB', 'SPOKE_POST_OFFICE')),
    province_id INT NOT NULL,
    district_id INT NULL,
    address TEXT NOT NULL,
    latitude DECIMAL(10, 7) NOT NULL,
    longitude DECIMAL(10, 7) NOT NULL,
    capacity_packages INT NOT NULL DEFAULT 50000,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO warehouses (id, code, name, type, province_id, district_id, address, latitude, longitude) VALUES
(1, 'HUB_HN_NORTH', 'Trung tâm Khai thác Hub Bắc Hà Nội', 'HUB', 1, 1, 'Khu công nghiệp Quang Minh, Mê Linh, Hà Nội', 21.1833000, 105.7500000),
(2, 'HUB_SGN_SOUTH', 'Tổng kho Trung chuyển Liên miền Miền Nam (Mega Regional Hub)', 'HUB', 79, 760, 'Khu công nghiệp Tân Bình, Tân Phú, TP.HCM', 10.8010000, 106.6320000),
(3, 'SPOKE_HN_HADONG', 'Bưu cục The Pride - Hà Đông', 'SPOKE_POST_OFFICE', 1, 5, 'KĐT The Pride, Phố Nguyễn Thanh Bình, La Khê, Hà Đông, Hà Nội', 20.9723000, 105.7582000),
(4, 'SPOKE_HCM_BENTHANH', 'Bưu cục Chợ Bến Thành', 'SPOKE_POST_OFFICE', 79, 760, 'Số 58 Lê Lợi, Phường Bến Thành, Quận 1, TP.HCM', 10.7725000, 106.6980000)
ON CONFLICT (id) DO NOTHING;

-- Bảng giá cước động
CREATE TABLE IF NOT EXISTS pricing_matrix (
    id SERIAL PRIMARY KEY,
    service_type VARCHAR(30) NOT NULL,
    zone_type VARCHAR(30) NOT NULL CHECK (zone_type IN ('INTRA_PROVINCE', 'INTRA_REGION', 'INTER_REGION_NEAR', 'INTER_REGION_FAR')),
    base_weight_gram INT NOT NULL DEFAULT 500,
    base_price DECIMAL(12, 2) NOT NULL,
    step_weight_gram INT NOT NULL DEFAULT 500,
    step_price DECIMAL(12, 2) NOT NULL,
    estimated_delivery_hours INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

INSERT INTO pricing_matrix (service_type, zone_type, base_weight_gram, base_price, step_weight_gram, step_price, estimated_delivery_hours) VALUES
('STANDARD', 'INTRA_PROVINCE', 500, 16000.00, 500, 3000.00, 24),
('STANDARD', 'INTRA_REGION', 500, 26000.00, 500, 5000.00, 48),
('STANDARD', 'INTER_REGION_NEAR', 500, 32000.00, 500, 6000.00, 72),
('STANDARD', 'INTER_REGION_FAR', 500, 38000.00, 500, 7000.00, 96),
('EXPRESS', 'INTRA_PROVINCE', 500, 24000.00, 500, 4500.00, 12),
('EXPRESS', 'INTER_REGION_FAR', 500, 49000.00, 500, 9500.00, 24)
ON CONFLICT DO NOTHING;

-- =============================================================================
-- 3. PHÂN HỆ QUẢN LÝ BƯU GỬI & ĐƠN HÀNG (ORDERS & TRACKING)
-- =============================================================================

CREATE TABLE IF NOT EXISTS orders (
    id BIGSERIAL PRIMARY KEY,
    tracking_code VARCHAR(30) NOT NULL UNIQUE,
    merchant_id BIGINT NOT NULL,
    sender_name VARCHAR(100) NOT NULL,
    sender_phone VARCHAR(20) NOT NULL,
    sender_address TEXT NOT NULL,
    sender_province_id INT NOT NULL,
    sender_district_id INT NULL,
    sender_ward_id INT NULL,
    sender_ward_name VARCHAR(100) NULL,
    sender_lat DECIMAL(10, 7) NULL,
    sender_lng DECIMAL(10, 7) NULL,
    receiver_name VARCHAR(100) NOT NULL,
    receiver_phone VARCHAR(20) NOT NULL,
    receiver_address TEXT NOT NULL,
    receiver_province_id INT NOT NULL,
    receiver_district_id INT NULL,
    receiver_ward_id INT NULL,
    receiver_ward_name VARCHAR(100) NULL,
    receiver_lat DECIMAL(10, 7) NULL,
    receiver_lng DECIMAL(10, 7) NULL,
    item_name VARCHAR(255) NOT NULL,
    item_value DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    actual_weight_gram INT NOT NULL,
    length_cm INT NOT NULL DEFAULT 10,
    width_cm INT NOT NULL DEFAULT 10,
    height_cm INT NOT NULL DEFAULT 10,
    volumetric_weight_gram INT NOT NULL,
    billable_weight_gram INT NOT NULL,
    shipping_fee DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    insurance_fee DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    other_surcharge DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    total_fee DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    cod_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    payment_party VARCHAR(20) NOT NULL CHECK (payment_party IN ('SENDER', 'RECEIVER')),
    service_type VARCHAR(30) NOT NULL CHECK (service_type IN ('STANDARD', 'EXPRESS', 'ROAD_FREIGHT')),
    pickup_type VARCHAR(30) DEFAULT 'DROP_OFF',
    pickup_fee DECIMAL(12, 2) DEFAULT 0.00,
    routing_code VARCHAR(30) NOT NULL,
    current_status VARCHAR(40) NOT NULL DEFAULT 'CREATED',
    delivery_attempts INT NOT NULL DEFAULT 0,
    notes TEXT NULL,
    pod_photo_url TEXT NULL,
    pod_signature_url TEXT NULL,
    pod_latitude DECIMAL(10, 7) NULL,
    pod_longitude DECIMAL(10, 7) NULL,
    pod_receiver_name VARCHAR(100) NULL,
    delivery_otp VARCHAR(10) NULL,
    rescheduled_delivery_date DATE NULL,
    failure_proof_photo_url TEXT NULL,
    payment_method VARCHAR(30) DEFAULT 'CASH',
    assigned_shipper_id BIGINT NULL,
    assigned_shipper_name VARCHAR(100) NULL,
    assigned_shipper_phone VARCHAR(20) NULL,
    assigned_post_office_id BIGINT NULL,
    assigned_route_id BIGINT NULL,
    pickup_completed_at TIMESTAMP WITH TIME ZONE NULL,
    delivered_at TIMESTAMP WITH TIME ZONE NULL,
    is_reconciled BOOLEAN DEFAULT FALSE,
    reconciliation_sheet_code VARCHAR(40) NULL,
    is_cash_settled BOOLEAN DEFAULT FALSE,
    settled_cash_amount DECIMAL(12, 2) DEFAULT 0.00,
    cash_submission_code VARCHAR(50) NULL,
    estimated_delivery_at TIMESTAMP WITH TIME ZONE NULL,
    is_shop_return_fee_collected BOOLEAN DEFAULT FALSE,
    return_fee_paid_method VARCHAR(30) NULL,
    return_fee_amount DECIMAL(12, 2) DEFAULT 0.00,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Chỉ mục tối ưu hoá hiệu năng
CREATE INDEX IF NOT EXISTS idx_orders_tracking_code ON orders(tracking_code);
CREATE INDEX IF NOT EXISTS idx_orders_merchant_id ON orders(merchant_id);
CREATE INDEX IF NOT EXISTS idx_orders_current_status ON orders(current_status);
CREATE INDEX IF NOT EXISTS idx_orders_routing_code ON orders(routing_code);
CREATE INDEX IF NOT EXISTS idx_orders_assigned_po ON orders(assigned_post_office_id);
CREATE INDEX IF NOT EXISTS idx_orders_assigned_shipper ON orders(assigned_shipper_id);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at);

CREATE TABLE IF NOT EXISTS order_tracking_logs (
    id BIGSERIAL PRIMARY KEY,
    tracking_code VARCHAR(30) NOT NULL,
    status VARCHAR(40) NOT NULL,
    location_type VARCHAR(30) NOT NULL,
    location_id BIGINT NOT NULL,
    location_name VARCHAR(150) NOT NULL,
    description TEXT NOT NULL,
    actor_id BIGINT NOT NULL,
    actor_name VARCHAR(100) NOT NULL,
    gps_lat DECIMAL(10, 7) NULL,
    gps_lng DECIMAL(10, 7) NULL,
    device_info VARCHAR(100) NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_tracking_logs_code ON order_tracking_logs(tracking_code, created_at DESC);

-- =============================================================================
-- 4. PHÂN HỆ WMS BAO TẢI MASTER BAG & KẸP CHÌ SEAL
-- =============================================================================

CREATE TABLE IF NOT EXISTS master_bags (
    id BIGSERIAL PRIMARY KEY,
    bag_code VARCHAR(40) NOT NULL UNIQUE,
    origin_warehouse_id BIGINT NOT NULL REFERENCES warehouses(id),
    dest_warehouse_id BIGINT NOT NULL REFERENCES warehouses(id),
    seal_number VARCHAR(60) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
    assigned_driver_id BIGINT NULL,
    assigned_driver_name VARCHAR(100) NULL,
    assigned_driver_phone VARCHAR(30) NULL,
    assigned_truck_id BIGINT NULL,
    assigned_truck_plate VARCHAR(30) NULL,
    dispatched_at TIMESTAMP WITH TIME ZONE NULL,
    arrived_at_hub_at TIMESTAMP WITH TIME ZONE NULL,
    total_items INT NOT NULL DEFAULT 0,
    total_weight_kg DECIMAL(8, 2) NOT NULL DEFAULT 0.00,
    sealed_by_user_id BIGINT NULL,
    sealed_at TIMESTAMP WITH TIME ZONE NULL,
    manifest_id BIGINT NULL,
    notes TEXT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_master_bags_code ON master_bags(bag_code);
CREATE INDEX IF NOT EXISTS idx_master_bags_seal ON master_bags(seal_number);
CREATE INDEX IF NOT EXISTS idx_master_bags_status ON master_bags(status);

CREATE TABLE IF NOT EXISTS bag_items (
    id BIGSERIAL PRIMARY KEY,
    bag_id BIGINT NOT NULL REFERENCES master_bags(id) ON DELETE CASCADE,
    tracking_code VARCHAR(30) NOT NULL,
    weight_gram INT NOT NULL,
    scanned_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- =============================================================================
-- 5. PHÂN HỆ TMS VẬN TẢI & LỆNH ĐIỀU VẬN XE TẢI (DISPATCH ORDERS)
-- =============================================================================

CREATE TABLE IF NOT EXISTS trucks (
    id BIGSERIAL PRIMARY KEY,
    plate_number VARCHAR(30) NOT NULL UNIQUE,
    model_name VARCHAR(100) NULL,
    max_payload_kg DECIMAL(10, 2) NOT NULL DEFAULT 5000.00,
    current_warehouse_id BIGINT NULL REFERENCES warehouses(id),
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO trucks (id, plate_number, model_name, max_payload_kg, current_warehouse_id) VALUES
(1, '29C-999.99', 'Hino 5 Tấn Thùng Kín Bưu Chính', 5000.00, 1),
(2, '51D-888.88', 'Isuzu 8 Tấn Đường Trục Bắc Nam', 8000.00, 2)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS dispatch_orders (
    id BIGSERIAL PRIMARY KEY,
    dispatch_code VARCHAR(40) NOT NULL UNIQUE,
    origin_warehouse_id BIGINT NOT NULL REFERENCES warehouses(id),
    dest_warehouse_id BIGINT NOT NULL REFERENCES warehouses(id),
    driver_id BIGINT NOT NULL REFERENCES users(id),
    driver_name VARCHAR(100) NOT NULL,
    driver_phone VARCHAR(30) NULL,
    truck_id BIGINT NULL REFERENCES trucks(id),
    truck_plate VARCHAR(30) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PICKED_UP',
    total_bags INT NOT NULL DEFAULT 0,
    total_weight_kg DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    total_items INT NOT NULL DEFAULT 0,
    notes TEXT NULL,
    departure_time TIMESTAMP WITH TIME ZONE NULL,
    completed_time TIMESTAMP WITH TIME ZONE NULL,
    created_user_id BIGINT NULL,
    created_user_name VARCHAR(100) NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_dispatch_code ON dispatch_orders(dispatch_code);
CREATE INDEX IF NOT EXISTS idx_dispatch_status ON dispatch_orders(status);
CREATE INDEX IF NOT EXISTS idx_dispatch_driver ON dispatch_orders(driver_id);
CREATE INDEX IF NOT EXISTS idx_dispatch_created_at ON dispatch_orders(created_at);

CREATE TABLE IF NOT EXISTS dispatch_order_items (
    id BIGSERIAL PRIMARY KEY,
    dispatch_order_id BIGINT NOT NULL REFERENCES dispatch_orders(id) ON DELETE CASCADE,
    master_bag_id BIGINT NOT NULL REFERENCES master_bags(id),
    bag_code VARCHAR(40) NOT NULL,
    seal_number VARCHAR(60) NULL,
    total_items INT NOT NULL DEFAULT 0,
    weight_kg DECIMAL(8, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(30) NOT NULL DEFAULT 'LOADED',
    is_received_at_dest BOOLEAN NOT NULL DEFAULT FALSE,
    received_at TIMESTAMP WITH TIME ZONE NULL,
    received_by_user_id BIGINT NULL,
    notes TEXT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- =============================================================================
-- 6. PHÂN HỆ TÀI CHÍNH KẾ TOÁN & ĐỐI SOÁT COD (FINANCE & BILLING)
-- =============================================================================

CREATE TABLE IF NOT EXISTS merchant_wallets (
    id BIGSERIAL PRIMARY KEY,
    merchant_id BIGINT NOT NULL UNIQUE,
    available_balance DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    holding_cod_balance DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    total_withdrawn DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    bank_name VARCHAR(100) NULL,
    bank_account_number VARCHAR(50) NULL,
    bank_account_holder VARCHAR(100) NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
    id BIGSERIAL PRIMARY KEY,
    merchant_id BIGINT NOT NULL,
    wallet_id BIGINT NOT NULL REFERENCES merchant_wallets(id),
    transaction_code VARCHAR(40) NOT NULL UNIQUE,
    transaction_type VARCHAR(30) NOT NULL,
    amount DECIMAL(14, 2) NOT NULL,
    balance_after DECIMAL(14, 2) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'COMPLETED',
    reference_code VARCHAR(50) NULL,
    description TEXT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS payment_vouchers (
    id BIGSERIAL PRIMARY KEY,
    voucher_code VARCHAR(40) NOT NULL UNIQUE,
    voucher_type VARCHAR(20) NOT NULL,
    category VARCHAR(50) NOT NULL,
    amount DECIMAL(14, 2) NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT NULL,
    proof_attachment_url TEXT NULL,
    created_by_user_id BIGINT NOT NULL,
    created_by_user_name VARCHAR(100) NULL,
    created_by_user_role VARCHAR(50) NULL,
    warehouse_id BIGINT NULL,
    warehouse_name VARCHAR(150) NULL,
    province_id INT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    approved_by_user_id BIGINT NULL,
    approved_by_user_name VARCHAR(100) NULL,
    approved_at TIMESTAMP WITH TIME ZONE NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_voucher_code ON payment_vouchers(voucher_code);
CREATE INDEX IF NOT EXISTS idx_voucher_status ON payment_vouchers(status);

-- =============================================================================
-- 7. PHÂN HỆ QUẢN TRỊ NHÂN SỰ & TÍNH LƯƠNG 3P (HR & 3P PAYROLL)
-- =============================================================================

CREATE TABLE IF NOT EXISTS payroll_records (
    id BIGSERIAL PRIMARY KEY,
    payroll_code VARCHAR(40) NOT NULL UNIQUE,
    month INT NOT NULL,
    year INT NOT NULL,
    user_id BIGINT NOT NULL,
    employee_name VARCHAR(100) NOT NULL,
    employee_phone VARCHAR(20) NULL,
    role_name VARCHAR(50) NOT NULL,
    warehouse_id BIGINT NULL,
    warehouse_name VARCHAR(150) NULL,
    standard_work_days INT NOT NULL DEFAULT 26,
    actual_work_days DECIMAL(4, 1) NOT NULL DEFAULT 0.0,
    total_work_hours DECIMAL(6, 1) NOT NULL DEFAULT 0.0,
    overtime_hours DECIMAL(5, 1) NOT NULL DEFAULT 0.0,
    delivered_orders_count INT NOT NULL DEFAULT 0,
    picked_orders_count INT NOT NULL DEFAULT 0,
    total_trip_km DECIMAL(8, 2) NOT NULL DEFAULT 0.0,
    sorted_packages_count INT NOT NULL DEFAULT 0,
    base_salary_p1 DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    production_salary_p2 DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    bonus_kpi_p3 DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    allowance_fuel DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    allowance_phone DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    allowance_other DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    deduction_debt DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    net_salary DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    ai_explanation_report TEXT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
    approved_by_user_id BIGINT NULL,
    approved_at TIMESTAMP WITH TIME ZONE NULL,
    paid_at TIMESTAMP WITH TIME ZONE NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_payroll_code ON payroll_records(payroll_code);
CREATE INDEX IF NOT EXISTS idx_payroll_user_period ON payroll_records(user_id, month, year);

CREATE TABLE IF NOT EXISTS attendance_records (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    shift_date DATE NOT NULL,
    check_in_time TIMESTAMP WITH TIME ZONE NULL,
    check_out_time TIMESTAMP WITH TIME ZONE NULL,
    face_matched BOOLEAN DEFAULT FALSE,
    match_confidence DECIMAL(5, 2) NULL,
    gps_lat DECIMAL(10, 7) NULL,
    gps_lng DECIMAL(10, 7) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PRESENT',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- =============================================================================
-- SEED INITIAL USERS & DEMO ACCOUNTS
-- Mật khẩu mặc định: 'Password@123' (BCrypt hash)
-- =============================================================================

INSERT INTO users (id, username, password, full_name, phone_number, email, assigned_post_office_id, is_active) VALUES
(1, 'admin_rikkei', '$2a$10$7R4yL2mU3w9C0.lQ8n7wK.lD7oHj2U8w3P0Z1x4v5n6m7k8j9h0g.', 'Nguyễn Công Hưởng (Admin)', '0900000000', 'admin@rikkeipost.vn', 1, TRUE),
(2, 'accountant_rikkei', '$2a$10$7R4yL2mU3w9C0.lQ8n7wK.lD7oHj2U8w3P0Z1x4v5n6m7k8j9h0g.', 'Lê Thị Thu Thủy (Kế Toán Trưởng)', '0911223344', 'accountant@rikkeipost.vn', 1, TRUE),
(3, 'merchant_demo', '$2a$10$7R4yL2mU3w9C0.lQ8n7wK.lD7oHj2U8w3P0Z1x4v5n6m7k8j9h0g.', 'Shop Thời Trang Trẻ CT3', '0912345678', 'shop_demo@rikkeipost.vn', 3, TRUE),
(4, 'shipper_hung', '$2a$10$7R4yL2mU3w9C0.lQ8n7wK.lD7oHj2U8w3P0Z1x4v5n6m7k8j9h0g.', 'Bưu tá Nguyễn Văn Ship', '0987111222', 'shipper_hung@rikkeipost.vn', 3, TRUE),
(5, 'warehouse_hai', '$2a$10$7R4yL2mU3w9C0.lQ8n7wK.lD7oHj2U8w3P0Z1x4v5n6m7k8j9h0g.', 'Thủ kho Bùi Thanh Hải', '0977777777', 'warehouse_hai@rikkeipost.vn', 1, TRUE),
(6, 'driver_hanoi', '$2a$10$7R4yL2mU3w9C0.lQ8n7wK.lD7oHj2U8w3P0Z1x4v5n6m7k8j9h0g.', 'Tài Xế Bưu Cục Hà Nội', '0654321987', 'driver_hanoi@rikkeipost.vn', 1, TRUE)
ON CONFLICT (id) DO NOTHING;

-- Phân quyền user_role
INSERT INTO user_role (user_id, role_id) VALUES
(1, 1), -- admin has ROLE_ADMIN
(2, 6), -- accountant has ROLE_ACCOUNTANT
(3, 2), -- shop has ROLE_MERCHANT
(4, 3), -- shipper has ROLE_SHIPPER
(5, 4), -- warehouse staff has ROLE_WAREHOUSE_STAFF
(6, 3), -- driver has ROLE_SHIPPER
(6, 5)  -- driver has ROLE_DISPATCHER
ON CONFLICT DO NOTHING;

-- Khởi tạo ví mẫu cho shop_demo
INSERT INTO merchant_wallets (merchant_id, available_balance, holding_cod_balance, total_withdrawn, bank_name, bank_account_number, bank_account_holder)
VALUES (3, 5000000.00, 1500000.00, 0.00, 'MBBank', '0912345678', 'SHOP THOI TRANG TRE CT3')
ON CONFLICT (merchant_id) DO NOTHING;
