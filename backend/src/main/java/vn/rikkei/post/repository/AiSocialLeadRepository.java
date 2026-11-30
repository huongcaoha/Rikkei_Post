package vn.rikkei.post.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.AiSocialLead;

import java.util.List;

@Repository
public interface AiSocialLeadRepository extends JpaRepository<AiSocialLead, Long> {

    List<AiSocialLead> findAllByOrderByCreatedAtDesc();

    List<AiSocialLead> findByPlatformOrderByCreatedAtDesc(String platform);
}
