package vn.rikkei.post.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.InstantOrderChatMessage;

import java.util.List;

@Repository
public interface InstantOrderChatMessageRepository extends JpaRepository<InstantOrderChatMessage, Long> {
    List<InstantOrderChatMessage> findByOrderIdOrderByCreatedAtAsc(Long orderId);
    long countByOrderId(Long orderId);
}
