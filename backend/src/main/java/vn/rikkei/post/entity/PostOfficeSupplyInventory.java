package vn.rikkei.post.entity;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;

/**
 * Thực thể theo dõi danh sách Vật tư & Tài sản công ty cấp phát cho Kho Hub, Kho trung chuyển, Kho liên miền và Bưu cục.
 * Tác giả: Nguyễn Công Hưởng
 */
@Entity
@Table(name = "post_office_supply_inventories", indexes = {
    @Index(name = "idx_posi_po", columnList = "post_office_id"),
    @Index(name = "idx_posi_item", columnList = "supply_item_id")
}, uniqueConstraints = {
    @UniqueConstraint(name = "uk_po_item", columnNames = {"post_office_id", "supply_item_id"})
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class PostOfficeSupplyInventory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "post_office_id", nullable = false)
    private Long postOfficeId;

    @Column(name = "post_office_code", length = 50)
    private String postOfficeCode;

    @Column(name = "post_office_name", nullable = false, length = 150)
    private String postOfficeName;

    @Column(name = "post_office_type", length = 50)
    private String postOfficeType; // e.g. "REGIONAL_HUB", "HUB", "TRANSIT", "SPOKE_POST_OFFICE"

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "supply_item_id", nullable = false)
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
    private SupplyItem supplyItem;

    @Column(name = "item_code", nullable = false, length = 50)
    private String itemCode;

    @Column(name = "item_name", nullable = false, length = 150)
    private String itemName;

    @Column(name = "category", length = 50)
    private String category;

    @Column(name = "unit", length = 30)
    private String unit;

    /**
     * Số lượng vật tư, trang thiết bị đang lưu giữ và sử dụng tại kho hub / bưu cục
     */
    @Column(name = "quantity", nullable = false)
    @Builder.Default
    private Integer quantity = 0;

    @Column(name = "last_received_at")
    private LocalDateTime lastReceivedAt;

    @Column(name = "last_recalled_at")
    private LocalDateTime lastRecalledAt;

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;
}
