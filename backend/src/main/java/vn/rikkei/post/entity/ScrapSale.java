package vn.rikkei.post.entity;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Thực thể Phiếu Xuất Bán Phế Liệu Vật Tư Hỏng
 * Tác giả: Nguyễn Công Hưởng
 */
@Entity
@Table(name = "scrap_sales", indexes = {
    @Index(name = "idx_ss_code", columnList = "sale_code"),
    @Index(name = "idx_ss_wh", columnList = "warehouse_id")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class ScrapSale {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "sale_code", unique = true, nullable = false, length = 50)
    private String saleCode; // e.g. "PL_241130_1001"

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "warehouse_id", nullable = false)
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
    private SupplyWarehouse warehouse;

    @Column(name = "warehouse_name", length = 150)
    private String warehouseName;

    @Column(name = "buyer_name", nullable = false, length = 150)
    private String buyerName; // Bên thu mua phế liệu

    @Column(name = "buyer_phone", length = 30)
    private String buyerPhone;

    @Column(name = "total_amount", precision = 15, scale = 2, nullable = false)
    @Builder.Default
    private BigDecimal totalAmount = BigDecimal.ZERO;

    @Column(name = "status", nullable = false, length = 30)
    @Builder.Default
    private String status = "CHO_DUYET"; // CHO_DUYET, DA_DUYET, TU_CHOI, CHO_XAC_NHAN_TIEN, HOAN_THANH

    @Column(name = "creator_id")
    private Long creatorId;

    @Column(name = "creator_name", length = 100)
    private String creatorName;

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    // Duyệt bán bởi Kế toán
    @Column(name = "approved_by_user_id")
    private Long approvedByUserId;

    @Column(name = "approved_by_user_name", length = 100)
    private String approvedByUserName;

    @Column(name = "approved_at")
    private LocalDateTime approvedAt;

    @Column(name = "rejection_reason", columnDefinition = "TEXT")
    private String rejectionReason;

    // Bàn giao tiền cho Kế toán
    @Column(name = "money_transferred_at")
    private LocalDateTime moneyTransferredAt;

    @Column(name = "money_transfer_notes", columnDefinition = "TEXT")
    private String moneyTransferNotes;

    // Xác nhận đã nhận đủ tiền bán bởi Kế toán
    @Column(name = "money_received_by_user_id")
    private Long moneyReceivedByUserId;

    @Column(name = "money_received_by_name", length = 100)
    private String moneyReceivedByName;

    @Column(name = "money_received_at")
    private LocalDateTime moneyReceivedAt;

    // Phiếu thu tự động liên kết
    @Column(name = "receipt_voucher_id")
    private Long receiptVoucherId;

    @Column(name = "receipt_voucher_code", length = 50)
    private String receiptVoucherCode;

    @OneToMany(mappedBy = "scrapSale", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private List<ScrapSaleItem> items = new ArrayList<>();

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;
}
