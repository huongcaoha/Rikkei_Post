export interface RoleFlags {
  isShipper: boolean;
  isDriver: boolean;
  isAccountant: boolean;
  isInventoryManager: boolean;
  isAdmin: boolean;
  isManagerOrWarehouse: boolean;
  isInternalStaff: boolean;
  isMerchantOrCustomer: boolean;
}

export function deriveRoleFlags(roles: string[] = []): RoleFlags {
  const hasRole = (role: string) => roles.includes(role);
  const isShipper = hasRole('ROLE_SHIPPER');
  const isDriver = hasRole('ROLE_TRUCK_DRIVER');
  const isAccountant = hasRole('ROLE_ACCOUNTANT');
  const isInventoryManager = hasRole('ROLE_INVENTORY_MANAGER');
  const isAdmin = hasRole('ROLE_ADMIN');
  const isManagerOrWarehouse =
    isAdmin ||
    hasRole('ROLE_BRANCH_MANAGER') ||
    hasRole('ROLE_POST_OFFICE_MANAGER') ||
    hasRole('ROLE_WAREHOUSE_STAFF') ||
    hasRole('ROLE_DISPATCHER');
  const isInternalStaff =
    isShipper ||
    isDriver ||
    isAccountant ||
    isInventoryManager ||
    isManagerOrWarehouse ||
    hasRole('ROLE_SECURITY_GUARD');

  return {
    isShipper,
    isDriver,
    isAccountant,
    isInventoryManager,
    isAdmin,
    isManagerOrWarehouse,
    isInternalStaff,
    isMerchantOrCustomer: !isInternalStaff,
  };
}
