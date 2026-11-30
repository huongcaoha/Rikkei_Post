package vn.rikkei.post.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.PostOfficeSupplyInventory;

import java.util.List;
import java.util.Optional;

@Repository
public interface PostOfficeSupplyInventoryRepository extends JpaRepository<PostOfficeSupplyInventory, Long> {

    List<PostOfficeSupplyInventory> findByPostOfficeIdOrderByItemNameAsc(Long postOfficeId);

    Optional<PostOfficeSupplyInventory> findByPostOfficeIdAndSupplyItemId(Long postOfficeId, Long supplyItemId);

    List<PostOfficeSupplyInventory> findAllByOrderByPostOfficeNameAscItemNameAsc();
}
