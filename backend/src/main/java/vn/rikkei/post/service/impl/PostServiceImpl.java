package vn.rikkei.post.service.impl;

import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.rikkei.post.config.RedisConfig;
import vn.rikkei.post.dto.post.PostDto;
import vn.rikkei.post.entity.Post;
import vn.rikkei.post.exception.ResourceNotFoundException;
import vn.rikkei.post.repository.PostRepository;
import vn.rikkei.post.service.PostService;
import vn.rikkei.post.service.RedisService;

import java.text.Normalizer;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class PostServiceImpl implements PostService {

    private static final String STATUS_PUBLISHED = "PUBLISHED";
    private static final String ERR_POST_NOT_FOUND = "Không tìm thấy bài viết ID: ";
    private static final String FIELD_CREATED_AT = "createdAt";

    private final PostRepository postRepository;
    private final RedisService redisService;

    private static final Pattern NONLATIN = Pattern.compile("[^\\w-]");
    private static final Pattern WHITESPACE = Pattern.compile("\\s");
    private static final Pattern SCRIPT_PATTERN = Pattern.compile("<script[^>]*>[\\s\\S]*?</script>", Pattern.CASE_INSENSITIVE);
    private static final Pattern EVENT_HANDLER_PATTERN = Pattern.compile("(?iu)\\s+on\\w+\\s*=\\s*(\"[^\"]*\"|'[^']*'|[^\\s>]+)");

    @Override
    @Transactional
    public PostDto.PostResponse createPost(PostDto.CreatePostRequest request, Long userId, String userName) {
        String slug = (request.getSlug() != null && !request.getSlug().isBlank())
                ? toSlug(request.getSlug())
                : toSlug(request.getTitle());

        slug = makeSlugUnique(slug, null);

        String sanitizedContent = sanitizeHtml(request.getContent());

        Post post = Post.builder()
                .title(request.getTitle().trim())
                .slug(slug)
                .summary(request.getSummary() != null ? request.getSummary().trim() : null)
                .content(sanitizedContent)
                .thumbnailUrl(request.getThumbnailUrl())
                .category(request.getCategory())
                .status(request.getStatus() != null ? request.getStatus().toUpperCase() : "DRAFT")
                .isFeatured(Boolean.TRUE.equals(request.getIsFeatured()))
                .authorId(userId)
                .authorName(userName != null ? userName : "Ban Quản Trị Rikkei Post")
                .viewCount(0L)
                .publishedAt(STATUS_PUBLISHED.equalsIgnoreCase(request.getStatus()) ? LocalDateTime.now() : null)
                .build();

        Post saved = postRepository.save(post);
        redisService.evictPostsCache();
        log.info("✅ Admin ID {} tạo bài viết mới: ID={}, Slug={}", userId, saved.getId(), saved.getSlug());
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public PostDto.PostResponse updatePost(Long id, PostDto.UpdatePostRequest request, Long userId) {
        Post post = postRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ERR_POST_NOT_FOUND + id));

        String slug = (request.getSlug() != null && !request.getSlug().isBlank())
                ? toSlug(request.getSlug())
                : toSlug(request.getTitle());

        slug = makeSlugUnique(slug, id);

        String sanitizedContent = sanitizeHtml(request.getContent());

        String oldStatus = post.getStatus();
        String newStatus = request.getStatus() != null ? request.getStatus().toUpperCase() : post.getStatus();

        post.setTitle(request.getTitle().trim());
        post.setSlug(slug);
        post.setSummary(request.getSummary() != null ? request.getSummary().trim() : null);
        post.setContent(sanitizedContent);
        post.setThumbnailUrl(request.getThumbnailUrl());
        post.setCategory(request.getCategory());
        post.setStatus(newStatus);
        if (request.getIsFeatured() != null) {
            post.setIsFeatured(request.getIsFeatured());
        }

        if (!STATUS_PUBLISHED.equalsIgnoreCase(oldStatus) && STATUS_PUBLISHED.equalsIgnoreCase(newStatus) && post.getPublishedAt() == null) {
            post.setPublishedAt(LocalDateTime.now());
        }

        Post updated = postRepository.save(post);
        redisService.evictPostsCache();
        log.info("✅ Admin ID {} cập nhật bài viết ID={}, Status={}", userId, updated.getId(), updated.getStatus());
        return mapToResponse(updated);
    }

    @Override
    @Transactional
    public void deletePost(Long id) {
        Post post = postRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ERR_POST_NOT_FOUND + id));
        postRepository.delete(post);
        redisService.evictPostsCache();
        log.info("🗑️ Đã xóa bài viết ID={}", id);
    }

    @Override
    @Transactional(readOnly = true)
    public PostDto.PostResponse getPostById(Long id) {
        Post post = postRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ERR_POST_NOT_FOUND + id));
        return mapToResponse(post);
    }

    @Override
    @Transactional(readOnly = true)
    public PostDto.PostPageResponse getAdminPosts(String status, String category, String keyword, int page, int size) {
        return getAdminPosts(status, category, keyword, null, null, page, size);
    }

    @Override
    @Transactional(readOnly = true)
    public PostDto.PostPageResponse getAdminPosts(
            String status,
            String category,
            String keyword,
            LocalDate startDate,
            LocalDate endDate,
            int page,
            int size
    ) {
        if (startDate != null && endDate != null && startDate.isAfter(endDate)) {
            throw new IllegalArgumentException("Ngày bắt đầu lọc bài viết không được lớn hơn ngày kết thúc.");
        }

        Pageable pageable = PageRequest.of(
                Math.max(0, page),
                Math.max(1, size),
                Sort.by(Sort.Direction.DESC, FIELD_CREATED_AT)
        );
        String st = normalizeFilterParam(status);
        String cat = normalizeFilterParam(category);
        String kw = (keyword != null && !keyword.isBlank()) ? "%" + keyword.trim().toLowerCase() + "%" : null;

        Specification<Post> spec = buildAdminPostSpec(st, cat, kw, startDate, endDate);
        Page<Post> postPage = postRepository.findAll(spec, pageable);

        List<PostDto.PostSummaryResponse> items = postPage.getContent().stream()
                .map(this::mapToSummaryResponse)
                .collect(Collectors.toCollection(ArrayList::new));

        return PostDto.PostPageResponse.builder()
                .items(items)
                .totalElements(postPage.getTotalElements())
                .totalPages(postPage.getTotalPages())
                .currentPage(postPage.getNumber())
                .pageSize(postPage.getSize())
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    @Cacheable(value = RedisConfig.CACHE_POSTS_PUBLIC, key = "(#category != null ? #category : 'all') + ':' + (#keyword != null ? #keyword.toLowerCase().trim() : '') + ':' + #page + ':' + #size")
    public PostDto.PostPageResponse getPublicPosts(String category, String keyword, int page, int size) {
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.max(1, size));
        String cat = (category != null && !category.equalsIgnoreCase("ALL") && !category.isBlank()) ? category.trim().toUpperCase() : "";
        String kw = (keyword != null && !keyword.isBlank()) ? "%" + keyword.trim().toLowerCase() + "%" : "";

        Page<Post> postPage = postRepository.searchPublicPosts(cat, kw, pageable);

        List<PostDto.PostSummaryResponse> items = postPage.getContent().stream()
                .map(this::mapToSummaryResponse)
                .collect(Collectors.toCollection(ArrayList::new));

        return PostDto.PostPageResponse.builder()
                .items(items)
                .totalElements(postPage.getTotalElements())
                .totalPages(postPage.getTotalPages())
                .currentPage(postPage.getNumber())
                .pageSize(postPage.getSize())
                .build();
    }

    @Override
    @Transactional
    public PostDto.PostResponse getPublicPostBySlug(String slug) {
        Post post = postRepository.findBySlugAndStatus(slug, STATUS_PUBLISHED)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bài viết hoặc bài viết chưa được xuất bản: " + slug));

        // Tăng lượt xem bài viết
        post.setViewCount(post.getViewCount() + 1);
        postRepository.save(post);

        return mapToResponse(post);
    }

    @Override
    @Transactional(readOnly = true)
    @Cacheable(value = RedisConfig.CACHE_POSTS_FEATURED, key = "'top6'")
    public List<PostDto.PostSummaryResponse> getFeaturedPosts() {
        return postRepository.findTop6ByStatusAndIsFeaturedTrueOrderByPublishedAtDesc(STATUS_PUBLISHED).stream()
                .map(this::mapToSummaryResponse)
                .collect(Collectors.toCollection(ArrayList::new));
    }

    @Override
    @Transactional(readOnly = true)
    @Cacheable(value = RedisConfig.CACHE_POSTS_POLICY, key = "'all'")
    public List<PostDto.PostSummaryResponse> getPolicyPosts() {
        return postRepository.findTop4ByStatusAndCategoryOrderByPublishedAtDesc(STATUS_PUBLISHED, "POLICY").stream()
                .map(this::mapToSummaryResponse)
                .collect(Collectors.toCollection(ArrayList::new));
    }

    @Override
    @Transactional(readOnly = true)
    @Cacheable(value = RedisConfig.CACHE_POSTS_LATEST, key = "'top6'")
    public List<PostDto.PostSummaryResponse> getLatestNews() {
        return postRepository.findTop6ByStatusOrderByPublishedAtDesc(STATUS_PUBLISHED).stream()
                .map(this::mapToSummaryResponse)
                .collect(Collectors.toCollection(ArrayList::new));
    }

    // ================= HELPERS =================

    private String normalizeFilterParam(String val) {
        return (val != null && !"ALL".equalsIgnoreCase(val) && !val.isBlank()) ? val.trim().toUpperCase() : null;
    }

    private Specification<Post> buildAdminPostSpec(String st, String cat, String kw, LocalDate startDate, LocalDate endDate) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (st != null) {
                predicates.add(cb.equal(root.get("status"), st));
            }
            if (cat != null) {
                predicates.add(cb.equal(root.get("category"), cat));
            }
            if (kw != null) {
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("title")), kw),
                        cb.like(cb.lower(root.get("summary")), kw),
                        cb.like(cb.lower(root.get("authorName")), kw)
                ));
            }
            if (startDate != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), startDate.atStartOfDay()));
            }
            if (endDate != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), endDate.atTime(LocalTime.MAX)));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    private String getCategoryDisplayName(String cat) {
        if (cat == null) return "Tin tức";
        return switch (cat.toUpperCase()) {
            case "POLICY" -> "Chính sách & Quy định";
            case "PROMOTION" -> "Ưu đãi & Khuyến mãi";
            case "GUIDE" -> "Cẩm nang gửi hàng";
            default -> "Tin tức & Sự kiện";
        };
    }

    private PostDto.PostResponse mapToResponse(Post p) {
        return PostDto.PostResponse.builder()
                .id(p.getId())
                .title(p.getTitle())
                .slug(p.getSlug())
                .summary(p.getSummary())
                .content(p.getContent())
                .thumbnailUrl(p.getThumbnailUrl())
                .category(p.getCategory())
                .categoryName(getCategoryDisplayName(p.getCategory()))
                .status(p.getStatus())
                .authorName(p.getAuthorName())
                .authorId(p.getAuthorId())
                .viewCount(p.getViewCount())
                .isFeatured(p.getIsFeatured())
                .publishedAt(p.getPublishedAt())
                .createdAt(p.getCreatedAt())
                .updatedAt(p.getUpdatedAt())
                .build();
    }

    private PostDto.PostSummaryResponse mapToSummaryResponse(Post p) {
        return PostDto.PostSummaryResponse.builder()
                .id(p.getId())
                .title(p.getTitle())
                .slug(p.getSlug())
                .summary(p.getSummary())
                .thumbnailUrl(p.getThumbnailUrl())
                .category(p.getCategory())
                .categoryName(getCategoryDisplayName(p.getCategory()))
                .status(p.getStatus())
                .authorName(p.getAuthorName())
                .viewCount(p.getViewCount())
                .isFeatured(p.getIsFeatured())
                .publishedAt(p.getPublishedAt())
                .createdAt(p.getCreatedAt())
                .build();
    }

    private String toSlug(String input) {
        if (input == null || input.isBlank()) {
            return "bai-viet-" + System.currentTimeMillis();
        }
        String text = input.replace("đ", "d").replace("Đ", "d");
        String nowhitespace = WHITESPACE.matcher(text).replaceAll("-");
        String normalized = Normalizer.normalize(nowhitespace, Normalizer.Form.NFD);
        String slug = NONLATIN.matcher(normalized).replaceAll("");
        slug = slug.replaceAll("-+", "-").replaceAll("^-+", "").replaceAll("-+$", "").toLowerCase(Locale.ENGLISH);
        return slug.isBlank() ? "bai-viet-" + System.currentTimeMillis() : slug;
    }

    private String makeSlugUnique(String baseSlug, Long existingPostId) {
        String slug = baseSlug;
        int count = 1;
        while (true) {
            boolean exists = (existingPostId == null)
                    ? postRepository.existsBySlug(slug)
                    : postRepository.existsBySlugAndIdNot(slug, existingPostId);

            if (!exists) {
                return slug;
            }
            slug = baseSlug + "-" + count++;
        }
    }

    private String sanitizeHtml(String html) {
        if (html == null) return "";
        // Loại bỏ script tag và inline event handlers để triệt tiêu lỗ hổng XSS
        String clean = SCRIPT_PATTERN.matcher(html).replaceAll("");
        clean = EVENT_HANDLER_PATTERN.matcher(clean).replaceAll("");
        return clean;
    }
}
