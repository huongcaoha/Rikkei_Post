package vn.rikkei.post.service;

import com.cloudinary.Cloudinary;
import com.cloudinary.Uploader;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import vn.rikkei.post.dto.llm.LlmDto;
import vn.rikkei.post.repository.LlmConfigurationRepository;
import vn.rikkei.post.service.impl.LlmClientServiceImpl;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CloudinaryAndLlmServiceTest {

    @Mock
    private Cloudinary cloudinary;

    @Mock
    private Uploader uploader;

    @InjectMocks
    private CloudinaryUploadService cloudinaryUploadService;

    @Mock
    private LlmConfigurationRepository configRepository;

    @Mock
    private RedisService redisService;

    @InjectMocks
    private LlmClientServiceImpl llmClientService;

    @Test
    @DisplayName("Từ chối upload nếu file không phải định dạng ảnh hợp lệ")
    void uploadImage_ShouldRejectNonImageMimeType() {
        MockMultipartFile txtFile = new MockMultipartFile(
                "file", "malware.exe", "application/octet-stream", "test".getBytes());
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> cloudinaryUploadService.uploadImage(txtFile, "rikkei-post/posts"));
        assertTrue(ex.getMessage().contains("Chỉ chấp nhận ảnh"));
    }

    @Test
    @DisplayName("Upload ảnh hợp lệ lên Cloudinary trả về HTTPS secure_url")
    void uploadImage_ShouldReturnSecureUrl() throws Exception {
        MockMultipartFile pngFile = new MockMultipartFile(
                "file", "banner-post.png", "image/png", new byte[]{1, 2, 3, 4});
        when(cloudinary.uploader()).thenReturn(uploader);
        when(uploader.upload(any(byte[].class), anyMap()))
                .thenReturn(Map.of("secure_url", "https://res.cloudinary.com/dowtvwrtk/image/upload/v1/rikkei-post/posts/banner.png"));

        String url = cloudinaryUploadService.uploadImage(pngFile, "rikkei-post/posts");
        assertEquals("https://res.cloudinary.com/dowtvwrtk/image/upload/v1/rikkei-post/posts/banner.png", url);
    }

    @Test
    @DisplayName("Chấp nhận ảnh đuôi hợp lệ ngay cả khi trình duyệt gửi MIME octet-stream")
    void uploadImage_ShouldAcceptValidImageExtensionWithOctetStreamMime() throws Exception {
        MockMultipartFile jpgFile = new MockMultipartFile(
                "file", "cover.webp", "application/octet-stream", new byte[]{1, 2, 3});
        when(cloudinary.uploader()).thenReturn(uploader);
        when(uploader.upload(any(byte[].class), anyMap()))
                .thenReturn(Map.of("secure_url", "https://res.cloudinary.com/dowtvwrtk/image/upload/v1/rikkei-post/posts/cover.webp"));

        String url = cloudinaryUploadService.uploadImage(jpgFile, "rikkei-post/posts");
        assertEquals("https://res.cloudinary.com/dowtvwrtk/image/upload/v1/rikkei-post/posts/cover.webp", url);
    }

    @Test
    @DisplayName("Chuẩn bị upload ngầm qua Kafka trả về URL Cloudinary dự kiến ngay lập tức")
    void prepareAsyncUpload_ShouldReturnDeterministicCloudinaryUrl() throws Exception {
        byte[] pngMagic = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};
        MockMultipartFile pngFile = new MockMultipartFile(
                "file", "pod-proof.png", "image/png", pngMagic);

        CloudinaryUploadService.PreparedAsyncUpload prepared =
                cloudinaryUploadService.prepareAsyncUpload(pngFile, "rikkei-post/pod");

        assertNotNull(prepared.taskId());
        assertEquals("rikkei-post/pod", prepared.folder());
        assertEquals("png", prepared.format());
        assertTrue(prepared.expectedUrl().startsWith("https://res.cloudinary.com/"));
        assertTrue(prepared.expectedUrl().endsWith(".png"));
        assertNotNull(prepared.base64Bytes());
    }

    @Test
    @DisplayName("Kiểm tra Test Key báo lỗi rõ ràng khi chưa nhập key và không có configId")
    void testKey_ShouldFailGracefully_WhenApiKeyBlankAndNoConfigId() {
        LlmDto.TestKeyRequest req = LlmDto.TestKeyRequest.builder()
                .provider("GEMINI")
                .apiKey("")
                .build();
        LlmDto.TestKeyResponse res = llmClientService.testKeyConnection(req);
        assertFalse(res.getSuccess());
        assertTrue(res.getMessage().contains("API Key"));
    }
}
