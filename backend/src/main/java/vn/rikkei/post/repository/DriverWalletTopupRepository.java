package vn.rikkei.post.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.DriverWalletTopup;

import java.util.List;
import java.util.Optional;

@Repository
public interface DriverWalletTopupRepository extends JpaRepository<DriverWalletTopup, Long> {

    Optional<DriverWalletTopup> findByTopupCode(String topupCode);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM DriverWalletTopup t WHERE t.topupCode = :code")
    Optional<DriverWalletTopup> findByTopupCodeForUpdate(@Param("code") String code);

    Optional<DriverWalletTopup> findByPayosOrderCode(Long payosOrderCode);

    List<DriverWalletTopup> findByDriverIdOrderByCreatedAtDesc(Long driverId);

    boolean existsByDriverId(Long driverId);
}
