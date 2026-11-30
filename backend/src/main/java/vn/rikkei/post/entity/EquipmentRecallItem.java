package vn.rikkei.post.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.*;
import lombok.*;

/**
 * Thực thể chi tiết các vật tư/thiết bị báo hỏng trong Phiếu Thu Hồi
 * Tác giả: Nguyễn Công Hưởng
 */
@Entity
@Table(name = "equipment_recall_items")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class EquipmentRecallItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "recall_ticket_id", nullable = false)
    @JsonIgnore
    private EquipmentRecallTicket recallTicket;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "supply_item_id", nullable = false)
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
    private SupplyItem supplyItem;

    @Column(name = "item_code", length = 50)
    private String itemCode;

    @Column(name = "item_name", length = 150)
    private String itemName;

    @Column(name = "unit", length = 30)
    private String unit;

    @Column(name = "quantity", nullable = false)
    @Builder.Default
    private Integer quantity = 1;

    @Column(name = "serial_number", length = 100)
    private String serialNumber;

    @Column(name = "damage_description", columnDefinition = "TEXT")
    private String damageDescription;
}
