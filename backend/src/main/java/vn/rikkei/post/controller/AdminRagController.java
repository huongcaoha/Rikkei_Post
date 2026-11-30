package vn.rikkei.post.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.rag.RagDto;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.KnowledgeBaseService;

import java.util.List;

@Slf4j
@RestController
@RequestMapping("/api/v1/admin/rag")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminRagController {

    private final KnowledgeBaseService knowledgeBaseService;

    @GetMapping("/documents")
    public ResponseEntity<ApiResponse<List<RagDto.DocumentResponse>>> getAllDocuments() {
        List<RagDto.DocumentResponse> docs = knowledgeBaseService.getAllDocuments();
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách tài liệu RAG thành công", docs));
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<RagDto.DocumentResponse>> uploadDocument(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "title", required = false) String title,
            @RequestParam(value = "documentType", defaultValue = "POLICY") String documentType,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        String uploader = userDetails != null ? userDetails.getFullName() : "Admin";
        try {
            RagDto.DocumentResponse doc = knowledgeBaseService.uploadAndIndexDocument(file, title, documentType, uploader);
            return ResponseEntity.ok(ApiResponse.ok("Tải lên và lập chỉ mục Vector tài liệu thành công", doc));
        } catch (Exception e) {
            log.error("Lỗi khi lập chỉ mục tài liệu đa định dạng: ", e);
            return ResponseEntity.badRequest().body(ApiResponse.error("Lỗi khi xử lý tài liệu: " + e.getMessage()));
        }
    }

    @GetMapping("/documents/{id}/chunks")
    public ResponseEntity<ApiResponse<List<RagDto.ChunkResponse>>> getDocumentChunks(@PathVariable Long id) {
        List<RagDto.ChunkResponse> chunks = knowledgeBaseService.getChunksByDocumentId(id);
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách đoạn trích Vector thành công", chunks));
    }

    @DeleteMapping("/documents/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteDocument(@PathVariable Long id) {
        knowledgeBaseService.deleteDocument(id);
        return ResponseEntity.ok(ApiResponse.ok("Đã xóa hoàn toàn tài liệu và các vector chunks liên quan", null));
    }

    @DeleteMapping("/documents/{id}/chunks")
    public ResponseEntity<ApiResponse<Void>> deleteDocumentChunks(@PathVariable Long id) {
        knowledgeBaseService.deleteChunksByDocumentId(id);
        return ResponseEntity.ok(ApiResponse.ok("Đã xóa toàn bộ các đoạn trích Vector của tài liệu", null));
    }

    @DeleteMapping("/chunks/{chunkId}")
    public ResponseEntity<ApiResponse<Void>> deleteChunk(@PathVariable Long chunkId) {
        knowledgeBaseService.deleteChunk(chunkId);
        return ResponseEntity.ok(ApiResponse.ok("Đã xóa đoạn trích Vector thành công", null));
    }

    @PostMapping("/chunks/bulk-delete")
    public ResponseEntity<ApiResponse<Void>> bulkDeleteChunks(@RequestBody RagDto.BulkDeleteChunksRequest request) {
        if (request != null && request.getChunkIds() != null) {
            knowledgeBaseService.bulkDeleteChunks(request.getChunkIds());
        }
        return ResponseEntity.ok(ApiResponse.ok("Đã xóa các đoạn trích Vector được chọn", null));
    }

    @PostMapping("/test-query")
    public ResponseEntity<ApiResponse<RagDto.QueryTestResponse>> testQuery(
            @Valid @RequestBody RagDto.QueryTestRequest request
    ) {
        int topK = (request.getTopK() != null && request.getTopK() > 0) ? request.getTopK() : 3;
        RagDto.QueryTestResponse response = knowledgeBaseService.testQuery(request.getQuery(), topK);
        return ResponseEntity.ok(ApiResponse.ok("Truy vấn ngữ nghĩa Semantic Vector thành công", response));
    }
}
