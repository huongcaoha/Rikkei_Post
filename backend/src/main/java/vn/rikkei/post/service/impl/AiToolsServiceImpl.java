package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.rikkei.post.dto.rag.RagDto;
import vn.rikkei.post.entity.Order;
import vn.rikkei.post.repository.OrderRepository;
import vn.rikkei.post.service.AiToolsService;
import vn.rikkei.post.service.KnowledgeBaseService;

import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class AiToolsServiceImpl implements AiToolsService {

    private final OrderRepository orderRepository;
    private final KnowledgeBaseService knowledgeBaseService;

    @Override
    @Transactional(readOnly = true)
    public String executeTrackOrderTool(String trackingCode) {
        if (trackingCode == null || trackingCode.isBlank()) {
            return "Vui lòng cung cấp mã vận đơn hợp lệ để tra cứu (Ví dụ: RKP12345678).";
        }

        Optional<Order> orderOpt = orderRepository.findByTrackingCode(trackingCode.trim().toUpperCase());
        if (orderOpt.isEmpty()) {
            return "Không tìm thấy đơn hàng với mã vận đơn: " + trackingCode.trim().toUpperCase() + " trên hệ thống Rikkei Post.";
        }

        Order o = orderOpt.get();
        String statusVi = getStatusVietnamese(o.getCurrentStatus());
        String eta = o.getEstimatedDeliveryAt() != null
                ? o.getEstimatedDeliveryAt().format(DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy"))
                : "Dự kiến giao trong 24h - 48h";

        StringBuilder sb = new StringBuilder();
        sb.append("### 📦 KẾT QUẢ TRA CỨU ĐƠN HÀNG: `").append(o.getTrackingCode()).append("`\n\n");
        sb.append("- **Trạng thái:** `").append(statusVi).append("`\n");
        sb.append("- **Hàng hóa:** ").append(o.getItemName() != null ? o.getItemName() : "Bưu kiện")
                .append(" (").append(o.getActualWeightGram() != null ? o.getActualWeightGram() : 0).append(" gram)\n");
        sb.append("- **Người nhận:** ").append(o.getReceiverName()).append(" (SĐT: ").append(maskPhone(o.getReceiverPhone())).append(")\n");
        sb.append("- **Địa chỉ phát:** ").append(o.getReceiverAddress() != null ? o.getReceiverAddress() : "").append("\n");
        sb.append("- **Tiền thu hộ COD:** `").append(String.format("%,.0f VNĐ", o.getCodAmount() != null ? o.getCodAmount().doubleValue() : 0.0)).append("`\n");
        sb.append("- **Dự kiến phát hàng (ETA):** ⏱️ **").append(eta).append("**\n");

        if (o.getAssignedShipperName() != null && !o.getAssignedShipperName().isBlank()) {
            sb.append("- **Bưu tá phát hàng:** 🚴 ").append(o.getAssignedShipperName())
                    .append(" (SĐT: ").append(o.getAssignedShipperPhone() != null ? o.getAssignedShipperPhone() : "Đang cập nhật").append(")\n");
        }
        return sb.toString();
    }

    @Override
    @Transactional(readOnly = true)
    public String executeGetMyOrdersTool(Long userId) {
        if (userId == null) {
            return "Anh/Chị chưa đăng nhập tài khoản. Vui lòng đăng nhập để xem danh sách đơn hàng cá nhân hoặc cung cấp mã vận đơn cụ thể để em tra cứu nhé!";
        }

        PageRequest pageRequest = PageRequest.of(0, 5, Sort.by(Sort.Direction.DESC, "createdAt"));
        List<Order> orders = orderRepository.findByMerchantId(userId, pageRequest).getContent();

        if (orders.isEmpty()) {
            return "Anh/Chị chưa có đơn hàng nào trên hệ thống Rikkei Post. Hãy nhấn nút 'Tạo đơn hàng mới' để trải nghiệm dịch vụ giao nhận hỏa tốc của chúng em nhé!";
        }

        StringBuilder sb = new StringBuilder();
        sb.append("### 📋 DANH SÁCH 5 ĐƠN HÀNG GẦN NHẤT CỦA BẠN:\n\n");
        for (Order o : orders) {
            sb.append("- Mã: `").append(o.getTrackingCode()).append("` | Trạng thái: **").append(getStatusVietnamese(o.getCurrentStatus()))
                    .append("** | Đến: ").append(o.getReceiverName())
                    .append(" | COD: `").append(String.format("%,.0f đ", o.getCodAmount() != null ? o.getCodAmount().doubleValue() : 0.0)).append("`\n");
        }
        sb.append("\n*Anh/Chị có thể gửi mã vận đơn cụ thể để em kiểm tra hành trình chi tiết từng đơn nhé!*");
        return sb.toString();
    }

    @Override
    @Transactional(readOnly = true)
    public String executeSearchPolicyAndGuidesTool(String question) {
        if (question == null || question.isBlank()) return "Vui lòng nhập nội dung cần tra cứu chính sách.";

        List<RagDto.ChunkResponse> chunks = knowledgeBaseService.searchSimilarChunks(question, 3);
        if (chunks.isEmpty()) {
            return "Theo quy định chuyển phát của Rikkei Post, mọi bưu gửi đều được đảm bảo an toàn tuyệt đối. Để biết thêm chi tiết, xin vui lòng liên hệ hotline CSKH 1900 6868.";
        }

        StringBuilder sb = new StringBuilder();
        sb.append("### 📜 THÔNG TIN TỪ TÀI LIỆU CHÍNH SÁCH RIKKEI POST (RAG KNOWLEDGE BASE):\n\n");
        for (RagDto.ChunkResponse c : chunks) {
            sb.append("#### • ").append(c.getTitle()).append(" (Độ tương quan: ").append((int) (c.getSimilarityScore() * 100)).append("%):\n");
            sb.append(c.getContent()).append("\n\n");
        }
        return sb.toString();
    }

    @Override
    public String executeCalculateShippingFeeTool(int weightGram, String fromProvince, String toProvince, boolean isExpress) {
        int w = Math.max(100, weightGram);
        boolean isSameProvince = fromProvince != null && toProvince != null &&
                fromProvince.trim().equalsIgnoreCase(toProvince.trim());

        long baseFee;
        if (isSameProvince) {
            baseFee = 16500L;
            if (w > 500) {
                int extraHalfKg = (int) Math.ceil((w - 500) / 500.0);
                baseFee += extraHalfKg * 3000L;
            }
        } else {
            baseFee = 30000L;
            if (w > 500) {
                int extraHalfKg = (int) Math.ceil((w - 500) / 500.0);
                baseFee += extraHalfKg * 5000L;
            }
        }

        if (isExpress) {
            baseFee = Math.max(65000L, (long) (baseFee * 1.5));
        }

        return String.format("""
                ### 💰 DỰ TÍNH CƯỚC PHÍ VẬN CHUYỂN RIKKEI POST:
                - **Tuyến đường**: %s ➔ %s (%s)
                - **Khối lượng tính cước**: %,d gram
                - **Dịch vụ**: %s
                - **Cước phí tạm tính**: **%,d VNĐ** (Chưa gồm VAT & phụ phí vùng sâu vùng xa nếu có).
                *Lưu ý: Rikkei Post miễn 100%% phí thu hộ COD cho đơn hàng có giá trị COD dưới 3.000.000 VNĐ.*
                """,
                fromProvince != null ? fromProvince : "Nội tỉnh",
                toProvince != null ? toProvince : "Nội tỉnh",
                isSameProvince ? "Nội tỉnh" : "Liên tỉnh / Liên miền",
                w,
                isExpress ? "Hỏa tốc 24h" : "Tiêu chuẩn nhanh",
                baseFee
        );
    }

    @Override
    public Map<String, String> getAvailableToolsMetadata() {
        return Map.of(
                "trackOrder", "Tra cứu chi tiết đơn hàng theo mã vận đơn RKP",
                "getMyOrders", "Lấy 5 đơn hàng mới nhất của khách hàng đang đăng nhập",
                "searchPolicyAndGuides", "Tra cứu chính sách bồi thường, bảo hiểm, hàng cấm qua RAG Vector Store",
                "calculateShippingFee", "Tính cước phí vận chuyển tạm tính theo cân nặng và lộ trình"
        );
    }

    private String getStatusVietnamese(String status) {
        if (status == null) return "Không xác định";
        return switch (status) {
            case "PENDING_PICKUP" -> "Chờ bưu tá lấy hàng";
            case "PICKED_UP" -> "Bưu tá đã lấy hàng thành công";
            case "IN_TRANSIT" -> "Đang vận chuyển luân chuyển kho";
            case "ARRIVED_POST_OFFICE" -> "Đã đến bưu cục phát";
            case "OUT_FOR_DELIVERY" -> "Đang giao hàng tới người nhận";
            case "DELIVERED" -> "Giao hàng thành công";
            case "DELIVERY_FAILED" -> "Giao hàng thất bại / Chờ giao lại";
            case "RETURNING" -> "Đang chuyển hoàn người gửi";
            case "RETURNED" -> "Đã hoàn hàng về shop";
            default -> status;
        };
    }

    private String maskPhone(String phone) {
        if (phone == null || phone.length() < 7) return "090***";
        return phone.substring(0, 3) + "***" + phone.substring(phone.length() - 3);
    }
}
