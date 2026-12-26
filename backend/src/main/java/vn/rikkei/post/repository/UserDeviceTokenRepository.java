package vn.rikkei.post.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.rikkei.post.entity.UserDeviceToken;

import java.util.List;
import java.util.Optional;

public interface UserDeviceTokenRepository extends JpaRepository<UserDeviceToken, Long> {
    Optional<UserDeviceToken> findByToken(String token);
    List<UserDeviceToken> findByUserIdAndIsActiveTrue(Long userId);
    void deleteByUserId(Long userId);
}
