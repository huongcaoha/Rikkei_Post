package vn.rikkei.post.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.rikkei.post.dto.supply.SupplyDto;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.scheduler.SupplyAlertScheduler;
import vn.rikkei.post.service.impl.SupplyServiceImpl;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SupplyRecallIntegrityTest {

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
    @DisplayName("Từ chối tạo phiếu thu hồi nếu Bưu cục chưa được cấp phát thiết bị đó")
    void createRecall_ShouldFail_WhenPostOfficeHasNoAllocatedAsset() {
        SupplyItem item = SupplyItem.builder().id(10L).itemCode("VT_PRINT").itemName("Máy in nhiệt").unit("Chiếc").build();
        Warehouse po = Warehouse.builder().id(5L).name("Bưu cục Thanh Xuân").code("SPOKE_HN_TX").build();

        when(postOfficeRepository.findById(5L)).thenReturn(Optional.of(po));
        when(itemRepository.findById(10L)).thenReturn(Optional.of(item));
        when(postOfficeAssetRepository.findByPostOfficeIdAndSupplyItemId(5L, 10L)).thenReturn(Optional.empty());

        SupplyDto.CreateRecallRequest req = SupplyDto.CreateRecallRequest.builder()
                .postOfficeId(5L)
                .targetWarehouseId(1L)
                .items(List.of(SupplyDto.RecallItemRequest.builder()
                        .supplyItemId(10L).quantity(1).damageDescription("Hỏng đầu in").build()))
                .build();

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> supplyService.createRecallTicket(req, 1L));
        assertTrue(ex.getMessage().contains("không có thiết bị"));
        verify(recallRepository, never()).save(any());
    }

    @Test
    @DisplayName("Từ chối tạo phiếu thu hồi nếu số lượng báo hỏng vượt quá số lượng đang cấp phát")
    void createRecall_ShouldFail_WhenQuantityExceedsAllocatedAsset() {
        SupplyItem item = SupplyItem.builder().id(10L).itemCode("VT_CAN").itemName("Cân điện tử 100kg").unit("Chiếc").build();
        Warehouse po = Warehouse.builder().id(2L).name("Bưu cục Cầu Giấy").code("SPOKE_HN_CG").build();
        PostOfficeSupplyInventory asset = PostOfficeSupplyInventory.builder()
                .id(1L).postOfficeId(2L).postOfficeName("Bưu cục Cầu Giấy").supplyItem(item).quantity(2).build();

        when(postOfficeRepository.findById(2L)).thenReturn(Optional.of(po));
        when(itemRepository.findById(10L)).thenReturn(Optional.of(item));
        when(postOfficeAssetRepository.findByPostOfficeIdAndSupplyItemId(2L, 10L)).thenReturn(Optional.of(asset));

        SupplyDto.CreateRecallRequest req = SupplyDto.CreateRecallRequest.builder()
                .postOfficeId(2L)
                .targetWarehouseId(1L)
                .items(List.of(SupplyDto.RecallItemRequest.builder()
                        .supplyItemId(10L).quantity(3).damageDescription("Lỗi cảm biến").build()))
                .build();

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> supplyService.createRecallTicket(req, 1L));
        assertTrue(ex.getMessage().contains("chỉ được cấp phát 2"));
        verify(recallRepository, never()).save(any());
    }

    @Test
    @DisplayName("Xác nhận thu hồi thành công phải cộng tồn kho hỏng và TRỪ đúng số lượng tài sản của bưu cục")
    void resolveRecall_ShouldDeductPostOfficeAssetAndAddDamagedInventory() {
        SupplyWarehouse wh = SupplyWarehouse.builder().id(1L).name("Kho Vật Tư Tổng").code("KHO_MB").build();
        SupplyItem item = SupplyItem.builder().id(10L).itemCode("VT_CAN").itemName("Cân điện tử 100kg").unit("Chiếc").build();

        EquipmentRecallTicket ticket = EquipmentRecallTicket.builder()
                .id(99L)
                .ticketCode("TH_261201_9999")
                .postOfficeId(2L)
                .postOfficeName("Bưu cục Cầu Giấy")
                .targetWarehouseId(1L)
                .status("CHO_THU_HOI")
                .quantity(2)
                .build();
        EquipmentRecallItem recallItem = EquipmentRecallItem.builder()
                .id(1L).recallTicket(ticket).supplyItem(item).itemCode("VT_CAN").itemName("Cân điện tử 100kg").unit("Chiếc").quantity(2).build();
        ticket.setItems(List.of(recallItem));

        SupplyInventory whInv = SupplyInventory.builder().id(1L).warehouse(wh).item(item).quantity(10).damagedQuantity(1).build();
        PostOfficeSupplyInventory poAsset = PostOfficeSupplyInventory.builder()
                .id(1L).postOfficeId(2L).postOfficeName("Bưu cục Cầu Giấy").supplyItem(item).quantity(5).build();

        when(recallRepository.findById(99L)).thenReturn(Optional.of(ticket));
        when(warehouseRepository.findById(1L)).thenReturn(Optional.of(wh));
        when(inventoryRepository.findByWarehouseIdAndItemId(1L, 10L)).thenReturn(Optional.of(whInv));
        when(postOfficeAssetRepository.findByPostOfficeIdAndSupplyItemId(2L, 10L)).thenReturn(Optional.of(poAsset));
        when(recallRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        SupplyDto.ResolveRecallRequest resolveReq = SupplyDto.ResolveRecallRequest.builder()
                .targetWarehouseId(1L)
                .resolutionNotes("Đã tiếp nhận về kho kiểm tra")
                .build();

        SupplyDto.RecallTicketResponse resp = supplyService.resolveRecallTicket(99L, resolveReq, 1L);

        assertEquals("DA_THU_HOI", resp.getStatus());
        assertEquals(3, whInv.getDamagedQuantity()); // 1 + 2 = 3
        assertEquals(3, poAsset.getQuantity());      // 5 - 2 = 3
        verify(postOfficeAssetRepository).save(poAsset);
        verify(inventoryRepository).save(whInv);
        verify(redisService).evictSupplyCache();
    }

    @Test
    @DisplayName("Từ chối xác nhận thu hồi nếu tài sản thực tế tại bưu cục không đủ để trừ")
    void resolveRecall_ShouldThrow_WhenPostOfficeAssetInsufficient() {
        SupplyWarehouse wh = SupplyWarehouse.builder().id(1L).name("Kho Vật Tư Tổng").code("KHO_MB").build();
        SupplyItem item = SupplyItem.builder().id(10L).itemCode("VT_CAN").itemName("Cân điện tử 100kg").unit("Chiếc").build();

        EquipmentRecallTicket ticket = EquipmentRecallTicket.builder()
                .id(100L).ticketCode("TH_261201_8888").postOfficeId(2L).postOfficeName("Bưu cục Cầu Giấy")
                .targetWarehouseId(1L).status("CHO_THU_HOI").quantity(4).build();
        ticket.setItems(List.of(EquipmentRecallItem.builder()
                .id(2L).recallTicket(ticket).supplyItem(item).itemName("Cân điện tử 100kg").unit("Chiếc").quantity(4).build()));

        PostOfficeSupplyInventory poAsset = PostOfficeSupplyInventory.builder()
                .id(1L).postOfficeId(2L).postOfficeName("Bưu cục Cầu Giấy").supplyItem(item).quantity(1).build();

        when(recallRepository.findById(100L)).thenReturn(Optional.of(ticket));
        when(warehouseRepository.findById(1L)).thenReturn(Optional.of(wh));
        when(inventoryRepository.findByWarehouseIdAndItemId(1L, 10L)).thenReturn(Optional.empty());
        when(postOfficeAssetRepository.findByPostOfficeIdAndSupplyItemId(2L, 10L)).thenReturn(Optional.of(poAsset));

        SupplyDto.ResolveRecallRequest resolveReq = SupplyDto.ResolveRecallRequest.builder()
                .targetWarehouseId(1L).resolutionNotes("Thu hồi").build();

        IllegalStateException ex = assertThrows(IllegalStateException.class,
                () -> supplyService.resolveRecallTicket(100L, resolveReq, 1L));
        assertTrue(ex.getMessage().contains("không đủ để trừ 4"));
        verify(postOfficeAssetRepository, never()).save(any());
    }

    @Test
    @DisplayName("Xác nhận nhận phiếu xuất phải luôn đồng bộ tên/mã chuẩn từ bảng Warehouse theo targetPostOfficeId")
    void confirmReceived_ShouldResolveCanonicalPostOfficeNameFromRepository() {
        SupplyWarehouse wh = SupplyWarehouse.builder().id(1L).name("Kho Tổng Miền Bắc").code("KVT_HN_01").build();
        SupplyItem item = SupplyItem.builder().id(10L).itemCode("VT_CAN").itemName("Cân điện tử 100kg").unit("Chiếc").category("EQUIPMENT").build();
        Warehouse canonicalPo = Warehouse.builder().id(4L).code("SPOKE_HN_CG").name("Bưu cục Cầu Giấy").type("SPOKE_POST_OFFICE").build();

        SupplyTicket ticket = SupplyTicket.builder()
                .id(55L)
                .ticketCode("PX_VT_TEST_01")
                .ticketType("EXPORT")
                .warehouse(wh)
                .targetPostOfficeId(4L)
                .targetPostOfficeName("Tên Bị Lệch Trước Đó")
                .status("CHO_XAC_NHAN")
                .totalQuantity(2)
                .build();
        ticket.setItems(List.of(SupplyTicketItem.builder()
                .id(1L).ticket(ticket).item(item).itemCode("VT_CAN").itemName("Cân điện tử 100kg").unit("Chiếc").quantity(2).build()));

        SupplyInventory whInv = SupplyInventory.builder().id(1L).warehouse(wh).item(item).quantity(10).damagedQuantity(0).build();
        PostOfficeSupplyInventory savedPoAsset = PostOfficeSupplyInventory.builder()
                .postOfficeId(4L).postOfficeCode("SPOKE_HN_CG").postOfficeName("Bưu cục Cầu Giấy").postOfficeType("SPOKE_POST_OFFICE")
                .supplyItem(item).quantity(0).build();

        when(ticketRepository.findById(55L)).thenReturn(Optional.of(ticket));
        when(postOfficeRepository.findById(4L)).thenReturn(Optional.of(canonicalPo));
        when(inventoryRepository.findByWarehouseIdAndItemId(1L, 10L)).thenReturn(Optional.of(whInv));
        when(postOfficeAssetRepository.findByPostOfficeIdAndSupplyItemId(4L, 10L)).thenReturn(Optional.of(savedPoAsset));
        when(ticketRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        SupplyDto.SupplyTicketResponse resp = supplyService.confirmReceivedTicket(55L, new SupplyDto.ConfirmReceivedTicketRequest(), 1L);

        assertEquals("COMPLETED", resp.getStatus());
        assertEquals("Bưu cục Cầu Giấy", resp.getTargetPostOfficeName());
        assertEquals(8, whInv.getQuantity());
        assertEquals(2, savedPoAsset.getQuantity());
        assertEquals("Bưu cục Cầu Giấy", savedPoAsset.getPostOfficeName());
        assertEquals("SPOKE_HN_CG", savedPoAsset.getPostOfficeCode());
        verify(postOfficeAssetRepository).save(savedPoAsset);
    }
}
