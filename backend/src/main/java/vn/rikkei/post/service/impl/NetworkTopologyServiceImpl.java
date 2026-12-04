package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.rikkei.post.dto.network.*;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.service.NetworkTopologyService;

import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class NetworkTopologyServiceImpl implements NetworkTopologyService {

    private static final String WH_TYPE_REGIONAL_HUB = "REGIONAL_HUB";
    private static final String STATUS_IN_TRANSIT = "IN_TRANSIT";

    private final WarehouseRepository warehouseRepository;
    private final ProvinceRepository provinceRepository;
    private final TruckRepository truckRepository;
    private final MasterBagRepository masterBagRepository;
    private final DispatchOrderRepository dispatchOrderRepository;

    @Override
    @Cacheable(value = "network:topology", key = "'all'")
    public NetworkTopologyResponse getNetworkTopology() {
        List<Warehouse> allWarehouses = warehouseRepository.findAll();
        Map<Integer, String> provinceNameMap = provinceRepository.findAll().stream()
                .collect(Collectors.toMap(Province::getId, Province::getName, (p1, p2) -> p1));

        List<Truck> allTrucks = truckRepository.findAll();
        List<MasterBag> allBags = masterBagRepository.findAllByOrderByCreatedAtDesc();
        List<DispatchOrder> allDispatches = dispatchOrderRepository.findAllByOrderByCreatedAtDesc();

        // 1. Phân loại các kho
        List<Warehouse> regionalHubs = allWarehouses.stream()
                .filter(w -> WH_TYPE_REGIONAL_HUB.equalsIgnoreCase(w.getType()))
                .toList();

        List<Warehouse> provincialHubs = allWarehouses.stream()
                .filter(w -> "HUB".equalsIgnoreCase(w.getType()))
                .toList();

        List<Warehouse> spokeOffices = allWarehouses.stream()
                .filter(w -> !WH_TYPE_REGIONAL_HUB.equalsIgnoreCase(w.getType()) && !"HUB".equalsIgnoreCase(w.getType()))
                .toList();

        List<NetworkTopologyNodeResponse> nodes = allWarehouses.stream()
                .map(wh -> toTopologyNode(wh, provinceNameMap, allTrucks, allBags, allDispatches))
                .toList();

        List<NetworkTopologyLinkResponse> links = buildTopologyLinks(regionalHubs, provincialHubs, spokeOffices, allDispatches);
        List<NetworkActiveTruckResponse> activeTrucks = allTrucks.stream()
                .map(this::toActiveTruckResponse)
                .toList();

        int bagsInTransit = (int) allBags.stream().filter(b -> STATUS_IN_TRANSIT.equalsIgnoreCase(b.getStatus())).count();
        int operationalTrucks = (int) allTrucks.stream().filter(t -> !"MAINTENANCE".equalsIgnoreCase(t.getStatus())).count();

        return NetworkTopologyResponse.builder()
                .nodes(nodes)
                .links(links)
                .activeTrucks(activeTrucks)
                .totalRegionalHubs(regionalHubs.size())
                .totalHubs(provincialHubs.size())
                .totalSpokes(spokeOffices.size())
                .totalLinks(links.size())
                .totalActiveTrucks(operationalTrucks)
                .totalBagsInTransit(bagsInTransit)
                .build();
    }

    private NetworkTopologyNodeResponse toTopologyNode(
            Warehouse wh,
            Map<Integer, String> provinceNameMap,
            List<Truck> allTrucks,
            List<MasterBag> allBags,
            List<DispatchOrder> allDispatches
    ) {
        String typeDesc = switch (wh.getType()) {
            case WH_TYPE_REGIONAL_HUB -> "Tổng kho Trung chuyển Khu vực / Miền";
            case "HUB" -> "Trung tâm Chia chọn Hub Tỉnh";
            default -> "Bưu cục Giao dịch & Phát chặng cuối (Spoke)";
        };
        long availableTrucks = allTrucks.stream()
                .filter(t -> t.getCurrentWarehouse() != null && t.getCurrentWarehouse().getId().equals(wh.getId()))
                .filter(t -> "AT_WAREHOUSE".equalsIgnoreCase(t.getStatus()))
                .count();
        long pendingBags = allBags.stream()
                .filter(b -> b.getOriginWarehouse() != null && b.getOriginWarehouse().getId().equals(wh.getId()))
                .filter(b -> "OPEN".equalsIgnoreCase(b.getStatus())
                        || "SEALED".equalsIgnoreCase(b.getStatus())
                        || "ASSIGNED_TO_DRIVER".equalsIgnoreCase(b.getStatus()))
                .count();
        long incomingDispatches = allDispatches.stream()
                .filter(d -> d.getDestWarehouse() != null && d.getDestWarehouse().getId().equals(wh.getId()))
                .filter(d -> "IN_TRANSIT".equalsIgnoreCase(d.getStatus()))
                .count();

        return NetworkTopologyNodeResponse.builder()
                .id(wh.getId())
                .code(wh.getCode())
                .name(wh.getName())
                .type(wh.getType())
                .typeDescription(typeDesc)
                .provinceId(wh.getProvinceId())
                .provinceName(provinceNameMap.getOrDefault(wh.getProvinceId(), "Toàn quốc"))
                .districtId(wh.getDistrictId())
                .address(wh.getAddress())
                .latitude(wh.getLatitude())
                .longitude(wh.getLongitude())
                .capacityPackages(wh.getCapacityPackages() != null ? wh.getCapacityPackages() : 50000)
                .availableTrucksCount(availableTrucks)
                .pendingBagsCount(pendingBags)
                .incomingDispatchesCount(incomingDispatches)
                .isActive(wh.getIsActive())
                .build();
    }

    private List<NetworkTopologyLinkResponse> buildTopologyLinks(
            List<Warehouse> regionalHubs,
            List<Warehouse> provincialHubs,
            List<Warehouse> spokeOffices,
            List<DispatchOrder> allDispatches
    ) {
        List<NetworkTopologyLinkResponse> links = new ArrayList<>();

        for (int i = 0; i < regionalHubs.size(); i++) {
            for (int j = i + 1; j < regionalHubs.size(); j++) {
                Warehouse r1 = regionalHubs.get(i);
                Warehouse r2 = regionalHubs.get(j);
                links.add(buildTopologyLink(
                        "LINK_REG_", r1, r2, "REGIONAL_BACKBONE",
                        "Tuyến vận tải đường trục liên miền: ", allDispatches));
            }
        }

        for (Warehouse hub : provincialHubs) {
            Warehouse closestRegional = findClosestWarehouse(hub, regionalHubs);
            if (closestRegional != null) {
                links.add(buildTopologyLink(
                        "LINK_FEEDER_", closestRegional, hub, "FEEDER_HUB",
                        "Tuyến trung chuyển phân vùng: ", allDispatches));
            }
        }

        List<Warehouse> hubCandidates = !provincialHubs.isEmpty() ? provincialHubs : regionalHubs;
        for (Warehouse spoke : spokeOffices) {
            Warehouse assignedHub = findSpokeHub(spoke, hubCandidates);
            if (assignedHub != null) {
                links.add(buildTopologyLink(
                        "LINK_SPOKE_", assignedHub, spoke, "LAST_MILE_SPOKE",
                        "Tuyến gom & phát chặng cuối: ", allDispatches));
            }
        }
        return links;
    }

    private Warehouse findSpokeHub(Warehouse spoke, List<Warehouse> hubCandidates) {
        return hubCandidates.stream()
                .filter(h -> h.getProvinceId() != null && h.getProvinceId().equals(spoke.getProvinceId()))
                .findFirst()
                .orElseGet(() -> findClosestWarehouse(spoke, hubCandidates));
    }

    private NetworkTopologyLinkResponse buildTopologyLink(
            String idPrefix,
            Warehouse from,
            Warehouse to,
            String linkType,
            String descPrefix,
            List<DispatchOrder> allDispatches
    ) {
        double dist = haversine(from.getLatitude(), from.getLongitude(), to.getLatitude(), to.getLongitude());
        int activeTransits = countActiveTransitsBetween(allDispatches, from.getId(), to.getId());
        return NetworkTopologyLinkResponse.builder()
                .id(idPrefix + from.getId() + "_" + to.getId())
                .fromWarehouseId(from.getId())
                .fromWarehouseName(from.getName())
                .fromWarehouseCode(from.getCode())
                .fromLat(from.getLatitude())
                .fromLng(from.getLongitude())
                .toWarehouseId(to.getId())
                .toWarehouseName(to.getName())
                .toWarehouseCode(to.getCode())
                .toLat(to.getLatitude())
                .toLng(to.getLongitude())
                .linkType(linkType)
                .linkDescription(descPrefix + from.getName() + " ↔ " + to.getName())
                .distanceKm(Math.round(dist * 10.0) / 10.0)
                .activeTransitsCount(activeTransits)
                .build();
    }

    private NetworkActiveTruckResponse toActiveTruckResponse(Truck t) {
        Warehouse wh = t.getCurrentWarehouse();
        Double lat = wh != null ? wh.getLatitude() : 21.0285;
        Double lng = wh != null ? wh.getLongitude() : 105.8542;
        String whName = wh != null ? wh.getName() : "Đang di chuyển trên đường";
        return NetworkActiveTruckResponse.builder()
                .id(t.getId())
                .licensePlate(t.getLicensePlate())
                .truckType(t.getTruckType())
                .payloadKg(t.getPayloadKg())
                .status(t.getStatus())
                .driverName(t.getCurrentDriverName() != null ? t.getCurrentDriverName() : "Chưa có tài xế")
                .driverPhone(t.getCurrentDriverPhone())
                .currentWarehouseId(wh != null ? wh.getId() : null)
                .currentWarehouseName(whName)
                .latitude(lat)
                .longitude(lng)
                .build();
    }

    private Warehouse findClosestWarehouse(Warehouse source, List<Warehouse> candidates) {
        if (candidates == null || candidates.isEmpty()) return null;

        Warehouse closest = null;
        double minDist = Double.MAX_VALUE;

        for (Warehouse candidate : candidates) {
            if (candidate.getId().equals(source.getId())) continue;
            double dist = haversine(source.getLatitude(), source.getLongitude(), candidate.getLatitude(), candidate.getLongitude());
            if (dist < minDist) {
                minDist = dist;
                closest = candidate;
            }
        }
        return closest;
    }

    private int countActiveTransitsBetween(List<DispatchOrder> dispatches, Long wh1, Long wh2) {
        if (dispatches == null || wh1 == null || wh2 == null) return 0;
        return (int) dispatches.stream()
                .filter(d -> STATUS_IN_TRANSIT.equalsIgnoreCase(d.getStatus()))
                .filter(d -> d.getOriginWarehouse() != null && d.getDestWarehouse() != null)
                .filter(d -> (d.getOriginWarehouse().getId().equals(wh1) && d.getDestWarehouse().getId().equals(wh2))
                        || (d.getOriginWarehouse().getId().equals(wh2) && d.getDestWarehouse().getId().equals(wh1)))
                .count();
    }

    private double haversine(double lat1, double lon1, double lat2, double lon2) {
        final int R = 6371; // Bán kính Trái Đất (km)
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) *
                        Math.sin(dLon / 2) * Math.sin(dLon / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }
}
