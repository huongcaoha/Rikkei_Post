package vn.rikkei.post.service;

import org.springframework.web.multipart.MultipartFile;
import vn.rikkei.post.dto.backup.BackupHistoryResponse;
import vn.rikkei.post.dto.backup.BackupStatusResponse;
import vn.rikkei.post.service.backup.CloudflareR2Service;

import java.io.File;
import java.util.List;

public interface BackupService {

    BackupHistoryResponse triggerBackup(String backupType);

    BackupHistoryResponse syncBackupToR2(Long id);

    List<BackupHistoryResponse> getAllBackupHistory();

    BackupStatusResponse getBackupStatus();

    File getBackupFileById(Long id);

    byte[] downloadBackupBytesById(Long id);

    void restoreFromHistory(Long id);

    void restoreFromFile(MultipartFile file);

    List<CloudflareR2Service.R2ObjectInfo> listR2Backups();

    byte[] downloadR2Backup(String objectKey);

    void restoreFromR2Key(String objectKey);

    void deleteR2Backup(String objectKey);
}
