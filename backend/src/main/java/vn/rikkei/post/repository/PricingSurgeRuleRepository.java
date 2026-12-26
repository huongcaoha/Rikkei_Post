package vn.rikkei.post.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.PricingSurgeRule;

import java.util.List;

@Repository
public interface PricingSurgeRuleRepository extends JpaRepository<PricingSurgeRule, Long> {
    List<PricingSurgeRule> findAllByOrderByIdAsc();
    List<PricingSurgeRule> findByIsActiveTrueOrderByIdAsc();
}
