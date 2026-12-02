# 03. PHÂN TÍCH QUY TRÌNH HIỆN TẠI (AS-IS)
**Hiện trạng vận hành truyền thống tại các đơn vị chuyển phát trước khi số hóa toàn trình**

---

## 1. Mô tả quy trình hiện tại

Trước khi áp dụng nền tảng hợp nhất **Rikkei_Post**, quy trình vận hành thực tế tại nhiều bưu cục/đơn vị chuyển phát quy mô vừa và nhỏ (hoặc các hệ thống phân mảnh chưa đồng bộ) diễn ra rời rạc giữa các công cụ rời (`Excel`, `Zalo`, phần mềm in đơn cục bộ, sổ sách giấy):

1. **Khâu tiếp nhận đơn hàng (First-Mile):**
   - Chủ Shop gửi danh sách đơn qua file Excel rời hoặc nhắn tin qua Zalo cho điều phối viên nhập tay lên hệ thống/sổ nhận.
   - Chưa có cơ chế tự tính trọng lượng quy đổi thể tích $(D \times R \times C)/6000$ tại thời điểm tạo đơn; dễ phát sinh chênh lệch cước khi cân lại tại kho.
   - Chưa tự động gán mã định tuyến phân vùng 3 cấp (`Routing Code`), nhân viên bưu cục phải tự nhớ địa bàn để chia hàng.
2. **Khâu khai thác kho & Trung chuyển (Middle-Mile WMS/TMS):**
   - Chia chọn kiện hàng thủ công bằng mắt thường; các kiện nhỏ đóng bao tải ghi giấy dán tay không có mã `Seal` kẹp chì khóa số hóa trên phần mềm.
   - Bàn giao xe tải liên tỉnh bằng bảng kê giấy (`Manifest` in rời); bưu cục đích không biết trước chính xác bao tải nào đã lên xe cho đến khi xe cập bến và mở kiểm đếm thủ công.
3. **Khâu giao hàng & Ngoại lệ (Last-Mile):**
   - Bưu tá tự sắp xếp thứ tự giao hàng theo kinh nghiệm cá nhân, tốn thời gian vòng lặp quãng đường.
   - Khi giao thất bại, ghi chú miệng hoặc nhắn nhóm Zalo mà thiếu bằng chứng hiện trường gắn GPS/Timestamp; việc kích hoạt hoàn hàng sau 3 lần giao thất bại dễ bị trễ hoặc thất lạc cước hoàn (khó truy soát Shop nào đã thanh toán hay chưa).
4. **Khâu đối soát COD, Kế toán & Lương 3P:**
   - Thu COD tiền mặt dễ tồn đọng cuối ca; kế toán đối soát COD trả Shop thủ công bằng bảng Excel cuối tuần.
   - Chấm công theo máy vân tay hoặc bảng giấy; tính lương 3P (đặc biệt phần sản lượng `P2` và KPI `P3`) tổng hợp tay từ nhiều file dẫn đến nhân viên hay thắc mắc công thức, mất thời gian giải trình. Chi trả lương sau khi duyệt vẫn phải chuyển khoản tay từng nhân viên thay vì đối trừ tự động.
5. **Khâu CSKH, Tiếp thị & Bảo toàn dữ liệu:**
   - Nhân viên CSKH tra cứu đơn hàng và đọc quy chế PDF/Word thủ công khi trả lời khách.
   - Đội kinh doanh tự tìm thủ công từng bài viết hỏi tìm đơn vị giao hàng trên Facebook; viết bài truyền thông sự kiện/ngày lễ hoàn toàn bằng tay.
   - Sao lưu dữ liệu (`pg_dump`) lưu ngay trên cùng máy chủ cục bộ, thiếu lớp lưu trữ Offsite (`Cloudflare R2/S3`) và giao diện giám sát khôi phục trực quan cho quản trị viên.

## 2. Sơ đồ quy trình hiện tại (As-Is Workflow)

```mermaid
flowchart TB
    subgraph G1["1. Khâu Tiếp nhận & Khai thác Kho"]
        A["Shop gửi Excel / Zalo"] --> B["Nhập tay & ước lượng cước"]
        B --> C["Đóng bao dán giấy tay (không Seal)"]
    end
    subgraph G2["2. Trung chuyển & Last-Mile"]
        D["Bảng kê giấy xe tải (thiếu real-time)"] --> E["Bưu tá tự sắp tuyến giao"]
        E --> F{"Giao thành công?"}
        F -- "Có" --> G["Thu COD tiền mặt & nộp sổ giấy"]
        F -- "Không" --> H["Nhắn Zalo / Lưu kho (dễ trễ hoàn)"]
    end
    subgraph G3["3. Hậu kiểm, CSKH & Dữ liệu"]
        I["Kế toán đối soát COD Excel cuối tuần"] --> J["Tổng hợp công/lương 3P tay & chuyển khoản lẻ"]
        J --> K["CSKH tra tay; Backup cục bộ trên 1 server"]
    end
    C --> D
    G --> I
    H --> I
```

## 3. Những bất cập, hạn chế

| Nhóm công đoạn | Bất cập cụ thể trong quy trình hiện tại | Hệ quả vận hành & rủi ro |
| :--- | :--- | :--- |
| **Tạo đơn & Chia chọn WMS** | Nhập liệu rời rạc, cân đo thủ công, không có khóa `Seal` bao tải số hóa. | Dễ sai lệch cước thực/thể tích, nhầm cửa chia chọn, khó quy trách nhiệm khi rách bao hoặc thiếu kiện trên xe trục. |
| **Điều vận TMS Real-time** | Thiếu đồng bộ WebSocket khi nạp bao lên xe và nhận bao tại kho đích. | Điều phối viên và tài xế phải gọi điện xác nhận; có thể kết thúc chuyến xe dù chưa kiểm đủ 100% bao tải. |
| **Giao hàng & Chuyển hoàn** | Không tự động tối ưu lộ trình (VRP); thiếu ảnh POD GPS bắt buộc & cơ chế khóa 3 lượt giao thất bại. | Tăng chi phí xăng xe bưu tá, phát sinh tranh chấp với người nhận/Shop về bằng chứng giao hàng và cước hoàn. |
| **Tài chính COD & Lương 3P** | Đối soát Excel chậm; chi lương sau duyệt không tự đồng bộ vào ví nhân viên; thiếu bảng giải trình minh bạch. | Dễ sai số liệu công nợ COD — doanh thu, nhân viên thiếu tin tưởng vào cấu phần thưởng/phạt 3P. |
| **CSKH, Marketing & Quản trị nội dung** | Trả lời thủ công nhiều mẫu quy chế; tìm khách Facebook thủ công; thiếu công cụ xuất bản bài kèm ảnh CDN ổn định. | Tốn nhân lực trực tổng đài, bỏ lỡ khách hàng tiềm năng đăng nhu cầu vận chuyển trong ngày trên Facebook. |
| **An toàn dữ liệu (Backup & DR)** | Lưu bản sao lưu cục bộ cùng server hoặc thao tác dòng lệnh thủ công thiếu trực quan. | Nguy cơ mất trắng dữ liệu nếu ổ cứng/VPS gặp sự cố vật lý; không kiểm tra nhanh được dung lượng/tệp nén trên Cloud. |
