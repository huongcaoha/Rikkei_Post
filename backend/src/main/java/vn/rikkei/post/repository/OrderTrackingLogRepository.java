package vn.rikkei.post.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.OrderTrackingLog;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface OrderTrackingLogRepository extends JpaRepository<OrderTrackingLog, Long> {
    List<OrderTrackingLog> findByTrackingCodeOrderByCreatedAtDesc(String trackingCode);

    @Query("SELECT COUNT(DISTINCT l.trackingCode) FROM OrderTrackingLog l WHERE l.actorId = :actorId AND l.createdAt >= :startDate AND l.createdAt <= :endDate")
    long countDistinctOrdersHandledByActorInPeriod(
            @Param("actorId") Long actorId,
            @Param("startDate") LocalDateTime startDate,
            @Param("endDate") LocalDateTime endDate);

    @Query("SELECT DISTINCT l.trackingCode FROM OrderTrackingLog l WHERE l.actorId = :actorId AND l.createdAt >= :startDate AND l.createdAt <= :endDate")
    List<String> findDistinctTrackingCodesHandledByActorInPeriod(
            @Param("actorId") Long actorId,
            @Param("startDate") LocalDateTime startDate,
            @Param("endDate") LocalDateTime endDate);

    @Query("SELECT DISTINCT l.trackingCode FROM OrderTrackingLog l WHERE l.actorId = :actorId AND UPPER(l.status) = UPPER(:status) AND l.createdAt >= :startDate AND l.createdAt <= :endDate")
    List<String> findDistinctTrackingCodesHandledByActorAndStatusInPeriod(
            @Param("actorId") Long actorId,
            @Param("status") String status,
            @Param("startDate") LocalDateTime startDate,
            @Param("endDate") LocalDateTime endDate);
}
