# Design Spec: Instant Order In-App Chat (Auto-Closing) & Radar Small Red Dots

## 1. Intent & Goals
1. **Nhắn tin trực tiếp giữa Shop và Tài xế cho từng đơn Hỏa tốc (`INSTANT`)**:
   - Khi đơn hàng Hỏa tốc đã được gán tài xế (`instantDriverId != null`) và chưa kết thúc, cả Shop (`merchantId`) và Tài xế được phân công (`instantDriverId`) đều có thể nhắn tin trao đổi trực tiếp trong ngữ cảnh đơn hàng trên cả 3 ứng dụng (`mobile-driver`, `mobile`, `frontend` Web).
   - **Tự động kết thúc phiên chat & khóa gửi tin khi đơn hoàn thành/kết thúc**: Ngay khi đơn chuyển sang `DELIVERED`, `RETURNED`, `CANCELLED` (hoặc trạng thái kết thúc tương đương), hệ thống đặt `chatOpen = false`, phát sự kiện realtime đóng phiên chat (`CHAT_CLOSED` / `ORDER_CHAT_CLOSED`) và **chặn hoàn toàn việc gửi tin nhắn mới** (`HTTP 409 Conflict` ở Backend + khóa ô nhập/nút gửi ở UI). Lịch sử tin nhắn vẫn giữ ở chế độ chỉ đọc để đối soát khiếu nại.
2. **Chấm đỏ nhỏ trên bản đồ Radar tài xế (`mobile-driver`)**:
   - Thay thế ghim màu cam hình hộp lớn (`📦 X.Xkm`, `74x28px`) trên bản đồ Radar bằng **chấm đỏ nhỏ gọn** (small red dot `12px`, viền trắng mảnh) tại vị trí lấy hàng của tất cả đơn Hỏa tốc chưa có tài xế nhận (`SEARCHING` — chưa bắn/đang tìm, và `WAITING_DRIVER` — trong danh sách chờ).
   - Chạm vào chấm đỏ vẫn mở popup mã đơn và đồng bộ thẻ đơn tương ứng ở dải vuốt bên dưới.

## 2. Constraints & Architecture Decisions
- **Single Source of Truth cho trạng thái đóng/mở chat**: Không chỉ lưu cờ phụ dễ lệch trạng thái; `OrderChatServiceImpl` tính `chatOpen` trực tiếp từ `Order` (`INSTANT`, `instantDriverId != null`, không thuộc tập kết thúc `DELIVERED`, `RETURNED`, `CANCELLED`, `COMPLETED`, `RETURNED_TO_SENDER`) bên trong giao dịch gửi tin nhắn, đồng thời bắn sự kiện đóng chat tại mọi điểm chuyển trạng thái kết thúc (`InternalDispatchServiceImpl` và `OrderServiceImpl`).
- **Real-time Hybrid Delivery**:
  - Shop Web (`frontend`) & Shop Mobile (`mobile`) nhận tin nhắn và sự kiện đóng chat qua STOMP `/topic/orders/{trackingCode}/chat`.
  - App Tài xế (`mobile-driver`) vốn dùng kết nối WebSocket riêng tới `go-dispatch` (`/ws/driver`): Backend gọi endpoint nội bộ `go-dispatch` (`POST /api/v1/internal/dispatch/orders/{orderId}/chat-event` với `X-Internal-Secret`) để đẩy tức thì `ORDER_CHAT_MESSAGE` / `ORDER_CHAT_CLOSED` tới đúng `driverId`, kèm đồng bộ lại khi mở/focus modal chat để chống mất gói trên mạng 4G.
- **Security & RBAC**:
  - Gửi tin nhắn (`POST /api/v1/orders/{trackingCode}/chat/messages`): chỉ cho phép `order.merchantId` (Shop) hoặc `order.instantDriverId` (Tài xế nhận đơn). Người dùng khác (kể cả `ADMIN`/`SUPPORT` hay Shop/Tài xế khác) bị từ chối `403`.
  - Xem lịch sử chat (`GET /api/v1/orders/{trackingCode}/chat`): cho phép Shop chủ đơn, Tài xế phụ trách, hoặc `ROLE_ADMIN` / `ROLE_SUPPORT` kiểm tra CSKH.
- **Radar Immediate Visibility (`go-dispatch`)**:
  - `DispatchOrder` đưa đơn mới (`SEARCHING`) vào `dispatch:waiting:orders` ngay khi bắt đầu điều phối (bên cạnh `WAITING_DRIVER`) và dọn sạch qua `RemoveWaitingOrder` khi đơn được nhận, hủy, hoặc gặp xung đột `409`, giúp chấm đỏ xuất hiện ngay lập tức trên bản đồ Radar.
