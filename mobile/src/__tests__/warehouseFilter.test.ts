import { filterDestinationWarehouses, resolveOriginWarehouse } from '../utils/warehouseFilter';
import { Warehouse } from '../types';

function makeWarehouses(count: number): Warehouse[] {
  const list: Warehouse[] = [];
  for (let i = 1; i <= count; i++) {
    list.push({
      id: i,
      code: `WH-${String(i).padStart(3, '0')}`,
      name: i === 150 ? 'Bưu cục Cầu Giấy' : `Kho Trung Chuyển Số ${i}`,
      type: i % 5 === 0 ? 'HUB' : 'POST_OFFICE',
      provinceId: i % 2 === 0 ? 79 : 1,
      address: i === 150 ? '123 Xuân Thủy, Cầu Giấy, Hà Nội' : `Số ${i} Đường Logistics`,
      latitude: 21.0,
      longitude: 105.8,
      isActive: i !== 200,
    });
  }
  return list;
}

describe('warehouseFilter for WMS MasterBag creation', () => {
  const warehouses = makeWarehouses(205);

  it('locks origin warehouse to user.assignedPostOfficeId when present', () => {
    const res = resolveOriginWarehouse({ assignedPostOfficeId: 150, managedProvinceId: 1 }, warehouses);
    expect(res).toEqual({ defaultId: 150, locked: true });
  });

  it('allows unlocked selection with province default when user has no assignedPostOfficeId', () => {
    const res = resolveOriginWarehouse({ managedProvinceId: 79 }, warehouses);
    expect(res.locked).toBe(false);
    expect(res.defaultId).toBe(2);
  });

  it('filters 200+ warehouses accurately with Vietnamese accent-insensitive search and excludes origin & inactive', () => {
    const byName = filterDestinationWarehouses(warehouses, 1, 'cau giay');
    expect(byName.map((w) => w.id)).toEqual([150]);

    const byCode = filterDestinationWarehouses(warehouses, 1, 'WH-099');
    expect(byCode.map((w) => w.id)).toEqual([99]);

    const excludeOriginAndInactive = filterDestinationWarehouses(warehouses, 150, '');
    expect(excludeOriginAndInactive.some((w) => w.id === 150)).toBe(false);
    expect(excludeOriginAndInactive.some((w) => w.id === 200)).toBe(false);
  });
});
