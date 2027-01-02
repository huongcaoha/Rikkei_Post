package vn.rikkei.post.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.InstantOrderChatMessage;

import java.util.List;
import java.util.Optional;

@Repository
public interface InstantOrderChatMessageRepository extends JpaRepository<InstantOrderChatMessage, Long> {
    List<InstantOrderChatMessage> findByOrderIdOrderByCreatedAtAsc(Long orderId);
    Optional<InstantOrderChatMessage> findFirstByOrderIdOrderByCreatedAtDesc(Long orderId);
    long countByOrderId(Long orderId);
}
