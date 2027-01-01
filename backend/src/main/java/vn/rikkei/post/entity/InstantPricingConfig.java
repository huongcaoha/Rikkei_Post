package vn.rikkei.post.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.UpdateTimestamp;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "instant_pricing_configs")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InstantPricingConfig {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "base_fare", precision = 12, scale = 2, nullable = false)
    @Builder.Default
    private BigDecimal baseFare = BigDecimal.valueOf(10000);

    @Column(name = "base_distance_km", nullable = false)
    @Builder.Default
    private Double baseDistanceKm = 2.0;

    @Column(name = "price_per_km", precision = 12, scale = 2, nullable = false)
    @Builder.Default
    private BigDecimal pricePerKm = BigDecimal.valueOf(5000);

    @Column(name = "min_fare", precision = 12, scale = 2, nullable = false)
    @Builder.Default
    private BigDecimal minFare = BigDecimal.valueOf(17000);

    @Column(name = "driver_commission_rate", precision = 5, scale = 4, nullable = false)
    @Builder.Default
    private BigDecimal driverCommissionRate = new BigDecimal("0.2000");

    @Column(name = "max_active_instant_orders_per_driver")
    @Builder.Default
    private Integer maxActiveInstantOrdersPerDriver = 1;

    @Column(name = "is_active", nullable = false)
    @Builder.Default
    private Boolean isActive = true;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;
}
