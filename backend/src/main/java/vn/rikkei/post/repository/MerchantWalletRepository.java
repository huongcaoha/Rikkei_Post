package vn.rikkei.post.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.MerchantWallet;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface MerchantWalletRepository extends JpaRepository<MerchantWallet, Long> {
    Optional<MerchantWallet> findByMerchantId(Long merchantId);

    List<MerchantWallet> findByMerchantIdIn(Collection<Long> merchantIds);

    @org.springframework.data.jpa.repository.Query("SELECT COALESCE(SUM(w.holdingCodBalance), 0) FROM MerchantWallet w")
    java.math.BigDecimal sumAllHoldingCod();

    @org.springframework.data.jpa.repository.Query("SELECT COALESCE(SUM(w.availableBalance), 0) FROM MerchantWallet w")
    java.math.BigDecimal sumAllAvailableBalance();

    @org.springframework.data.jpa.repository.Query("SELECT COALESCE(SUM(w.availableBalance), 0) FROM MerchantWallet w " +
            "WHERE EXISTS (SELECT 1 FROM User u JOIN u.roles r WHERE u.id = w.merchantId AND r.roleName = 'ROLE_MERCHANT') " +
            "AND NOT EXISTS (SELECT 1 FROM User u2 JOIN u2.roles r2 WHERE u2.id = w.merchantId AND r2.roleName <> 'ROLE_MERCHANT')")
    java.math.BigDecimal sumMerchantCodAvailableBalance();
}
