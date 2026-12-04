package vn.rikkei.post.dto.supply;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public class SupplyDto {

    private SupplyDto() {
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CreateWarehouseRequest {
        @NotBlank(message = "Mã kho không được để trống")
        private String code;

        @NotBlank(message = "Tên kho vật tư không được để trống")
        private String name;

        @NotBlank(message = "Địa chỉ kho không được để trống")
        private String address;

        private String googleMapsUrl;
        private Double latitude;
        private Double longitude;
        private Long managerId;
        private String managerName;
        private String managerPhone;
        private String status; // ACTIVE, MAINTENANCE
        private String notes;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CreateItemRequest {
        @NotBlank(message = "Mã vật tư không được để trống")
        private String itemCode;

        @NotBlank(message = "Tên vật tư không được để trống")
        private String itemName;

        @NotBlank(message = "Phân loại vật tư không được để trống")
        private String category;

        @NotBlank(message = "Đơn vị tính không được để trống")
        private String unit;

        private String specifications;
        private BigDecimal standardPrice;
        private Integer minStockAlert;
        private Boolean isActive;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class TicketItemRequest {
        @NotNull(message = "ID vật tư không được để trống")
        private Long itemId;

        @NotNull(message = "Số lượng không được để trống")
        private Integer quantity;

        private BigDecimal unitPrice;
        private String notes;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CreateTicketRequest {
        @NotBlank(message = "Loại phiếu không được để trống")
        private String ticketType; // IMPORT, EXPORT

        @NotNull(message = "Kho vật tư không được để trống")
        private Long warehouseId;

        private Long targetPostOfficeId;
        private String targetPostOfficeName;
        private String partnerOrSupplier;
        private String reason;
        private String notes;

        @NotNull(message = "Danh sách vật tư không được rỗng")
        private List<TicketItemRequest> items;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class UpdateTicketRequest {
        private String ticketType;
        private Long warehouseId;
        private Long targetPostOfficeId;
        private String targetPostOfficeName;
        private String partnerOrSupplier;
        private String reason;
        private String notes;
        private List<TicketItemRequest> items;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class RecallItemResponse {
        private Long id;
        private Long supplyItemId;
        private String itemCode;
        private String itemName;
        private String unit;
        private Integer quantity;
        private String serialNumber;
        private String damageDescription;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class RecallTicketResponse {
        private Long id;
        private String ticketCode;
        private Long postOfficeId;
        private String postOfficeName;
        private String equipmentName;
        private Long supplyItemId;
        private Integer quantity;
        private String serialNumber;
        private String damageDescription;
        private String status;
        private Long requesterId;
        private String requesterName;
        private String requesterPhone;
        private Long resolvedById;
        private String resolvedByName;
        private LocalDateTime resolvedAt;
        private String resolutionNotes;
        private Long targetWarehouseId;
        private String targetWarehouseName;
        private List<RecallItemResponse> items;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class PostOfficeAssetResponse {
        private Long id;
        private Long postOfficeId;
        private String postOfficeCode;
        private String postOfficeName;
        private String postOfficeType;
        private Long supplyItemId;
        private String itemCode;
        private String itemName;
        private String category;
        private String unit;
        private Integer quantity;
        private LocalDateTime lastReceivedAt;
        private LocalDateTime lastRecalledAt;
        private String notes;
        private LocalDateTime updatedAt;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class RecallItemRequest {
        @NotNull(message = "ID vật tư không được để trống")
        private Long supplyItemId;
        private Integer quantity;
        private String serialNumber;
        private String damageDescription;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CreateRecallRequest {
        @NotNull(message = "Kho / Bưu cục báo hỏng không được để trống")
        private Long postOfficeId;

        private String postOfficeName;
        private Long targetWarehouseId;

        private String equipmentName;
        private Long supplyItemId;
        private Integer quantity;
        private String serialNumber;
        private String damageDescription;
        private String requesterPhone;

        private List<RecallItemRequest> items;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ResolveRecallRequest {
        @NotBlank(message = "Ghi chú hướng xử lý không được để trống")
        private String resolutionNotes; // Hướng xử lý: Sửa chữa, đổi mới, nhập kho phế liệu...

        private Long targetWarehouseId;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ScrapSaleItemRequest {
        @NotNull(message = "ID vật tư không được để trống")
        private Long supplyItemId;

        @NotNull(message = "Số lượng xuất bán không được để trống")
        private Integer quantity;

        @NotNull(message = "Đơn giá thu hồi không được để trống")
        private BigDecimal unitPrice;

        private String notes;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CreateScrapSaleRequest {
        @NotNull(message = "Kho vật tư không được để trống")
        private Long warehouseId;

        @NotBlank(message = "Tên bên thu mua phế liệu không được để trống")
        private String buyerName;

        private String buyerPhone;
        private String notes;

        @NotNull(message = "Danh sách vật tư phế liệu xuất bán không được để trống")
        private List<ScrapSaleItemRequest> items;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ScrapSaleItemResponse {
        private Long id;
        private Long supplyItemId;
        private String itemCode;
        private String itemName;
        private String unit;
        private Integer quantity;
        private BigDecimal unitPrice;
        private BigDecimal totalPrice;
        private String notes;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ScrapSaleResponse {
        private Long id;
        private String saleCode;
        private Long warehouseId;
        private String warehouseName;
        private String buyerName;
        private String buyerPhone;
        private BigDecimal totalAmount;
        private String status; // CHO_DUYET, DA_DUYET, TU_CHOI, CHO_XAC_NHAN_TIEN, HOAN_THANH
        private Long creatorId;
        private String creatorName;
        private String notes;
        private Long approvedByUserId;
        private String approvedByUserName;
        private LocalDateTime approvedAt;
        private String rejectionReason;
        private LocalDateTime moneyTransferredAt;
        private String moneyTransferNotes;
        private Long moneyReceivedByUserId;
        private String moneyReceivedByName;
        private LocalDateTime moneyReceivedAt;
        private Long receiptVoucherId;
        private String receiptVoucherCode;
        private List<ScrapSaleItemResponse> items;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ApproveScrapSaleRequest {
        private String notes;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class RejectScrapSaleRequest {
        @NotBlank(message = "Lý do từ chối không được để trống")
        private String reason;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class TransferScrapSaleMoneyRequest {
        private String notes;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ConfirmScrapSalePaymentRequest {
        private String notes;
        private String paymentMethod; // CASH, BANK_TRANSFER
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class InventoryDetailDto {
        private Long id;
        private Long warehouseId;
        private String warehouseName;
        private Long itemId;
        private String itemCode;
        private String itemName;
        private String category;
        private String unit;
        private Integer quantity;
        private Integer damagedQuantity;
        private Integer minStockAlert;
        private Boolean isLowStock;
        private LocalDateTime updatedAt;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CategoryStatDto {
        private String category;
        private String categoryName;
        private long itemCount;
        private long inStockQuantity;
        private long damagedQuantity;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class DashboardStats {
        private long totalWarehouses;
        private long totalItems;
        private long totalInStock;
        private long totalDamaged;
        private long pendingRecallTickets; // Số phiếu chờ thu hồi (CHO_THU_HOI)
        private long resolvedRecallTickets; // Số phiếu đã thu hồi (DA_THU_HOI)
        private long totalImportTickets;
        private long totalExportTickets;
        private long totalScrapSales;
        private BigDecimal totalScrapRevenue;
        private long totalDeployedAssets;
        private double stockHealthRate;
        private List<CategoryStatDto> categoryStats;
        private List<InventoryDetailDto> lowStockAlerts;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ConfirmReceivedTicketRequest {
        private String notes;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class SupplyTicketItemResponse {
        private Long id;
        private Long itemId;
        private String itemCode;
        private String itemName;
        private String unit;
        private Integer quantity;
        private BigDecimal unitPrice;
        private String notes;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class SupplyTicketResponse {
        private Long id;
        private String ticketCode;
        private String ticketType;
        private Long warehouseId;
        private String warehouseCode;
        private String warehouseName;
        private Long targetPostOfficeId;
        private String targetPostOfficeName;
        private String partnerOrSupplier;
        private String reason;
        private String status; // COMPLETED, CHO_XAC_NHAN, CANCELLED
        private Long creatorId;
        private String creatorName;
        private Long receivedByUserId;
        private String receivedByName;
        private LocalDateTime receivedAt;
        private String receivedNotes;
        private Integer totalQuantity;
        private String notes;
        private List<SupplyTicketItemResponse> items;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
    }
}
