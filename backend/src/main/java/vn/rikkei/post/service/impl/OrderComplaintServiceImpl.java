package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import vn.rikkei.post.dto.complaint.CreateOrderComplaintRequest;
import vn.rikkei.post.dto.complaint.OrderComplaintResponse;
import vn.rikkei.post.dto.complaint.ResolveOrderComplaintRequest;
import vn.rikkei.post.entity.EmployeeFaceProfile;
import vn.rikkei.post.entity.EmployeeProfile;
import vn.rikkei.post.entity.Order;
import vn.rikkei.post.entity.OrderComplaint;
import vn.rikkei.post.entity.OrderTrackingLog;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.exception.ResourceNotFoundException;
import vn.rikkei.post.repository.EmployeeFaceProfileRepository;
import vn.rikkei.post.repository.EmployeeProfileRepository;
import vn.rikkei.post.repository.OrderComplaintRepository;
import vn.rikkei.post.repository.OrderRepository;
import vn.rikkei.post.repository.OrderTrackingLogRepository;
import vn.rikkei.post.repository.UserRepository;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.OrderComplaintService;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class OrderComplaintServiceImpl implements OrderComplaintService {

    public static final Map<String, String> CATEGORY_LABELS = Map.of(
            "NOT_DELIVERED", "Tài xế chưa giao hàng nhưng đã bấm hoàn thành",
            "RUDE_BEHAVIOR", "Tài xế bất lịch sự / thái độ kém",
            "OVERCHARGED", "Tài xế thu thêm tiền / thu thừa tiền của khách",
            "DAMAGED_GOODS", "Hàng hóa bị hư hỏng / mất mát",
            "WRONG_COD", "Sai sót đối soát / thu sai tiền COD",
            "OTHER", "Khiếu nại khác"
    );

    public static final Set<String> ALLOWED_RESOLVE_STATUSES = Set.of("INVESTIGATING", "RESOLVED", "REJECTED");

    public static String resolveCategoryLabel(String category) {
        if (category == null || category.isBlank()) {
            return CATEGORY_LABELS.get("OTHER");
        }
        String normalized = category.trim().toUpperCase(Locale.ROOT);
        return CATEGORY_LABELS.getOrDefault(normalized, category.trim());
    }

    private final OrderComplaintRepository complaintRepository;
    private final OrderRepository orderRepository;
    private final UserRepository userRepository;
    private final OrderTrackingLogRepository trackingLogRepository;

    @Autowired(required = false)
    private EmployeeProfileRepository employeeProfileRepository;

    @Autowired(required = false)
    private EmployeeFaceProfileRepository employeeFaceProfileRepository;

    @Override
    @Transactional
    public OrderComplaintResponse createComplaint(CreateOrderComplaintRequest request, CustomUserDetails currentUser) {
        if (currentUser == null || currentUser.getId() == null) {
            throw new AccessDeniedException("Vui lòng đăng nhập để gửi khiếu nại");
        }
        String trackingCode = request.getTrackingCode().trim();
        Order order = orderRepository.findByTrackingCode(trackingCode)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng #" + trackingCode));

        boolean isAdmin = hasAdminOrManagerRole(currentUser);
        if (!isAdmin && !Objects.equals(order.getMerchantId(), currentUser.getId())) {
            throw new AccessDeniedException("Bạn không có quyền gửi khiếu nại cho đơn hàng này");
        }

        String statusUpper = order.getCurrentStatus() != null ? order.getCurrentStatus().trim().toUpperCase() : "";
        if (!"DELIVERED".equals(statusUpper) && !"RETURNED".equals(statusUpper)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Chỉ có thể gửi khiếu nại sau khi đơn hàng đã được tài xế bấm hoàn thành (DELIVERED hoặc RETURNED).");
        }

        String category = request.getCategory().trim().toUpperCase();
        if (!CATEGORY_LABELS.containsKey(category)) {
            throw new IllegalArgumentException("Chủ đề khiếu nại không hợp lệ: " + category);
        }

        if (complaintRepository.existsByOrderIdAndCategoryAndStatusIn(
                order.getId(), category, List.of("OPEN", "INVESTIGATING"))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Đơn hàng này đang có khiếu nại chưa đóng với chủ đề tương tự.");
        }

        Long driverId = order.getInstantDriverId() != null ? order.getInstantDriverId() : order.getAssignedShipperId();
        String driverName = order.getAssignedShipperName();
        String driverPhone = order.getAssignedShipperPhone();
        if (driverId != null && (driverName == null || driverName.isBlank())) {
            User driverUser = userRepository.findById(driverId).orElse(null);
            if (driverUser != null) {
                driverName = driverUser.getFullName();
                driverPhone = driverUser.getPhoneNumber();
            }
        }

        String categoryLabel = CATEGORY_LABELS.get(category);
        String title = (request.getTitle() != null && !request.getTitle().isBlank())
                ? request.getTitle().trim()
                : categoryLabel;

        OrderComplaint complaint = OrderComplaint.builder()
                .orderId(order.getId())
                .trackingCode(order.getTrackingCode())
                .merchantId(order.getMerchantId() != null ? order.getMerchantId() : currentUser.getId())
                .merchantName(currentUser.getFullName() != null ? currentUser.getFullName() : order.getSenderName())
                .driverId(driverId)
                .driverName(driverName)
                .driverPhone(driverPhone)
                .category(category)
                .title(title)
                .description(request.getDescription().trim())
                .evidenceUrls(request.getEvidenceUrls() != null ? request.getEvidenceUrls().trim() : null)
                .status("OPEN")
                .build();

        OrderComplaint saved = complaintRepository.save(complaint);

        trackingLogRepository.save(OrderTrackingLog.builder()
                .trackingCode(order.getTrackingCode())
                .status(order.getCurrentStatus())
                .locationType("COMPLAINT")
                .locationId(0L)
                .locationName("Chăm sóc khách hàng")
                .description("Chủ Shop gửi khiếu nại [" + categoryLabel + "]: " + saved.getDescription())
                .actorId(currentUser.getId())
                .actorName(currentUser.getFullName() != null ? currentUser.getFullName() : "Chủ Shop")
                .deviceInfo("WEB_CUSTOMER_PORTAL")
                .build());

        return mapToResponse(saved, order);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<OrderComplaintResponse> getMyComplaints(CustomUserDetails currentUser, Pageable pageable) {
        if (currentUser == null || currentUser.getId() == null) {
            throw new AccessDeniedException("Vui lòng đăng nhập");
        }
        Page<OrderComplaint> page = hasAdminOrManagerRole(currentUser)
                ? complaintRepository.findAllByOrderByCreatedAtDesc(pageable)
                : complaintRepository.findByMerchantIdOrderByCreatedAtDesc(currentUser.getId(), pageable);
        return page.map(c -> mapToResponse(c, orderRepository.findById(c.getOrderId()).orElse(null)));
    }

    @Override
    @Transactional(readOnly = true)
    public List<OrderComplaintResponse> getComplaintsByTrackingCode(String trackingCode, CustomUserDetails currentUser) {
        String cleanCode = trackingCode != null ? trackingCode.trim() : "";
        Order order = orderRepository.findByTrackingCode(cleanCode)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng #" + cleanCode));

        if (currentUser != null && !hasAdminOrManagerRole(currentUser)
                && !Objects.equals(order.getMerchantId(), currentUser.getId())) {
            throw new AccessDeniedException("Bạn không có quyền xem khiếu nại của đơn hàng này");
        }

        return complaintRepository.findByTrackingCodeOrderByCreatedAtDesc(cleanCode)
                .stream()
                .map(c -> mapToResponse(c, order))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Page<OrderComplaintResponse> getAllComplaints(String status, Pageable pageable) {
        Page<OrderComplaint> page = (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status))
                ? complaintRepository.findByStatusOrderByCreatedAtDesc(status.trim().toUpperCase(), pageable)
                : complaintRepository.findAllByOrderByCreatedAtDesc(pageable);
        return page.map(c -> mapToResponse(c, orderRepository.findById(c.getOrderId()).orElse(null)));
    }

    @Override
    @Transactional
    public OrderComplaintResponse resolveComplaint(
            Long complaintId, ResolveOrderComplaintRequest request, CustomUserDetails currentUser) {
        OrderComplaint complaint = complaintRepository.findById(complaintId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy khiếu nại ID: " + complaintId));

        String targetStatus = request.getStatus().trim().toUpperCase();
        if (!ALLOWED_RESOLVE_STATUSES.contains(targetStatus)) {
            throw new IllegalArgumentException("Trạng thái xử lý không hợp lệ: " + targetStatus);
        }

        complaint.setStatus(targetStatus);
        complaint.setResolutionNote(request.getResolutionNote().trim());
        complaint.setResolvedBy(currentUser != null ? currentUser.getId() : null);
        complaint.setResolvedByName(currentUser != null ? currentUser.getFullName() : "Quản trị viên");
        complaint.setResolvedAt(LocalDateTime.now());

        OrderComplaint saved = complaintRepository.save(complaint);
        Order order = orderRepository.findById(saved.getOrderId()).orElse(null);

        if (order != null) {
            String statusLabel = "RESOLVED".equalsIgnoreCase(targetStatus)
                    ? "Đã xử lý"
                    : "REJECTED".equalsIgnoreCase(targetStatus)
                        ? "Từ chối"
                        : "Đang xác minh";
            trackingLogRepository.save(OrderTrackingLog.builder()
                    .trackingCode(order.getTrackingCode())
                    .status(order.getCurrentStatus())
                    .locationType("COMPLAINT_RESOLVED")
                    .locationId(0L)
                    .locationName("Bộ phận Hỗ trợ & CSKH")
                    .description("Kết quả xử lý khiếu nại [" + statusLabel + "]: " + saved.getResolutionNote())
                    .actorId(currentUser != null && currentUser.getId() != null ? currentUser.getId() : 0L)
                    .actorName(saved.getResolvedByName())
                    .deviceInfo("SUPPORT_PORTAL")
                    .build());
        }
        return mapToResponse(saved, order);
    }

    private boolean hasAdminOrManagerRole(CustomUserDetails user) {
        if (user == null || user.getAuthorities() == null) {
            return false;
        }
        return user.getAuthorities().stream().anyMatch(a -> {
            String auth = a.getAuthority();
            return "ROLE_ADMIN".equalsIgnoreCase(auth)
                    || "ROLE_BRANCH_MANAGER".equalsIgnoreCase(auth)
                    || "ROLE_POST_OFFICE_MANAGER".equalsIgnoreCase(auth)
                    || "ROLE_DISPATCHER".equalsIgnoreCase(auth)
                    || "ROLE_SUPPORT".equalsIgnoreCase(auth);
        });
    }

    private OrderComplaintResponse mapToResponse(OrderComplaint c, Order order) {
        String merchantName = c.getMerchantName();
        String merchantPhone = order != null ? order.getSenderPhone() : null;
        if (c.getMerchantId() != null) {
            User merchantUser = userRepository.findById(c.getMerchantId()).orElse(null);
            if (merchantUser != null) {
                if (merchantName == null || merchantName.isBlank()) {
                    merchantName = merchantUser.getFullName();
                }
                if (merchantPhone == null || merchantPhone.isBlank()) {
                    merchantPhone = merchantUser.getPhoneNumber();
                }
            }
        }

        Long driverId = c.getDriverId();
        String driverName = c.getDriverName();
        String driverPhone = c.getDriverPhone();
        String driverAvatarUrl = null;
        String driverVehiclePlate = null;
        String driverVehicleBrand = null;
        String driverTypeLabel = order != null && "INSTANT".equalsIgnoreCase(order.getServiceType())
                ? "Tài xế Hỏa tốc"
                : "Bưu tá giao nhận";

        if (driverId != null) {
            User driverUser = userRepository.findById(driverId).orElse(null);
            if (driverUser != null) {
                if (driverName == null || driverName.isBlank()) {
                    driverName = driverUser.getFullName();
                }
                if (driverPhone == null || driverPhone.isBlank()) {
                    driverPhone = driverUser.getPhoneNumber();
                }
                driverAvatarUrl = driverUser.getAvatarUrl();
            }
            if ((driverAvatarUrl == null || driverAvatarUrl.isBlank()) && employeeFaceProfileRepository != null) {
                driverAvatarUrl = employeeFaceProfileRepository.findByUserId(driverId)
                        .map(EmployeeFaceProfile::getFacePhotoUrl)
                        .orElse(null);
            }
            if (employeeProfileRepository != null) {
                EmployeeProfile profile = employeeProfileRepository.findByUserId(driverId).orElse(null);
                if (profile != null) {
                    driverVehiclePlate = profile.getVehiclePlate();
                    driverVehicleBrand = profile.getVehicleBrand();
                }
            }
        }

        return OrderComplaintResponse.builder()
                .id(c.getId())
                .orderId(c.getOrderId())
                .trackingCode(c.getTrackingCode())
                .orderStatus(order != null ? order.getCurrentStatus() : null)
                .serviceType(order != null ? order.getServiceType() : null)
                .itemName(order != null ? order.getItemName() : null)
                .codAmount(order != null ? order.getCodAmount() : null)
                .totalFee(order != null ? order.getTotalFee() : null)
                .paymentParty(order != null ? order.getPaymentParty() : null)
                .paymentMethod(order != null ? order.getPaymentMethod() : null)
                .deliveredAt(order != null ? order.getDeliveredAt() : null)
                .merchantId(c.getMerchantId())
                .merchantName(merchantName)
                .merchantPhone(merchantPhone)
                .senderName(order != null ? order.getSenderName() : merchantName)
                .senderPhone(order != null ? order.getSenderPhone() : merchantPhone)
                .senderAddress(order != null ? order.getSenderAddress() : null)
                .receiverName(order != null ? order.getReceiverName() : null)
                .receiverPhone(order != null ? order.getReceiverPhone() : null)
                .receiverAddress(order != null ? order.getReceiverAddress() : null)
                .driverId(driverId)
                .driverName(driverName)
                .driverPhone(driverPhone)
                .driverAvatarUrl(driverAvatarUrl)
                .driverVehiclePlate(driverVehiclePlate)
                .driverVehicleBrand(driverVehicleBrand)
                .driverTypeLabel(driverTypeLabel)
                .category(c.getCategory())
                .categoryLabel(resolveCategoryLabel(c.getCategory()))
                .title(c.getTitle())
                .description(c.getDescription())
                .evidenceUrls(c.getEvidenceUrls())
                .status(c.getStatus())
                .resolutionNote(c.getResolutionNote())
                .resolvedBy(c.getResolvedBy())
                .resolvedByName(c.getResolvedByName())
                .resolvedAt(c.getResolvedAt())
                .createdAt(c.getCreatedAt())
                .updatedAt(c.getUpdatedAt())
                .build();
    }
}
