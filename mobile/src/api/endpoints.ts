import apiClient from './client';
import {
  AccountantDashboard,
  AccountantWithdrawalItem,
  AiChatResponsePayload,
  AssignBagDriverRequest,
  AttendanceRecord,
  AuthResponse,
  CarrierPartner,
  CarrierTrip,
  CashReconciliationResponse,
  CompleteDeliveryRequest,
  CompleteReturnRequest,
  CreateDispatchOrderRequest,
  CreateManifestRequest,
  CreateMasterBagRequest,
  CreateOrderRequest,
  CreateStaffRequest,
  DeliveryFailureRequest,
  DeliveryRoute,
  DispatchOrder,
  FaceProfile,
  LoginRequest,
  MasterBag,
  MerchantAddress,
  MerchantWallet,
  NotificationItem,
  Order,
  OrderTrackingLog,
  PaymentVoucher,
  PayrollRecord,
  PostDetail,
  PostSummary,
  PredictEtaPayload,
  PriceEstimate,
  PricingMatrixItem,
  Province,
  ReconciliationSheet,
  RegisterRequest,
  RoleOverviewResponse,
  ShipmentManifest,
  ShipperSummary,
  SmartSortingResponse,
  StaffUser,
  SupplyDashboardStats,
  SupplyInventoryDetail,
  SupplyItem,
  SupplyTicket,
  SupplyWarehouse,
  Truck,
  TruckDriverOption,
  UpdateDispatchStatusRequest,
  UpdateStaffRequest,
  UserInfo,
  VrpOptimizeResult,
  WalletTransaction,
  Warehouse,
  WithdrawalStatsResponse,
} from '../types';

export const authApi = {
  login: async (data: LoginRequest): Promise<AuthResponse> => {
    const res = await apiClient.post('/auth/login', data);
    return res.data.data;
  },
  register: async (data: RegisterRequest): Promise<AuthResponse> => {
    const res = await apiClient.post('/auth/register', data);
    return res.data.data;
  },
  verifyOtp: async (email: string, otp: string): Promise<AuthResponse> => {
    const res = await apiClient.post('/auth/verify-otp', { email, otp });
    return res.data.data;
  },
  resendOtp: async (email: string): Promise<void> => {
    await apiClient.post('/auth/resend-otp', { email });
  },
  refreshToken: async (refreshToken: string): Promise<AuthResponse> => {
    const res = await apiClient.post('/auth/refresh', { refreshToken });
    return res.data.data;
  },
  logout: async (refreshToken?: string | null): Promise<void> => {
    await apiClient.post('/auth/logout', refreshToken ? { refreshToken } : {});
  },
  getMe: async (): Promise<AuthResponse> => {
    const res = await apiClient.get('/auth/me');
    return res.data.data;
  },
};

export const dashboardApi = {
  getRoleOverview: async (startDate?: string, endDate?: string): Promise<RoleOverviewResponse> => {
    const res = await apiClient.get('/dashboard/overview', { params: { startDate, endDate } });
    return res.data.data;
  },
};

export const orderApi = {
  createOrder: async (data: CreateOrderRequest): Promise<Order> => {
    const res = await apiClient.post('/orders', data);
    return res.data.data;
  },
  createBatchOrders: async (orders: CreateOrderRequest[]): Promise<{ totalCreated?: number; failedCount?: number; message?: string }> => {
    const res = await apiClient.post('/orders/batch', { orders });
    return res.data.data;
  },
  getDefaultSenderAddress: async (): Promise<MerchantAddress | null> => {
    const res = await apiClient.get('/orders/default-sender-address');
    return res.data.data;
  },
  getMyOrders: async (
    page = 0,
    size = 15,
    status?: string,
    date?: string
  ): Promise<{ content: Order[]; totalElements: number }> => {
    const params: Record<string, any> = { page, size };
    if (status && status !== 'ALL') params.status = status;
    if (date) {
      params.startDate = date;
      params.endDate = date;
    }
    const res = await apiClient.get('/orders/merchant/my-orders', { params });
    return res.data.data;
  },
  getByTrackingCode: async (trackingCode: string): Promise<Order> => {
    const res = await apiClient.get(`/orders/${trackingCode}`);
    return res.data.data;
  },
  trackPublic: async (trackingCode: string): Promise<{ order: Order; timeline: OrderTrackingLog[]; routeWaypoints?: any[] }> => {
    const res = await apiClient.get(`/orders/track/${trackingCode}`);
    return res.data.data;
  },
};

export const pricingApi = {
  calculatePrice: async (data: {
    senderProvinceId: number;
    receiverProvinceId: number;
    actualWeightGram: number;
    lengthCm: number;
    widthCm: number;
    heightCm: number;
    itemValue?: number;
    codAmount?: number;
    serviceType?: string;
    pickupType?: string;
  }): Promise<PriceEstimate> => {
    const res = await apiClient.post('/pricing/calculate', data);
    return res.data.data;
  },
  getActivePricing: async (): Promise<PricingMatrixItem[]> => {
    const res = await apiClient.get('/pricing/matrix');
    return res.data.data;
  },
};

export const locationApi = {
  getProvinces: async (): Promise<Province[]> => {
    const res = await apiClient.get('/locations/provinces');
    return res.data.data;
  },
  getWardsByProvince: async (provinceId: number): Promise<string[]> => {
    const res = await apiClient.get(`/locations/provinces/${provinceId}/wards`);
    const raw = Array.isArray(res.data?.data) ? res.data.data : [];
    return raw
      .map((w: any) => (typeof w === 'string' ? w : w?.name))
      .filter((name: unknown): name is string => typeof name === 'string' && name.trim().length > 0);
  },
  getWarehouses: async (provinceId?: number): Promise<Warehouse[]> => {
    const res = await apiClient.get('/locations/warehouses', { params: provinceId ? { provinceId } : {} });
    return res.data.data;
  },
  getAllWarehouses: async (): Promise<Warehouse[]> => {
    const res = await apiClient.get('/locations/warehouses/all');
    return res.data.data;
  },
  toggleWarehouseStatus: async (id: number): Promise<Warehouse> => {
    const res = await apiClient.patch(`/locations/warehouses/${id}/toggle-status`);
    return res.data.data;
  },
};

export const shipperApi = {
  getMyTasks: async (category?: string, startDate?: string, endDate?: string): Promise<Order[]> => {
    const res = await apiClient.get('/shipper/tasks', { params: { category, startDate, endDate } });
    return res.data.data;
  },
  getSummary: async (startDate?: string, endDate?: string): Promise<ShipperSummary> => {
    const res = await apiClient.get('/shipper/summary', { params: { startDate, endDate } });
    return res.data.data;
  },
  scanPickup: async (trackingCode: string, shopShippingFeeConfirmed = false): Promise<Order> => {
    const res = await apiClient.post('/shipper/scan-pickup', { trackingCode, shopShippingFeeConfirmed });
    return res.data.data;
  },
  scanInbound: async (trackingCode: string, warehouseId?: number): Promise<Order> => {
    const res = await apiClient.post('/shipper/scan-inbound', { trackingCode, warehouseId });
    return res.data.data;
  },
  scanDelivery: async (trackingCode: string): Promise<Order> => {
    const res = await apiClient.post('/shipper/scan-delivery', { trackingCode });
    return res.data.data;
  },
  scanOutboundReturn: async (trackingCode: string): Promise<Order> => {
    const res = await apiClient.post('/shipper/scan-outbound-return', { trackingCode });
    return res.data.data;
  },
  completeDelivery: async (data: CompleteDeliveryRequest): Promise<Order> => {
    const res = await apiClient.post('/shipper/complete-delivery', data);
    return res.data.data;
  },
  completeReturn: async (data: CompleteReturnRequest): Promise<Order> => {
    const res = await apiClient.post('/shipper/complete-return', data);
    return res.data.data;
  },
  reportFailure: async (data: DeliveryFailureRequest): Promise<Order> => {
    const res = await apiClient.post('/shipper/report-failure', data);
    return res.data.data;
  },
  updateStatus: async (trackingCode: string, status: string, note?: string, cashConfirmed?: boolean): Promise<Order> => {
    const res = await apiClient.post('/shipper/update-status', { trackingCode, status, note, cashConfirmed });
    return res.data.data;
  },
  getCashReconciliation: async (startDate?: string, endDate?: string): Promise<CashReconciliationResponse> => {
    const res = await apiClient.get('/shipper/cash-reconciliation', { params: { startDate, endDate } });
    return res.data.data;
  },
  submitCash: async (payload: {
    amountSubmitted: number;
    shiftDate: string;
    paymentMethod: 'PAYOS' | 'CASH';
    notes?: string;
    returnUrl?: string;
    cancelUrl?: string;
  }) => {
    const res = await apiClient.post('/shipper/submit-cash', payload);
    return res.data.data;
  },
  getPostOfficeShippers: async (): Promise<Array<{ id: number; fullName: string; phoneNumber?: string; username: string }>> => {
    const res = await apiClient.get('/shipper/post-office-shippers');
    return res.data.data;
  },
  smartDispatch: async (trackingCode: string, shipperId?: number): Promise<Order> => {
    const res = await apiClient.post('/shipper/smart-dispatch', { trackingCode, shipperId });
    return res.data.data;
  },
  smartDispatchBatch: async (
    postOfficeId?: number
  ): Promise<{ totalEligible: number; successCount: number; failureCount: number; message: string }> => {
    const res = await apiClient.post('/shipper/smart-dispatch-batch', null, { params: { postOfficeId } });
    return res.data.data;
  },
};

export const mediaApi = {
  uploadImageUri: async (uri: string, category: 'pod' | 'signature' | 'return' | 'attendance' | 'mobile' = 'pod'): Promise<string> => {
    const formData = new FormData();
    const filename = uri.split('/').pop() || `${category}-${Date.now()}.jpg`;
    const match = /\.(\w+)$/.exec(filename);
    const mimeType = match ? `image/${match[1].toLowerCase() === 'jpg' ? 'jpeg' : match[1].toLowerCase()}` : 'image/jpeg';
    formData.append('file', {
      uri,
      name: filename,
      type: mimeType,
    } as any);
    const res = await apiClient.post(`/media/upload?category=${category}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data.url;
  },
};

export const notificationApi = {
  getMyNotifications: async (): Promise<NotificationItem[]> => {
    const res = await apiClient.get('/notifications');
    return res.data.data;
  },
  getUnreadCount: async (): Promise<number> => {
    const res = await apiClient.get('/notifications/unread-count');
    return res.data.data?.unreadCount || 0;
  },
  markAllAsRead: async (): Promise<void> => {
    await apiClient.put('/notifications/read-all');
  },
  registerDeviceToken: async (token: string, platform: 'ANDROID' | 'IOS', deviceId?: string): Promise<void> => {
    await apiClient.post('/notifications/device-token', { token, platform, deviceId });
  },
  unregisterDeviceToken: async (token: string): Promise<void> => {
    await apiClient.delete('/notifications/device-token', { params: { token } });
  },
};

export const billingApi = {
  getWallet: async (merchantId?: number): Promise<MerchantWallet> => {
    const res = await apiClient.get('/billing/wallet', { params: merchantId ? { merchantId } : {} });
    return res.data.data;
  },
  updateWalletBank: async (bankName: string, bankAccountNumber: string, bankAccountHolder: string): Promise<MerchantWallet> => {
    const res = await apiClient.put('/billing/wallet/bank', null, {
      params: { bankName, bankAccountNumber, bankAccountHolder },
    });
    return res.data.data;
  },
  requestWithdrawal: async (data: {
    amount: number;
    bankName?: string;
    bankAccountNumber?: string;
    bankAccountHolder?: string;
    notes?: string;
  }): Promise<WalletTransaction> => {
    const res = await apiClient.post('/billing/wallet/withdraw', data);
    return res.data.data;
  },
  getWalletTransactions: async (page = 0, size = 20): Promise<{ content: WalletTransaction[]; totalElements: number }> => {
    const res = await apiClient.get('/billing/wallet/transactions', { params: { page, size } });
    return res.data.data;
  },
  getReconciliationSheets: async (page = 0, size = 15, status?: string): Promise<{ content: ReconciliationSheet[]; totalElements: number }> => {
    const res = await apiClient.get('/billing/reconciliations', { params: { page, size, status } });
    return res.data.data;
  },
  getAccountantWithdrawals: async (params?: {
    day?: string;
    month?: number;
    year?: number;
    status?: string;
    search?: string;
    page?: number;
    size?: number;
  }): Promise<{ content: AccountantWithdrawalItem[]; totalElements: number }> => {
    const res = await apiClient.get('/billing/accountant/withdrawals', { params });
    return res.data.data;
  },
  getAccountantWithdrawalStats: async (params?: { date?: string; month?: number; year?: number }): Promise<WithdrawalStatsResponse> => {
    const res = await apiClient.get('/billing/accountant/withdrawals/stats', { params });
    return res.data.data;
  },
  updateWithdrawalStatus: async (id: number, status: string, auditNote?: string): Promise<AccountantWithdrawalItem> => {
    const res = await apiClient.patch(`/billing/accountant/withdrawals/${id}/status`, { status, auditNote });
    return res.data.data;
  },
};

// ==========================================
// PHASE 2 APIs: WMS, DISPATCH, TMS, TRUCKS, STAFF, ROUTES, AI VRP
// ==========================================

export const wmsApi = {
  classifyOrderForSorting: async (trackingCode: string): Promise<SmartSortingResponse> => {
    const res = await apiClient.get('/wms/sorting/classify', { params: { trackingCode } });
    return res.data.data;
  },
  getAllBags: async (): Promise<MasterBag[]> => {
    const res = await apiClient.get('/wms/bags');
    return res.data.data;
  },
  getBagsByWarehouse: async (warehouseId: number): Promise<MasterBag[]> => {
    const res = await apiClient.get(`/wms/bags/warehouse/${warehouseId}`);
    return res.data.data;
  },
  createBag: async (data: CreateMasterBagRequest): Promise<MasterBag> => {
    const res = await apiClient.post('/wms/bags', data);
    return res.data.data;
  },
  addItemToBag: async (bagId: number, trackingCode: string): Promise<MasterBag> => {
    const res = await apiClient.post(`/wms/bags/${bagId}/items`, { trackingCode });
    return res.data.data;
  },
  removeItemFromBag: async (bagId: number, trackingCode: string): Promise<MasterBag> => {
    const res = await apiClient.delete(`/wms/bags/${bagId}/items/${trackingCode}`);
    return res.data.data;
  },
  sealBag: async (bagId: number, sealNumber: string): Promise<MasterBag> => {
    const res = await apiClient.post(`/wms/bags/${bagId}/seal`, { sealNumber });
    return res.data.data;
  },
  unsealBag: async (bagId: number): Promise<MasterBag> => {
    const res = await apiClient.post(`/wms/bags/${bagId}/unseal`);
    return res.data.data;
  },
  assignDriver: async (bagId: number, data: AssignBagDriverRequest): Promise<MasterBag> => {
    const res = await apiClient.post(`/wms/bags/${bagId}/assign-driver`, data);
    return res.data.data;
  },
  driverScanTransit: async (bagCode: string): Promise<MasterBag> => {
    const res = await apiClient.post('/wms/bags/driver-scan-transit', { bagCode });
    return res.data.data;
  },
  hubScanInbound: async (bagCode: string, hubWarehouseId?: number): Promise<MasterBag> => {
    const res = await apiClient.post('/wms/bags/hub-scan-inbound', { bagCode, hubWarehouseId });
    return res.data.data;
  },
  getDriverTasks: async (driverId?: number): Promise<MasterBag[]> => {
    const res = await apiClient.get('/wms/bags/driver-tasks', { params: { driverId } });
    return res.data.data;
  },
};

export const dispatchApi = {
  getDispatchOrders: async (params?: { status?: string; originWarehouseId?: number; destWarehouseId?: number }): Promise<DispatchOrder[]> => {
    const res = await apiClient.get('/dispatch-orders', { params });
    return res.data.data;
  },
  createDispatchOrder: async (data: CreateDispatchOrderRequest): Promise<DispatchOrder> => {
    const res = await apiClient.post('/dispatch-orders', data);
    return res.data.data;
  },
  updateDispatchStatus: async (id: number, data: UpdateDispatchStatusRequest): Promise<DispatchOrder> => {
    const res = await apiClient.put(`/dispatch-orders/${id}/status`, data);
    return res.data.data;
  },
  loadBag: async (id: number, bagCode: string): Promise<DispatchOrder> => {
    const res = await apiClient.post(`/dispatch-orders/${id}/load-bag`, { bagCode });
    return res.data.data;
  },
  scanBagInbound: async (id: number, bagCode: string): Promise<DispatchOrder> => {
    const res = await apiClient.post(`/dispatch-orders/${id}/scan-bag`, { bagCode });
    return res.data.data;
  },
  getAvailableBags: async (originWarehouseId: number, destWarehouseId?: number): Promise<MasterBag[]> => {
    const res = await apiClient.get('/dispatch-orders/available-bags', {
      params: { originWarehouseId, destWarehouseId },
    });
    return res.data.data;
  },
};

export const tmsApi = {
  getAllManifests: async (): Promise<ShipmentManifest[]> => {
    const res = await apiClient.get('/tms/manifests');
    return res.data.data;
  },
  createManifest: async (data: CreateManifestRequest): Promise<ShipmentManifest> => {
    const res = await apiClient.post('/tms/manifests', data);
    return res.data.data;
  },
  loadBag: async (manifestId: number, bagCode: string): Promise<ShipmentManifest> => {
    const res = await apiClient.post(`/tms/manifests/${manifestId}/load-bag`, { bagCode });
    return res.data.data;
  },
  removeBag: async (manifestId: number, bagCode: string): Promise<ShipmentManifest> => {
    const res = await apiClient.delete(`/tms/manifests/${manifestId}/bags/${bagCode}`);
    return res.data.data;
  },
  dispatch: async (manifestId: number): Promise<ShipmentManifest> => {
    const res = await apiClient.post(`/tms/manifests/${manifestId}/dispatch`);
    return res.data.data;
  },
  arrive: async (manifestId: number): Promise<ShipmentManifest> => {
    const res = await apiClient.post(`/tms/manifests/${manifestId}/arrive`);
    return res.data.data;
  },
  complete: async (manifestId: number): Promise<ShipmentManifest> => {
    const res = await apiClient.post(`/tms/manifests/${manifestId}/complete`);
    return res.data.data;
  },
};

export const truckApi = {
  getTrucks: async (params?: { warehouseId?: number; status?: string }): Promise<Truck[]> => {
    const res = await apiClient.get('/trucks', { params });
    return res.data.data;
  },
  getTruckDrivers: async (): Promise<TruckDriverOption[]> => {
    const res = await apiClient.get('/trucks/drivers');
    return res.data.data;
  },
  updateStatus: async (id: number, status: string): Promise<Truck> => {
    const res = await apiClient.put(`/trucks/${id}/status`, { status });
    return res.data.data;
  },
  assignDriver: async (id: number, driverId: number): Promise<Truck> => {
    const res = await apiClient.post(`/trucks/${id}/assign-driver`, { driverId });
    return res.data.data;
  },
};

export const staffApi = {
  getStaffList: async (role?: string, provinceId?: number, postOfficeId?: number): Promise<StaffUser[]> => {
    const params: Record<string, any> = {};
    if (role && role !== 'ALL') params.role = role;
    if (provinceId) params.provinceId = provinceId;
    if (postOfficeId) params.postOfficeId = postOfficeId;
    const res = await apiClient.get('/management/staff', { params });
    return res.data.data;
  },
  getAssignableRoles: async (): Promise<string[]> => {
    const res = await apiClient.get('/management/staff/assignable-roles');
    return res.data.data;
  },
  createStaff: async (data: CreateStaffRequest): Promise<StaffUser> => {
    const res = await apiClient.post('/management/staff', data);
    return res.data.data;
  },
  updateStaff: async (id: number, data: UpdateStaffRequest): Promise<StaffUser> => {
    const res = await apiClient.put(`/management/staff/${id}`, data);
    return res.data.data;
  },
};

export const routeApi = {
  getRoutes: async (provinceId?: number, postOfficeId?: number, shipperId?: number, routeType?: string): Promise<DeliveryRoute[]> => {
    const params: Record<string, any> = {};
    if (provinceId) params.provinceId = provinceId;
    if (postOfficeId) params.postOfficeId = postOfficeId;
    if (shipperId) params.shipperId = shipperId;
    if (routeType && routeType !== 'ALL') params.routeType = routeType;
    const res = await apiClient.get('/routes', { params });
    return res.data.data;
  },
  assignShipper: async (routeId: number, shipperId: number): Promise<DeliveryRoute> => {
    const res = await apiClient.post(`/routes/${routeId}/assign-shipper`, null, { params: { shipperId } });
    return res.data.data;
  },
};

export const aiApi = {
  optimizeRoute: async (data: {
    trackingCodes?: string[];
    startLat?: number;
    startLng?: number;
    startAddress?: string;
    shipperId?: number;
    applyToShipper?: boolean;
  }): Promise<VrpOptimizeResult> => {
    const res = await apiClient.post('/ai/vrp/optimize', data);
    return res.data.data;
  },
  optimizeShipperRoute: async (shipperId: number, lat?: number, lng?: number, applySequence = true): Promise<VrpOptimizeResult> => {
    const res = await apiClient.post(`/ai/vrp/shipper/${shipperId}/optimize`, null, {
      params: { lat, lng, applySequence },
    });
    return res.data.data;
  },
  predictEta: async (senderProvinceId: number, receiverProvinceId: number, serviceType = 'STANDARD'): Promise<PredictEtaPayload> => {
    const res = await apiClient.post('/ai/predict-eta', {
      senderProvinceId,
      receiverProvinceId,
      serviceType,
    });
    return res.data.data;
  },
  chat: async (message: string, history?: Array<{ role: string; content: string }>): Promise<AiChatResponsePayload> => {
    const res = await apiClient.post('/ai/chat', { message, history });
    return res.data.data;
  },
};

// ==========================================
// PHASE 3 APIs: VOUCHERS, PAYROLL, ATTENDANCE
// ==========================================

export const voucherApi = {
  createVoucher: async (data: {
    voucherType: 'RECEIPT' | 'PAYMENT';
    category: string;
    amount: number;
    title?: string;
    description?: string;
    proofAttachmentUrl?: string;
  }): Promise<PaymentVoucher> => {
    const res = await apiClient.post('/vouchers', data);
    return res.data?.data ?? res.data;
  },
  getMyVouchers: async (params?: { voucherType?: string; status?: string }): Promise<PaymentVoucher[]> => {
    const res = await apiClient.get('/vouchers/my', { params });
    const d = res.data?.data ?? res.data;
    return Array.isArray(d) ? d : [];
  },
  getAllVouchers: async (params?: { voucherType?: string; status?: string }): Promise<PaymentVoucher[]> => {
    const res = await apiClient.get('/vouchers/all', { params });
    const d = res.data?.data ?? res.data;
    return Array.isArray(d) ? d : [];
  },
  approveVoucher: async (id: number, disbursementMethod?: string, notes?: string): Promise<PaymentVoucher> => {
    const res = await apiClient.put(`/vouchers/${id}/approve`, { disbursementMethod, notes });
    return res.data?.data ?? res.data;
  },
  rejectVoucher: async (id: number, rejectionReason: string): Promise<PaymentVoucher> => {
    const res = await apiClient.put(`/vouchers/${id}/reject`, { rejectionReason });
    return res.data?.data ?? res.data;
  },
};

export const payrollApi = {
  getAccountantDashboard: async (startDate?: string, endDate?: string): Promise<AccountantDashboard> => {
    const res = await apiClient.get('/payroll/accountant/dashboard', { params: { startDate, endDate } });
    return res.data?.data ?? res.data;
  },
  getMyPayroll: async (month?: number, year?: number): Promise<PayrollRecord | null> => {
    const res = await apiClient.get('/payroll/my', { params: { month, year } });
    return res.data?.data ?? res.data ?? null;
  },
  getMyPayrolls: async (month?: number, year?: number): Promise<PayrollRecord[]> => {
    const res = await apiClient.get('/payroll/my/history', { params: { month, year } });
    const d = res.data?.data ?? res.data;
    return Array.isArray(d) ? d : d ? [d] : [];
  },
  getHubPayrolls: async (month?: number, year?: number, warehouseId?: number, status?: string): Promise<PayrollRecord[]> => {
    const res = await apiClient.get('/payroll', { params: { month, year, warehouseId, status } });
    const d = res.data?.data ?? res.data;
    return Array.isArray(d) ? d : [];
  },
  generatePayroll: async (month: number, year: number, warehouseId?: number): Promise<PayrollRecord[]> => {
    const res = await apiClient.post('/payroll/generate', { month, year, warehouseId });
    const d = res.data?.data ?? res.data;
    return Array.isArray(d) ? d : [];
  },
  managerApprovePayroll: async (id: number): Promise<PayrollRecord> => {
    const res = await apiClient.put(`/payroll/${id}/manager-approve`);
    return res.data?.data ?? res.data;
  },
  accountantApproveAndDisburse: async (id: number): Promise<PayrollRecord> => {
    const res = await apiClient.put(`/payroll/${id}/accountant-approve`);
    return res.data?.data ?? res.data;
  },
};

export const attendanceApi = {
  getTodayAttendance: async (): Promise<AttendanceRecord | null> => {
    const res = await apiClient.get('/attendance/today');
    return res.data?.data ?? res.data ?? null;
  },
  getMyAttendanceHistory: async (month?: number, year?: number): Promise<AttendanceRecord[]> => {
    const res = await apiClient.get('/attendance/my-history', { params: { month, year } });
    const d = res.data?.data ?? res.data;
    return Array.isArray(d) ? d : [];
  },
  getFaceProfile: async (): Promise<FaceProfile> => {
    const res = await apiClient.get('/attendance/face-profile');
    return res.data?.data ?? res.data;
  },
  checkIn: async (data: { lat: number; lng: number; photoBase64?: string; notes?: string }): Promise<AttendanceRecord> => {
    const res = await apiClient.post('/attendance/check-in', data);
    return res.data?.data ?? res.data;
  },
  checkOut: async (data: { lat: number; lng: number; photoBase64?: string; notes?: string }): Promise<AttendanceRecord> => {
    const res = await apiClient.post('/attendance/check-out', data);
    return res.data?.data ?? res.data;
  },
};

// ==========================================
// PHASE 4 APIs: USER PROFILE, CARRIERS, SUPPLIES, PUBLIC POSTS
// ==========================================

export const userApi = {
  updateProfile: async (data: { fullName: string; phoneNumber: string; email: string }): Promise<UserInfo> => {
    const res = await apiClient.put('/users/profile', data);
    const d = res.data.data;
    return {
      userId: d.userId || d.id,
      username: d.username,
      fullName: d.fullName,
      phoneNumber: d.phoneNumber,
      email: d.email,
      managedProvinceId: d.managedProvinceId,
      managedProvinceName: d.managedProvinceName,
      assignedPostOfficeId: d.assignedPostOfficeId,
      postOfficeName: d.postOfficeName,
      roles: d.roles,
    };
  },
  changePassword: async (data: { currentPassword: string; newPassword: string; confirmPassword: string }): Promise<void> => {
    await apiClient.put('/users/change-password', data);
  },
};

export const carrierApi = {
  getAllPartners: async (status?: string): Promise<CarrierPartner[]> => {
    const res = await apiClient.get('/carriers/partners', { params: status ? { status } : {} });
    return res.data.data;
  },
  getTrips: async (status?: string, page = 0, size = 20): Promise<{ content: CarrierTrip[] }> => {
    const res = await apiClient.get('/carriers/trips', { params: { status, page, size } });
    return res.data.data;
  },
};

export const supplyApi = {
  getDashboardStats: async (): Promise<SupplyDashboardStats> => {
    const res = await apiClient.get('/supplies/dashboard/stats');
    return res.data.data;
  },
  getWarehouses: async (): Promise<SupplyWarehouse[]> => {
    const res = await apiClient.get('/supplies/warehouses');
    return res.data.data;
  },
  getItems: async (): Promise<SupplyItem[]> => {
    const res = await apiClient.get('/supplies/items');
    return res.data.data;
  },
  getInventories: async (warehouseId?: number): Promise<SupplyInventoryDetail[]> => {
    const res = await apiClient.get('/supplies/inventories', { params: warehouseId ? { warehouseId } : {} });
    return res.data.data;
  },
  updateStock: async (data: { warehouseId: number; itemId: number; quantity: number; damagedQuantity?: number }) => {
    const res = await apiClient.put('/supplies/inventories', data);
    return res.data.data;
  },
  getTickets: async (): Promise<SupplyTicket[]> => {
    const res = await apiClient.get('/supplies/tickets');
    return res.data.data;
  },
  confirmReceived: async (ticketId: number, notes?: string): Promise<SupplyTicket> => {
    const res = await apiClient.post(`/supplies/tickets/${ticketId}/confirm-received`, { notes });
    return res.data.data;
  },
};

export const postApi = {
  getPublicPosts: async (params?: { category?: string; keyword?: string; page?: number; size?: number }): Promise<{ content: PostSummary[] }> => {
    const res = await apiClient.get('/posts/public', { params });
    return res.data.data;
  },
  getPublicPostBySlug: async (slug: string): Promise<PostDetail> => {
    const res = await apiClient.get(`/posts/public/${slug}`);
    return res.data.data;
  },
};
