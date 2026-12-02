package vn.rikkei.post.dto.backup;

import lombok.*;

import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BackupStatusResponse {
    private boolean enabled;
    private String cronExpression;
    private LocalDateTime lastBackupTime;
    private String lastBackupStatus;
    private Long totalBackups;
    private Long totalStorageBytes;
    private String totalStorageFormatted;
    private boolean r2Configured;
    private boolean r2Connected;
    private String r2BucketName;
    private String r2Endpoint;
    private String r2Message;
    private Long r2TotalObjects;
    private Long r2TotalStorageBytes;
    private String r2TotalStorageFormatted;
}
