package vn.rikkei.post.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.InstantPricingConfig;

import java.util.Optional;

@Repository
public interface InstantPricingConfigRepository extends JpaRepository<InstantPricingConfig, Long> {
    Optional<InstantPricingConfig> findFirstByIsActiveTrueOrderByIdAsc();
    Optional<InstantPricingConfig> findFirstByOrderByIdAsc();
}
