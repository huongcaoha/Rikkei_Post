package vn.rikkei.post.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.ScrapSale;

import java.util.List;
import java.util.Optional;

@Repository
public interface ScrapSaleRepository extends JpaRepository<ScrapSale, Long> {
    Optional<ScrapSale> findBySaleCode(String saleCode);
    List<ScrapSale> findAllByOrderByCreatedAtDesc();
    List<ScrapSale> findByWarehouseIdOrderByCreatedAtDesc(Long warehouseId);
}
