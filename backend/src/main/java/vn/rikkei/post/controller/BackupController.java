package vn.rikkei.post.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import vn.rikkei.post.dto.backup.BackupHistoryResponse;
import vn.rikkei.post.dto.backup.BackupStatusResponse;
import vn.rikkei.post.service.BackupService;
import vn.rikkei.post.service.backup.CloudflareR2Service;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin/backup")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class BackupController {

    private final BackupService backupService;

    @PostMapping("/trigger")
    public ResponseEntity<BackupHistoryResponse> triggerManualBackup() {
        BackupHistoryResponse response = backupService.triggerBackup("MANUAL");
        return ResponseEntity.ok(response);
    }

    @PostMapping("/{id}/sync-r2")
    public ResponseEntity<BackupHistoryResponse> syncBackupToR2(@PathVariable Long id) {
        return ResponseEntity.ok(backupService.syncBackupToR2(id));
    }

    @GetMapping("/history")
    public ResponseEntity<List<BackupHistoryResponse>> getBackupHistory() {
        return ResponseEntity.ok(backupService.getAllBackupHistory());
    }

    @GetMapping("/status")
    public ResponseEntity<BackupStatusResponse> getBackupStatus() {
        return ResponseEntity.ok(backupService.getBackupStatus());
    }

    @GetMapping("/download/{id}")
    public ResponseEntity<Resource> downloadBackupFile(@PathVariable Long id) {
        byte[] bytes = backupService.downloadBackupBytesById(id);
        String fileName = backupService.getAllBackupHistory().stream()
                .filter(b -> b.getId().equals(id))
                .map(BackupHistoryResponse::getFileName)
                .findFirst()
                .orElse("backup_" + id + ".sql.gz");
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + fileName + "\"")
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .contentLength(bytes.length)
                .body(new ByteArrayResource(bytes));
    }

    @PostMapping("/restore/history/{id}")
    public ResponseEntity<Map<String, String>> restoreFromHistory(@PathVariable Long id) {
        backupService.restoreFromHistory(id);
        return ResponseEntity.ok(Map.of("message", "Khôi phục dữ liệu từ bản sao lưu #" + id + " thành công!"));
    }

    @PostMapping("/restore/upload")
    public ResponseEntity<Map<String, String>> restoreFromUpload(@RequestParam("file") MultipartFile file) {
        backupService.restoreFromFile(file);
        return ResponseEntity.ok(Map.of("message", "Khôi phục dữ liệu từ file " + file.getOriginalFilename() + " thành công!"));
    }

    @GetMapping("/r2/objects")
    public ResponseEntity<List<CloudflareR2Service.R2ObjectInfo>> listR2Objects() {
        return ResponseEntity.ok(backupService.listR2Backups());
    }

    @GetMapping("/r2/download")
    public ResponseEntity<Resource> downloadFromR2(@RequestParam("key") String objectKey) {
        byte[] bytes = backupService.downloadR2Backup(objectKey);
        String fileName = objectKey.contains("/") ? objectKey.substring(objectKey.lastIndexOf('/') + 1) : objectKey;
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + fileName + "\"")
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .contentLength(bytes.length)
                .body(new ByteArrayResource(bytes));
    }

    @PostMapping("/r2/restore")
    public ResponseEntity<Map<String, String>> restoreFromR2(@RequestParam("key") String objectKey) {
        backupService.restoreFromR2Key(objectKey);
        return ResponseEntity.ok(Map.of("message", "Khôi phục CSDL thành công từ bản sao lưu Cloudflare R2: " + objectKey));
    }

    @DeleteMapping("/r2/objects")
    public ResponseEntity<Map<String, String>> deleteFromR2(@RequestParam("key") String objectKey) {
        backupService.deleteR2Backup(objectKey);
        return ResponseEntity.ok(Map.of("message", "Đã xóa tệp sao lưu trên Cloudflare R2: " + objectKey));
    }
}
