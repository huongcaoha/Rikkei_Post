package vn.rikkei.post.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import vn.rikkei.post.entity.EquipmentRecallItem;

import java.util.List;

@Repository
public interface EquipmentRecallItemRepository extends JpaRepository<EquipmentRecallItem, Long> {
    List<EquipmentRecallItem> findByRecallTicketId(Long recallTicketId);
}
