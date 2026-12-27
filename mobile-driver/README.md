# RIKKEI_POST — MOBILE DRIVER APP (`mobile-driver/`)

> **Ứng dụng Di động dành riêng cho Tài xế Giao hàng Hỏa tốc (React Native 0.88 + Expo SDK 58 + TypeScript)**

---

## 1. Tính năng Nghiệp vụ Toàn diện

1. **Đăng ký Hồ sơ bằng Số điện thoại & Theo dõi Xét duyệt**:
   - Đăng nhập / đăng ký trực tiếp bằng **Số điện thoại** (không cần tạo username riêng), chọn ngày sinh bằng DatePicker chuẩn, chụp/tải ảnh CCCD 2 mặt, GPLX và thông tin xe lên Cloudinary.
   - Màn hình chờ xét duyệt (`pending-approval.tsx`) chống spam request 429, đồng bộ trạng thái `PENDING_APPROVAL` / `APPROVED` / `REJECTED`.
2. **Check-in Khuôn mặt eKYC 2 Bước Vào Ca (`radar.tsx`)**:
   - Bắt buộc xác thực khuôn mặt mỗi khi bật Radar nhận đơn để chống chạy hộ/mượn tài khoản.
   - Giao diện khung Oval chuẩn Shopee Driver / Ngân hàng với thử thách cử động Liveness, chế độ trợ sáng màn hình trong điều kiện thiếu sáng và ảnh đại diện đồng bộ từ hồ sơ FaceID do Admin cấp.
3. **Bản đồ Radar, Thanh Đơn chờ Vuốt ngang & Đổ chuông Chạy ngầm**:
   - Bản đồ đường phố hiển thị icon xe máy 🛵 tại đúng tọa độ GPS thực tế cùng các ghim đơn chờ 📦 xung quanh.
   - **Thanh đơn chờ vuốt ngang (`FlatList` horizontal)** ở cuối màn hình Radar: vuốt trái/phải xem từng đơn (khoảng cách, tên hàng, cân nặng, thu nhập) và chạm **Nhận đơn** có hộp thoại xác nhận chống bấm nhầm + cơ chế khóa bi quan chống nhận trùng.
   - **Popup bắn đơn mới 20 giây**: đổ nhạc chuông lặp liên tục (`order_ringtone.wav` qua `expo-audio`) + rung máy cho tới khi tài xế nhận, từ chối hoặc hết giờ; có bước xác nhận 2 chạm ngay trong popup.
   - **Chạy ngầm khi tắt màn hình (`backgroundDispatchTask.ts`)**: dùng Android Foreground Service + `expo-notifications` + đồng bộ đồng hồ thực `SYNC_CLOCK` giúp tài xế khóa màn hình bỏ túi vẫn nhận đơn, đổ chuông và tính giờ đếm ngược chính xác.
4. **Thực hiện Đơn hàng, Gọi nhanh, Chỉ đường & Chụp POD (`active-order.tsx`)**:
   - Mở trực tiếp ứng dụng **Google Maps** vạch sẵn tuyến đường tới Shop hoặc tới Khách nhận.
   - Nút **Gọi Shop** và **Gọi Khách** 1 chạm ngay tại thẻ địa chỉ lấy/giao hàng.
   - Hiển thị rõ số tiền mặt tài xế cần **ứng trước COD cho Shop** và số tiền cần **thu lại từ Khách**.
   - **Chụp ảnh bằng chứng giao hàng (POD)** với cả Camera hệ thống (tự khôi phục kết quả `getPendingResultAsync` trên Android) lẫn Camera nhanh trong app, upload Base64 chạy ngầm qua Kafka lên Cloudinary kèm hộp thoại xác nhận hoàn tất.
   - Luồng **Khách bom / Hoàn hàng về Shop** (thỏa thuận phí quay đầu với Shop, vẫn giữ nguyên cước chiều đi).
   - **Hủy nhận đơn trước khi lấy hàng (`ASSIGNED`)**: chọn nhanh lý do (*Xe hỏng, Hàng to nặng sai kích thước khai báo, Không liên hệ được shop...*), hiển thị bộ đếm `X/5 lần hôm nay` (lần thứ 6 khóa nhận đơn tới 00:00 ngày mai).
5. **Ví Tài xế PayOS, Lịch sử Đơn & Thống kê Thu nhập (`wallet.tsx`, `history.tsx`, `profile.tsx`)**:
   - Nạp ví tự động bằng mã VietQR **PayOS**, rút tiền tự động không cần duyệt tay, đối soát biến động số dư và biểu đồ thống kê thu nhập ròng theo **Ngày / Tuần / Tháng / Năm**.

---

## 2. Khởi chạy & Kiểm thử

```powershell
cd mobile-driver
npm install

# Khởi chạy Metro Bundler (xóa cache để nạp đầy đủ module âm thanh & chạy ngầm)
npx expo start -c

# Kiểm tra TypeScript & Chạy toàn bộ 39 bài Jest Unit Tests
npm run typecheck
npm test
```

### Cấu hình IP Mạng khi dùng Expo Go trên Điện thoại thật
Mặc định ứng dụng tự đọc IP LAN của máy tính từ `Constants.expoConfig.hostUri`. Nếu mạng Wi-Fi chặn broadcast hoặc muốn trỏ tới IP cố định, tạo file `mobile-driver/.env`:
```env
EXPO_PUBLIC_API_BASE_URL=http://<IP_LAN_MAY_TINH>:8080/api/v1
EXPO_PUBLIC_DISPATCH_HTTP_URL=http://<IP_LAN_MAY_TINH>:8085
EXPO_PUBLIC_DISPATCH_WS_URL=ws://<IP_LAN_MAY_TINH>:8085/ws/driver
```
