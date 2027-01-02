package vn.rikkei.post.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.Order;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface OrderRepository extends JpaRepository<Order, Long>, JpaSpecificationExecutor<Order> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM Order o WHERE o.id = :id")
    Optional<Order> findByIdForUpdate(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM Order o WHERE o.trackingCode = :trackingCode")
    Optional<Order> findByTrackingCodeForUpdate(@Param("trackingCode") String trackingCode);

    Optional<Order> findByTrackingCode(String trackingCode);
    Page<Order> findByMerchantId(Long merchantId, Pageable pageable);
    Page<Order> findByMerchantIdAndCurrentStatus(Long merchantId, String currentStatus, Pageable pageable);
    Page<Order> findByCurrentStatus(String currentStatus, Pageable pageable);
    Page<Order> findByAssignedShipperId(Long shipperId, Pageable pageable);
    Page<Order> findByAssignedShipperIdAndCurrentStatus(Long shipperId, String currentStatus, Pageable pageable);
    Page<Order> findByAssignedShipperIdAndCurrentStatusNotIn(Long shipperId, java.util.Collection<String> excludedStatuses, Pageable pageable);
    Page<Order> findByAssignedPostOfficeId(Long postOfficeId, Pageable pageable);
    Page<Order> findByAssignedPostOfficeIdAndCurrentStatus(Long postOfficeId, String currentStatus, Pageable pageable);
    Page<Order> findBySenderProvinceIdOrReceiverProvinceId(Integer senderProv, Integer receiverProv, Pageable pageable);

    @Query("SELECT o FROM Order o WHERE (o.senderProvinceId = :provId OR o.receiverProvinceId = :provId) AND (:status IS NULL OR :status = 'ALL' OR o.currentStatus = :status)")
    Page<Order> findByBranchProvinceAndStatus(@Param("provId") Integer provId, @Param("status") String status, Pageable pageable);

    @Query("SELECT o FROM Order o WHERE o.assignedPostOfficeId = :poId " +
           "AND (:status IS NULL OR :status = 'ALL' OR o.currentStatus = :status)")
    Page<Order> findByPostOfficeScope(@Param("poId") Long poId, @Param("status") String status, Pageable pageable);

    @Query("SELECT o FROM Order o WHERE o.assignedPostOfficeId = :poId")
    java.util.List<Order> findByPostOfficeScopeList(@Param("poId") Long poId);

    java.util.List<Order> findByAssignedShipperId(Long shipperId);
    java.util.List<Order> findByPickupFeeCollectedByShipperId(Long shipperId);
    java.util.List<Order> findByAssignedShipperIdAndCurrentStatusIn(Long shipperId, java.util.List<String> statuses);
    java.util.List<Order> findByAssignedPostOfficeId(Long postOfficeId);
    java.util.List<Order> findByAssignedPostOfficeIdAndAssignedShipperId(Long postOfficeId, Long shipperId);
    java.util.List<Order> findByMerchantIdAndCurrentStatusAndIsReconciledFalse(Long merchantId, String currentStatus);
    java.util.List<Order> findByCurrentStatusAndIsReconciledFalse(String currentStatus);
    java.util.List<Order> findByTrackingCodeIn(java.util.List<String> trackingCodes);
    java.util.List<Order> findByServiceTypeAndInstantDispatchStatusOrderByCreatedAtAsc(String serviceType, String instantDispatchStatus);
    List<Order> findByServiceTypeAndInstantDispatchStatusInOrderByCreatedAtAsc(String serviceType, Collection<String> statuses);
    boolean existsByInstantDriverIdAndInstantDispatchStatusIn(Long instantDriverId, Collection<String> statuses);
    boolean existsByInstantDriverIdOrAssignedShipperIdOrMerchantId(Long instantDriverId, Long assignedShipperId, Long merchantId);
    List<Order> findByInstantDriverIdAndServiceTypeAndCurrentStatusIn(Long instantDriverId, String serviceType, Collection<String> statuses);

    Optional<Order> findFirstByInstantDriverIdAndServiceTypeAndInstantDispatchStatusInOrderByCreatedAtDesc(
            Long instantDriverId, String serviceType, Collection<String> instantDispatchStatuses);

    List<Order> findByInstantDriverIdAndServiceTypeAndInstantDispatchStatusInOrderByCreatedAtDesc(
            Long instantDriverId, String serviceType, Collection<String> instantDispatchStatuses);

    List<Order> findTop20ByServiceTypeAndMerchantIdAndInstantDriverIdIsNotNullOrderByUpdatedAtDesc(
            String serviceType, Long merchantId);

    List<Order> findTop20ByServiceTypeAndInstantDriverIdOrderByUpdatedAtDesc(
            String serviceType, Long instantDriverId);

    @Query("SELECT o.instantDriverId, AVG(COALESCE(o.driverRating, 5)), COUNT(o) " +
           "FROM Order o " +
           "WHERE o.serviceType = 'INSTANT' AND o.currentStatus = 'DELIVERED' " +
           "AND o.instantDriverId IN :driverIds " +
           "GROUP BY o.instantDriverId")
    List<Object[]> getInstantDriverRatingStats(@Param("driverIds") Collection<Long> driverIds);

    boolean existsByTrackingCode(String trackingCode);
    long countByMerchantId(Long merchantId);
    long countByAssignedShipperIdAndCurrentStatus(Long shipperId, String status);

    @Query("SELECT COALESCE(SUM(o.codAmount), 0) FROM Order o WHERE o.currentStatus = 'DELIVERED' AND o.deliveredAt >= :startDate AND o.deliveredAt <= :endDate")
    java.math.BigDecimal sumDeliveredCodAmount(@Param("startDate") java.time.LocalDateTime startDate, @Param("endDate") java.time.LocalDateTime endDate);

    @Query("SELECT COALESCE(SUM(o.totalFee), 0) FROM Order o WHERE o.createdAt >= :startDate AND o.createdAt <= :endDate")
    java.math.BigDecimal sumTotalShippingFee(@Param("startDate") java.time.LocalDateTime startDate, @Param("endDate") java.time.LocalDateTime endDate);

    @Query("SELECT COUNT(o) FROM Order o WHERE o.assignedShipperId = :shipperId AND o.currentStatus = 'DELIVERED' AND COALESCE(o.deliveredAt, o.updatedAt) >= :startDate AND COALESCE(o.deliveredAt, o.updatedAt) <= :endDate")
    long countShipperDeliveredInPeriod(@Param("shipperId") Long shipperId, @Param("startDate") java.time.LocalDateTime startDate, @Param("endDate") java.time.LocalDateTime endDate);

    @Query("SELECT COUNT(o) FROM Order o WHERE o.assignedShipperId = :shipperId AND o.pickupCompletedAt IS NOT NULL AND o.pickupCompletedAt >= :startDate AND o.pickupCompletedAt <= :endDate")
    long countShipperPickedInPeriod(@Param("shipperId") Long shipperId, @Param("startDate") java.time.LocalDateTime startDate, @Param("endDate") java.time.LocalDateTime endDate);

    @Query("SELECT COUNT(o) FROM Order o WHERE o.assignedShipperId = :shipperId AND o.currentStatus = 'DELIVERY_FAILED' AND o.updatedAt >= :startDate AND o.updatedAt <= :endDate")
    long countShipperFailedInPeriod(@Param("shipperId") Long shipperId, @Param("startDate") java.time.LocalDateTime startDate, @Param("endDate") java.time.LocalDateTime endDate);

    @Query("SELECT COALESCE(SUM(o.totalFee), 0) FROM Order o WHERE o.assignedPostOfficeId = :poId AND o.currentStatus IN ('DELIVERED', 'RETURNED') AND COALESCE(o.deliveredAt, o.updatedAt) >= :startDate AND COALESCE(o.deliveredAt, o.updatedAt) <= :endDate")
    java.math.BigDecimal sumPostOfficeRevenueInPeriod(@Param("poId") Long poId, @Param("startDate") java.time.LocalDateTime startDate, @Param("endDate") java.time.LocalDateTime endDate);

    @Query("SELECT COALESCE(SUM(o.totalFee), 0) FROM Order o WHERE (o.senderProvinceId = :provinceId OR o.receiverProvinceId = :provinceId) AND o.currentStatus IN ('DELIVERED', 'RETURNED') AND COALESCE(o.deliveredAt, o.updatedAt) >= :startDate AND COALESCE(o.deliveredAt, o.updatedAt) <= :endDate")
    java.math.BigDecimal sumProvinceRevenueInPeriod(@Param("provinceId") Integer provinceId, @Param("startDate") java.time.LocalDateTime startDate, @Param("endDate") java.time.LocalDateTime endDate);

    // 1. Doanh thu cước thực tế của các đơn giao thành công hoặc hoàn hàng thành công trong kỳ
    @Query("SELECT COALESCE(SUM(CASE WHEN o.serviceType = 'INSTANT' THEN COALESCE(o.driverCommissionAmount, 0) ELSE o.totalFee END), 0) FROM Order o WHERE (o.currentStatus = 'DELIVERED' OR o.currentStatus = 'RETURNED') AND ((o.deliveredAt >= :startDate AND o.deliveredAt <= :endDate) OR (o.updatedAt >= :startDate AND o.updatedAt <= :endDate))")
    java.math.BigDecimal sumCompletedOrdersRevenueInPeriod(@Param("startDate") java.time.LocalDateTime startDate, @Param("endDate") java.time.LocalDateTime endDate);

    // 2. Tiền COD thực tế thu được trong kỳ từ các đơn giao thành công
    @Query("SELECT COALESCE(SUM(o.codAmount), 0) FROM Order o WHERE o.currentStatus = 'DELIVERED' AND ((o.deliveredAt >= :startDate AND o.deliveredAt <= :endDate) OR (o.updatedAt >= :startDate AND o.updatedAt <= :endDate))")
    java.math.BigDecimal sumCompletedCodInPeriod(@Param("startDate") java.time.LocalDateTime startDate, @Param("endDate") java.time.LocalDateTime endDate);

    // 3. Phải chi trả khách hàng Shop cho các đơn giao thành công trong kỳ (COD - Cước nếu Shop trả cước)
    @Query("SELECT COALESCE(SUM(CASE WHEN o.paymentParty = 'SENDER' THEN (CASE WHEN o.codAmount >= o.totalFee THEN o.codAmount - o.totalFee ELSE 0 END) ELSE o.codAmount END), 0) FROM Order o WHERE o.currentStatus = 'DELIVERED' AND ((o.deliveredAt >= :startDate AND o.deliveredAt <= :endDate) OR (o.updatedAt >= :startDate AND o.updatedAt <= :endDate))")
    java.math.BigDecimal sumDeliveredMerchantPayableInPeriod(@Param("startDate") java.time.LocalDateTime startDate, @Param("endDate") java.time.LocalDateTime endDate);

    // 4. Số lượng đơn giao thành công trong kỳ
    @Query("SELECT COUNT(o) FROM Order o WHERE o.currentStatus = 'DELIVERED' AND ((o.deliveredAt >= :startDate AND o.deliveredAt <= :endDate) OR (o.updatedAt >= :startDate AND o.updatedAt <= :endDate))")
    long countDeliveredInPeriod(@Param("startDate") java.time.LocalDateTime startDate, @Param("endDate") java.time.LocalDateTime endDate);

    // 5. Số lượng đơn hoàn hàng thành công trong kỳ
    @Query("SELECT COUNT(o) FROM Order o WHERE o.currentStatus = 'RETURNED' AND ((o.deliveredAt >= :startDate AND o.deliveredAt <= :endDate) OR (o.updatedAt >= :startDate AND o.updatedAt <= :endDate))")
    long countReturnedInPeriod(@Param("startDate") java.time.LocalDateTime startDate, @Param("endDate") java.time.LocalDateTime endDate);

    // --- ALL TIME (TỪ TRƯỚC ĐẾN NAY) ---
    // Tổng COD đã thu từ trước đến nay (loại trừ đơn Hỏa tốc INSTANT vì không qua đối soát COD chuẩn)
    @Query("SELECT COALESCE(SUM(o.codAmount), 0) FROM Order o WHERE o.currentStatus = 'DELIVERED' AND (o.serviceType IS NULL OR o.serviceType <> 'INSTANT')")
    java.math.BigDecimal sumAllTimeDeliveredCod();

    // Tổng doanh thu cước từ trước đến nay (các đơn đã hoàn tất)
    @Query("SELECT COALESCE(SUM(CASE WHEN o.serviceType = 'INSTANT' THEN COALESCE(o.driverCommissionAmount, 0) ELSE o.totalFee END), 0) FROM Order o WHERE o.currentStatus = 'DELIVERED' OR o.currentStatus = 'RETURNED'")
    java.math.BigDecimal sumAllTimeCompletedRevenue();

    // Tổng đơn giao thành công từ trước đến nay
    @Query("SELECT COUNT(o) FROM Order o WHERE o.currentStatus = 'DELIVERED'")
    long countAllTimeDelivered();

    // Tổng đơn hoàn hàng từ trước đến nay
    @Query("SELECT COUNT(o) FROM Order o WHERE o.currentStatus = 'RETURNED'")
    long countAllTimeReturned();

    @Query("SELECT COUNT(o), " +
           "COALESCE(SUM(CASE WHEN o.currentStatus = 'DELIVERED' THEN 1L ELSE 0L END), 0L), " +
           "COALESCE(SUM(CASE WHEN o.currentStatus IN ('RETURNED', 'RETURNING') THEN 1L ELSE 0L END), 0L), " +
           "COALESCE(SUM(CASE WHEN COALESCE(o.currentStatus, '') <> 'DELIVERED' THEN COALESCE(o.deliveryAttempts, 0) ELSE 0 END), 0L), " +
           "COALESCE(SUM(CASE WHEN o.currentStatus = 'DELIVERY_FAILED' THEN 1L ELSE 0L END), 0L) " +
           "FROM Order o " +
           "WHERE o.normalizedReceiverPhone IN :phones " +
           "OR (o.normalizedReceiverPhone IS NULL AND " +
           "REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(COALESCE(o.receiverPhone, '')), ' ', ''), '-', ''), '.', ''), '(', ''), ')', '') IN :phones)")
    List<Object[]> findReceiverRiskStatsByNormalizedPhones(@Param("phones") Collection<String> phones);

    interface EtaHistorySample {
        java.time.LocalDateTime getStartTime();
        java.time.LocalDateTime getDeliveredAt();
        Integer getReceiverDistrictId();
        String getReceiverWardName();
        Double getDistanceKm();
    }

    @Query("SELECT COALESCE(o.pickupCompletedAt, o.createdAt) AS startTime, " +
           "o.deliveredAt AS deliveredAt, " +
           "o.receiverDistrictId AS receiverDistrictId, " +
           "o.receiverWardName AS receiverWardName, " +
           "o.distanceKm AS distanceKm " +
           "FROM Order o " +
           "WHERE o.currentStatus = 'DELIVERED' " +
           "AND o.deliveredAt IS NOT NULL " +
           "AND o.deliveredAt >= :since " +
           "AND o.senderProvinceId = :senderProvinceId " +
           "AND o.receiverProvinceId = :receiverProvinceId " +
           "AND (:serviceType IS NULL OR UPPER(o.serviceType) = UPPER(:serviceType)) " +
           "ORDER BY o.deliveredAt DESC")
    List<EtaHistorySample> findDeliveredOrderHistoryForEta(
            @Param("senderProvinceId") Integer senderProvinceId,
            @Param("receiverProvinceId") Integer receiverProvinceId,
            @Param("serviceType") String serviceType,
            @Param("since") java.time.LocalDateTime since,
            Pageable pageable);
}
