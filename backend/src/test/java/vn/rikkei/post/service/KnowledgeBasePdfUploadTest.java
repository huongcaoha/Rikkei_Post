package vn.rikkei.post.service;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import vn.rikkei.post.dto.rag.RagDto;
import vn.rikkei.post.entity.KnowledgeDocument;
import vn.rikkei.post.repository.KnowledgeChunkRepository;
import vn.rikkei.post.repository.KnowledgeDocumentRepository;
import vn.rikkei.post.service.impl.KnowledgeBaseServiceImpl;

import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class KnowledgeBasePdfUploadTest {

    @Mock
    private KnowledgeDocumentRepository documentRepository;

    @Mock
    private KnowledgeChunkRepository chunkRepository;

    @Mock
    private LlmClientService llmClientService;

    @Mock
    private RedisService redisService;

    @InjectMocks
    private KnowledgeBaseServiceImpl knowledgeBaseService;

    private byte[] createRealPdfBytes(String text) throws Exception {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PDPage page = new PDPage();
            doc.addPage(page);
            try (PDPageContentStream cs = new PDPageContentStream(doc, page)) {
                cs.beginText();
                cs.setFont(PDType1Font.HELVETICA, 12);
                cs.newLineAtOffset(50, 700);
                cs.showText(text);
                cs.endText();
            }
            doc.save(out);
            return out.toByteArray();
        }
    }

    @Test
    @DisplayName("Tải lên file PDF thật qua Apache Tika 2.9.2 + PDFBox 2.0.31 không lỗi NoSuchMethodError và tạo vector chunks thành công")
    void uploadAndIndexDocument_RealPdf_ShouldExtractAndIndexWithoutNoSuchMethodError() throws Exception {
        byte[] pdfBytes = createRealPdfBytes("Rikkei Post Hands-on Lab Standard and Vector RAG Verification 2026.");
        MockMultipartFile pdfFile = new MockMultipartFile(
                "file",
                "hands_on_lab_standard.pdf",
                "application/pdf",
                pdfBytes
        );

        when(documentRepository.save(any(KnowledgeDocument.class))).thenAnswer(inv -> {
            KnowledgeDocument d = inv.getArgument(0);
            if (d.getId() == null) d.setId(55L);
            return d;
        });
        when(llmClientService.generateEmbedding(anyString())).thenReturn(new float[]{0.1f, 0.2f, 0.3f});
        when(chunkRepository.saveAll(anyList())).thenAnswer(inv -> inv.getArgument(0));

        RagDto.DocumentResponse res = knowledgeBaseService.uploadAndIndexDocument(
                pdfFile,
                "Tieu chuan Hands-on Lab",
                "POLICY",
                "Admin"
        );

        assertNotNull(res);
        assertEquals(55L, res.getId());
        assertEquals("INDEXED", res.getStatus());
        assertTrue(res.getChunkCount() >= 1);
        verify(chunkRepository).saveAll(argThat(list -> {
            List<?> items = (List<?>) list;
            return !items.isEmpty();
        }));
        verify(redisService).evictRagCache();
    }

    @Test
    @DisplayName("getAllDocuments trả về ArrayList khả biến tương thích Redis JSON cache")
    void getAllDocuments_ShouldReturnArrayList() {
        KnowledgeDocument doc = KnowledgeDocument.builder()
                .id(1L)
                .fileName("policy.pdf")
                .title("Policy")
                .documentType("POLICY")
                .status("INDEXED")
                .chunkCount(2)
                .build();
        when(documentRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(doc));

        List<RagDto.DocumentResponse> docs = knowledgeBaseService.getAllDocuments();
        assertInstanceOf(ArrayList.class, docs);
        assertEquals(1, docs.size());
    }
}
