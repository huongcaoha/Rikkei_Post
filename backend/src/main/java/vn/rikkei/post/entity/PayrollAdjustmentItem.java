package vn.rikkei.post.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "payroll_adjustment_items", indexes = {
    @Index(name = "idx_payroll_adj_record", columnList = "payroll_record_id")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PayrollAdjustmentItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "payroll_record_id", nullable = false)
    @JsonIgnore
    private PayrollRecord payrollRecord;

    @Column(name = "item_type", nullable = false, length = 50)
    @Builder.Default
    private String itemType = "OTHER_ADDITION"; // OVERTIME, TET_BONUS, HOLIDAY_BONUS, EXCELLENCE_BONUS, LATE_PENALTY, INCOMPLETE_WORK_PENALTY, EQUIPMENT_DAMAGE_PENALTY, OTHER_ADDITION, OTHER_DEDUCTION

    @Column(name = "direction", nullable = false, length = 20)
    @Builder.Default
    private String direction = "ADDITION"; // ADDITION | DEDUCTION

    @Column(name = "title", nullable = false, length = 200)
    private String title;

    @Column(name = "amount", nullable = false, precision = 14, scale = 2)
    @Builder.Default
    private BigDecimal amount = BigDecimal.ZERO;

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;
}
