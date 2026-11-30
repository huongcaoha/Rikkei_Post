package vn.rikkei.post.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.KnowledgeChunk;

import java.util.List;

@Repository
public interface KnowledgeChunkRepository extends JpaRepository<KnowledgeChunk, Long> {

    List<KnowledgeChunk> findByDocumentIdOrderByChunkIndexAsc(Long documentId);

    @Modifying
    @Query("DELETE FROM KnowledgeChunk c WHERE c.documentId = :documentId")
    void deleteByDocumentId(@Param("documentId") Long documentId);

    @Query("SELECT c FROM KnowledgeChunk c ORDER BY c.id ASC")
    List<KnowledgeChunk> findAllChunks();
}
