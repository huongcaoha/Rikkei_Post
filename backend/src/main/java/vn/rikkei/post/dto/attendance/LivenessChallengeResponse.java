package vn.rikkei.post.dto.attendance;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * Thử thách eKYC Liveness phát sinh ngẫu nhiên 1 lần (single-use) từ máy chủ để chống dùng lại ảnh tĩnh / ảnh cũ.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class LivenessChallengeResponse {
    private String challengeId;
    private long expiresInSeconds;
    private List<LivenessStepDto> steps;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class LivenessStepDto {
        private int stepIndex;
        private String code;
        private String instruction;
        private int durationMs;
    }
}
