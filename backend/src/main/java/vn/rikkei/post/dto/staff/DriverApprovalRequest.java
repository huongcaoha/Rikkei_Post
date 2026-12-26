package vn.rikkei.post.dto.staff;

import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DriverApprovalRequest {
    private String action; // "APPROVE" | "REJECT"
    private String status; // optional alias: "APPROVED" | "REJECTED"
    private String rejectionReason;
}
