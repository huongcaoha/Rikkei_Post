package vn.rikkei.post.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import vn.rikkei.post.dto.post.PostDto;
import vn.rikkei.post.entity.Post;
import vn.rikkei.post.exception.ResourceNotFoundException;
import vn.rikkei.post.repository.PostRepository;
import vn.rikkei.post.service.impl.PostServiceImpl;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostServiceManagementTest {

    @Mock
    private PostRepository postRepository;

    @Mock
    private RedisService redisService;

    @InjectMocks
    private PostServiceImpl postService;

    @Test
    @DisplayName("Tạo bài viết mới sanitize XSS, tạo slug duy nhất và xóa cache")
    void createPost_ShouldSanitizeAndEvictCache() {
        PostDto.CreatePostRequest request = PostDto.CreatePostRequest.builder()
                .title("Tin tức Logistics Tháng 12")
                .summary("Tóm tắt")
                .content("<p>Nội dung sạch</p><script>alert(1)</script>")
                .thumbnailUrl("https://res.cloudinary.com/demo/image/upload/v1/post.jpg")
                .category("NEWS")
                .status("PUBLISHED")
                .isFeatured(true)
                .build();

        when(postRepository.existsBySlug(anyString())).thenReturn(false);
        when(postRepository.save(any(Post.class))).thenAnswer(inv -> {
            Post p = inv.getArgument(0);
            p.setId(101L);
            p.setCreatedAt(LocalDateTime.now());
            return p;
        });

        PostDto.PostResponse response = postService.createPost(request, 1L, "Admin Test");

        assertEquals(101L, response.getId());
        assertEquals("tin-tuc-logistics-thang-12", response.getSlug());
        assertFalse(response.getContent().contains("<script>"));
        assertTrue(response.getContent().contains("Nội dung sạch"));
        assertEquals("https://res.cloudinary.com/demo/image/upload/v1/post.jpg", response.getThumbnailUrl());
        verify(redisService).evictPostsCache();
    }

    @Test
    @DisplayName("Cập nhật bài viết thay đổi nội dung và ảnh đại diện thành công")
    void updatePost_ShouldUpdateFieldsAndEvictCache() {
        Post existing = Post.builder()
                .id(15L)
                .title("Tiêu đề cũ")
                .slug("tieu-de-cu")
                .content("<p>Cũ</p>")
                .thumbnailUrl("https://res.cloudinary.com/demo/old.jpg")
                .category("NEWS")
                .status("DRAFT")
                .isFeatured(false)
                .build();

        when(postRepository.findById(15L)).thenReturn(Optional.of(existing));
        when(postRepository.existsBySlugAndIdNot(anyString(), eq(15L))).thenReturn(false);
        when(postRepository.save(any(Post.class))).thenAnswer(inv -> inv.getArgument(0));

        PostDto.UpdatePostRequest req = PostDto.UpdatePostRequest.builder()
                .title("Tiêu đề mới")
                .summary("Tóm tắt mới")
                .content("<p>Nội dung đã chỉnh sửa</p>")
                .thumbnailUrl("https://res.cloudinary.com/demo/new.jpg")
                .category("POLICY")
                .status("PUBLISHED")
                .isFeatured(true)
                .build();

        PostDto.PostResponse updated = postService.updatePost(15L, req, 1L);

        assertEquals("Tiêu đề mới", updated.getTitle());
        assertEquals("POLICY", updated.getCategory());
        assertEquals("PUBLISHED", updated.getStatus());
        assertNotNull(updated.getPublishedAt());
        assertEquals("https://res.cloudinary.com/demo/new.jpg", updated.getThumbnailUrl());
        verify(redisService).evictPostsCache();
    }

    @Test
    @DisplayName("Xóa bài viết gọi repository delete và xóa cache Redis")
    void deletePost_ShouldDeleteAndEvictCache() {
        Post existing = Post.builder().id(9L).title("Xóa thử").slug("xoa-thu").build();
        when(postRepository.findById(9L)).thenReturn(Optional.of(existing));

        postService.deletePost(9L);

        verify(postRepository).delete(existing);
        verify(redisService).evictPostsCache();

        when(postRepository.findById(999L)).thenReturn(Optional.empty());
        assertThrows(ResourceNotFoundException.class, () -> postService.deletePost(999L));
    }

    @Test
    @DisplayName("Từ chối tìm kiếm bài viết khi startDate > endDate")
    void getAdminPosts_ShouldThrow_WhenStartDateAfterEndDate() {
        LocalDate start = LocalDate.of(2026, 12, 15);
        LocalDate end = LocalDate.of(2026, 12, 1);

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> postService.getAdminPosts("ALL", "ALL", null, start, end, 0, 10));

        assertTrue(ex.getMessage().contains("Ngày bắt đầu"));
        verify(postRepository, never()).findAll(any(Specification.class), any(Pageable.class));
    }

    @Test
    @DisplayName("Lọc bài viết Admin theo khoảng thời gian tạo sắp xếp mới nhất trước")
    void getAdminPosts_ShouldQuerySpecificationWithDateRangeSortedDesc() {
        Post sample = Post.builder()
                .id(20L)
                .title("Bài viết tháng 12")
                .slug("bai-viet-thang-12")
                .category("NEWS")
                .status("PUBLISHED")
                .createdAt(LocalDateTime.of(2026, 12, 1, 10, 0))
                .build();

        Page<Post> pageResult = new PageImpl<>(List.of(sample));
        when(postRepository.findAll(any(Specification.class), any(Pageable.class))).thenReturn(pageResult);

        PostDto.PostPageResponse result = postService.getAdminPosts(
                "PUBLISHED",
                "NEWS",
                "tháng 12",
                LocalDate.of(2026, 12, 1),
                LocalDate.of(2026, 12, 31),
                0,
                10
        );

        assertEquals(1, result.getTotalElements());
        assertEquals(20L, result.getItems().get(0).getId());
        assertInstanceOf(ArrayList.class, result.getItems());

        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        verify(postRepository).findAll(any(Specification.class), pageableCaptor.capture());
        Sort.Order order = pageableCaptor.getValue().getSort().getOrderFor("createdAt");
        assertNotNull(order);
        assertEquals(Sort.Direction.DESC, order.getDirection());
    }

    @Test
    @DisplayName("Các hàm cache công khai trả về ArrayList khả biến để Redis deserialize an toàn")
    void cachedPostMethods_ShouldReturnMutableArrayLists() {
        Post p = Post.builder()
                .id(1L)
                .title("Chính sách mới")
                .slug("chinh-sach-moi")
                .category("POLICY")
                .status("PUBLISHED")
                .createdAt(LocalDateTime.now())
                .build();

        when(postRepository.findTop6ByStatusAndIsFeaturedTrueOrderByPublishedAtDesc("PUBLISHED"))
                .thenReturn(List.of(p));
        when(postRepository.findTop4ByStatusAndCategoryOrderByPublishedAtDesc("PUBLISHED", "POLICY"))
                .thenReturn(List.of(p));
        when(postRepository.findTop6ByStatusOrderByPublishedAtDesc("PUBLISHED"))
                .thenReturn(List.of(p));
        when(postRepository.searchPublicPosts(anyString(), anyString(), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(p)));

        assertInstanceOf(ArrayList.class, postService.getFeaturedPosts());
        assertInstanceOf(ArrayList.class, postService.getPolicyPosts());
        assertInstanceOf(ArrayList.class, postService.getLatestNews());
        assertInstanceOf(ArrayList.class, postService.getPublicPosts("ALL", "", 0, 10).getItems());
    }
}
