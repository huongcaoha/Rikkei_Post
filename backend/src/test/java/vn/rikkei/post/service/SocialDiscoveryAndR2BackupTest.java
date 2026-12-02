package vn.rikkei.post.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import vn.rikkei.post.dto.backup.BackupHistoryResponse;
import vn.rikkei.post.entity.AiSocialLead;
import vn.rikkei.post.entity.BackupHistory;
import vn.rikkei.post.repository.AiSocialLeadRepository;
import vn.rikkei.post.repository.BackupHistoryRepository;
import vn.rikkei.post.service.backup.CloudflareR2Service;
import vn.rikkei.post.service.backup.DatabaseDumpService;
import vn.rikkei.post.service.impl.AiSocialOutreachServiceImpl;
import vn.rikkei.post.service.impl.BackupServiceImpl;

import java.io.File;
import java.nio.file.Files;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SocialDiscoveryAndR2BackupTest {

    @Mock private AiSocialLeadRepository leadRepository;
    @Mock private LlmClientService llmClientService;
    @InjectMocks private AiSocialOutreachServiceImpl outreachService;

    @Mock private BackupHistoryRepository backupHistoryRepository;
    @Mock private DatabaseDumpService databaseDumpService;
    @Mock private CloudflareR2Service cloudflareR2Service;
    @InjectMocks private BackupServiceImpl backupService;

    @Test
    @DisplayName("Quét bài đăng chỉ lấy nguồn Facebook đúng chủ đề và chỉ điền bình luận AI khi LLM khả dụng")
    void scanAndEngageSocialLeads_ShouldStoreRealPostsAndOptionalAiComment() {
        List<LlmClientService.WebSearchHit> serperHits = List.of(
                new LlmClientService.WebSearchHit(
                        "Shop hỏi tìm đơn vị giao hàng uy tín ở HN",
                        "https://www.facebook.com/groups/chushop/posts/123456",
                        "Cần tìm bên ship lấy tận nơi uy tín",
                        "2 hours ago",
                        "Facebook Group"
                ),
                new LlmClientService.WebSearchHit(
                        "Cần tìm đơn vị giao hàng nhanh cho shop",
                        "https://www.facebook.com/groups/shopsg/posts/654321",
                        "Đơn vị giao hàng nhanh cho shop mới",
                        "1 hour ago",
                        "Facebook"
                ),
                new LlmClientService.WebSearchHit(
                        "Review bên vận chuyển TikTok (bị loại vì không phải Facebook)",
                        "https://www.tiktok.com/@shopdemo/video/987654",
                        "Đơn vị giao hàng nhanh cho shop mới",
                        "1 hour ago",
                        "TikTok"
                ),
                new LlmClientService.WebSearchHit(
                        "Tin tức giải trí không liên quan",
                        "https://example.com/news/999",
                        "Chương trình ca nhạc cuối tuần",
                        "1 hour ago",
                        "Web"
                )
        );
        when(llmClientService.searchWithSerper(contains("tìm đơn vị giao hàng"), anyInt())).thenReturn(serperHits);
        when(llmClientService.searchWithSerper(contains("đơn vị vận chuyển"), anyInt())).thenReturn(List.of());
        when(llmClientService.searchWebWithGemini(anyString()))
                .thenReturn(new LlmClientService.GroundedSearchResult("", List.of()));
        when(leadRepository.existsByPostUrl(anyString())).thenReturn(false);

        when(llmClientService.generateLiveCompletion(anyString(), anyString()))
                .thenReturn(Optional.of("Chào bạn, Rikkei Post hỗ trợ lấy hàng tận nơi miễn phí!"))
                .thenReturn(Optional.empty());

        when(leadRepository.save(any(AiSocialLead.class))).thenAnswer(inv -> {
            AiSocialLead l = inv.getArgument(0);
            if (l.getId() == null) l.setId(1L);
            return l;
        });

        AiSocialOutreachServiceImpl spyService = spy(outreachService);
        doReturn(List.of()).when(spyService).fetchLiveRssPostsToday(anyString(), any(LocalDate.class));

        List<AiSocialLead> saved = spyService.scanAndEngageSocialLeads("tìm đơn vị giao hàng uy tín");

        assertEquals(2, saved.size());
        assertEquals("FACEBOOK", saved.get(0).getPlatform());
        assertEquals("https://www.facebook.com/groups/chushop/posts/123456", saved.get(0).getPostUrl());
        assertEquals("AI_DRAFTED", saved.get(0).getStatus());
        assertNotNull(saved.get(0).getAiComment());

        assertEquals("FACEBOOK", saved.get(1).getPlatform());
        assertEquals("DISCOVERED", saved.get(1).getStatus());
        assertNull(saved.get(1).getAiComment());
    }

    @Test
    @DisplayName("Trigger backup tạo file .sql.gz và đẩy tự động lên Cloudflare R2 thành công")
    void triggerBackup_ShouldDumpAndUploadToCloudflareR2() throws Exception {
        File tempGz = File.createTempFile("rkp_test_backup_", ".sql.gz");
        Files.writeString(tempGz.toPath(), "gzip-dummy-content");
        try {
            ReflectionTestUtils.setField(backupService, "cloudflareR2Service", cloudflareR2Service);
            ReflectionTestUtils.setField(backupService, "emailBackupEnabled", false);
            ReflectionTestUtils.setField(backupService, "retentionDays", 14);

            when(backupHistoryRepository.save(any(BackupHistory.class))).thenAnswer(inv -> {
                BackupHistory h = inv.getArgument(0);
                if (h.getId() == null) h.setId(88L);
                return h;
            });
            when(databaseDumpService.dumpDatabase()).thenReturn(tempGz);
            when(databaseDumpService.computeSha256(tempGz)).thenReturn("abc123sha256");
            when(cloudflareR2Service.isConfigured()).thenReturn(true);
            when(cloudflareR2Service.uploadFile(startsWith("backups/postgres/"), eq(tempGz), eq("application/gzip")))
                    .thenReturn(new CloudflareR2Service.R2UploadResult(
                            "backups/postgres/" + tempGz.getName(),
                            "https://r2.example.com/rikkei-post/backups/postgres/" + tempGz.getName(),
                            tempGz.length(),
                            "abc123sha256"
                    ));

            BackupHistoryResponse res = backupService.triggerBackup("MANUAL");

            assertEquals(88L, res.getId());
            assertEquals("SUCCESS", res.getStatus());
            assertEquals("LOCAL_AND_R2", res.getStorageLocation());
            assertEquals("backups/postgres/" + tempGz.getName(), res.getR2ObjectKey());
            assertNotNull(res.getR2Url());
        } finally {
            tempGz.delete();
        }
    }

    @Test
    @DisplayName("Từ chối path traversal khi khôi phục hoặc xóa object trên Cloudflare R2")
    void r2BackupOperations_ShouldRejectInvalidObjectKey() {
        ReflectionTestUtils.setField(backupService, "cloudflareR2Service", cloudflareR2Service);
        when(cloudflareR2Service.isConfigured()).thenReturn(true);

        assertThrows(IllegalArgumentException.class, () -> backupService.restoreFromR2Key("../secret.sql.gz"));
        assertThrows(IllegalArgumentException.class, () -> backupService.deleteR2Backup("other-folder/file.sql.gz"));
    }
}
