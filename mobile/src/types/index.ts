export interface UserInfo {
  userId: number;
  username: string;
  fullName: string;
  phoneNumber: string;
  email: string;
  managedProvinceId?: number;
  managedProvinceName?: string;
  assignedPostOfficeId?: number;
  postOfficeName?: string;
  roles: string[];
}

export interface AuthResponse extends UserInfo {
  accessToken: string | null;
  refreshToken?: string | null;
  tokenType: string;
  driverAverageRating?: number;
  driverRatingCount?: number;
  maxActiveInstantOrdersPerDriver?: number;
}

export interface LoginRequest {
  identifier: string;
  password: string;
}

export interface RegisterRequest {
  username: string;
  password: string;
  fullName: string;
  phoneNumber: string;
  email: string;
  roles?: string[];
}

export interface Order {
  id: number;
  trackingCode: string;
  merchantId: number;
  senderName: string;
  senderPhone: string;
  senderAddress: string;
  senderProvinceId?: number;
  senderWardName?: string;
  senderLat?: number;
  senderLng?: number;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  receiverProvinceId?: number;
  receiverWardName?: string;
  receiverLat?: number;
  receiverLng?: number;
  itemName: string;
  itemValue: number;
  actualWeightGram: number;
  volumetricWeightGram: number;
  billableWeightGram: number;
  shippingFee: number;
  insuranceFee: number;
  codFee?: number;
  totalFee: number;
  codAmount: number;
  paymentParty: 'SENDER' | 'RECEIVER';
  serviceType: 'STANDARD' | 'EXPRESS' | 'ROAD_FREIGHT' | 'INSTANT' | string;
  instantDriverId?: number;
  instantDriverName?: string;
  instantDriverPhone?: string;
  instantDriverAvatarUrl?: string;
  instantDriverVehiclePlate?: string;
  instantDriverVehicleBrand?: string;
  driverRating?: number;
  driverRatingComment?: string;
  driverRatedAt?: string;
  driverRatingIsDefault?: boolean;
  instantDriverAverageRating?: number;
  instantDriverRatingCount?: number;
  instantDispatchStatus?: string;
  pickupType?: 'DROP_OFF' | 'DOOR_PICKUP' | string;
  pickupFee?: number;
  routingCode: string;
  currentStatus: string;
  deliveryAttempts: number;
  notes?: string;
  assignedShipperId?: number;
  assignedShipperName?: string;
  assignedShipperPhone?: string;
  assignedPostOfficeId?: number;
  postOfficeName?: string;
  pickupCompletedAt?: string;
  estimatedDeliveryAt?: string;
  deliveredAt?: string;
  podPhotoUrl?: string;
  podSignatureUrl?: string;
  podLatitude?: number;
  podLongitude?: number;
  podReceiverName?: string;
  paymentMethod?: string;
  isReconciled?: boolean;
  reconciliationSheetCode?: string;
  isCashSettled?: boolean;
  settledCashAmount?: number;
  remainingCashAmount?: number;
  cashSubmissionCode?: string;
  isPickupFeeCollected?: boolean;
  pickupFeeCollectedByShipperId?: number;
  pickupFeeCollectedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RateInstantDriverRequest {
  rating: number;
  comment?: string;
}

export interface OrderChatMessage {
  id: number;
  orderId: number;
  trackingCode: string;
  senderUserId: number;
  senderRole: 'SHOP' | 'DRIVER' | string;
  senderName: string;
  content: string;
  createdAt: string;
  mine: boolean;
}

export interface OrderChatSession {
  orderId: number;
  trackingCode: string;
  serviceType: string;
  currentStatus: string;
  instantDispatchStatus?: string | null;
  chatAvailable: boolean;
  chatOpen: boolean;
  closedReason?: string | null;
  driverId?: number | null;
  driverName?: string | null;
  driverPhone?: string | null;
  driverAvatarUrl?: string | null;
  shopId?: number | null;
  shopName?: string | null;
  messages: OrderChatMessage[];
}

export interface OrderChatThreadSummary {
  orderId: number;
  trackingCode: string;
  currentStatus: string;
  instantDispatchStatus?: string | null;
  chatOpen: boolean;
  closedReason?: string | null;
  driverId?: number | null;
  driverName?: string | null;
  driverPhone?: string | null;
  driverAvatarUrl?: string | null;
  shopId?: number | null;
  shopName?: string | null;
  lastMessage?: string | null;
  lastSenderRole?: string | null;
  lastSenderName?: string | null;
  lastMessageAt?: string | null;
  messageCount: number;
}

export interface CreateOrderRequest {
  senderName: string;
  senderPhone: string;
  senderAddress: string;
  senderProvinceId: number;
  senderWardName?: string;
  senderLat?: number;
  senderLng?: number;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  receiverProvinceId: number;
  receiverWardName: string;
  receiverLat?: number;
  receiverLng?: number;
  itemName: string;
  itemValue: number;
  actualWeightGram: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  codAmount: number;
  paymentParty: 'SENDER' | 'RECEIVER';
  serviceType: 'STANDARD' | 'EXPRESS' | 'ROAD_FREIGHT';
  pickupType?: 'DROP_OFF' | 'DOOR_PICKUP';
  saveAsDefaultSender?: boolean;
  notes?: string;
}

export interface CompleteDeliveryRequest {
  trackingCode: string;
  podPhotoUrl?: string;
  podSignatureUrl?: string;
  podLatitude?: number;
  podLongitude?: number;
  receiverName?: string;
  notes?: string;
  otpCode?: string;
  paymentMethod?: 'CASH' | 'VIETQR';
  cashCollectedConfirmed?: boolean;
}

export interface DeliveryFailureRequest {
  trackingCode: string;
  reason: string;
  notes?: string;
  failureProofPhotoUrl?: string;
  rescheduledDate?: string;
}

export interface PriceEstimate {
  actualWeightGram: number;
  volumetricWeightGram: number;
  billableWeightGram: number;
  zoneType: string;
  zoneLabel?: string;
  shippingFee: number;
  insuranceFee: number;
  codFee?: number;
  pickupType?: string;
  pickupFee?: number;
  isPickupFree?: boolean;
  pickupFeeNote?: string;
  totalFee: number;
  estimatedDeliveryMinHours?: number;
  estimatedDeliveryHours: number;
  estimatedDeliveryText?: string;
  estimatedDeliveryAt?: string;
}

export interface ShipperSummary {
  totalAssigned: number;
  pickupPending: number;
  pickedUp: number;
  inWarehouse: number;
  delivering: number;
  delivered: number;
  deliveryFailed: number;
  totalCodCollected: number;
  totalFeeCollected?: number;
  totalFeeFromReceiver?: number;
  totalFeeFromShopPickup?: number;
  totalCustomerCollected?: number;
  totalCollected?: number;
  codOrdersCount?: number;
}

export interface CashReconciliationResponse {
  shipperId: number;
  shipperName: string;
  shipperPhone: string;
  shiftDate: string;
  totalOrdersDelivered: number;
  totalCodCollected: number;
  totalFeeCollected: number;
  totalFeeFromReceiver?: number;
  totalFeeFromShopPickup?: number;
  totalCustomerCollected?: number;
  totalCollected?: number;
  totalCashToSubmit: number;
  pastUnsettledDebt?: number;
  isBlockedFromDelivery?: boolean;
  unsettledOrdersCount?: number;
  settledOrdersCount?: number;
  orders: Order[];
}

export interface OverdueOrderItem {
  trackingCode: string;
  currentStatus: string;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  assignedShipperName?: string;
  assignedShipperPhone?: string;
  postOfficeName?: string;
  estimatedDeliveryAt: string;
  overdueHours: number;
  overdueMinutes: number;
  codAmount?: number;
}

export interface RoleOverviewCard {
  key: string;
  title: string;
  value: string;
  numericValue?: number;
  unit: string;
  subtitle: string;
  icon: string;
  tone: string;
  route?: string;
}

export interface RoleOverviewSection {
  key: string;
  title: string;
  description?: string;
  items: Array<{
    label: string;
    value: string;
    subtext?: string;
    badge?: string;
    tone?: string;
    route?: string;
  }>;
}

export interface RoleOverviewResponse {
  primaryRole: string;
  scopeTitle: string;
  scopeSubtitle: string;
  roleBadges: string[];
  orderStats: {
    totalOrders: number;
    createdOrders: number;
    inTransitOrders: number;
    deliveringOrders: number;
    deliveredOrders: number;
    failedOrders: number;
    totalCodCollected: number;
    totalShippingFee: number;
    successRate: number;
  };
  cards: RoleOverviewCard[];
  sections: RoleOverviewSection[];
  overdueOrders?: OverdueOrderItem[];
}

export interface OrderTrackingLog {
  id: number;
  trackingCode: string;
  status: string;
  locationType: string;
  locationId: number;
  locationName: string;
  description: string;
  actorId: number;
  actorName: string;
  deviceInfo?: string;
  gpsLat?: number;
  gpsLng?: number;
  createdAt: string;
}

export interface Province {
  id: number;
  name: string;
  region?: string;
}

export interface NotificationItem {
  id: number;
  userId: number;
  title: string;
  content: string;
  type: string;
  isRead: boolean;
  linkUrl?: string;
  createdAt: string;
}

// ==========================================
// PHASE 2: WMS, TMS, DRIVER & MANAGEMENT
// ==========================================

export interface Warehouse {
  id: number;
  code: string;
  name: string;
  type: string;
  provinceId: number;
  districtId?: number;
  address: string;
  latitude: number;
  longitude: number;
  capacityPackages?: number;
  isActive: boolean;
}

export interface BagItem {
  id: number;
  trackingCode: string;
  weightGram: number;
  itemName?: string;
  receiverAddress?: string;
  routingCode?: string;
  scannedAt: string;
}

export interface MasterBag {
  id: number;
  bagCode: string;
  originWarehouseId: number;
  originWarehouseName: string;
  destWarehouseId: number;
  destWarehouseName: string;
  sealNumber?: string;
  status: string;
  statusDescription?: string;
  assignedDriverId?: number;
  assignedDriverName?: string;
  assignedDriverPhone?: string;
  assignedTruckId?: number;
  assignedTruckPlate?: string;
  dispatchedAt?: string;
  arrivedAtHubAt?: string;
  totalItems: number;
  totalWeightKg: number;
  sealedByUserId?: number;
  sealedByUserName?: string;
  sealedAt?: string;
  manifestId?: number;
  manifestCode?: string;
  notes?: string;
  createdAt: string;
  items?: BagItem[];
}

export interface CreateMasterBagRequest {
  originWarehouseId: number;
  destWarehouseId: number;
  sealNumber?: string;
  notes?: string;
  trackingCodes?: string[];
}

export interface AssignBagDriverRequest {
  driverId: number;
  truckId?: number;
  notes?: string;
}

export interface SmartSortingResponse {
  trackingCode: string;
  itemName: string;
  actualWeightGram: number;
  billableWeightGram: number;
  codAmount: number;
  serviceType: string;
  currentStatus: string;
  routingCode?: string;
  senderName: string;
  senderPhone: string;
  senderAddress: string;
  senderProvinceName?: string;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  receiverProvinceId?: number;
  receiverProvinceName?: string;
  receiverWardName?: string;
  destinationPostOfficeId?: number;
  destinationPostOfficeCode?: string;
  destinationPostOfficeName?: string;
  destinationPostOfficeAddress?: string;
  sortingZone?: string;
  suggestedBinCode?: string;
  suggestedAction?: string;
}

export interface DispatchOrderItem {
  id: number;
  masterBagId: number;
  bagCode: string;
  sealNumber?: string;
  originWarehouseName?: string;
  destWarehouseName?: string;
  bagStatus?: string;
  totalItems: number;
  weightKg: number;
  isReceivedAtDest: boolean;
  receivedAt?: string;
  scannedAt: string;
}

export interface DispatchOrder {
  id: number;
  dispatchCode: string;
  originWarehouseId: number;
  originWarehouseName: string;
  originWarehouseCode: string;
  destWarehouseId: number;
  destWarehouseName: string;
  destWarehouseCode: string;
  driverId: number;
  driverName: string;
  driverPhone?: string;
  truckId?: number;
  truckPlate?: string;
  status: string;
  statusDescription: string;
  totalBags: number;
  totalWeightKg: number;
  totalItems: number;
  notes?: string;
  departureTime?: string;
  completedTime?: string;
  createdAt: string;
  updatedAt: string;
  items: DispatchOrderItem[];
}

export interface CreateDispatchOrderRequest {
  originWarehouseId: number;
  destWarehouseId: number;
  driverId: number;
  truckId?: number;
  notes?: string;
  bagCodes: string[];
}

export interface UpdateDispatchStatusRequest {
  status: string;
  notes?: string;
}

export interface ShipmentManifest {
  id: number;
  manifestCode: string;
  tripCode: string;
  vehiclePlate: string;
  driverName: string;
  driverPhone: string;
  originHubId: number;
  originHubName: string;
  destHubId: number;
  destHubName: string;
  truckSealNumber: string;
  departureScheduledAt: string;
  departureActualAt?: string;
  arrivalEstimatedAt: string;
  arrivalActualAt?: string;
  totalBags: number;
  totalPackages: number;
  status: string;
  notes?: string;
  createdAt: string;
  bags?: MasterBag[];
}

export interface CreateManifestRequest {
  tripCode: string;
  vehiclePlate: string;
  driverName: string;
  driverPhone: string;
  originHubId: number;
  destHubId: number;
  truckSealNumber: string;
  departureScheduledAt: string;
  arrivalEstimatedAt: string;
  notes?: string;
  bagCodes?: string[];
}

export interface Truck {
  id: number;
  truckType: string;
  payloadKg: number;
  licensePlate: string;
  currentWarehouseId: number;
  currentWarehouseName: string;
  status: string;
  statusDescription?: string;
  currentDriverId?: number;
  currentDriverName?: string;
  currentDriverPhone?: string;
  notes?: string;
}

export interface TruckDriverOption {
  id: number;
  username: string;
  fullName: string;
  phoneNumber: string;
  postOfficeName?: string;
}

export interface VrpStop {
  stopNumber: number;
  trackingCode: string;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  lat: number;
  lng: number;
  distanceFromPrevKm: number;
  estimatedTravelMinutes: number;
  codAmount: number;
  currentStatus: string;
}

export interface VrpOptimizeResult {
  totalStops: number;
  totalDistanceKm: number;
  totalEstimatedMinutes: number;
  originalDistanceKm: number;
  distanceSavedKm: number;
  savingsPercent: number;
  stops: VrpStop[];
  algorithmUsed: string;
  polylineSummary?: string;
}

export interface PredictEtaPayload {
  estimatedDeliveryAt: string;
  minHours: number;
  maxHours: number;
  transitDescription: string;
  confidenceLevel: string;
}

export interface StaffUser {
  id: number;
  username: string;
  fullName: string;
  phoneNumber?: string;
  email?: string;
  managedProvinceId?: number;
  managedProvinceName?: string;
  assignedPostOfficeId?: number;
  postOfficeName?: string;
  isActive: boolean;
  roles: string[];
  createdAt?: string;
}

export interface CreateStaffRequest {
  username: string;
  password?: string;
  fullName: string;
  phoneNumber?: string;
  email?: string;
  role?: string;
  roles?: string[];
  managedProvinceId?: number;
  assignedPostOfficeId?: number;
}

export interface UpdateStaffRequest {
  fullName?: string;
  phoneNumber?: string;
  email?: string;
  role?: string;
  roles?: string[];
  isActive?: boolean;
}

export interface DeliveryRoute {
  id: number;
  routeCode: string;
  routeName: string;
  routeType?: 'MOTORBIKE_DELIVERY' | 'TRUCK_TRANSFER' | string;
  provinceId: number;
  provinceName?: string;
  districtName?: string;
  wardName?: string;
  postOfficeId?: number;
  postOfficeName?: string;
  assignedShipperId?: number;
  assignedShipperName?: string;
  assignedShipperPhone?: string;
  streetKeywords?: string;
  description?: string;
  isActive: boolean;
}

export interface PricingMatrixItem {
  id: number;
  zoneType: string;
  serviceType: string;
  weightMinGram: number;
  weightMaxGram: number;
  basePrice: number;
  extraPricePerStep?: number;
  stepGram?: number;
  isActive: boolean;
}

// ==========================================
// PHASE 3: WALLET, BILLING, VOUCHERS, PAYROLL, ATTENDANCE & AI CHAT
// ==========================================

export interface MerchantWallet {
  id: number;
  merchantId: number;
  merchantName: string;
  availableBalance: number;
  holdingCodBalance: number;
  totalWithdrawn: number;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  updatedAt: string;
}

export interface WalletTransaction {
  id: number;
  merchantId: number;
  transactionCode: string;
  transactionType: string;
  amount: number;
  balanceAfter: number;
  status: string;
  referenceCode?: string;
  description?: string;
  createdAt: string;
}

export interface ReconciliationSheet {
  id: number;
  sheetCode: string;
  merchantId: number;
  merchantName: string;
  merchantEmail: string;
  startDate: string;
  endDate: string;
  totalOrders: number;
  totalCod: number;
  totalShippingFee: number;
  totalInsuranceFee: number;
  netPayout: number;
  status: string;
  paidAt?: string;
  bankTransactionCode?: string;
  createdAt: string;
}

export interface AccountantWithdrawalItem {
  id: number;
  merchantId: number;
  walletId: number;
  ownerName: string;
  ownerUsername: string;
  ownerPhone: string;
  ownerRoles: string[];
  transactionCode: string;
  amount: number;
  balanceAfter: number;
  status: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountHolder?: string;
  description?: string;
  auditNote?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface PeriodWithdrawalBucket {
  key: string;
  label: string;
  count: number;
  totalAmount: number;
}

export interface WithdrawalStatsResponse {
  selectedDate: string;
  dayTotalAmount: number;
  dayCount: number;
  selectedMonth: number;
  selectedYear: number;
  monthTotalAmount: number;
  monthCount: number;
  yearTotalAmount: number;
  yearCount: number;
  allTimeTotalAmount: number;
  allTimeCount: number;
  completedCount: number;
  pendingCount: number;
  rejectedCount: number;
  dailyBreakdownInMonth?: PeriodWithdrawalBucket[];
  monthlyBreakdownInYear?: PeriodWithdrawalBucket[];
  yearlyBreakdown?: PeriodWithdrawalBucket[];
}

export interface PaymentVoucher {
  id: number;
  voucherCode: string;
  voucherType: 'RECEIPT' | 'PAYMENT';
  category: string;
  amount: number;
  title: string;
  description?: string;
  proofAttachmentUrl?: string;
  createdByUserName: string;
  createdByUserRole: string;
  warehouseName?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  approvedByUserName?: string;
  rejectionReason?: string;
  createdAt: string;
}

export interface PayrollRecord {
  id: number;
  payrollCode: string;
  month: number;
  year: number;
  userId: number;
  employeeName: string;
  employeePhone?: string;
  roleName: string;
  warehouseName?: string;
  standardWorkDays: number;
  actualWorkDays: number;
  totalWorkHours: number;
  overtimeHours: number;
  deliveredOrdersCount: number;
  pickedOrdersCount: number;
  totalTripKm: number;
  sortedPackagesCount: number;
  baseSalaryP1: number;
  productionSalaryP2: number;
  bonusKpiP3: number;
  fuelAllowance: number;
  phoneAllowance: number;
  otherAllowances: number;
  violationDeductions: number;
  codPendingHolding: number;
  extraAdditions?: number;
  extraDeductions?: number;
  totalGrossSalary: number;
  netSalary: number;
  status: 'GENERATED' | 'PENDING_MANAGER_APPROVAL' | 'PENDING_ACCOUNTANT_APPROVAL' | 'PAID' | string;
  aiExplanation?: string;
  paidAt?: string;
}

export interface AccountantDashboard {
  totalCodCollected: number;
  totalMerchantPayable: number;
  totalShippingRevenue: number;
  totalExpenses: number;
  netProfit: number;
  pendingVouchersCount: number;
  pendingPayrollCount: number;
  approvedReceiptsAmount: number;
  approvedPaymentsAmount: number;
  paidSalariesAmount: number;
}

export interface AttendanceRecord {
  id: number;
  userId: number;
  employeeName: string;
  roleName: string;
  warehouseId: number;
  warehouseName: string;
  workDate: string;
  checkInTime?: string;
  checkOutTime?: string;
  distanceFromWarehouseKm?: number;
  isLocationValid?: boolean;
  isFaceMatched?: boolean;
  faceMatchConfidence?: number;
  workHours?: number;
  status: string;
  notes?: string;
}

export interface FaceProfile {
  id?: number;
  userId: number;
  facePhotoUrl?: string;
  isRegistered?: boolean;
  registered?: boolean;
}

export interface AiChatResponsePayload {
  reply: string;
  detectedIntent: string;
  structuredData?: any;
  suggestions?: string[];
}

export interface AiChatMessage {
  id: string;
  sender: 'user' | 'ai';
  content: string;
  timestamp: string;
  detectedIntent?: string;
  suggestions?: string[];
  structuredData?: any;
}

// ==========================================
// PHASE 4: RETURN PROOF, FLEET 3PL, SUPPLIES, NEWS & PROFILE
// ==========================================

export interface CompleteReturnRequest {
  trackingCode: string;
  proofPhotoUrl: string;
  receiverName?: string;
  notes?: string;
  latitude?: number;
  longitude?: number;
  collectedCashFromShop?: boolean;
}

export interface MerchantAddress {
  id?: number;
  contactName?: string;
  contactPhone?: string;
  streetAddress?: string;
  provinceId?: number;
  provinceName?: string;
  wardName?: string;
  lat?: number;
  lng?: number;
  isDefault?: boolean;
  // Optional aliases for legacy callers
  senderName?: string;
  senderPhone?: string;
  senderAddress?: string;
  senderProvinceId?: number;
  senderWardName?: string;
  senderLat?: number;
  senderLng?: number;
}

export interface CarrierPartner {
  id: number;
  partnerCode: string;
  companyName: string;
  contactPerson?: string;
  contactPhone?: string;
  email?: string;
  vehicleFleetCount: number;
  routesOperated?: string;
  contractPricePerKm: number;
  onTimeDeliveryRate: number;
  slaScore: number;
  status: string;
  notes?: string;
}

export interface CarrierTrip {
  id: number;
  manifestCode: string;
  carrierId: number;
  carrierName?: string;
  sourceHubId: number;
  sourceHubName?: string;
  destinationHubId: number;
  destinationHubName?: string;
  driverName?: string;
  driverPhone?: string;
  licensePlate?: string;
  distanceKm?: number;
  tripCost?: number;
  departureTime?: string;
  estimatedArrivalTime?: string;
  status: string;
}

export interface SupplyWarehouse {
  id: number;
  code: string;
  name: string;
  address: string;
  managerName?: string;
  managerPhone?: string;
  status: string;
}

export interface SupplyItem {
  id: number;
  itemCode: string;
  itemName: string;
  category: string;
  unit: string;
  standardPrice?: number;
  minStockAlert?: number;
  isActive: boolean;
}

export interface SupplyInventoryDetail {
  id: number;
  warehouseId?: number;
  warehouseName?: string;
  itemId?: number;
  itemCode?: string;
  itemName?: string;
  category?: string;
  unit?: string;
  quantity: number;
  damagedQuantity: number;
  minStockAlert: number;
  isLowStock: boolean;
}

export interface SupplyTicket {
  id: number;
  ticketCode: string;
  ticketType: 'IMPORT' | 'EXPORT' | string;
  warehouseName?: string;
  targetPostOfficeName?: string;
  partnerOrSupplier?: string;
  reason?: string;
  status: string;
  totalQuantity: number;
  createdAt?: string;
}

export interface SupplyDashboardStats {
  totalWarehouses: number;
  totalItems: number;
  totalInStock: number;
  totalDamaged: number;
  pendingRecallTickets: number;
  totalImportTickets: number;
  totalExportTickets: number;
  lowStockAlerts: SupplyInventoryDetail[];
}

export interface PostSummary {
  id: number;
  title: string;
  slug: string;
  summary?: string;
  thumbnailUrl?: string;
  category: string;
  categoryName?: string;
  authorName?: string;
  viewCount: number;
  isFeatured: boolean;
  publishedAt?: string;
  createdAt: string;
}

export interface PostDetail extends PostSummary {
  content: string;
  status: string;
}
