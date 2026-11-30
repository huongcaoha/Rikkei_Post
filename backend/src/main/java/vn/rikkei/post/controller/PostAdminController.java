package vn.rikkei.post.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.post.PostDto;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.PostService;

@RestController
@RequestMapping("/api/v1/admin/posts")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class PostAdminController {

    private final PostService postService;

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
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size
    ) {
        PostDto.PostPageResponse response = postService.getAdminPosts(status, category, keyword, page, size);
        return ResponseEntity.ok(ApiResponse.success(response));
    }
}
