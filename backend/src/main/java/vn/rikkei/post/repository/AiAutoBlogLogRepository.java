package vn.rikkei.post.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.AiAutoBlogLog;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface AiAutoBlogLogRepository extends JpaRepository<AiAutoBlogLog, Long> {

    List<AiAutoBlogLog> findAllByOrderByCreatedAtDesc();

    boolean existsByOccasionNameAndCreatedAtAfter(String occasionName, LocalDateTime after);
}
