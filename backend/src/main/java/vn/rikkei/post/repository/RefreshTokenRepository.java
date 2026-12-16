package vn.rikkei.post.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.rikkei.post.entity.RefreshToken;

import java.util.Optional;

public interface RefreshTokenRepository extends JpaRepository<RefreshToken, Long> {
    Optional<RefreshToken> findByToken(String token);
    void deleteByUserId(Long userId);
}
