package vn.rikkei.post.service.impl;

import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import vn.rikkei.post.exception.ServiceOperationException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import vn.rikkei.post.dto.backup.BackupHistoryResponse;
import vn.rikkei.post.dto.backup.BackupStatusResponse;
import vn.rikkei.post.entity.BackupHistory;
import vn.rikkei.post.repository.BackupHistoryRepository;
import vn.rikkei.post.service.BackupService;
import vn.rikkei.post.service.RedisService;
import vn.rikkei.post.service.backup.CloudflareR2Service;
import vn.rikkei.post.service.backup.DatabaseDumpService;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.file.Files;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class BackupServiceImpl implements BackupService {

    private static final String R2_BACKUP_PREFIX = "backups/postgres/";
    private static final String STORAGE_LOCAL_ONLY = "LOCAL_ONLY";
    private static final String ERR_BACKUP_NOT_FOUND = "Không tìm thấy bản sao lưu ID: ";

    private final BackupHistoryRepository backupHistoryRepository;
    private final DatabaseDumpService databaseDumpService;

    @Autowired(required = false)
    private CloudflareR2Service cloudflareR2Service;

    @Autowired(required = false)
    private RedisService redisService;

    @Autowired(required = false)
    private JavaMailSender mailSender;

    @Value("${backup.cron:0 0 1 * * ?}")
    private String backupCron;

    @Value("${backup.enabled:true}")
    private boolean backupEnabled;

    @Value("${backup.email.enabled:true}")
    private boolean emailBackupEnabled;

    @Value("${backup.email.recipient:${SPRING_MAIL_USERNAME:huongcaoha1994@gmail.com}}")
    private String emailRecipient;

    @Value("${backup.retention-days:14}")
    private int retentionDays;

    @Override
    @Transactional
    public BackupHistoryResponse triggerBackup(String backupType) {
        log.info("Bắt đầu tiến trình sao lưu database (loại: {})...", backupType);

        String lockKey = "backup:lock";
        String lockValue = UUID.randomUUID().toString();
        boolean hasLock = false;

        if (redisService != null) {
            hasLock = redisService.acquireLock(lockKey, lockValue, 1800);
            if (!hasLock) {
                throw new IllegalStateException("Hệ thống đang có một tiến trình sao lưu database khác đang chạy. Vui lòng chờ hoàn tất!");
            }
        }

        long startTime = System.currentTimeMillis();
        BackupHistory history = BackupHistory.builder()
                .fileName("pending")
                .backupType(backupType != null ? backupType.toUpperCase() : "MANUAL")
                .status("IN_PROGRESS")
                .createdAt(LocalDateTime.now())
                .build();
        history = backupHistoryRepository.save(history);

        try {
            File backupFile = databaseDumpService.dumpDatabase();
            long duration = System.currentTimeMillis() - startTime;
            String sha256 = databaseDumpService.computeSha256(backupFile);

            history.setFileName(backupFile.getName());
            history.setFilePath(backupFile.getAbsolutePath());
            history.setFileSize(backupFile.length());
            history.setStatus("SUCCESS");
            history.setDurationMs(duration);
            history.setSha256Checksum(sha256);
            history.setStorageLocation(STORAGE_LOCAL_ONLY);

            uploadToR2IfConfigured(history, backupFile);
            history = backupHistoryRepository.save(history);

            log.info("✅ Sao lưu thành công file {} ({} bytes, {} ms, storage={})",
                    backupFile.getName(), backupFile.length(), duration, history.getStorageLocation());

            sendBackupEmailIfConfigured(backupFile, history);
            rotateOldBackups();

            return mapToResponse(history);
        } catch (Exception e) {
            long duration = System.currentTimeMillis() - startTime;
            history.setStatus("FAILED");
            history.setErrorMessage(e.getMessage());
            history.setDurationMs(duration);
            backupHistoryRepository.save(history);
            log.error("❌ Sao lưu database thất bại: {}", e.getMessage(), e);
            throw new ServiceOperationException("Tiến trình sao lưu thất bại: " + e.getMessage(), e);
        } finally {
            if (redisService != null && hasLock) {
                redisService.releaseLock(lockKey, lockValue);
            }
        }
    }

    @Override
    @Transactional
    public BackupHistoryResponse syncBackupToR2(Long id) {
        BackupHistory history = backupHistoryRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_BACKUP_NOT_FOUND + id));
        if (cloudflareR2Service == null || !cloudflareR2Service.isConfigured()) {
            throw new IllegalStateException("Chưa cấu hình Cloudflare R2 / S3 trong application.yml");
        }
        File file = new File(history.getFilePath() != null ? history.getFilePath() : "");
        if (!file.exists()) {
            throw new IllegalArgumentException("Tệp sao lưu cục bộ không còn tồn tại để đồng bộ lên R2: " + history.getFileName());
        }

        uploadToR2Strict(history, file);
        history = backupHistoryRepository.save(history);
        return mapToResponse(history);
    }

    @Override
    @Transactional(readOnly = true)
    public List<BackupHistoryResponse> getAllBackupHistory() {
        return backupHistoryRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public BackupStatusResponse getBackupStatus() {
        List<BackupHistory> all = backupHistoryRepository.findAllByOrderByCreatedAtDesc();
        BackupHistory last = all.isEmpty() ? null : all.get(0);

        long totalBytes = all.stream()
                .filter(b -> "SUCCESS".equalsIgnoreCase(b.getStatus()) && b.getFileSize() != null)
                .mapToLong(BackupHistory::getFileSize)
                .sum();

        boolean r2Configured = cloudflareR2Service != null && cloudflareR2Service.isConfigured();
        boolean r2Connected = false;
        String r2Bucket = cloudflareR2Service != null ? cloudflareR2Service.getBucketName() : "";
        String r2Endpoint = "";
        String r2Message = "Chưa cấu hình Cloudflare R2";
        long r2TotalObjects = 0L;
        long r2TotalBytes = 0L;

        if (r2Configured) {
            CloudflareR2Service.R2ConnectionStatus conn = cloudflareR2Service.checkConnection();
            r2Connected = conn.connected();
            r2Endpoint = conn.endpoint();
            r2Message = conn.message();
            if (r2Connected) {
                List<CloudflareR2Service.R2ObjectInfo> objects = cloudflareR2Service.listObjects(R2_BACKUP_PREFIX);
                r2TotalObjects = objects.size();
                r2TotalBytes = objects.stream().mapToLong(CloudflareR2Service.R2ObjectInfo::sizeBytes).sum();
            }
        }

        return BackupStatusResponse.builder()
                .enabled(backupEnabled)
                .cronExpression(backupCron)
                .lastBackupTime(last != null ? last.getCreatedAt() : null)
                .lastBackupStatus(last != null ? last.getStatus() : "NONE")
                .totalBackups((long) all.size())
                .totalStorageBytes(totalBytes)
                .totalStorageFormatted(formatBytes(totalBytes))
                .r2Configured(r2Configured)
                .r2Connected(r2Connected)
                .r2BucketName(r2Bucket)
                .r2Endpoint(r2Endpoint)
                .r2Message(r2Message)
                .r2TotalObjects(r2TotalObjects)
                .r2TotalStorageBytes(r2TotalBytes)
                .r2TotalStorageFormatted(formatBytes(r2TotalBytes))
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public File getBackupFileById(Long id) {
        BackupHistory history = backupHistoryRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_BACKUP_NOT_FOUND + id));

        File file = history.getFilePath() != null ? new File(history.getFilePath()) : null;
        if (file == null || !file.exists()) {
            throw new IllegalArgumentException("Tệp sao lưu vật lý không còn tồn tại trên máy chủ: " + history.getFileName());
        }
        return file;
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] downloadBackupBytesById(Long id) {
        BackupHistory history = backupHistoryRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_BACKUP_NOT_FOUND + id));
        try {
            if (history.getFilePath() != null) {
                File local = new File(history.getFilePath());
                if (local.exists()) {
                    return Files.readAllBytes(local.toPath());
                }
            }
            if (history.getR2ObjectKey() != null && !history.getR2ObjectKey().isBlank() && cloudflareR2Service != null) {
                return cloudflareR2Service.downloadObject(history.getR2ObjectKey());
            }
            throw new IllegalArgumentException("Tệp sao lưu không còn tồn tại cả trên máy chủ lẫn Cloudflare R2: " + history.getFileName());
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            throw new ServiceOperationException("Không thể tải tệp sao lưu: " + e.getMessage(), e);
        }
    }

    @Override
    @Transactional
    public void restoreFromHistory(Long id) {
        BackupHistory history = backupHistoryRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_BACKUP_NOT_FOUND + id));

        File localFile = history.getFilePath() != null ? new File(history.getFilePath()) : null;
        if (localFile != null && localFile.exists()) {
            log.warn("🚨 Bắt đầu khôi phục CSDL từ bản sao lưu cục bộ #{} ({})", id, localFile.getName());
            try {
                databaseDumpService.restoreDatabase(localFile);
                return;
            } catch (Exception e) {
                log.error("❌ Lỗi khôi phục CSDL từ backup #{}: {}", id, e.getMessage(), e);
                throw new ServiceOperationException("Khôi phục CSDL thất bại: " + e.getMessage(), e);
            }
        }

        if (history.getR2ObjectKey() != null && !history.getR2ObjectKey().isBlank()) {
            restoreFromR2Key(history.getR2ObjectKey());
            return;
        }
        throw new IllegalArgumentException("Không tìm thấy file sao lưu cả ở local và Cloudflare R2.");
    }

    @Override
    @Transactional
    public void restoreFromFile(MultipartFile multipartFile) {
        if (multipartFile.isEmpty()) {
            throw new IllegalArgumentException("File tải lên trống!");
        }

        String originalName = multipartFile.getOriginalFilename();
        log.warn("🚨 Bắt đầu khôi phục CSDL từ file tải lên: {}", originalName);

        File tempFile = null;
        try {
            String suffix = originalName != null && originalName.endsWith(".gz") ? ".sql.gz" : ".sql";
            tempFile = Files.createTempFile("restore_", suffix).toFile();
            try (FileOutputStream fos = new FileOutputStream(tempFile)) {
                fos.write(multipartFile.getBytes());
            }

            databaseDumpService.restoreDatabase(tempFile);
            log.info("✅ Khôi phục thành công từ file {}", originalName);
        } catch (Exception e) {
            log.error("❌ Lỗi khôi phục CSDL từ file tải lên: {}", e.getMessage(), e);
            throw new ServiceOperationException("Khôi phục CSDL từ file thất bại: " + e.getMessage(), e);
        } finally {
            deleteQuietly(tempFile);
        }
    }

    @Override
    public List<CloudflareR2Service.R2ObjectInfo> listR2Backups() {
        if (cloudflareR2Service == null || !cloudflareR2Service.isConfigured()) {
            return List.of();
        }
        return cloudflareR2Service.listObjects(R2_BACKUP_PREFIX);
    }

    @Override
    public byte[] downloadR2Backup(String objectKey) {
        validateR2BackupKey(objectKey);
        try {
            return cloudflareR2Service.downloadObject(objectKey);
        } catch (Exception e) {
            throw new ServiceOperationException("Tải bản backup từ Cloudflare R2 thất bại: " + e.getMessage(), e);
        }
    }

    @Override
    @Transactional
    public void restoreFromR2Key(String objectKey) {
        validateR2BackupKey(objectKey);
        log.warn("🚨 Bắt đầu khôi phục CSDL từ Cloudflare R2 object: {}", objectKey);
        File tempFile = null;
        try {
            byte[] bytes = cloudflareR2Service.downloadObject(objectKey);
            tempFile = Files.createTempFile("restore_r2_", objectKey.endsWith(".gz") ? ".sql.gz" : ".sql").toFile();
            Files.write(tempFile.toPath(), bytes);
            databaseDumpService.restoreDatabase(tempFile);
            log.info("✅ Khôi phục CSDL thành công từ Cloudflare R2: {}", objectKey);
        } catch (Exception e) {
            log.error("❌ Khôi phục CSDL từ Cloudflare R2 thất bại: {}", e.getMessage(), e);
            throw new ServiceOperationException("Khôi phục từ Cloudflare R2 thất bại: " + e.getMessage(), e);
        } finally {
            deleteQuietly(tempFile);
        }
    }

    @Override
    @Transactional
    public void deleteR2Backup(String objectKey) {
        validateR2BackupKey(objectKey);
        try {
            cloudflareR2Service.deleteObject(objectKey);
            List<BackupHistory> matching = backupHistoryRepository.findAllByOrderByCreatedAtDesc().stream()
                    .filter(b -> objectKey.equals(b.getR2ObjectKey()))
                    .toList();
            for (BackupHistory h : matching) {
                h.setR2ObjectKey(null);
                h.setR2Url(null);
                h.setStorageLocation(STORAGE_LOCAL_ONLY);
                backupHistoryRepository.save(h);
            }
        } catch (Exception e) {
            throw new ServiceOperationException("Xóa bản sao lưu trên Cloudflare R2 thất bại: " + e.getMessage(), e);
        }
    }

    private void validateR2BackupKey(String objectKey) {
        if (cloudflareR2Service == null || !cloudflareR2Service.isConfigured()) {
            throw new IllegalStateException("Chưa cấu hình Cloudflare R2 / S3");
        }
        if (objectKey == null || !objectKey.startsWith(R2_BACKUP_PREFIX) || objectKey.contains("..")) {
            throw new IllegalArgumentException("Đường dẫn object backup R2 không hợp lệ.");
        }
    }

    private void uploadToR2IfConfigured(BackupHistory history, File backupFile) {
        if (cloudflareR2Service == null || !cloudflareR2Service.isConfigured()) {
            return;
        }
        try {
            uploadToR2Strict(history, backupFile);
        } catch (Exception e) {
            log.warn("⚠️ Không thể tải backup '{}' lên Cloudflare R2 (bản cục bộ vẫn an toàn): {}",
                    backupFile.getName(), e.getMessage());
            history.setStorageLocation(STORAGE_LOCAL_ONLY);
            history.setR2ErrorMessage(e.getMessage());
        }
    }

    private void uploadToR2Strict(BackupHistory history, File backupFile) {
        try {
            String key = R2_BACKUP_PREFIX + backupFile.getName();
            CloudflareR2Service.R2UploadResult uploaded = cloudflareR2Service.uploadFile(key, backupFile, "application/gzip");
            history.setR2ObjectKey(uploaded.objectKey());
            history.setR2Url(uploaded.url());
            history.setStorageLocation("LOCAL_AND_R2");
            history.setR2ErrorMessage(null);
        } catch (Exception e) {
            throw new ServiceOperationException("Đồng bộ lên Cloudflare R2 thất bại: " + e.getMessage(), e);
        }
    }

    private void sendBackupEmailIfConfigured(File backupFile, BackupHistory history) {
        if (!emailBackupEnabled || mailSender == null || emailRecipient == null || emailRecipient.isBlank()) {
            return;
        }
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");

            helper.setTo(emailRecipient);
            helper.setSubject("[Rikkei Post] Bản sao lưu cơ sở dữ liệu định kỳ - " + backupFile.getName());

            String text = "<h3>Thông báo Sao lưu Cơ sở dữ liệu Tự động (Rikkei Post Logistics)</h3>"
                    + "<p>Bản sao lưu cơ sở dữ liệu đã được tạo thành công lúc: <b>"
                    + history.getCreatedAt().format(DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss")) + "</b></p>"
                    + "<ul>"
                    + "<li>Tên tệp: <code>" + history.getFileName() + "</code></li>"
                    + "<li>Dung lượng: <b>" + formatBytes(history.getFileSize()) + "</b></li>"
                    + "<li>Lưu trữ Cloud R2: <b>" + (history.getR2ObjectKey() != null ? history.getR2ObjectKey() : "Chưa đẩy R2") + "</b></li>"
                    + "<li>Mã băm toàn vẹn SHA-256: <code>" + history.getSha256Checksum() + "</code></li>"
                    + "</ul>";

            helper.setText(text, true);
            if (backupFile.length() <= 24 * 1024 * 1024) {
                helper.addAttachment(backupFile.getName(), backupFile);
            }
            mailSender.send(message);
            log.info("✅ Đã gửi bản sao lưu CSDL thành công đến email: {}", emailRecipient);
        } catch (Exception e) {
            log.warn("Không thể gửi email đính kèm bản backup: {}", e.getMessage());
        }
    }

    private void rotateOldBackups() {
        try {
            LocalDateTime threshold = LocalDateTime.now().minusDays(retentionDays);
            List<BackupHistory> oldList = backupHistoryRepository.findAllByOrderByCreatedAtDesc().stream()
                    .filter(b -> b.getCreatedAt().isBefore(threshold))
                    .toList();

            for (BackupHistory old : oldList) {
                if (old.getFilePath() != null && deleteQuietly(new File(old.getFilePath()))) {
                    log.info("Đã xóa file backup cục bộ cũ quá hạn: {}", old.getFileName());
                }
            }
        } catch (Exception e) {
            log.warn("Lỗi trong quá trình dọn dẹp backup cũ: {}", e.getMessage());
        }
    }

    private boolean deleteQuietly(File file) {
        if (file == null) {
            return false;
        }
        try {
            return Files.deleteIfExists(file.toPath());
        } catch (Exception e) {
            log.warn("Không thể xóa tệp tạm/cũ {}: {}", file.getName(), e.getMessage());
            return false;
        }
    }

    private BackupHistoryResponse mapToResponse(BackupHistory b) {
        return BackupHistoryResponse.builder()
                .id(b.getId())
                .fileName(b.getFileName())
                .fileSize(b.getFileSize())
                .fileSizeFormatted(formatBytes(b.getFileSize()))
                .backupType(b.getBackupType())
                .status(b.getStatus())
                .errorMessage(b.getErrorMessage())
                .durationMs(b.getDurationMs())
                .sha256Checksum(b.getSha256Checksum())
                .r2ObjectKey(b.getR2ObjectKey())
                .r2Url(b.getR2Url())
                .storageLocation(b.getStorageLocation())
                .r2ErrorMessage(b.getR2ErrorMessage())
                .createdAt(b.getCreatedAt())
                .build();
    }

    private String formatBytes(Long bytes) {
        if (bytes == null || bytes == 0) return "0 B";
        if (bytes < 1024) return bytes + " B";
        if (bytes < 1024 * 1024) return String.format("%.2f KB", bytes / 1024.0);
        if (bytes < 1024L * 1024 * 1024) return String.format("%.2f MB", bytes / (1024.0 * 1024.0));
        return String.format("%.2f GB", bytes / (1024.0 * 1024.0 * 1024.0));
    }
}
