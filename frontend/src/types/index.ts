export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  timestamp?: string;
}

export interface Role {
  id: number;
  roleName: string;
  description: string;
}

export interface User {
  id: number;
  username: string;
  fullName: string;
  phoneNumber: string;
  email: string;
  managedProvinceId?: number;
  managedProvinceName?: string;
  assignedPostOfficeId?: number;
  postOfficeName?: string;
  roles: string[];
  driverAverageRating?: number;
  driverRatingCount?: number;
  maxActiveInstantOrdersPerDriver?: number;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: string;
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
  driverAverageRating?: number;
  driverRatingCount?: number;
  maxActiveInstantOrdersPerDriver?: number;
}

export interface Province {
  id: number;
  code: string;
  name: string;
  region: 'NORTH' | 'CENTRAL' | 'SOUTH' | string;
  displayOrder?: number;
  isActive?: boolean;
}

export interface Ward {
  id: number;
  provinceId: number;
  name: string;
  districtName?: string;
  code?: string;
  isActive?: boolean;
}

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
  serviceType: 'STANDARD' | 'EXPRESS' | 'ROAD_FREIGHT' | 'INSTANT';
  distanceKm?: number;
  surgeAmount?: number;
  surgeRuleSummary?: string;
  driverCommissionAmount?: number;
  instantDriverId?: number;
  instantDriverName?: string;
  instantDriverPhone?: string;
  instantDriverAvatarUrl?: string;
  instantDriverVehiclePlate?: string;
  instantDriverVehicleBrand?: string;
  driverCancelCount?: number;
  driverCancelReasons?: string;
  driverRating?: number;
  driverRatingComment?: string;
  driverRatedAt?: string;
  driverRatingIsDefault?: boolean;
  instantDriverAverageRating?: number;
  instantDriverRatingCount?: number;
  instantDispatchStatus?:
    | 'SEARCHING'
    | 'WAITING_DRIVER'
    | 'ASSIGNED'
    | 'PICKED_UP'
    | 'DELIVERED'
    | 'RETURNING'
    | 'RETURNED'
    | 'NO_DRIVER'
    | 'CANCELLED'
    | string;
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
  assignedRouteId?: number;
  pickupCompletedAt?: string;
  estimatedDeliveryAt?: string;
  deliveredAt?: string;
  podPhotoUrl?: string;
  podSignatureUrl?: string;
  podLatitude?: number;
  podLongitude?: number;
  podReceiverName?: string;
  deliveryOtp?: string;
  requireOtp?: boolean;
  riskScore?: number;
  riskLevel?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | string;
  rescheduledDeliveryDate?: string;
  failureProofPhotoUrl?: string;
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
  isShopReturnFeeCollected?: boolean;
  returnFeePaidMethod?: string;
  returnFeeAmount?: number;
  createdAt: string;
  updatedAt: string;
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
  paymentMethod?: 'CASH' | 'VIETQR' | string;
  cashCollectedConfirmed?: boolean;
}

export interface CompleteReturnRequest {
  trackingCode: string;
  proofPhotoUrl: string; // Bắt buộc chụp ảnh làm bằng chứng
  receiverName?: string; // Người đại diện Shop nhận lại hàng
  notes?: string;
  latitude?: number;
  longitude?: number;
  collectedCashFromShop?: boolean;
}

export interface DeliveryFailureRequest {
  trackingCode: string;
  reason: string;
  notes?: string;
  failureProofPhotoUrl?: string;
  rescheduledDate?: string;
}

export interface SmartDispatchRequest {
  trackingCode: string;
  shipperId?: number;
  postOfficeId?: number;
}

export interface CashReconciliationResponse {
  shipperId: number;
  shipperName: string;
  shipperPhone: string;
  shiftDate: string;
  startDate?: string;
  endDate?: string;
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

export interface CashSubmission {
  id: number;
  submissionCode: string;
  shipperId: number;
  shipperName: string;
  shipperPhone: string;
  postOfficeId?: number;
  shiftDate: string;
  totalOrders: number;
  totalCodAmount: number;
  totalFeeAmount: number;
  totalAmount: number;
  amountPaid: number;
  paymentMethod: 'PAYOS' | 'CASH';
  status: 'PENDING' | 'COMPLETED' | 'CANCELLED';
  payosOrderCode?: number;
  checkoutUrl?: string;
  qrCode?: string;
  approvedBy?: number;
  approvedByName?: string;
  approvedAt?: string;
  paidAt?: string;
  notes?: string;
  createdAt: string;
}

export interface CreateOrderRequest {
  senderName: string;
  senderPhone: string;
  senderAddress: string;
  senderProvinceId: number;
  senderDistrictId?: number;
  senderWardId?: number;
  senderWardName?: string;
  saveAsDefaultSender?: boolean;
  senderLat?: number;
  senderLng?: number;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  receiverProvinceId: number;
  receiverDistrictId?: number;
  receiverWardId?: number;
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
  serviceType: 'STANDARD' | 'EXPRESS' | 'ROAD_FREIGHT' | 'INSTANT';
  pickupType?: 'DROP_OFF' | 'DOOR_PICKUP';
  distanceKm?: number;
  paymentMethod?: 'CASH' | 'ONLINE' | 'WALLET' | string;
  notes?: string;
  requireOtp?: boolean;
}

export interface OrderRiskAssessmentRequest {
  receiverPhone?: string;
  codAmount?: number;
  itemValue?: number;
  itemName?: string;
  serviceType?: string;
  receiverProvinceId?: number;
  receiverWardName?: string;
}

export interface OrderRiskAssessmentResponse {
  riskScore: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | string;
  threeStrikeFlagged: boolean;
  historicalTotalOrders: number;
  historicalReturnCount: number;
  historicalFailedAttempts: number;
  recommendedActions: string[];
  suggestRequireOtp: boolean;
  explanation: string;
}

export interface MerchantAddress {
  id?: number;
  contactName: string;
  contactPhone: string;
  provinceId: number;
  provinceName?: string;
  districtId?: number;
  districtName?: string;
  wardId?: number;
  wardName?: string;
  streetAddress: string;
  isDefault?: boolean;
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

export interface DashboardStats {
  totalOrders: number;
  createdOrders: number;
  inTransitOrders: number;
  deliveringOrders: number;
  deliveredOrders: number;
  failedOrders: number;
  totalCodCollected: number;
  totalShippingFee: number;
  successRate: number;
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
  createdAt: string;
}

export interface DeliveryRoute {
  id: number;
  routeCode: string;
  routeName: string;
  routeType?: 'MOTORBIKE_DELIVERY' | 'TRUCK_TRANSFER';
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
  createdAt?: string;
  updatedAt?: string;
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
  approvalStatus?: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  roles: string[];
  isFaceEnrolled?: boolean;
  facePhotoUrl?: string;
  employeeProfile?: EmployeeProfile;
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
  managedProvinceName?: string;
  assignedPostOfficeId?: number;
  postOfficeName?: string;
}

export interface UpdateStaffRequest {
  fullName?: string;
  phoneNumber?: string;
  email?: string;
  password?: string;
  newPassword?: string;
  role?: string;
  roles?: string[];
  managedProvinceId?: number;
  managedProvinceName?: string;
  assignedPostOfficeId?: number;
  postOfficeName?: string;
  isActive?: boolean;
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

export interface PricingMatrixItem {
  id: number;
  serviceType: string;
  zoneType: string;
  baseWeightGram: number;
  priceUpTo250g?: number;
  basePrice: number;
  priceUpTo1000g?: number;
  priceUpTo1500g?: number;
  priceUpTo2000g?: number;
  stepWeightGram: number;
  stepPrice: number;
  estimatedDeliveryMinHours?: number;
  estimatedDeliveryHours: number;
  isActive: boolean;
}

export interface PricingMatrixRequest {
  serviceType: string;
  zoneType: string;
  baseWeightGram: number;
  priceUpTo250g?: number;
  basePrice: number;
  priceUpTo1000g?: number;
  priceUpTo1500g?: number;
  priceUpTo2000g?: number;
  stepWeightGram: number;
  stepPrice: number;
  estimatedDeliveryMinHours?: number;
  estimatedDeliveryHours: number;
  isActive?: boolean;
}

export interface PricingPolicy {
  id?: number;
  doorPickupBaseFee: number;
  freePickupOrderThreshold: number;
  bulkyWeightThresholdGram: number;
  bulkyMaxDimensionCm: number;
  bulkySumDimensionsCm: number;
  bulkyExtraPricePerKg: number;
  oversizeDimensionFee: number;
  insuranceValueThreshold: number;
  insurancePercentRate: number;
  codFeePercentRate?: number;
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
  status: 'OPEN' | 'SEALED' | 'ASSIGNED_TO_DRIVER' | 'IN_TRANSIT' | 'ARRIVED_AT_HUB' | 'MANIFESTED' | 'DISPATCHED' | 'RECEIVED' | 'UNSEALED' | string;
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

export interface AssignBagDriverRequest {
  driverId: number;
  truckId?: number;
  notes?: string;
}

export interface Truck {
  id: number;
  truckType: string;
  payloadKg: number;
  licensePlate: string;
  currentWarehouseId: number;
  currentWarehouseName: string;
  currentWarehouseCode?: string;
  currentWarehouseType?: string;
  status: 'AT_WAREHOUSE' | 'IN_TRANSIT' | 'MAINTENANCE' | string;
  statusDescription?: string;
  currentDriverId?: number;
  currentDriverName?: string;
  currentDriverPhone?: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CreateTruckRequest {
  truckType: string;
  payloadKg: number;
  licensePlate: string;
  currentWarehouseId: number;
  status?: string;
  currentDriverId?: number;
  notes?: string;
}

export interface UpdateTruckRequest {
  truckType?: string;
  payloadKg?: number;
  licensePlate?: string;
  currentWarehouseId?: number;
  status?: string;
  currentDriverId?: number;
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
  receiverLat?: number;
  receiverLng?: number;
  destinationPostOfficeId?: number;
  destinationPostOfficeCode?: string;
  destinationPostOfficeName?: string;
  destinationPostOfficeAddress?: string;
  destinationPostOfficeLat?: number;
  destinationPostOfficeLng?: number;
  sortingZone?: string;
  suggestedBinCode?: string;
  suggestedAction?: string;
}

export interface CreateMasterBagRequest {
  originWarehouseId: number;
  destWarehouseId: number;
  sealNumber?: string;
  notes?: string;
  trackingCodes?: string[];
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
  status: 'SCHEDULED' | 'LOADING' | 'DISPATCHED' | 'ARRIVED' | 'COMPLETED' | string;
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

// ==========================================
// SPRINT 4: BILLING, CARRIER, VRP & AI TYPES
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
  status: 'PENDING' | 'APPROVED' | 'TRANSFERRED' | 'REJECTED' | string;
  paidAt?: string;
  bankTransactionCode?: string;
  createdAt: string;
}

export interface ReconciliationItem {
  id: number;
  orderId: number;
  trackingCode: string;
  receiverName: string;
  codAmount: number;
  shippingFee: number;
  insuranceFee: number;
  netAmount: number;
  deliveredAt?: string;
}

export interface ReconciliationDetail {
  sheet: ReconciliationSheet;
  items: ReconciliationItem[];
}

export interface WalletTransaction {
  id: number;
  merchantId: number;
  transactionCode: string;
  transactionType: 'COD_PAYOUT' | 'FEE_DEDUCTION' | 'WITHDRAWAL' | 'DEPOSIT' | string;
  amount: number;
  balanceAfter: number;
  status: string;
  referenceCode?: string;
  description?: string;
  createdAt: string;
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
  status: 'ACTIVE' | 'PAUSED' | 'TERMINATED' | string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CarrierTrip {
  id: number;
  tripCode: string;
  carrierId: number;
  carrierName?: string;
  manifestCode?: string;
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
  actualArrivalTime?: string;
  status: 'SCHEDULED' | 'IN_TRANSIT' | 'COMPLETED_ON_TIME' | 'DELAYED' | string;
  slaCompliant?: boolean;
  createdAt: string;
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

export interface AiChatMessage {
  id: string;
  sender: 'user' | 'ai';
  content: string;
  timestamp: string;
  detectedIntent?: string;
  suggestions?: string[];
  structuredData?: any;
}

// ======================== LỆNH ĐIỀU VẬN XE (DISPATCH ORDER) ========================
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
  receiverUserId?: number;
  receiverUserName?: string;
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
  status: 'PICKED_UP' | 'IN_TRANSIT' | 'COMPLETED' | 'CANCELLED' | string;
  statusDescription: string;
  totalBags: number;
  totalWeightKg: number;
  totalItems: number;
  notes?: string;
  departureTime?: string;
  completedTime?: string;
  createdUserId?: number;
  createdUserName?: string;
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
  departureTime?: string;
  bagCodes: string[];
}

export interface UpdateDispatchOrderRequest {
  driverId?: number;
  truckId?: number;
  destWarehouseId?: number;
  notes?: string;
  departureTime?: string;
  bagCodes?: string[];
}

export interface UpdateDispatchStatusRequest {
  status: 'IN_TRANSIT' | 'COMPLETED' | 'CANCELLED' | string;
  notes?: string;
}

export interface DispatchScanInboundRequest {
  bagCode: string;
}

// ======================== MẠNG LƯỚI LOGISTICS TOPOLOGY MAP ========================
export interface NetworkTopologyNode {
  id: number;
  code: string;
  name: string;
  type: 'REGIONAL_HUB' | 'HUB' | 'SPOKE_POST_OFFICE' | string;
  typeDescription: string;
  provinceId: number;
  provinceName: string;
  districtId?: number;
  address: string;
  latitude: number;
  longitude: number;
  capacityPackages: number;
  availableTrucksCount: number;
  pendingBagsCount: number;
  incomingDispatchesCount: number;
  isActive: boolean;
}

export interface NetworkTopologyLink {
  id: string;
  fromWarehouseId: number;
  fromWarehouseName: string;
  fromWarehouseCode: string;
  fromLat: number;
  fromLng: number;
  toWarehouseId: number;
  toWarehouseName: string;
  toWarehouseCode: string;
  toLat: number;
  toLng: number;
  linkType: 'REGIONAL_BACKBONE' | 'FEEDER_HUB' | 'LAST_MILE_SPOKE' | string;
  linkDescription: string;
  distanceKm: number;
  activeTransitsCount: number;
}

export interface NetworkActiveTruck {
  id: number;
  licensePlate: string;
  truckType: string;
  payloadKg: number;
  status: string;
  driverName: string;
  driverPhone?: string;
  currentWarehouseId?: number;
  currentWarehouseName: string;
  latitude: number;
  longitude: number;
}

export interface NetworkTopologyResponse {
  nodes: NetworkTopologyNode[];
  links: NetworkTopologyLink[];
  activeTrucks: NetworkActiveTruck[];
  totalRegionalHubs: number;
  totalHubs: number;
  totalSpokes: number;
  totalLinks: number;
  totalActiveTrucks: number;
  totalBagsInTransit: number;
}

// ==================== TÀI CHÍNH KẾ TOÁN & PHIẾU THU - CHI ====================
export interface PaymentVoucher {
  id: number;
  voucherCode: string;
  voucherType: 'RECEIPT' | 'PAYMENT' | string;
  category: string;
  amount: number;
  title?: string;
  description?: string;
  proofAttachmentUrl?: string;
  createdByUserId?: number;
  createdByUserName?: string;
  createdByUserRole?: string;
  warehouseId?: number;
  warehouseName?: string;
  provinceId?: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  approvedByUserId?: number;
  approvedByUserName?: string;
  approvedAt?: string;
  rejectionReason?: string;
  disbursementMethod?: string;
  isExpenseProposal?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateVoucherRequest {
  voucherType: 'RECEIPT' | 'PAYMENT';
  category: string;
  amount: number;
  title?: string;
  description?: string;
  proofAttachmentUrl?: string;
  warehouseId?: number;
}

export interface ApproveVoucherRequest {
  disbursementMethod?: string;
  notes?: string;
}

export interface RejectVoucherRequest {
  rejectionReason: string;
}

// ==================== CHẤM CÔNG & BẢNG KÊ LƯƠNG 3P LOGISTICS ====================
export interface PayrollRecord {
  id: number;
  payrollCode: string;
  month: number;
  year: number;
  userId: number;
  employeeName: string;
  employeePhone?: string;
  roleName: string;
  warehouseId?: number;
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
  adjustmentItems?: PayrollAdjustmentItem[];
  totalGrossSalary: number;
  netSalary: number;

  status: 'GENERATED' | 'PENDING_MANAGER_APPROVAL' | 'PENDING_ACCOUNTANT_APPROVAL' | 'PAID' | string;
  aiExplanation?: string;

  managerApprovedBy?: number;
  managerApprovedByName?: string;
  managerApprovedAt?: string;

  accountantApprovedBy?: number;
  accountantApprovedByName?: string;
  accountantApprovedAt?: string;

  paidAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PayrollAdjustmentItem {
  id?: number;
  itemType: string;
  direction: 'ADDITION' | 'DEDUCTION';
  title: string;
  amount: number;
  notes?: string;
}

export interface UpdatePayrollRequest {
  standardWorkDays?: number;
  actualWorkDays?: number;
  totalWorkHours?: number;
  overtimeHours?: number;
  deliveredOrdersCount?: number;
  pickedOrdersCount?: number;
  totalTripKm?: number;
  sortedPackagesCount?: number;
  baseSalaryP1?: number;
  productionSalaryP2?: number;
  bonusKpiP3?: number;
  fuelAllowance?: number;
  phoneAllowance?: number;
  otherAllowances?: number;
  violationDeductions?: number;
  codPendingHolding?: number;
  adjustmentItems?: PayrollAdjustmentItem[];
}

export interface GeneratePayrollRequest {
  month: number;
  year: number;
  warehouseId?: number;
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
  operationalExpensesAmount?: number;
  paidSalariesAmount: number;
  isProfitable?: boolean;
  expenseBreakdownByCategory?: Record<string, number>;

  // Thống kê toàn thời gian (All-Time Treasury & Orders)
  allTimeCompanyCash?: number;
  companyEquityCash?: number;
  allTimeShippingRevenue?: number;
  allTimeCodCollected?: number;
  allTimeCodPaidToMerchants?: number;
  allTimeCodHoldingForMerchants?: number;
  allTimeExpenses?: number;
  allTimeOperationalExpenses?: number;
  allTimePaidSalaries?: number;
  allTimeDeliveredOrdersCount?: number;
  allTimeReturnedOrdersCount?: number;
  periodDeliveredOrdersCount?: number;
  periodReturnedOrdersCount?: number;
}

// ================= HỆ THỐNG QUẢN LÝ VẬT TƯ & THIẾT BỊ =================

export interface SupplyWarehouse {
  id: number;
  code: string;
  name: string;
  address: string;
  googleMapsUrl?: string;
  latitude?: number;
  longitude?: number;
  managerId?: number;
  managerName?: string;
  managerPhone?: string;
  status: 'ACTIVE' | 'MAINTENANCE' | 'CLOSED' | string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SupplyItem {
  id: number;
  itemCode: string;
  itemName: string;
  category: 'THIET_BI_MAY_MOC' | 'DUNG_CU_KHO' | 'VAT_TU_DONG_GOI' | 'DONG_PHUC' | string;
  unit: string;
  specifications?: string;
  standardPrice?: number;
  minStockAlert?: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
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
  updatedAt?: string;
}

export interface SupplyTicketItem {
  id?: number;
  itemId: number;
  itemCode?: string;
  itemName?: string;
  unit?: string;
  quantity: number;
  unitPrice?: number;
  notes?: string;
}

export interface SupplyTicket {
  id: number;
  ticketCode: string;
  ticketType: 'IMPORT' | 'EXPORT';
  warehouse?: SupplyWarehouse;
  warehouseId?: number;
  warehouseCode?: string;
  warehouseName?: string;
  targetPostOfficeId?: number;
  targetPostOfficeName?: string;
  partnerOrSupplier?: string;
  reason?: string;
  status: 'COMPLETED' | 'CHO_XAC_NHAN' | 'DRAFT' | 'CANCELLED' | string;
  creatorId?: number;
  creatorName?: string;
  receivedByUserId?: number;
  receivedByName?: string;
  receivedAt?: string;
  receivedNotes?: string;
  totalQuantity: number;
  notes?: string;
  items?: SupplyTicketItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface EquipmentRecallItem {
  id?: number;
  supplyItemId: number;
  itemCode?: string;
  itemName?: string;
  unit?: string;
  quantity: number;
  serialNumber?: string;
  damageDescription?: string;
}

export interface EquipmentRecallTicket {
  id: number;
  ticketCode: string;
  postOfficeId: number;
  postOfficeName: string;
  equipmentName: string;
  supplyItemId?: number;
  quantity: number;
  serialNumber?: string;
  damageDescription: string;
  status: 'CHO_THU_HOI' | 'DA_THU_HOI';
  requesterId?: number;
  requesterName?: string;
  requesterPhone?: string;
  resolvedById?: number;
  resolvedByName?: string;
  resolvedAt?: string;
  resolutionNotes?: string;
  targetWarehouseId?: number;
  targetWarehouseName?: string;
  items?: EquipmentRecallItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface ScrapSaleItem {
  id?: number;
  supplyItemId: number;
  itemCode?: string;
  itemName?: string;
  unit?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  notes?: string;
}

export interface ScrapSale {
  id: number;
  saleCode: string;
  warehouseId: number;
  warehouseName: string;
  buyerName: string;
  buyerPhone?: string;
  totalAmount: number;
  status: 'CHO_DUYET' | 'DA_DUYET' | 'TU_CHOI' | 'CHO_XAC_NHAN_TIEN' | 'HOAN_THANH' | string;
  creatorId?: number;
  creatorName?: string;
  notes?: string;
  approvedByUserId?: number;
  approvedByUserName?: string;
  approvedAt?: string;
  rejectionReason?: string;
  moneyTransferredAt?: string;
  moneyTransferNotes?: string;
  moneyReceivedByUserId?: number;
  moneyReceivedByName?: string;
  moneyReceivedAt?: string;
  receiptVoucherId?: number;
  receiptVoucherCode?: string;
  items?: ScrapSaleItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateScrapSaleRequest {
  warehouseId: number;
  buyerName: string;
  buyerPhone?: string;
  notes?: string;
  items: {
    supplyItemId: number;
    quantity: number;
    unitPrice: number;
    notes?: string;
  }[];
}

export interface CategoryStat {
  category: string;
  categoryName: string;
  itemCount: number;
  inStockQuantity: number;
  damagedQuantity: number;
}

export interface SupplyDashboardStats {
  totalWarehouses: number;
  totalItems: number;
  totalInStock: number;
  totalDamaged: number;
  pendingRecallTickets: number;
  resolvedRecallTickets: number;
  totalImportTickets: number;
  totalExportTickets: number;
  totalScrapSales?: number;
  totalScrapRevenue?: number;
  totalDeployedAssets?: number;
  stockHealthRate?: number;
  categoryStats?: CategoryStat[];
  lowStockAlerts: SupplyInventoryDetail[];
}

export interface PostOfficeAsset {
  id: number;
  postOfficeId: number;
  postOfficeCode?: string;
  postOfficeName: string;
  postOfficeType?: string;
  supplyItemId: number;
  itemCode: string;
  itemName: string;
  category?: string;
  unit?: string;
  quantity: number;
  lastReceivedAt?: string;
  lastRecalledAt?: string;
  notes?: string;
  updatedAt?: string;
}

export interface Post {
  id: number;
  title: string;
  slug: string;
  summary?: string;
  content: string;
  thumbnailUrl?: string;
  category: string;
  categoryName?: string;
  status: string;
  authorName?: string;
  authorId?: number;
  viewCount: number;
  isFeatured: boolean;
  publishedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PostSummary {
  id: number;
  title: string;
  slug: string;
  summary?: string;
  thumbnailUrl?: string;
  category: string;
  categoryName?: string;
  status: string;
  authorName?: string;
  viewCount: number;
  isFeatured: boolean;
  publishedAt?: string;
  createdAt: string;
}

export interface PostPageResponse {
  items: PostSummary[];
  totalElements: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
}

export interface RoleOverviewCard {
  key: string;
  title: string;
  value: string;
  numericValue: number;
  unit: string;
  subtitle: string;
  icon: string;
  tone: string;
  route: string;
}

export interface RoleOverviewItem {
  label: string;
  value: string;
  subtext?: string;
  badge?: string;
  tone?: string;
  route?: string;
}

export interface RoleOverviewSection {
  key: string;
  title: string;
  description?: string;
  items: RoleOverviewItem[];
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

export interface RoleOverviewResponse {
  primaryRole: string;
  scopeTitle: string;
  scopeSubtitle: string;
  roleBadges: string[];
  orderStats: DashboardStats;
  cards: RoleOverviewCard[];
  sections: RoleOverviewSection[];
  overdueOrders?: OverdueOrderItem[];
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
  referenceCode?: string;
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
  avgWithdrawalAmount: number;
  maxWithdrawalAmount: number;
  uniqueUsersCount: number;
  completedCount: number;
  pendingCount: number;
  rejectedCount: number;
  dailyBreakdownInMonth: PeriodWithdrawalBucket[];
  monthlyBreakdownInYear: PeriodWithdrawalBucket[];
  yearlyBreakdown: PeriodWithdrawalBucket[];
}

// ==================== GIAO HÀNG HỎA TỐC (INSTANT) & HỒ SƠ NHÂN VIÊN ====================

export interface InstantPricingConfig {
  id?: number;
  baseFare: number;
  baseDistanceKm: number;
  pricePerKm: number;
  minFare: number;
  driverCommissionRate: number;
  maxActiveInstantOrdersPerDriver?: number;
  isActive: boolean;
  updatedAt?: string;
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
  lastSenderRole?: 'SHOP' | 'DRIVER' | string | null;
  lastSenderName?: string | null;
  lastMessageAt?: string | null;
  messageCount: number;
}

export interface PricingSurgeRule {
  id: number;
  name: string;
  ruleType: 'WEATHER' | 'HOLIDAY' | 'PEAK_HOUR' | 'CUSTOM' | string;
  adjustmentMode: 'MULTIPLIER' | 'FIXED_ADD' | string;
  value: number;
  provinceName?: string | null;
  startAt?: string | null;
  endAt?: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface PricingSurgeRuleRequest {
  name: string;
  ruleType: 'WEATHER' | 'HOLIDAY' | 'PEAK_HOUR' | 'CUSTOM' | string;
  adjustmentMode: 'MULTIPLIER' | 'FIXED_ADD' | string;
  value: number;
  provinceName?: string | null;
  startAt?: string | null;
  endAt?: string | null;
  isActive?: boolean;
}

export interface InstantQuoteRequest {
  senderLat?: number;
  senderLng?: number;
  receiverLat?: number;
  receiverLng?: number;
  distanceKm?: number;
  provinceName?: string;
  codAmount?: number;
  itemValue?: number;
}

export interface InstantQuoteResponse {
  distanceKm: number;
  baseAmount: number;
  surgeAmount: number;
  surgeRuleSummary?: string;
  appliedRules?: PricingSurgeRule[];
  shippingFee: number;
  codFee: number;
  insuranceFee: number;
  totalFee: number;
  driverCommissionRate: number;
  driverCommissionAmount: number;
  driverNetAmount: number;
  requiredDriverWalletBalance: number;
}

export interface DemandZoneSummary {
  zoneId: string;
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  waitingOrders: number;
  onlineDrivers: number;
  demandRatio: number;
  recommendedMultiplier: number;
  intensity: 'SURGE' | 'HIGH' | 'NORMAL' | string;
}

export interface SurgeSuggestionResponse {
  shouldEnableSurge: boolean;
  shouldDisableSurge: boolean;
  recommendedRuleType: string;
  recommendedMultiplier: number;
  summary: string;
  hotZones: DemandZoneSummary[];
  activePeakRules: PricingSurgeRule[];
  goDispatchAvailable?: boolean;
  totalWaitingOrders?: number;
  totalOnlineDrivers?: number;
  generatedAt?: string;
}

export interface EmployeeProfile {
  id?: number;
  userId: number;
  username?: string;
  fullName?: string;
  phoneNumber?: string;
  email?: string;
  approvalStatus?: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | string;
  roles?: string[];
  citizenId?: string;
  dateOfBirth?: string;
  permanentAddress?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  driverLicenseNumber?: string;
  driverLicenseClass?: string;
  vehiclePlate?: string;
  vehicleBrand?: string;
  idCardFrontUrl?: string;
  idCardBackUrl?: string;
  driverLicenseUrl?: string;
  criminalRecordUrl?: string;
  approvedBy?: number;
  approvedAt?: string;
  rejectionReason?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface StaffProfileSummary {
  userId: number;
  username: string;
  fullName: string;
  phoneNumber?: string;
  email?: string;
  isActive: boolean;
  approvalStatus?: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | string;
  roles: string[];
  managedProvinceId?: number;
  managedProvinceName?: string;
  assignedPostOfficeId?: number;
  postOfficeName?: string;
  employeeProfile?: EmployeeProfile | null;
  profile?: EmployeeProfile | null;
  citizenId?: string;
  dateOfBirth?: string;
  permanentAddress?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  driverLicenseNumber?: string;
  driverLicenseClass?: string;
  vehiclePlate?: string;
  vehicleBrand?: string;
  idCardFrontUrl?: string;
  idCardBackUrl?: string;
  driverLicenseUrl?: string;
  criminalRecordUrl?: string;
  rejectionReason?: string;
  approvedAt?: string;
}

export interface OcrOrderExtractionResponse {
  receiverName?: string | null;
  receiverPhone?: string | null;
  receiverAddress?: string | null;
  provinceText?: string | null;
  matchedProvinceId?: number | null;
  wardText?: string | null;
  matchedWardName?: string | null;
  itemName?: string | null;
  actualWeightGram?: number | null;
  codAmount?: number | null;
  notes?: string | null;
  confidence?: number | null;
  warnings: string[];
  requiresManualReview: boolean;
}

