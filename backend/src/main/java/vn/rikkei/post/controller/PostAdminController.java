package vn.rikkei.post.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.post.PostDto;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.CloudinaryUploadService;
import vn.rikkei.post.service.PostService;

import java.io.IOException;
import java.time.LocalDate;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin/posts")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class PostAdminController {

    private final PostService postService;
    private final CloudinaryUploadService cloudinaryUploadService;

    @PostMapping("/upload-image")
    public ResponseEntity<ApiResponse<Map<String, String>>> uploadPostImage(
            @RequestParam("file") MultipartFile file
    ) throws IOException {
        String imageUrl = cloudinaryUploadService.uploadImage(file, "rikkei-post/posts");
        return ResponseEntity.ok(ApiResponse.success(Map.of("url", imageUrl), "Tải ảnh lên Cloudinary thành công"));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<PostDto.PostResponse>> createPost(
            @Valid @RequestBody PostDto.CreatePostRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        Long userId = userDetails != null ? userDetails.getId() : 1L;
        String userName = userDetails != null ? userDetails.getFullName() : "Admin Rikkei Post";
        PostDto.PostResponse response = postService.createPost(request, userId, userName);
        return ResponseEntity.ok(ApiResponse.success(response, "Tạo bài viết thành công"));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<PostDto.PostResponse>> updatePost(
            @PathVariable Long id,
            @Valid @RequestBody PostDto.UpdatePostRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        Long userId = userDetails != null ? userDetails.getId() : 1L;
        PostDto.PostResponse response = postService.updatePost(id, request, userId);
        return ResponseEntity.ok(ApiResponse.success(response, "Cập nhật bài viết thành công"));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deletePost(@PathVariable Long id) {
        postService.deletePost(id);
        return ResponseEntity.ok(ApiResponse.success(null, "Đã xóa bài viết thành công"));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<PostDto.PostResponse>> getPostById(@PathVariable Long id) {
        PostDto.PostResponse response = postService.getPostById(id);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<PostDto.PostPageResponse>> getAdminPosts(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        PostDto.PostPageResponse response = postService.getAdminPosts(status, category, keyword, startDate, endDate, page, size);
        return ResponseEntity.ok(ApiResponse.success(response));
    }
}
