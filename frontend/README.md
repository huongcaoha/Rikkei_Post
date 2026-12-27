# RIKKEI_POST — WEB PORTAL & OPERATIONS FRONTEND (`frontend/`)

> **Cổng Giao diện Web Đa vai trò cho Chủ Shop, Quản lý Bưu cục, Nhân viên Kho WMS, Điều vận & Tài xế Xe tải TMS, Kế toán, Tổng đài CSKH (`ROLE_SUPPORT`) và Quản trị viên Hệ thống (React 18 + TypeScript + Ant Design 5 + Tailwind CSS + Leaflet GIS)**

---

## 1. Các Phân hệ Giao diện Chính (39 Trang Chuyên biệt)

1. **Cổng Khách hàng / Chủ Shop (`ROLE_MERCHANT`)**:
   - **Tạo đơn lẻ & Tạo đơn theo lô Excel** (`CreateOrderPage`, `BatchOrderPage`): tự động ghim tọa độ và tính khoảng cách đường bộ trên bản đồ, báo giá tức thì cho cả gói Tiêu chuẩn, Nhanh và **Hỏa tốc (`INSTANT` — min 17.000đ)**.
   - **Quản lý vận đơn & In tem nhiệt A6** (`OrdersListPage`, `PrintLabelPage`): cập nhật trạng thái realtime qua STOMP WebSocket; hiển thị chi tiết danh sách lý do nếu đơn Hỏa tốc tự động hủy do quá 5 lần tài xế hủy; gửi **Khiếu nại đơn hàng** sau khi hoàn thành (`OrderComplaintModal`).
   - **Tra cứu hành trình Trực tuyến** (`TrackOrderPage`): theo dõi timeline, vị trí tài xế Hỏa tốc di chuyển trực tiếp trên bản đồ Leaflet, ảnh đại diện + biển số xe tài xế, ảnh bằng chứng giao hàng POD và kết quả xử lý khiếu nại từ CSKH.
   - **Đối soát COD & Ví Shop** (`BillingReconciliationPage`) và **Tích hợp Open API Sàn TMĐT** (`EcommerceIntegrationPage`).
2. **Trung tâm Hỗ trợ & Xử lý Khiếu nại (`ROLE_SUPPORT` — `OrderComplaintsPage`)**:
   - Tự động điều hướng nhân viên trực tổng đài vào `/complaints` ngay sau khi đăng nhập.
   - Hiển thị thống kê nhanh, tìm kiếm theo mã đơn / SĐT, thẻ thông tin **Khách hàng (Shop & Người nhận)** và **Tài xế & Phương tiện** kèm nút bấm gọi điện `tel:` trực tiếp, cập nhật kết quả và chuyển trạng thái **Đã xử lý (`RESOLVED`)**.
3. **Khai thác Kho `WMS`, Đội xe `TMS` & Bưu tá (`ShipperPortalPage`, `MasterBagPage`, `DispatchManagementPage`, `TruckDriverPortalPage`, `AreaSortingScannerPage`, `SupplyManagementPage`)**:
   - Quét camera mã vạch liên tục, đóng bao kẹp chì Seal, điều vận xe tải liên Hub, cấp phát & thu hồi vật tư thiết bị.
4. **Tài chính Kế toán & Nhân sự Lương 3P (`AccountantDashboardPage`, `VoucherManagementPage`, `HubPayrollApprovalPage`, `MyPayrollPage`)**:
   - Ngân quỹ công ty thời gian thực, duyệt phiếu thu/chi, chấm công FaceID + GPS và bảng lương 3P có AI giải trình.
5. **Quản trị Hệ thống & AI (`StaffManagementPage`, `PricingManagementPage`, `WarehouseManagementPage`, `NetworkTopologyMapPage`, `AdminLlmConfigPage`, `AdminKnowledgeBasePage`, `AdminAiMarketingPage`, `AdminBackupManagementPage`)**:
   - Quản lý nhân sự tách 2 tab rõ ràng (*Nhân viên Bưu cục* & *Duyệt Tài xế Hỏa tốc*), khóa/mở tài khoản, cập nhật ảnh chuẩn FaceID; cấu hình giá Hỏa tốc & phụ thu Surge; quản trị RAG/LLM và sao lưu Cloudflare R2.

---

## 2. Khởi chạy & Đóng gói Production

```powershell
cd frontend
npm install

# Chạy môi trường phát triển tại http://localhost:3000
npm run dev

# Kiểm tra kiểu TypeScript & Build gói Production
npx tsc --noEmit
npm run build
```
