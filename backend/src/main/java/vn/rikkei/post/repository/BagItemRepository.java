package vn.rikkei.post.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.BagItem;

import java.util.List;
import java.util.Optional;

@Repository
public interface BagItemRepository extends JpaRepository<BagItem, Long> {
    List<BagItem> findByMasterBagIdOrderByScannedAtDesc(Long masterBagId);
    Optional<BagItem> findByTrackingCode(String trackingCode);
    Optional<BagItem> findByMasterBagIdAndTrackingCode(Long masterBagId, String trackingCode);
    boolean existsByMasterBagIdAndTrackingCode(Long masterBagId, String trackingCode);
    void deleteByMasterBagIdAndTrackingCode(Long masterBagId, String trackingCode);

    @Query("SELECT bi FROM BagItem bi JOIN bi.masterBag mb " +
           "WHERE bi.trackingCode = :trackingCode AND mb.id <> :bagId AND UPPER(mb.status) <> 'UNSEALED'")
    List<BagItem> findActiveItemsByTrackingCodeInOtherBags(@Param("trackingCode") String trackingCode,
                                                           @Param("bagId") Long bagId);
}
