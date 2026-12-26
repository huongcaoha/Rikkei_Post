package vn.rikkei.post.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.WalletTransaction;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface WalletTransactionRepository extends JpaRepository<WalletTransaction, Long> {
    Optional<WalletTransaction> findByTransactionCode(String transactionCode);

    Page<WalletTransaction> findByMerchantIdOrderByCreatedAtDesc(Long merchantId, Pageable pageable);

    List<WalletTransaction> findTop20ByMerchantIdOrderByCreatedAtDesc(Long merchantId);

    boolean existsByReferenceCodeAndTransactionType(String referenceCode, String transactionType);

    boolean existsByMerchantId(Long merchantId);

    List<WalletTransaction> findByMerchantIdOrderByCreatedAtDesc(Long merchantId);

    List<WalletTransaction> findByTransactionTypeOrderByCreatedAtDesc(String transactionType);

    @Query("SELECT COALESCE(SUM(w.amount), 0) FROM WalletTransaction w WHERE w.transactionType = 'WITHDRAWAL' AND w.status <> 'REJECTED' AND w.status <> 'FAILED' AND w.createdAt >= :startDate AND w.createdAt <= :endDate")
    BigDecimal sumWithdrawalsBetween(@Param("startDate") LocalDateTime startDate, @Param("endDate") LocalDateTime endDate);
}
