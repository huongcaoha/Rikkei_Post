package vn.rikkei.post.controller;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.wms.SmartSortingResponse;
import vn.rikkei.post.entity.Order;
import vn.rikkei.post.entity.Province;
import vn.rikkei.post.entity.Warehouse;
import vn.rikkei.post.repository.OrderRepository;
import vn.rikkei.post.repository.ProvinceRepository;
import vn.rikkei.post.repository.WarehouseRepository;

import java.util.List;
import java.util.Optional;

@RestController
@RequestMapping("/api/v1/wms/sorting")
@RequiredArgsConstructor
@Slf4j
@PreAuthorize("hasAnyRole('ADMIN', 'BRANCH_MANAGER', 'POST_OFFICE_MANAGER', 'WAREHOUSE_STAFF', 'DISPATCHER')")
public class WmsSortingController {

    private static final String WH_TYPE_SPOKE = "SPOKE_POST_OFFICE";

    private final OrderRepository orderRepository;
    private final WarehouseRepository warehouseRepository;
    private final ProvinceRepository provinceRepository;

    @GetMapping("/classify")
    public ResponseEntity<ApiResponse<SmartSortingResponse>> classifyOrder(@RequestParam String trackingCode) {
        final String cleanCode = trackingCode != null ? trackingCode.trim().toUpperCase() : "";
        Order order = orderRepository.findByTrackingCode(cleanCode)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn hàng với mã vận đơn: " + cleanCode));

        if ("INSTANT".equalsIgnoreCase(order.getServiceType())) {
            throw new IllegalStateException("Đơn hàng Hỏa tốc (INSTANT) được giao trực tiếp bởi Tài xế Hỏa tốc, không qua phân loại bưu cục!");
        }

        String provName = resolveProvinceName(order.getReceiverProvinceId(), "Hà Nội");
        String senderProvName = resolveProvinceName(order.getSenderProvinceId(), null);

        Warehouse destPostOffice = resolveDestinationPostOffice(order);
        String binCode = "LỒNG-" + (destPostOffice != null ? destPostOffice.getCode() : "CHUNG");
        String poName = destPostOffice != null ? destPostOffice.getName() : null;
        String zoneName = (provName != null ? provName.toUpperCase() : "VIỆT NAM") + " - " + (poName != null ? poName : "BƯU CỤC PHÁT");
        String suggestedAction = "Phân loại vào " + binCode + " (Chuyển tiếp tới " + (poName != null ? poName : "bưu cục giao") + ")";

        Double recLat = order.getReceiverLat() != null ? order.getReceiverLat() : getPoLat(destPostOffice);
        Double recLng = order.getReceiverLng() != null ? order.getReceiverLng() : getPoLng(destPostOffice);

        SmartSortingResponse response = SmartSortingResponse.builder()
                .trackingCode(order.getTrackingCode())
                .itemName(order.getItemName())
                .actualWeightGram(order.getActualWeightGram())
                .billableWeightGram(order.getBillableWeightGram())
                .codAmount(order.getCodAmount())
                .serviceType(order.getServiceType())
                .currentStatus(order.getCurrentStatus())
                .routingCode(order.getRoutingCode())
                .senderName(order.getSenderName())
                .senderPhone(order.getSenderPhone())
                .senderAddress(order.getSenderAddress())
                .senderProvinceName(senderProvName)
                .receiverName(order.getReceiverName())
                .receiverPhone(order.getReceiverPhone())
                .receiverAddress(order.getReceiverAddress())
                .receiverProvinceId(order.getReceiverProvinceId())
                .receiverProvinceName(provName)
                .receiverWardName(order.getReceiverWardName())
                .receiverLat(recLat)
                .receiverLng(recLng)
                .destinationPostOfficeId(destPostOffice != null ? destPostOffice.getId() : null)
                .destinationPostOfficeCode(destPostOffice != null ? destPostOffice.getCode() : null)
                .destinationPostOfficeName(poName)
                .destinationPostOfficeAddress(destPostOffice != null ? destPostOffice.getAddress() : null)
                .destinationPostOfficeLat(getPoLat(destPostOffice) != null ? getPoLat(destPostOffice) : 21.0285)
                .destinationPostOfficeLng(getPoLng(destPostOffice) != null ? getPoLng(destPostOffice) : 105.8542)
                .sortingZone(zoneName)
                .suggestedBinCode(binCode)
                .suggestedAction(suggestedAction)
                .build();

        log.info("Phân loại đơn hàng {} -> Đích phát: {} ({})", cleanCode, poName, binCode);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    private String resolveProvinceName(Integer provinceId, String defaultVal) {
        if (provinceId == null) {
            return defaultVal;
        }
        return provinceRepository.findById(provinceId)
                .map(Province::getName)
                .orElse(defaultVal);
    }

    private Double getPoLat(Warehouse wh) {
        return wh != null ? wh.getLatitude() : null;
    }

    private Double getPoLng(Warehouse wh) {
        return wh != null ? wh.getLongitude() : null;
    }

    private Warehouse resolveDestinationPostOffice(Order order) {
        List<Warehouse> warehouses = warehouseRepository.findAll();
        Warehouse byDistrictKeyword = matchWarehouseByDistrictKeyword(order, warehouses);
        if (byDistrictKeyword != null) {
            return byDistrictKeyword;
        }

        if (order.getAssignedPostOfficeId() != null) {
            Warehouse assignedWh = warehouseRepository.findById(order.getAssignedPostOfficeId()).orElse(null);
            if (assignedWh != null && WH_TYPE_SPOKE.equalsIgnoreCase(assignedWh.getType())) {
                return assignedWh;
            }
        }

        if (order.getReceiverProvinceId() != null) {
            Optional<Warehouse> provSpoke = warehouses.stream()
                    .filter(w -> order.getReceiverProvinceId().equals(w.getProvinceId())
                            && WH_TYPE_SPOKE.equalsIgnoreCase(w.getType()))
                    .findFirst();
            if (provSpoke.isPresent()) {
                return provSpoke.get();
            }
        }

        return warehouses.stream()
                .filter(w -> WH_TYPE_SPOKE.equalsIgnoreCase(w.getType()))
                .findFirst()
                .orElse(warehouses.isEmpty() ? null : warehouses.get(0));
    }

    private Warehouse matchWarehouseByDistrictKeyword(Order order, List<Warehouse> warehouses) {
        String recAddr = (order.getReceiverAddress() != null ? order.getReceiverAddress() : "")
                + " " + (order.getReceiverWardName() != null ? order.getReceiverWardName() : "");
        String lowerAddr = recAddr.toLowerCase();

        if (lowerAddr.contains("hoài đức") || lowerAddr.contains("hoai duc")) {
            return findFirstByCodeKeyword(warehouses, "HOAIDUC");
        }
        if (lowerAddr.contains("hai bà trưng") || lowerAddr.contains("hai ba trung")) {
            return findFirstByCodeKeyword(warehouses, "HBT");
        }
        if (lowerAddr.contains("cầu giấy") || lowerAddr.contains("cau giay")
                || lowerAddr.contains("duy tân") || lowerAddr.contains("dịch vọng")) {
            return warehouses.stream()
                    .filter(w -> w.getCode() != null && (w.getCode().toUpperCase().contains("CG")
                            || w.getName().toLowerCase().contains("cầu giấy")))
                    .findFirst().orElse(null);
        }
        return null;
    }

    private Warehouse findFirstByCodeKeyword(List<Warehouse> warehouses, String codeKeyword) {
        return warehouses.stream()
                .filter(w -> w.getCode() != null && w.getCode().toUpperCase().contains(codeKeyword))
                .findFirst().orElse(null);
    }
}
