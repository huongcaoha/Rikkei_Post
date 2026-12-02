package vn.rikkei.post.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.Post;

import java.util.List;
import java.util.Optional;

@Repository
public interface PostRepository extends JpaRepository<Post, Long>, JpaSpecificationExecutor<Post> {

    Optional<Post> findBySlug(String slug);

    Optional<Post> findBySlugAndStatus(String slug, String status);

    boolean existsBySlug(String slug);

    boolean existsBySlugAndIdNot(String slug, Long id);

    Page<Post> findAllByOrderByCreatedAtDesc(Pageable pageable);

    @Query("SELECT p FROM Post p WHERE (:status = '' OR p.status = :status) " +
           "AND (:category = '' OR p.category = :category) " +
           "AND (:keyword = '' OR LOWER(p.title) LIKE :keyword OR (p.summary IS NOT NULL AND LOWER(p.summary) LIKE :keyword)) " +
           "ORDER BY p.createdAt DESC")
    Page<Post> searchPostsForAdmin(
            @Param("status") String status,
            @Param("category") String category,
            @Param("keyword") String keyword,
            Pageable pageable
    );

    Page<Post> findByStatusOrderByPublishedAtDesc(String status, Pageable pageable);

    Page<Post> findByStatusAndCategoryOrderByPublishedAtDesc(String status, String category, Pageable pageable);

    @Query("SELECT p FROM Post p WHERE p.status = 'PUBLISHED' " +
           "AND (:category = '' OR p.category = :category) " +
           "AND (:keyword = '' OR LOWER(p.title) LIKE :keyword OR (p.summary IS NOT NULL AND LOWER(p.summary) LIKE :keyword)) " +
           "ORDER BY p.publishedAt DESC")
    Page<Post> searchPublicPosts(
            @Param("category") String category,
            @Param("keyword") String keyword,
            Pageable pageable
    );

    List<Post> findTop6ByStatusAndIsFeaturedTrueOrderByPublishedAtDesc(String status);

    List<Post> findTop6ByStatusOrderByPublishedAtDesc(String status);

    List<Post> findTop4ByStatusAndCategoryOrderByPublishedAtDesc(String status, String category);
}
