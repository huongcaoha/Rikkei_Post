package vn.rikkei.post.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.OrderComplaint;

import java.util.Collection;
import java.util.List;

@Repository
public interface OrderComplaintRepository extends JpaRepository<OrderComplaint, Long> {

    List<OrderComplaint> findByTrackingCodeOrderByCreatedAtDesc(String trackingCode);

    List<OrderComplaint> findByOrderIdOrderByCreatedAtDesc(Long orderId);

    Page<OrderComplaint> findByMerchantIdOrderByCreatedAtDesc(Long merchantId, Pageable pageable);

    Page<OrderComplaint> findByStatusOrderByCreatedAtDesc(String status, Pageable pageable);

    Page<OrderComplaint> findAllByOrderByCreatedAtDesc(Pageable pageable);

    boolean existsByOrderIdAndCategoryAndStatusIn(Long orderId, String category, Collection<String> statuses);
}
