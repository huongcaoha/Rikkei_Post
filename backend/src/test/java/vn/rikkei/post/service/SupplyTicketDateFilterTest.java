package vn.rikkei.post.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.jpa.domain.Specification;
import vn.rikkei.post.dto.supply.SupplyDto;
import vn.rikkei.post.entity.SupplyTicket;
import vn.rikkei.post.entity.SupplyWarehouse;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.scheduler.SupplyAlertScheduler;
import vn.rikkei.post.service.impl.SupplyServiceImpl;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SupplyTicketDateFilterTest {

    @Mock private SupplyWarehouseRepository warehouseRepository;
    @Mock private SupplyItemRepository itemRepository;
    @Mock private SupplyInventoryRepository inventoryRepository;
    @Mock private SupplyTicketRepository ticketRepository;
    @Mock private EquipmentRecallTicketRepository recallRepository;
    @Mock private UserRepository userRepository;
    @Mock private WarehouseRepository postOfficeRepository;
    @Mock private NotificationService notificationService;
    @Mock private EquipmentRecallItemRepository recallItemRepository;
    @Mock private ScrapSaleRepository scrapSaleRepository;
    @Mock private ScrapSaleItemRepository scrapSaleItemRepository;
    @Mock private SupplyAlertScheduler alertScheduler;
    @Mock private PostOfficeSupplyInventoryRepository postOfficeAssetRepository;
    @Mock private PaymentVoucherRepository paymentVoucherRepository;
    @Mock private WebSocketNotificationService webSocketNotificationService;
    @Mock private RedisService redisService;

    @InjectMocks
    private SupplyServiceImpl supplyService;

    @Test
    @DisplayName("Từ chối lọc phiếu khi Từ ngày lớn hơn Đến ngày")
    void getTickets_ShouldThrow_WhenStartDateAfterEndDate() {
        LocalDate start = LocalDate.of(2026, 12, 10);
        LocalDate end = LocalDate.of(2026, 12, 1);

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> supplyService.getTickets("EXPORT", 1L, start, end));
        assertTrue(ex.getMessage().contains("Từ ngày không được lớn hơn Đến ngày"));
        verify(ticketRepository, never()).findAll(any(Specification.class));
    }

    @Test
    @DisplayName("Lọc danh sách phiếu xuất/nhập kho theo khoảng thời gian tạo")
    void getTickets_ShouldFilterViaSpecification_WhenDateRangeProvided() {
        SupplyWarehouse wh = SupplyWarehouse.builder().id(1L).code("WH_MB").name("Kho Vật Tư Tổng Miền Bắc").build();
        SupplyTicket ticket = SupplyTicket.builder()
                .id(8L)
                .ticketCode("PN_VT_261201_2208")
                .ticketType("IMPORT")
                .warehouse(wh)
                .status("COMPLETED")
                .totalQuantity(50)
                .createdAt(LocalDateTime.of(2026, 12, 1, 10, 0))
                .build();

        when(ticketRepository.findAll(any(Specification.class))).thenReturn(List.of(ticket));

        List<SupplyDto.SupplyTicketResponse> res = supplyService.getTickets(
                "IMPORT", 1L, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 5));

        assertEquals(1, res.size());
        assertEquals("PN_VT_261201_2208", res.get(0).getTicketCode());
        verify(ticketRepository).findAll(any(Specification.class));
    }
}
