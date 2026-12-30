package vn.rikkei.post.dto.complaint;

import lombok.*;

import java.util.ArrayList;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ComplaintCopilotSuggestionResponse {

    private Long complaintId;
    private String trackingCode;
    private String timelineSummary;

    @Builder.Default
    private List<String> keyFindings = new ArrayList<>();

    private String recommendedStatus; // INVESTIGATING | RESOLVED | REJECTED
    private String suggestedAction;
    private String draftResolutionNote;

    @Builder.Default
    private List<PolicyReferenceDto> matchedPolicies = new ArrayList<>();

    private boolean aiPowered;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class PolicyReferenceDto {
        private String title;
        private String excerpt;
        private Double similarityScore;
    }
}
