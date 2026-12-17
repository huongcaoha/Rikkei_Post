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

type RolesInput = string[] | { roles?: string[] } | null | undefined;

function extractRoles(input: RolesInput): string[] {
  if (!input) return [];
  if (Array.isArray(input)) return input;
  return Array.isArray(input.roles) ? input.roles : [];
}

function hasAnyRole(input: RolesInput, allowed: readonly string[]): boolean {
  const roles = extractRoles(input);
  return allowed.some((r) => roles.includes(r));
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
    hasRole('ROLE_SECURITY_GUARD') ||
    hasRole('ROLE_SECURITY');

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

export function canCreateDispatch(userOrRoles: RolesInput): boolean {
  return hasAnyRole(userOrRoles, [
    'ROLE_ADMIN',
    'ROLE_BRANCH_MANAGER',
    'ROLE_POST_OFFICE_MANAGER',
    'ROLE_DISPATCHER',
  ]);
}

export function canManageStaffList(userOrRoles: RolesInput): boolean {
  return hasAnyRole(userOrRoles, [
    'ROLE_ADMIN',
    'ROLE_BRANCH_MANAGER',
    'ROLE_POST_OFFICE_MANAGER',
  ]);
}

export function canAssignTruckDriver(userOrRoles: RolesInput): boolean {
  return hasAnyRole(userOrRoles, [
    'ROLE_ADMIN',
    'ROLE_BRANCH_MANAGER',
    'ROLE_POST_OFFICE_MANAGER',
    'ROLE_DISPATCHER',
  ]);
}

export function canCreateVoucher(userOrRoles: RolesInput): boolean {
  return hasAnyRole(userOrRoles, [
    'ROLE_ADMIN',
    'ROLE_ACCOUNTANT',
    'ROLE_BRANCH_MANAGER',
    'ROLE_POST_OFFICE_MANAGER',
    'ROLE_INVENTORY_MANAGER',
    'ROLE_WAREHOUSE_STAFF',
  ]);
}

export function canAccessHubPayroll(userOrRoles: RolesInput): boolean {
  return hasAnyRole(userOrRoles, [
    'ROLE_ADMIN',
    'ROLE_ACCOUNTANT',
    'ROLE_BRANCH_MANAGER',
    'ROLE_POST_OFFICE_MANAGER',
  ]);
}

export function canInboundOrder(userOrRoles: RolesInput): boolean {
  return hasAnyRole(userOrRoles, [
    'ROLE_ADMIN',
    'ROLE_BRANCH_MANAGER',
    'ROLE_POST_OFFICE_MANAGER',
    'ROLE_WAREHOUSE_STAFF',
    'ROLE_DISPATCHER',
  ]);
}

export function canHubScanInboundBag(userOrRoles: RolesInput): boolean {
  return hasAnyRole(userOrRoles, [
    'ROLE_ADMIN',
    'ROLE_BRANCH_MANAGER',
    'ROLE_POST_OFFICE_MANAGER',
    'ROLE_WAREHOUSE_STAFF',
    'ROLE_DISPATCHER',
  ]);
}

export function canOptimizeVrpRoute(userOrRoles: RolesInput): boolean {
  return hasAnyRole(userOrRoles, [
    'ROLE_ADMIN',
    'ROLE_BRANCH_MANAGER',
    'ROLE_POST_OFFICE_MANAGER',
    'ROLE_DISPATCHER',
    'ROLE_SHIPPER',
  ]);
}

export function canManageRoutes(userOrRoles: RolesInput): boolean {
  return hasAnyRole(userOrRoles, [
    'ROLE_ADMIN',
    'ROLE_BRANCH_MANAGER',
    'ROLE_POST_OFFICE_MANAGER',
    'ROLE_DISPATCHER',
  ]);
}

export function canRunSmartDispatch(userOrRoles: RolesInput): boolean {
  return hasAnyRole(userOrRoles, [
    'ROLE_ADMIN',
    'ROLE_BRANCH_MANAGER',
    'ROLE_POST_OFFICE_MANAGER',
  ]);
}

export function isPureBackofficeOrderHidden(userOrRoles: RolesInput): boolean {
  const roles = extractRoles(userOrRoles);
  if (roles.length === 0) return false;
  const flags = deriveRoleFlags(roles);
  const hasOrderRole =
    flags.isAdmin ||
    flags.isManagerOrWarehouse ||
    flags.isShipper ||
    flags.isDriver ||
    roles.includes('ROLE_MERCHANT') ||
    roles.includes('ROLE_CUSTOMER');
  if (hasOrderRole) return false;
  return flags.isAccountant || flags.isInventoryManager;
}
