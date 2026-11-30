package vn.rikkei.post.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.ScrapSaleItem;

import java.util.List;

@Repository
public interface ScrapSaleItemRepository extends JpaRepository<ScrapSaleItem, Long> {
    List<ScrapSaleItem> findByScrapSaleId(Long scrapSaleId);
}
