import { UserInfo, Warehouse } from '../types';

export function stripVietnameseAccents(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

/**
 * Xác định kho xuất phát mặc định và trạng thái khóa theo tài khoản đang đăng nhập.
 * Nếu nhân viên/quản lý kho đã được gán bưu cục (`assignedPostOfficeId`), khóa cố định kho đó giống Web.
 */
export function resolveOriginWarehouse(
  user: Pick<UserInfo, 'assignedPostOfficeId' | 'managedProvinceId'> | null | undefined,
  warehouses: Warehouse[]
): { defaultId: number | null; locked: boolean } {
  if (user?.assignedPostOfficeId) {
    return { defaultId: user.assignedPostOfficeId, locked: true };
  }
  if (user?.managedProvinceId) {
    const byProvince = warehouses.find((w) => w.isActive !== false && w.provinceId === user.managedProvinceId);
    if (byProvince) {
      return { defaultId: byProvince.id, locked: false };
    }
  }
  const firstActive = warehouses.find((w) => w.isActive !== false) ?? warehouses[0];
  return { defaultId: firstActive ? firstActive.id : null, locked: false };
}

/**
 * Lọc danh sách kho đích theo từ khóa (hỗ trợ tìm không dấu theo tên, mã, địa chỉ, loại kho)
 * và loại bỏ kho xuất phát cũng như kho đang ngưng hoạt động.
 */
export function filterDestinationWarehouses(
  warehouses: Warehouse[],
  originWarehouseId: number | null | undefined,
  keyword: string
): Warehouse[] {
  const cleanKw = stripVietnameseAccents(keyword);
  return warehouses.filter((w) => {
    if (originWarehouseId && w.id === originWarehouseId) return false;
    if (w.isActive === false) return false;
    if (!cleanKw) return true;
    const haystack = stripVietnameseAccents(`${w.code || ''} ${w.name || ''} ${w.address || ''} ${w.type || ''}`);
    return haystack.includes(cleanKw);
  });
}
