package vn.rikkei.post.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.supply.SupplyDto;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.SupplyService;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/supplies")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN', 'INVENTORY_MANAGER', 'POST_OFFICE_MANAGER', 'BRANCH_MANAGER', 'WAREHOUSE_STAFF', 'ACCOUNTANT')")
public class SupplyController {

    private final SupplyService supplyService;

    // ================= DASHBOARD =================

    @GetMapping("/dashboard/stats")
    public ResponseEntity<ApiResponse<SupplyDto.DashboardStats>> getDashboardStats() {
        SupplyDto.DashboardStats stats = supplyService.getDashboardStats();
        return ResponseEntity.ok(ApiResponse.success(stats));
    }

    // ================= KHO VẬT TƯ =================

    @GetMapping("/warehouses")
    public ResponseEntity<ApiResponse<List<SupplyWarehouse>>> getAllWarehouses() {
        List<SupplyWarehouse> list = supplyService.getAllWarehouses();
        return ResponseEntity.ok(ApiResponse.success(list));
    }

    @GetMapping("/warehouses/{id}")
    public ResponseEntity<ApiResponse<SupplyWarehouse>> getWarehouseById(@PathVariable Long id) {
        SupplyWarehouse wh = supplyService.getWarehouseById(id);
        return ResponseEntity.ok(ApiResponse.success(wh));
    }

    @PostMapping("/warehouses")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<SupplyWarehouse>> createWarehouse(
            @Valid @RequestBody SupplyDto.CreateWarehouseRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        Long userId = userDetails != null ? userDetails.getId() : 1L;
        SupplyWarehouse wh = supplyService.createWarehouse(request, userId);
        return ResponseEntity.ok(ApiResponse.success(wh, "Tạo mới kho vật tư thành công"));
    }

    @PutMapping("/warehouses/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<SupplyWarehouse>> updateWarehouse(
            @PathVariable Long id,
            @Valid @RequestBody SupplyDto.CreateWarehouseRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        Long userId = userDetails != null ? userDetails.getId() : 1L;
        SupplyWarehouse wh = supplyService.updateWarehouse(id, request, userId);
        return ResponseEntity.ok(ApiResponse.success(wh, "Cập nhật kho vật tư thành công"));
    }

    @DeleteMapping("/warehouses/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Void>> deleteWarehouse(@PathVariable Long id) {
        supplyService.deleteWarehouse(id);
        return ResponseEntity.ok(ApiResponse.success(null, "Đã xóa kho vật tư thành công"));
    }

    // ================= DANH MỤC VẬT TƯ =================

    @GetMapping("/items")
    public ResponseEntity<ApiResponse<List<SupplyItem>>> getAllItems(
            @RequestParam(required = false) String category
    ) {
        List<SupplyItem> list = supplyService.getAllItems(category);
        return ResponseEntity.ok(ApiResponse.success(list));
    }

    @GetMapping("/items/{id}")
    public ResponseEntity<ApiResponse<SupplyItem>> getItemById(@PathVariable Long id) {
        SupplyItem item = supplyService.getItemById(id);
        return ResponseEntity.ok(ApiResponse.success(item));
    }

    @PostMapping("/items")
    @PreAuthorize("hasAnyRole('ADMIN', 'INVENTORY_MANAGER')")
    public ResponseEntity<ApiResponse<SupplyItem>> createItem(
            @Valid @RequestBody SupplyDto.CreateItemRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        Long userId = userDetails != null ? userDetails.getId() : 1L;
        SupplyItem item = supplyService.createItem(request, userId);
        return ResponseEntity.ok(ApiResponse.success(item, "Tạo mới danh mục vật tư thành công"));
    }

    @PutMapping("/items/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'INVENTORY_MANAGER')")
    public ResponseEntity<ApiResponse<SupplyItem>> updateItem(
            @PathVariable Long id,
            @Valid @RequestBody SupplyDto.CreateItemRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        Long userId = userDetails != null ? userDetails.getId() : 1L;
        SupplyItem item = supplyService.updateItem(id, request, userId);
        return ResponseEntity.ok(ApiResponse.success(item, "Cập nhật vật tư thành công"));
    }

    // ================= TỒN KHO =================

    @GetMapping("/inventories")
    public ResponseEntity<ApiResponse<List<SupplyDto.InventoryDetailDto>>> getInventories(
            @RequestParam(required = false) Long warehouseId,
            @RequestParam(required = false) String category
    ) {
        List<SupplyDto.InventoryDetailDto> list = supplyService.getInventories(warehouseId, category);
        return ResponseEntity.ok(ApiResponse.success(list));
    }

    @PutMapping("/inventories")
    @PreAuthorize("hasAnyRole('ADMIN', 'INVENTORY_MANAGER')")
    public ResponseEntity<ApiResponse<Void>> updateStock(
            @RequestBody Map<String, Object> payload
    ) {
        return ResponseEntity.badRequest().body(ApiResponse.error(
                "Chức năng cập nhật tồn kho thủ công đã bị vô hiệu hóa! Tồn kho chỉ được sửa đổi thông qua phiếu nhập và xuất kho có trạng thái thành công."
        ));
    }

    // ================= PHIẾU XUẤT NHẬP KHO =================

    @GetMapping("/tickets")
    public ResponseEntity<ApiResponse<List<SupplyDto.SupplyTicketResponse>>> getTickets(
            @RequestParam(required = false) String ticketType,
            @RequestParam(required = false) Long warehouseId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate
    ) {
        List<SupplyDto.SupplyTicketResponse> list = supplyService.getTickets(ticketType, warehouseId, startDate, endDate);
        return ResponseEntity.ok(ApiResponse.success(list));
    }

    @GetMapping("/tickets/{id}")
    public ResponseEntity<ApiResponse<SupplyDto.SupplyTicketResponse>> getTicketById(@PathVariable Long id) {
        SupplyDto.SupplyTicketResponse ticket = supplyService.getTicketById(id);
        return ResponseEntity.ok(ApiResponse.success(ticket));
    }

    @PostMapping("/tickets")
    @PreAuthorize("hasAnyRole('ADMIN', 'INVENTORY_MANAGER')")
    public ResponseEntity<ApiResponse<SupplyDto.SupplyTicketResponse>> createTicket(
            @Valid @RequestBody SupplyDto.CreateTicketRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        Long userId = userDetails != null ? userDetails.getId() : 1L;
        SupplyDto.SupplyTicketResponse ticket = supplyService.createTicket(request, userId);
        return ResponseEntity.ok(ApiResponse.success(ticket, "Tạo phiếu xuất/nhập kho thành công"));
    }

    @PutMapping("/tickets/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'INVENTORY_MANAGER')")
    public ResponseEntity<ApiResponse<SupplyDto.SupplyTicketResponse>> updateTicket(
            @PathVariable Long id,
            @RequestBody SupplyDto.UpdateTicketRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        Long userId = userDetails != null ? userDetails.getId() : 1L;
        SupplyDto.SupplyTicketResponse ticket = supplyService.updateTicket(id, request, userId);
        return ResponseEntity.ok(ApiResponse.success(ticket, "Cập nhật phiếu xuất kho thành công"));
    }

    @PutMapping("/tickets/{id}/cancel")
    @PreAuthorize("hasAnyRole('ADMIN', 'INVENTORY_MANAGER')")
    public ResponseEntity<ApiResponse<SupplyDto.SupplyTicketResponse>> cancelTicket(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> payload,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        Long userId = userDetails != null ? userDetails.getId() : 1L;
        String reason = payload != null ? payload.get("reason") : null;
        SupplyDto.SupplyTicketResponse ticket = supplyService.cancelTicket(id, userId, reason);
        return ResponseEntity.ok(ApiResponse.success(ticket, "Đã hủy phiếu xuất kho thành công"));
    }

    @PostMapping("/tickets/{id}/confirm-received")
    @PreAuthorize("hasAnyRole('ADMIN', 'POST_OFFICE_MANAGER', 'INVENTORY_MANAGER', 'BRANCH_MANAGER', 'WAREHOUSE_STAFF')")
    public ResponseEntity<ApiResponse<SupplyDto.SupplyTicketResponse>> confirmReceivedTicket(
            @PathVariable Long id,
            @RequestBody(required = false) SupplyDto.ConfirmReceivedTicketRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        Long userId = userDetails != null ? userDetails.getId() : 1L;
        SupplyDto.SupplyTicketResponse ticket = supplyService.confirmReceivedTicket(id, request, userId);
        return ResponseEntity.ok(ApiResponse.success(ticket, "Đã xác nhận nhận đủ vật tư, thiết bị thành công"));
    }

    // ================= PHIẾU THU HỒI ĐỒ HỎNG =================

    @GetMapping("/recalls")
    public ResponseEntity<ApiResponse<List<SupplyDto.RecallTicketResponse>>> getRecallTickets(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Long postOfficeId
    ) {
        List<SupplyDto.RecallTicketResponse> list = supplyService.getRecallTickets(status, postOfficeId);
        return ResponseEntity.ok(ApiResponse.success(list));
    }

    @GetMapping("/recalls/{id}")
    public ResponseEntity<ApiResponse<SupplyDto.RecallTicketResponse>> getRecallById(@PathVariable Long id) {
        SupplyDto.RecallTicketResponse ticket = supplyService.getRecallTicketById(id);
        return ResponseEntity.ok(ApiResponse.success(ticket));
    }

    @PostMapping("/recalls")
    public ResponseEntity<ApiResponse<SupplyDto.RecallTicketResponse>> createRecallTicket(
            @Valid @RequestBody SupplyDto.CreateRecallRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        Long userId = userDetails != null ? userDetails.getId() : 1L;
        SupplyDto.RecallTicketResponse ticket = supplyService.createRecallTicket(request, userId);
        return ResponseEntity.ok(ApiResponse.success(ticket, "Tạo phiếu thu hồi đồ hỏng thành công (Trạng thái: Chờ thu hồi)"));
    }

    @PostMapping("/recalls/{id}/resolve")
    @PreAuthorize("hasAnyRole('ADMIN', 'INVENTORY_MANAGER')")
    public ResponseEntity<ApiResponse<SupplyDto.RecallTicketResponse>> resolveRecallTicket(
            @PathVariable Long id,
            @Valid @RequestBody SupplyDto.ResolveRecallRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        Long userId = userDetails != null ? userDetails.getId() : 1L;
        SupplyDto.RecallTicketResponse ticket = supplyService.resolveRecallTicket(id, request, userId);
        return ResponseEntity.ok(ApiResponse.success(ticket, "Đã xác nhận thu hồi thiết bị hỏng thành công"));
    }

    // ================= VẬT TƯ & TÀI SẢN CẤP CHO KHO HUB / BƯU CỤC =================

    @GetMapping("/post-office-assets")
    public ResponseEntity<ApiResponse<List<SupplyDto.PostOfficeAssetResponse>>> getPostOfficeAssets(
            @RequestParam(required = false) Long postOfficeId
    ) {
        List<SupplyDto.PostOfficeAssetResponse> list = supplyService.getPostOfficeAssets(postOfficeId);
        return ResponseEntity.ok(ApiResponse.success(list));
    }

    // ================= QUẢN LÝ VẬT TƯ HỎNG & BÁN PHẾ LIỆU =================

    @GetMapping("/damaged-inventory")
    public ResponseEntity<ApiResponse<List<SupplyDto.InventoryDetailDto>>> getDamagedInventories(
            @RequestParam(required = false) Long warehouseId
    ) {
        List<SupplyDto.InventoryDetailDto> list = supplyService.getDamagedInventories(warehouseId);
        return ResponseEntity.ok(ApiResponse.success(list));
    }

    @PostMapping("/scrap-sales")
    @PreAuthorize("hasAnyRole('ADMIN', 'INVENTORY_MANAGER')")
    public ResponseEntity<ApiResponse<SupplyDto.ScrapSaleResponse>> createScrapSale(
            @Valid @RequestBody SupplyDto.CreateScrapSaleRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        Long userId = userDetails != null ? userDetails.getId() : 1L;
        SupplyDto.ScrapSaleResponse response = supplyService.createScrapSale(request, userId);
        return ResponseEntity.ok(ApiResponse.success(response, "Đã tạo phiếu xuất bán phế liệu thành công (Chờ Kế toán phê duyệt)"));
    }

    @GetMapping("/scrap-sales")
    public ResponseEntity<ApiResponse<List<SupplyDto.ScrapSaleResponse>>> getScrapSales(
            @RequestParam(required = false) Long warehouseId
    ) {
        List<SupplyDto.ScrapSaleResponse> list = supplyService.getScrapSales(warehouseId);
        return ResponseEntity.ok(ApiResponse.success(list));
    }

    @GetMapping("/scrap-sales/{id}")
    public ResponseEntity<ApiResponse<SupplyDto.ScrapSaleResponse>> getScrapSaleById(@PathVariable Long id) {
        SupplyDto.ScrapSaleResponse response = supplyService.getScrapSaleById(id);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @PostMapping("/scrap-sales/{id}/approve")
    @PreAuthorize("hasAnyRole('ADMIN', 'ACCOUNTANT')")
    public ResponseEntity<ApiResponse<SupplyDto.ScrapSaleResponse>> approveScrapSale(
            @PathVariable Long id,
            @RequestBody(required = false) SupplyDto.ApproveScrapSaleRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        Long userId = userDetails != null ? userDetails.getId() : 1L;
        SupplyDto.ScrapSaleResponse response = supplyService.approveScrapSale(id, request, userId);
        return ResponseEntity.ok(ApiResponse.success(response, "Kế toán đã phê duyệt phiếu xuất bán phế liệu thành công"));
    }

    @PostMapping("/scrap-sales/{id}/reject")
    @PreAuthorize("hasAnyRole('ADMIN', 'ACCOUNTANT')")
    public ResponseEntity<ApiResponse<SupplyDto.ScrapSaleResponse>> rejectScrapSale(
            @PathVariable Long id,
            @Valid @RequestBody SupplyDto.RejectScrapSaleRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        Long userId = userDetails != null ? userDetails.getId() : 1L;
        SupplyDto.ScrapSaleResponse response = supplyService.rejectScrapSale(id, request, userId);
        return ResponseEntity.ok(ApiResponse.success(response, "Kế toán đã từ chối phê duyệt phiếu xuất bán phế liệu"));
    }

    @PostMapping("/scrap-sales/{id}/transfer-money")
    @PreAuthorize("hasAnyRole('ADMIN', 'INVENTORY_MANAGER')")
    public ResponseEntity<ApiResponse<SupplyDto.ScrapSaleResponse>> transferScrapSaleMoney(
            @PathVariable Long id,
            @RequestBody(required = false) SupplyDto.TransferScrapSaleMoneyRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        Long userId = userDetails != null ? userDetails.getId() : 1L;
        SupplyDto.ScrapSaleResponse response = supplyService.transferScrapSaleMoney(id, request, userId);
        return ResponseEntity.ok(ApiResponse.success(response, "Quản lý kho đã gửi thông báo bàn giao tiền bán phế liệu cho Kế toán"));
    }

    @PostMapping("/scrap-sales/{id}/confirm-payment")
    @PreAuthorize("hasAnyRole('ADMIN', 'ACCOUNTANT')")
    public ResponseEntity<ApiResponse<SupplyDto.ScrapSaleResponse>> confirmScrapSalePayment(
            @PathVariable Long id,
            @RequestBody(required = false) SupplyDto.ConfirmScrapSalePaymentRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        Long userId = userDetails != null ? userDetails.getId() : 1L;
        SupplyDto.ScrapSaleResponse response = supplyService.confirmScrapSalePayment(id, request, userId);
        return ResponseEntity.ok(ApiResponse.success(response, "Kế toán đã xác nhận nhận đủ tiền bán và tự động tạo Phiếu Thu vào quỹ công ty"));
    }

    // ================= TRIGGER CẢNH BÁO TỒN KHO THỦ CÔNG =================

    @PostMapping("/check-low-stock-alert")
    @PreAuthorize("hasAnyRole('ADMIN', 'INVENTORY_MANAGER')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> triggerLowStockAlert() {
        int count = supplyService.triggerLowStockAlert();
        return ResponseEntity.ok(ApiResponse.success(
                Map.of("emailsSent", count, "status", "SUCCESS"),
                "Đã quét danh mục tồn kho và gửi " + count + " email cảnh báo thành công!"
        ));
    }
}
