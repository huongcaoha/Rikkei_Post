package vn.rikkei.post.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.MerchantWallet;

import java.util.Optional;

@Repository
public interface MerchantWalletRepository extends JpaRepository<MerchantWallet, Long> {
    Optional<MerchantWallet> findByMerchantId(Long merchantId);

    @org.springframework.data.jpa.repository.Query("SELECT COALESCE(SUM(w.holdingCodBalance), 0) FROM MerchantWallet w")
    java.math.BigDecimal sumAllHoldingCod();

    @org.springframework.data.jpa.repository.Query("SELECT COALESCE(SUM(w.availableBalance), 0) FROM MerchantWallet w")
    java.math.BigDecimal sumAllAvailableBalance();
}
