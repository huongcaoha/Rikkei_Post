package vn.rikkei.post.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.LlmConfiguration;

import java.util.List;
import java.util.Optional;

@Repository
public interface LlmConfigurationRepository extends JpaRepository<LlmConfiguration, Long> {

    List<LlmConfiguration> findAllByOrderByCreatedAtDesc();

    Optional<LlmConfiguration> findFirstByIsActiveTrueAndIsDefaultTrueOrderByUpdatedAtDesc();

    Optional<LlmConfiguration> findFirstByIsActiveTrueOrderByUpdatedAtDesc();

    Optional<LlmConfiguration> findFirstByProviderAndIsActiveTrueOrderByUpdatedAtDesc(String provider);
}
