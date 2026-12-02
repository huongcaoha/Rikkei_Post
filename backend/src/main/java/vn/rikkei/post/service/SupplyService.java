package vn.rikkei.post.service;

import vn.rikkei.post.dto.supply.SupplyDto;
import vn.rikkei.post.entity.*;

import java.time.LocalDate;
import java.util.List;

public interface SupplyService {

    // Kho vật tư
    List<SupplyWarehouse> getAllWarehouses();
    SupplyWarehouse getWarehouseById(Long id);
    SupplyWarehouse createWarehouse(SupplyDto.CreateWarehouseRequest request, Long userId);
    SupplyWarehouse updateWarehouse(Long id, SupplyDto.CreateWarehouseRequest request, Long userId);
    void deleteWarehouse(Long id);

    // Danh mục vật tư
    List<SupplyItem> getAllItems(String category);
    SupplyItem getItemById(Long id);
    SupplyItem createItem(SupplyDto.CreateItemRequest request, Long userId);
    SupplyItem updateItem(Long id, SupplyDto.CreateItemRequest request, Long userId);

    // Tồn kho
    List<SupplyDto.InventoryDetailDto> getInventories(Long warehouseId, String category);
    SupplyInventory updateInventoryQuantity(Long warehouseId, Long itemId, int quantity, int damagedQuantity);

    // Phiếu xuất nhập kho
    List<SupplyDto.SupplyTicketResponse> getTickets(String ticketType, Long warehouseId);
    List<SupplyDto.SupplyTicketResponse> getTickets(String ticketType, Long warehouseId, LocalDate startDate, LocalDate endDate);
    SupplyDto.SupplyTicketResponse getTicketById(Long id);
    SupplyDto.SupplyTicketResponse createTicket(SupplyDto.CreateTicketRequest request, Long userId);
    SupplyDto.SupplyTicketResponse updateTicket(Long id, SupplyDto.UpdateTicketRequest request, Long userId);
    SupplyDto.SupplyTicketResponse cancelTicket(Long id, Long userId, String reason);
    SupplyDto.SupplyTicketResponse confirmReceivedTicket(Long id, SupplyDto.ConfirmReceivedTicketRequest request, Long userId);

    // Phiếu thu hồi đồ hỏng
    List<SupplyDto.RecallTicketResponse> getRecallTickets(String status, Long postOfficeId);
    SupplyDto.RecallTicketResponse getRecallTicketById(Long id);
    SupplyDto.RecallTicketResponse createRecallTicket(SupplyDto.CreateRecallRequest request, Long userId);
    SupplyDto.RecallTicketResponse resolveRecallTicket(Long id, SupplyDto.ResolveRecallRequest request, Long userId);

    // Vật tư & Tài sản cấp cho Kho Hub / Bưu cục
    List<SupplyDto.PostOfficeAssetResponse> getPostOfficeAssets(Long postOfficeId);

    // Quản lý vật tư hỏng & Xuất bán phế liệu
    List<SupplyDto.InventoryDetailDto> getDamagedInventories(Long warehouseId);
    SupplyDto.ScrapSaleResponse createScrapSale(SupplyDto.CreateScrapSaleRequest request, Long userId);
    SupplyDto.ScrapSaleResponse getScrapSaleById(Long id);
    List<SupplyDto.ScrapSaleResponse> getScrapSales(Long warehouseId);
    SupplyDto.ScrapSaleResponse approveScrapSale(Long id, SupplyDto.ApproveScrapSaleRequest request, Long userId);
    SupplyDto.ScrapSaleResponse rejectScrapSale(Long id, SupplyDto.RejectScrapSaleRequest request, Long userId);
    SupplyDto.ScrapSaleResponse transferScrapSaleMoney(Long id, SupplyDto.TransferScrapSaleMoneyRequest request, Long userId);
    SupplyDto.ScrapSaleResponse confirmScrapSalePayment(Long id, SupplyDto.ConfirmScrapSalePaymentRequest request, Long userId);

    // Kích hoạt thủ công kiểm tra cảnh báo tồn kho và gửi email
    int triggerLowStockAlert();

    // Dashboard KPI
    SupplyDto.DashboardStats getDashboardStats();
}
