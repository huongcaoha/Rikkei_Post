package vn.rikkei.post.service.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.tika.Tika;
import org.apache.tika.metadata.Metadata;
import org.apache.tika.metadata.TikaCoreProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.context.annotation.Lazy;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import vn.rikkei.post.config.RedisConfig;
import vn.rikkei.post.dto.rag.RagDto;
import vn.rikkei.post.entity.KnowledgeChunk;
import vn.rikkei.post.entity.KnowledgeDocument;
import vn.rikkei.post.exception.ResourceNotFoundException;
import vn.rikkei.post.exception.ServiceOperationException;
import vn.rikkei.post.repository.KnowledgeChunkRepository;
import vn.rikkei.post.repository.KnowledgeDocumentRepository;
import vn.rikkei.post.service.KnowledgeBaseService;
import vn.rikkei.post.service.LlmClientService;
import vn.rikkei.post.service.RedisService;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class KnowledgeBaseServiceImpl implements KnowledgeBaseService {

    private final KnowledgeDocumentRepository documentRepository;
    private final KnowledgeChunkRepository chunkRepository;
    private final LlmClientService llmClientService;
    private final RedisService redisService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Lazy
    @Autowired
    private KnowledgeBaseServiceImpl self;

    @Cacheable(value = RedisConfig.CACHE_RAG_CHUNKS, key = "'all'")
    public List<KnowledgeChunk> getAllChunksCached() {
        return new ArrayList<>(chunkRepository.findAllChunks());
    }

    @Override
    @Transactional(readOnly = true)
    @Cacheable(value = RedisConfig.CACHE_RAG_DOCUMENTS, key = "'all'")
    public List<RagDto.DocumentResponse> getAllDocuments() {
        return documentRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(this::mapDocToResponse)
                .collect(Collectors.toCollection(ArrayList::new));
    }

    @Override
    @Transactional
    public RagDto.DocumentResponse uploadAndIndexDocument(MultipartFile file, String title, String documentType, String uploaderName) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Vui lòng tải lên tài liệu hợp lệ!");
        }

        String rawFilename = file.getOriginalFilename();
        String originalFilename = (rawFilename != null && !rawFilename.isBlank()) ? rawFilename : "document.txt";
        String lowerFilename = originalFilename.toLowerCase();

        log.info("📄 Đang xử lý file RAG đa định dạng: '{}' ({} bytes)", originalFilename, file.getSize());

        // 1. Trích xuất text bằng Apache Tika + PDFBox + Plain text fallback
        String extractedText = extractDocumentText(file, originalFilename, lowerFilename);
        String derivedType = resolveDocumentType(documentType, lowerFilename);

        // 2. Lưu thông tin Document
        String cleanTitle = (title != null && !title.isBlank())
                ? title.trim()
                : originalFilename.replaceAll("\\.[^.]+$", "");

        KnowledgeDocument savedDoc = documentRepository.save(KnowledgeDocument.builder()
                .fileName(originalFilename)
                .title(cleanTitle)
                .documentType(derivedType.toUpperCase())
                .fileSize(file.getSize())
                .status("PROCESSING")
                .uploadedBy(uploaderName != null ? uploaderName : "Admin")
                .build());

        // 3. Phân đoạn văn bản (Chunking) ~ 600 ký tự với 100 ký tự overlap
        List<KnowledgeChunk> chunksToSave = buildAndEmbedChunks(savedDoc, extractedText);
        chunkRepository.saveAll(chunksToSave);

        savedDoc.setChunkCount(chunksToSave.size());
        savedDoc.setStatus("INDEXED");
        documentRepository.save(savedDoc);

        redisService.evictRagCache();
        log.info("✅ Đã lập chỉ mục Vector RAG thành công cho tài liệu '{}' ({} đoạn)", savedDoc.getTitle(), chunksToSave.size());
        return mapDocToResponse(savedDoc);
    }

    private String extractDocumentText(MultipartFile file, String originalFilename, String lowerFilename) {
        String extractedText = parseWithTika(file, originalFilename);
        if ((extractedText == null || extractedText.isBlank()) && lowerFilename.endsWith(".pdf")) {
            extractedText = parseWithPdfBox(file);
        }
        if ((extractedText == null || extractedText.isBlank()) && isPlainTextExtension(lowerFilename)) {
            extractedText = readUtf8Bytes(file);
        }
        if (extractedText == null || extractedText.isBlank()) {
            throw new IllegalArgumentException("Không thể trích xuất nội dung văn bản từ tệp tin này!");
        }
        return extractedText;
    }

    private String parseWithTika(MultipartFile file, String originalFilename) {
        try {
            Tika tika = new Tika();
            tika.setMaxStringLength(20 * 1024 * 1024);
            Metadata metadata = new Metadata();
            metadata.set(TikaCoreProperties.RESOURCE_NAME_KEY, originalFilename);
            try (InputStream is = file.getInputStream()) {
                return tika.parseToString(is, metadata);
            }
        } catch (Exception | LinkageError ex) {
            log.warn("⚠️ Tika parse gặp cảnh báo với file '{}': {}", originalFilename, ex.getMessage());
            return null;
        }
    }

    private String parseWithPdfBox(MultipartFile file) {
        try (PDDocument document = PDDocument.load(file.getBytes())) {
            return new PDFTextStripper().getText(document);
        } catch (Exception e) {
            log.error("Lỗi khi fallback PDFBox: ", e);
            return null;
        }
    }

    private boolean isPlainTextExtension(String lowerFilename) {
        return lowerFilename.endsWith(".txt")
                || lowerFilename.endsWith(".md")
                || lowerFilename.endsWith(".csv")
                || lowerFilename.endsWith(".json");
    }

    private String readUtf8Bytes(MultipartFile file) {
        try {
            return new String(file.getBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new ServiceOperationException("Không thể đọc nội dung tệp văn bản", e);
        }
    }

    private String resolveDocumentType(String documentType, String lowerFilename) {
        if (documentType != null && !documentType.isBlank()) {
            return documentType;
        }
        if (lowerFilename.endsWith(".pdf")) return "PDF";
        if (lowerFilename.endsWith(".docx") || lowerFilename.endsWith(".doc")) return "WORD";
        if (lowerFilename.endsWith(".xlsx") || lowerFilename.endsWith(".xls") || lowerFilename.endsWith(".csv")) return "SHEET";
        if (lowerFilename.endsWith(".md")) return "MARKDOWN";
        return "TEXT";
    }

    private List<KnowledgeChunk> buildAndEmbedChunks(KnowledgeDocument savedDoc, String extractedText) {
        List<String> textChunks = chunkText(extractedText, 600, 100);
        List<KnowledgeChunk> chunksToSave = new ArrayList<>();
        for (int i = 0; i < textChunks.size(); i++) {
            String chunk = textChunks.get(i);
            float[] embedding = llmClientService.generateEmbedding(chunk);
            String embeddingJson;
            try {
                embeddingJson = objectMapper.writeValueAsString(embedding);
            } catch (IOException e) {
                throw new ServiceOperationException("Lỗi serialize vector embedding", e);
            }
            chunksToSave.add(KnowledgeChunk.builder()
                    .documentId(savedDoc.getId())
                    .chunkIndex(i + 1)
                    .title(savedDoc.getTitle() + " - Đoạn " + (i + 1))
                    .content(chunk)
                    .embeddingJson(embeddingJson)
                    .tokenCount(chunk.split("\\s+").length)
                    .build());
        }
        return chunksToSave;
    }

    @Override
    @Transactional
    public void deleteDocument(Long documentId) {
        KnowledgeDocument doc = documentRepository.findById(documentId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài liệu ID: " + documentId));

        chunkRepository.deleteByDocumentId(documentId);
        documentRepository.delete(doc);
        redisService.evictRagCache();
        log.info("✅ Đã xóa toàn bộ tài liệu RAG ID: {} và tất cả các vector chunks liên quan.", documentId);
    }

    @Override
    @Transactional(readOnly = true)
    public List<RagDto.ChunkResponse> getChunksByDocumentId(Long documentId) {
        return chunkRepository.findByDocumentIdOrderByChunkIndexAsc(documentId).stream()
                .map(this::mapChunkToResponse)
                .collect(Collectors.toCollection(ArrayList::new));
    }

    @Override
    @Transactional
    public void deleteChunk(Long chunkId) {
        KnowledgeChunk chunk = chunkRepository.findById(chunkId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đoạn trích Vector ID: " + chunkId));
        Long docId = chunk.getDocumentId();
        chunkRepository.delete(chunk);

        // Cập nhật lại số lượng chunks của Document
        List<KnowledgeChunk> remaining = chunkRepository.findByDocumentIdOrderByChunkIndexAsc(docId);
        documentRepository.findById(docId).ifPresent(d -> {
            d.setChunkCount(remaining.size());
            if (remaining.isEmpty()) {
                d.setStatus("EMPTY_PURGED");
            }
            documentRepository.save(d);
        });
        redisService.evictRagCache();
        log.info("✅ Đã xóa đoạn trích Vector ID: {} (Document ID: {})", chunkId, docId);
    }

    @Override
    @Transactional
    public void deleteChunksByDocumentId(Long documentId) {
        chunkRepository.deleteByDocumentId(documentId);
        documentRepository.findById(documentId).ifPresent(d -> {
            d.setChunkCount(0);
            d.setStatus("CHUNKS_PURGED");
            documentRepository.save(d);
        });
        redisService.evictRagCache();
        log.info("✅ Đã xóa toàn bộ các đoạn trích Vector của Document ID: {}", documentId);
    }

    @Override
    @Transactional
    public void bulkDeleteChunks(List<Long> chunkIds) {
        if (chunkIds == null || chunkIds.isEmpty()) return;
        List<KnowledgeChunk> chunks = chunkRepository.findAllById(chunkIds);
        Set<Long> affectedDocIds = new HashSet<>();
        for (KnowledgeChunk c : chunks) {
            affectedDocIds.add(c.getDocumentId());
        }
        chunkRepository.deleteAll(chunks);

        for (Long docId : affectedDocIds) {
            List<KnowledgeChunk> remaining = chunkRepository.findByDocumentIdOrderByChunkIndexAsc(docId);
            documentRepository.findById(docId).ifPresent(d -> {
                d.setChunkCount(remaining.size());
                if (remaining.isEmpty()) {
                    d.setStatus("EMPTY_PURGED");
                }
                documentRepository.save(d);
            });
        }
        redisService.evictRagCache();
        log.info("✅ Đã xóa hàng loạt {} đoạn trích Vector.", chunks.size());
    }

    @Override
    @Transactional(readOnly = true)
    public List<RagDto.ChunkResponse> searchSimilarChunks(String query, int topK) {
        return findSimilarChunksInternal(query, topK);
    }

    private List<RagDto.ChunkResponse> findSimilarChunksInternal(String query, int topK) {
        if (query == null || query.isBlank()) return Collections.emptyList();

        float[] queryEmbedding = llmClientService.generateEmbedding(query);
        List<KnowledgeChunk> allChunks = (self != null ? self.getAllChunksCached() : chunkRepository.findAllChunks());

        List<ScoredChunk> scoredList = new ArrayList<>();
        for (KnowledgeChunk c : allChunks) {
            try {
                float[] chunkEmbedding = objectMapper.readValue(c.getEmbeddingJson(), float[].class);
                double score = calculateCosineSimilarity(queryEmbedding, chunkEmbedding);

                // Tăng trọng số nếu chunk chứa trực tiếp từ khóa
                String lowerContent = c.getContent().toLowerCase();
                String[] queryWords = query.toLowerCase().split("\\s+");
                int matchCount = 0;
                for (String w : queryWords) {
                    if (w.length() > 2 && lowerContent.contains(w)) {
                        matchCount++;
                    }
                }
                if (matchCount > 0) {
                    score = Math.min(1.0, score + (matchCount * 0.08));
                }

                scoredList.add(new ScoredChunk(c, score));
            } catch (Exception e) {
                // Ignore parse errors on corrupted embeddings
            }
        }

        // Sắp xếp giảm dần theo điểm tương đồng
        scoredList.sort((a, b) -> Double.compare(b.score, a.score));

        return scoredList.stream()
                .limit(topK)
                .map(sc -> RagDto.ChunkResponse.builder()
                        .id(sc.chunk.getId())
                        .documentId(sc.chunk.getDocumentId())
                        .chunkIndex(sc.chunk.getChunkIndex())
                        .title(sc.chunk.getTitle())
                        .content(sc.chunk.getContent())
                        .tokenCount(sc.chunk.getTokenCount())
                        .createdAt(sc.chunk.getCreatedAt())
                        .similarityScore(Math.round(sc.score * 1000.0) / 1000.0)
                        .build())
                .collect(Collectors.toCollection(ArrayList::new));
    }

    @Override
    public RagDto.QueryTestResponse testQuery(String query, int topK) {
        long start = System.currentTimeMillis();
        List<RagDto.ChunkResponse> chunks = findSimilarChunksInternal(query, topK);
        long latency = System.currentTimeMillis() - start;

        // Xây dựng ngữ cảnh RAG
        StringBuilder context = new StringBuilder();
        for (RagDto.ChunkResponse c : chunks) {
            context.append("--- Trích đoạn: ").append(c.getTitle()).append(" ---\n")
                    .append(c.getContent()).append("\n\n");
        }

        String systemPrompt = """
                Bạn là Trợ lý AI Bưu chính cao cấp của Rikkei Post.
                Nhiệm vụ: Trả lời câu hỏi của người dùng dựa DUY NHẤT trên các trích đoạn tài liệu chính sách dưới đây.
                Nếu không tìm thấy thông tin trong tài liệu, hãy thành thật trả lời là không có trong quy định và hướng dẫn liên hệ hotline 1900 6868.
                Ngữ cảnh tài liệu:
                """ + context;

        String answer = llmClientService.generateCompletion(systemPrompt, query);

        return RagDto.QueryTestResponse.builder()
                .query(query)
                .relevantChunks(chunks)
                .generatedAnswer(answer)
                .searchTimeMs(latency)
                .build();
    }

    @Override
    @Transactional
    @EventListener(ApplicationReadyEvent.class)
    public void seedDefaultKnowledgeIfEmpty() {
        if (documentRepository.count() > 0) {
            return;
        }

        log.info("🌱 Đang khởi tạo dữ liệu mẫu RAG Knowledge Base cho Rikkei Post...");

        // Tài liệu 1: Chính sách bồi thường & bảo hiểm bưu gửi
        indexTextAsDocument(
                "Chính sách bồi thường & bảo hiểm bưu gửi Rikkei Post 2026.docx",
                "Chính Sách Bồi Thường & Bảo Hiểm Bưu Gửi 2026",
                "POLICY",
                """
                CHÍNH SÁCH BỒI THƯỜNG VÀ BẢO HIỂM HÀNG HÓA RIKKEI POST 2026
                1. Nguyên tắc bồi thường:
                Rikkei Post cam kết bảo vệ tối đa quyền lợi của khách hàng và các chủ shop đối tác. Mọi sự cố phát sinh do lỗi vận chuyển của Rikkei Post đều được thụ lý và giải quyết bồi thường trong vòng 03 ngày làm việc.
                2. Mức bồi thường đối với đơn hàng có khai giá:
                - Bưu gửi bị mất mát, thất lạc hoặc hư hỏng hoàn toàn: Bồi thường 100% giá trị bưu gửi theo giá trị đã khai báo khi tạo đơn (tối đa 50.000.000 VNĐ cho mỗi bưu kiện).
                - Bưu gửi bị hư hỏng một phần: Mức bồi thường căn cứ vào tỷ lệ hư hỏng thực tế của sản phẩm nhân với giá trị khai báo, tối thiểu 30% và tối đa 100%.
                3. Mức bồi thường đối với đơn hàng không khai giá:
                - Bồi thường tối đa 04 lần cước vận chuyển của đơn hàng bị sự cố.
                4. Cam kết thời gian toàn trình và hoàn cước trễ hạn:
                - Trường hợp giao trễ quá 24 giờ so với cam kết thời gian toàn trình (SLA) do lỗi chủ quan của mạng lưới bưu chính, Rikkei Post miễn 100% cước phí vận chuyển đơn hàng đó.
                """
        );

        // Tài liệu 2: Quy định danh mục hàng cấm gửi & an toàn bưu chính
        indexTextAsDocument(
                "Quy định danh mục hàng cấm gửi & an toàn bưu chính hàng không.pdf",
                "Quy Định Hàng Cấm & An Toàn Bưu Chính Hàng Không",
                "GUIDE",
                """
                QUY ĐỊNH DANH MỤC HÀNG CẤM GỬI VÀ AN TOÀN BƯU CHÍNH HÀNG KHÔNG
                1. Danh mục các chất cấm gửi tuyệt đối:
                - Các chất ma túy, tiền chất ma túy, chất kích thích thần kinh, vũ khí quân dụng, đạn dược, vật liệu nổ, trang thiết bị quân sự.
                - Các loại văn hóa phẩm phản động, đồi trụy, tài liệu phá hoại an ninh trật tự xã hội.
                - Động vật sống, động vật hoang dã quý hiếm thuộc danh mục bảo tồn.
                2. Quy định bưu chính hàng không (đơn bay liên miền):
                - Pin lithium, sạc dự phòng, pin điện thoại phải được bọc cách điện và có dung lượng không vượt quá 100Wh theo chuẩn IATA.
                - Chất lỏng dễ cháy (nước hoa, sơn móng tay, cồn nồng độ cao > 70 độ) bắt buộc chuyển phát đường bộ, cấm bay.
                - Bình khí nén (bình xịt côn trùng, bình xịt khoáng áp suất cao) không nhận vận chuyển hàng không.
                """
        );

        // Tài liệu 3: Cẩm nang đóng gói & biểu phí cước chuyển phát
        indexTextAsDocument(
                "Cẩm nang hướng dẫn đóng gói và bảng giá cước chuyển phát nhanh.xlsx",
                "Cẩm Nang Đóng Gói Chuẩn & Biểu Giá Cước 2026",
                "PRICING",
                """
                CẨM NANG HƯỚNG DẪN ĐÓNG GÓI VÀ BẢNG GIÁ CƯỚC CHUYỂN PHÁT NHANH 2026
                1. Quy cách đóng gói hàng dễ vỡ (gốm sứ, đồ điện tử, thủy tinh):
                - Bọc kín sản phẩm từ 3 đến 5 lớp màng xốp khí (bubble wrap), cố định các góc bằng băng keo.
                - Chèn kín các khoảng trống trong thùng carton bằng mút xốp hoặc túi bóng khí, không để hàng hóa bị rung lắc khi di chuyển.
                - Dán tem cảnh báo 'HÀNG DỄ VỠ - XIN NHẸ TAY' ở tối thiểu 2 mặt ngoài thùng hàng.
                2. Bảng cước vận chuyển chuẩn:
                - Chuyển phát nhanh nội tỉnh: 16.500 VNĐ cho nấc 500g đầu tiên; mỗi 500g tiếp theo cộng thêm 3.000 VNĐ.
                - Chuyển phát nhanh liên tỉnh / liên miền: 30.000 VNĐ cho nấc 500g đầu tiên; mỗi 500g tiếp theo cộng 5.000 VNĐ.
                - Gói Hỏa tốc liên miền (Dưới 24h): 65.000 VNĐ cho nấc 1kg đầu tiên.
                - Dịch vụ thu hộ COD: Miễn phí thu hộ COD cho tất cả các đơn hàng dưới 3.000.000 VNĐ; đơn trên 3.000.000 VNĐ thu phí 0.5% số tiền COD.
                """
        );

        log.info("✅ Đã khởi tạo thành công 3 tài liệu RAG đa định dạng (DOCX, PDF, XLSX) vào cơ sở dữ liệu Vector!");
        redisService.evictRagCache();
    }

    private void indexTextAsDocument(String fileName, String title, String documentType, String content) {
        try {
            KnowledgeDocument doc = KnowledgeDocument.builder()
                    .fileName(fileName)
                    .title(title)
                    .documentType(documentType)
                    .fileSize((long) content.getBytes(StandardCharsets.UTF_8).length)
                    .status("INDEXED")
                    .uploadedBy("Hệ Thống RIKKEI POST")
                    .build();
            KnowledgeDocument savedDoc = documentRepository.save(doc);

            List<String> chunks = chunkText(content, 600, 100);
            List<KnowledgeChunk> chunksToSave = new ArrayList<>();

            for (int i = 0; i < chunks.size(); i++) {
                String c = chunks.get(i);
                float[] emb = llmClientService.generateEmbedding(c);
                chunksToSave.add(KnowledgeChunk.builder()
                        .documentId(savedDoc.getId())
                        .chunkIndex(i + 1)
                        .title(title + " (Phần " + (i + 1) + ")")
                        .content(c)
                        .embeddingJson(objectMapper.writeValueAsString(emb))
                        .tokenCount(c.split("\\s+").length)
                        .build());
            }

            chunkRepository.saveAll(chunksToSave);
            savedDoc.setChunkCount(chunksToSave.size());
            documentRepository.save(savedDoc);
        } catch (Exception e) {
            log.error("Lỗi khi seed tài liệu '{}': ", fileName, e);
        }
    }

    private List<String> chunkText(String text, int chunkSize, int overlap) {
        List<String> chunks = new ArrayList<>();
        if (text == null || text.isBlank()) return chunks;

        String clean = text.replace("\r\n", "\n").trim();
        int length = clean.length();
        int start = 0;

        while (start < length) {
            int end = Math.min(start + chunkSize, length);
            // Tìm ngắt câu hoặc khoảng trắng tự nhiên
            if (end < length) {
                int lastPeriod = clean.lastIndexOf('.', end);
                int lastNewline = clean.lastIndexOf('\n', end);
                int breakPoint = Math.max(lastPeriod, lastNewline);
                if (breakPoint > start + (chunkSize / 2)) {
                    end = breakPoint + 1;
                }
            }
            String chunk = clean.substring(start, end).trim();
            if (!chunk.isBlank()) {
                chunks.add(chunk);
            }
            if (end >= length) break;
            start = Math.max(start + 1, end - overlap);
        }
        return chunks;
    }

    private double calculateCosineSimilarity(float[] v1, float[] v2) {
        if (v1 == null || v2 == null || v1.length != v2.length) return 0.0;
        double dotProduct = 0.0;
        double normA = 0.0;
        double normB = 0.0;
        for (int i = 0; i < v1.length; i++) {
            dotProduct += v1[i] * v2[i];
            normA += v1[i] * v1[i];
            normB += v2[i] * v2[i];
        }
        if (normA == 0.0 || normB == 0.0) return 0.0;
        return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
    }

    private RagDto.DocumentResponse mapDocToResponse(KnowledgeDocument d) {
        return RagDto.DocumentResponse.builder()
                .id(d.getId())
                .fileName(d.getFileName())
                .title(d.getTitle())
                .documentType(d.getDocumentType())
                .fileSize(d.getFileSize())
                .chunkCount(d.getChunkCount())
                .status(d.getStatus())
                .uploadedBy(d.getUploadedBy())
                .createdAt(d.getCreatedAt())
                .build();
    }

    private RagDto.ChunkResponse mapChunkToResponse(KnowledgeChunk c) {
        return RagDto.ChunkResponse.builder()
                .id(c.getId())
                .documentId(c.getDocumentId())
                .chunkIndex(c.getChunkIndex())
                .title(c.getTitle())
                .content(c.getContent())
                .tokenCount(c.getTokenCount())
                .createdAt(c.getCreatedAt())
                .build();
    }

    private record ScoredChunk(KnowledgeChunk chunk, double score) {}
}
