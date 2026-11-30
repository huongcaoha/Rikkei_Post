package vn.rikkei.post.scheduler;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import vn.rikkei.post.dto.supply.SupplyDto;
import vn.rikkei.post.entity.SupplyInventory;
import vn.rikkei.post.entity.SupplyItem;
import vn.rikkei.post.entity.SupplyWarehouse;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.repository.SupplyInventoryRepository;
import vn.rikkei.post.repository.SupplyWarehouseRepository;
import vn.rikkei.post.repository.UserRepository;
import vn.rikkei.post.service.EmailService;
import vn.rikkei.post.service.NotificationService;

import java.util.*;
import java.util.stream.Collectors;

/**
 * Định kỳ kiểm tra danh sách vật tư tồn kho của tất cả các kho cứ mỗi 6 tiếng.
 * Nếu vật tư nào mức tồn đang ở mức cảnh báo (quantity <= minThreshold)
 * thì gom lại theo kho và gửi email thông báo danh sách vật tư thiếu hụt cho Quản lý kho.
 * Tác giả: Nguyễn Công Hưởng
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class SupplyAlertScheduler {

    private final SupplyWarehouseRepository warehouseRepository;
    private final SupplyInventoryRepository inventoryRepository;
    private final UserRepository userRepository;
    private final EmailService emailService;
    private final NotificationService notificationService;

    /**
     * Cứ mỗi 6 tiếng chạy 1 lần: 0h, 6h, 12h, 18h hàng ngày
     */
    @Scheduled(cron = "0 0 */6 * * ?")
    @Transactional(readOnly = true)
    public void scheduleLowStockCheck() {
        log.info("⏰ [SUPPLY_ALERT_SCHEDULER] Bắt đầu tác vụ tự động kiểm tra tồn kho vật tư định kỳ 6 tiếng...");
        int sentCount = checkAndSendLowStockAlerts();
        log.info("⏰ [SUPPLY_ALERT_SCHEDULER] Hoàn tất kiểm tra tồn kho vật tư. Số email cảnh báo đã gửi: {}", sentCount);
    }

    @Transactional(readOnly = true)
    public int checkAndSendLowStockAlerts() {
        List<SupplyWarehouse> warehouses = warehouseRepository.findAll();
        List<SupplyInventory> allInventories = inventoryRepository.findAll();

        // Gom tồn kho theo kho
        Map<Long, List<SupplyInventory>> inventoriesByWh = allInventories.stream()
                .filter(inv -> inv.getWarehouse() != null)
                .collect(Collectors.groupingBy(inv -> inv.getWarehouse().getId()));

        int emailsSent = 0;

        for (SupplyWarehouse wh : warehouses) {
            List<SupplyInventory> whInventories = inventoriesByWh.getOrDefault(wh.getId(), Collections.emptyList());

            // Lọc các vật tư có số lượng tồn <= mức cảnh báo tối thiểu
            List<SupplyDto.InventoryDetailDto> lowStockItems = new ArrayList<>();
            for (SupplyInventory inv : whInventories) {
                SupplyItem item = inv.getItem();
                if (item == null) continue;
                int minAlert = item.getMinStockAlert() != null ? item.getMinStockAlert() : 5;
                if (inv.getQuantity() <= minAlert) {
                    lowStockItems.add(SupplyDto.InventoryDetailDto.builder()
                            .id(inv.getId())
                            .warehouseId(wh.getId())
                            .warehouseName(wh.getName())
                            .itemId(item.getId())
                            .itemCode(item.getItemCode())
                            .itemName(item.getItemName())
                            .category(item.getCategory())
                            .unit(item.getUnit())
                            .quantity(inv.getQuantity())
                            .damagedQuantity(inv.getDamagedQuantity())
                            .minStockAlert(minAlert)
                            .isLowStock(true)
                            .updatedAt(inv.getUpdatedAt())
                            .build());
                }
            }

            if (!lowStockItems.isEmpty()) {
                // Tìm email Quản lý kho
                User manager = null;
                if (wh.getManagerId() != null) {
                    manager = userRepository.findById(wh.getManagerId()).orElse(null);
                }
                if (manager == null) {
                    // Fallback tìm nhân sự có vai trò ROLE_INVENTORY_MANAGER
                    manager = userRepository.findAll().stream()
                            .filter(u -> u.getRoles().stream().anyMatch(r -> "ROLE_INVENTORY_MANAGER".equalsIgnoreCase(r.getRoleName())))
                            .findFirst().orElse(null);
                }

                String targetEmail = null;
                String managerName = wh.getManagerName();
                Long managerUserId = null;

                if (manager != null) {
                    targetEmail = manager.getEmail();
                    managerName = manager.getFullName();
                    managerUserId = manager.getId();
                } else if (wh.getManagerPhone() != null) {
                    // Dùng email kho mặc định nếu không có user
                    targetEmail = "inventory_hn@rikkeipost.vn";
                } else {
                    targetEmail = "inventory_hn@rikkeipost.vn";
                }

                if (targetEmail != null && !targetEmail.isBlank()) {
                    try {
                        emailService.sendLowStockAlertEmail(targetEmail, managerName, wh.getName(), lowStockItems);
                        emailsSent++;
                        log.info("Đã gửi email cảnh báo {} vật tư chạm mức tồn tối thiểu tại kho [{}] tới {}",
                                lowStockItems.size(), wh.getName(), targetEmail);

                        if (managerUserId != null) {
                            String notifTitle = "⚠️ Cảnh báo thiếu hụt vật tư tại " + wh.getName();
                            String notifContent = String.format("Kho [%s] hiện có %d mặt hàng tồn kho chạm hoặc dưới mức tối thiểu. Đề nghị khẩn trương kiểm tra & bổ sung!",
                                    wh.getName(), lowStockItems.size());
                            notificationService.createNotification(managerUserId, notifTitle, notifContent, "SUPPLY_LOW_STOCK", "/wms/supplies");
                        }
                    } catch (Exception ex) {
                        log.error("Lỗi khi gửi email cảnh báo tồn kho cho {}: {}", targetEmail, ex.getMessage());
                    }
                }
            }
        }

        return emailsSent;
    }
}
