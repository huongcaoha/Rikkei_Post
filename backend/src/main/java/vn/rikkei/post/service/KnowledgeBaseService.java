package vn.rikkei.post.service;

import org.springframework.web.multipart.MultipartFile;
import vn.rikkei.post.dto.rag.RagDto;

import java.util.List;

public interface KnowledgeBaseService {

    List<RagDto.DocumentResponse> getAllDocuments();

    RagDto.DocumentResponse uploadAndIndexDocument(MultipartFile file, String title, String documentType, String uploaderName) throws Exception;

    default RagDto.DocumentResponse uploadAndIndexPdf(MultipartFile file, String title, String documentType, String uploaderName) throws Exception {
        return uploadAndIndexDocument(file, title, documentType, uploaderName);
    }

    void deleteDocument(Long documentId);

    List<RagDto.ChunkResponse> getChunksByDocumentId(Long documentId);

    void deleteChunk(Long chunkId);

    void deleteChunksByDocumentId(Long documentId);

    void bulkDeleteChunks(List<Long> chunkIds);

    List<RagDto.ChunkResponse> searchSimilarChunks(String query, int topK);

    RagDto.QueryTestResponse testQuery(String query, int topK);

    void seedDefaultKnowledgeIfEmpty();
}
