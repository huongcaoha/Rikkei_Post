package vn.rikkei.post.service;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import vn.rikkei.post.dto.complaint.CreateOrderComplaintRequest;
import vn.rikkei.post.dto.complaint.OrderComplaintResponse;
import vn.rikkei.post.dto.complaint.ResolveOrderComplaintRequest;
import vn.rikkei.post.security.CustomUserDetails;

import java.util.List;

public interface OrderComplaintService {

    OrderComplaintResponse createComplaint(CreateOrderComplaintRequest request, CustomUserDetails currentUser);

    Page<OrderComplaintResponse> getMyComplaints(CustomUserDetails currentUser, Pageable pageable);

    List<OrderComplaintResponse> getComplaintsByTrackingCode(String trackingCode, CustomUserDetails currentUser);

    Page<OrderComplaintResponse> getAllComplaints(String status, Pageable pageable);

    OrderComplaintResponse resolveComplaint(Long complaintId, ResolveOrderComplaintRequest request, CustomUserDetails currentUser);
}
