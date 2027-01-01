export type ApprovalStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
export type PaymentMethod = 'CASH' | 'ONLINE' | 'WALLET';
export type InstantDispatchStatus =
  | 'SEARCHING'
  | 'WAITING_DRIVER'
  | 'ASSIGNED'
  | 'PICKED_UP'
  | 'DELIVERED'
  | 'RETURNING'
  | 'RETURNED'
  | 'NO_DRIVER'
  | 'CANCELLED';

export interface ApiResponse<T> {
  success?: boolean;
  message: string;
  data: T;
  timestamp?: string;
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}

export interface AuthResponse {
  accessToken: string | null;
  refreshToken: string | null;
  tokenType?: string;
  userId: number;
  username: string;
  fullName: string;
  phoneNumber?: string;
  email?: string;
  roles: string[];
  approvalStatus?: ApprovalStatus | string;
  rejectionReason?: string | null;
  avatarUrl?: string | null;
  driverDailyCancelCount?: number;
  driverDailyCancelLimit?: number;
  driverCancelLockedUntil?: string | null;
  driverAverageRating?: number;
  driverRatingCount?: number;
  maxActiveInstantOrdersPerDriver?: number;
}

export interface LoginRequest {
  identifier: string;
  password: string;
}

export interface RegisterInstantDriverRequest {
  username?: string;
  password: string;
  fullName: string;
  phoneNumber: string;
  email: string;
  citizenId: string;
  dateOfBirth?: string;
  permanentAddress: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  driverLicenseNumber: string;
  driverLicenseClass: string;
  vehiclePlate: string;
  vehicleBrand: string;
  idCardFrontUrl?: string;
  idCardBackUrl?: string;
  driverLicenseUrl?: string;
  criminalRecordUrl?: string;
}

export interface DriverStatusResponse {
  userId: number;
  username: string;
  fullName: string;
  approvalStatus: ApprovalStatus | string;
  rejectionReason?: string | null;
  isActive: boolean;
}

export interface EmployeeProfileDto {
  id?: number;
  userId: number;
  username?: string;
  fullName?: string;
  phoneNumber?: string;
  email?: string;
  avatarUrl?: string | null;
  approvalStatus?: ApprovalStatus | string;
  isActive?: boolean;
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
  rejectionReason?: string | null;
}

export interface WalletResponse {
  id: number;
  merchantId: number;
  merchantName?: string;
  availableBalance: number;
  holdingCodBalance?: number;
  totalWithdrawn?: number;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountHolder?: string;
  updatedAt?: string;
}

export interface WalletTransactionResponse {
  id: number;
  merchantId: number;
  transactionCode: string;
  transactionType: string;
  amount: number;
  balanceAfter: number;
  status: string;
  referenceCode?: string;
  description?: string;
  auditNote?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  createdAt: string;
}

export type PayOsTopupStatus = 'PENDING' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED' | string;

export interface CreatePayOsTopupRequest {
  amount: number;
  returnUrl?: string;
  cancelUrl?: string;
}

export interface PayOsTopupResponse {
  topupCode: string;
  orderCode: number;
  amount: number;
  description?: string;
  checkoutUrl: string;
  qrCode: string;
  accountName?: string;
  accountNumber?: string;
  bin?: string;
  status: PayOsTopupStatus;
}

export interface WithdrawWalletRequest {
  amount: number;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountHolder?: string;
  notes?: string;
}

export interface OrderOfferPayload {
  orderId: number;
  trackingCode: string;
  pickupAddress: string;
  pickupLat: number;
  pickupLng: number;
  dropoffAddress: string;
  dropoffLat: number;
  dropoffLng: number;
  senderName?: string;
  senderPhone?: string;
  receiverName?: string;
  receiverPhone?: string;
  itemName?: string;
  actualWeightGram?: number;
  distanceKm: number;
  shippingFee: number;
  driverCommissionAmount: number;
  driverNetAmount: number;
  paymentMethod: PaymentMethod | string;
  paymentParty?: 'SENDER' | 'RECEIVER' | string;
  codAmount?: number;
  timeoutSeconds: number;
  expiresAt?: string;
}

export interface ActiveInstantOrder {
  orderId: number;
  trackingCode: string;
  pickupAddress: string;
  pickupLat: number;
  pickupLng: number;
  dropoffAddress: string;
  dropoffLat: number;
  dropoffLng: number;
  senderName?: string;
  senderPhone?: string;
  receiverName?: string;
  receiverPhone?: string;
  itemName?: string;
  actualWeightGram?: number;
  distanceKm: number;
  shippingFee: number;
  driverCommissionAmount: number;
  driverNetAmount: number;
  paymentMethod: PaymentMethod | string;
  paymentParty?: 'SENDER' | 'RECEIVER' | string;
  codAmount?: number;
  status: 'ASSIGNED' | 'PICKED_UP' | 'DELIVERED' | 'RETURNING' | 'RETURNED';
  assignedAt?: string;
  pickedUpAt?: string;
  returningAt?: string;
  returnFeeAmount?: number;
  returnReason?: string;
}

export interface DriverActiveOrdersResponse {
  orders: DriverOrderHistoryItem[];
  activeCount: number;
  maxActiveOrders: number;
  averageRating?: number;
  ratingCount?: number;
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

export interface InitiateReturnOrderRequest {
  returnFeeAmount: number;
  returnReason: string;
}

export interface CompleteReturnOrderRequest {
  podPhotoUrl?: string;
  podSignatureUrl?: string;
  podLatitude?: number;
  podLongitude?: number;
  podReceiverName?: string;
  returnFeeAmount?: number;
}

export interface DriverOrderHistoryItem {
  id: number;
  trackingCode: string;
  serviceType?: string;
  currentStatus: string;
  instantDispatchStatus?: InstantDispatchStatus | string;
  senderName?: string;
  senderPhone?: string;
  senderAddress?: string;
  receiverName?: string;
  receiverPhone?: string;
  senderLat?: number;
  senderLng?: number;
  receiverLat?: number;
  receiverLng?: number;
  receiverAddress?: string;
  itemName?: string;
  actualWeightGram?: number;
  distanceKm?: number;
  shippingFee?: number;
  totalFee?: number;
  codAmount?: number;
  paymentParty?: string;
  paymentMethod?: PaymentMethod | string;
  driverCommissionAmount?: number;
  returnFeeAmount?: number;
  isShopReturnFeeCollected?: boolean;
  returnFeePaidMethod?: string;
  createdAt?: string;
  updatedAt?: string;
  pickupCompletedAt?: string;
  deliveredAt?: string;
}

export type EarningsPeriod = 'DAY' | 'WEEK' | 'MONTH' | 'YEAR';

export interface EarningsBucketDto {
  key: string;
  label: string;
  grossShippingFee: number;
  commissionAmount: number;
  netEarnings: number;
  completedCount: number;
  returnedCount: number;
}

export interface DriverEarningsStatsResponse {
  period: EarningsPeriod | string;
  anchorDate: string;
  todayEarnings: number;
  weekEarnings: number;
  monthEarnings: number;
  yearEarnings: number;
  periodGrossShippingFee: number;
  periodCommissionAmount: number;
  periodNetEarnings: number;
  periodOnlineEarnings: number;
  periodCashNetEarnings: number;
  periodCompletedCount: number;
  periodReturnedCount: number;
  periodTotalDeposited: number;
  periodTotalWithdrawn: number;
  periodWalletEarningTxSum: number;
  periodWalletCommissionTxSum: number;
  buckets: EarningsBucketDto[];
}

export interface DispatchRouteResponse {
  distanceKm: number;
  durationMinutes: number;
  polyline: [number, number][];
  fallbackUsed: boolean;
}

export interface CompleteOrderPodRequest {
  podPhotoUrl?: string;
  podSignatureUrl?: string;
  podLatitude?: number;
  podLongitude?: number;
  podReceiverName?: string;
  cashCollected?: boolean;
}

export interface DriverLocation {
  lat: number;
  lng: number;
  updatedAt?: number;
}

export interface InstantDriverAttendanceDto {
  id?: number;
  userId?: number;
  workDate?: string;
  checkInTime?: string | null;
  isFaceMatched?: boolean;
  faceMatchConfidence?: number | null;
  status?: string;
}

export interface LivenessStepDto {
  stepIndex: number;
  code: 'STRAIGHT' | 'TURN_LEFT' | 'TURN_RIGHT' | 'LOOK_CLOSE' | 'SMILE_NOD' | string;
  instruction: string;
  durationMs: number;
}

export interface LivenessChallengeResponse {
  challengeId: string;
  expiresInSeconds: number;
  steps: LivenessStepDto[];
}

export interface WaitingOrderSummary {
  orderId: number;
  trackingCode: string;
  senderName?: string;
  senderPhone?: string;
  pickupAddress: string;
  pickupLat: number;
  pickupLng: number;
  receiverName?: string;
  receiverPhone?: string;
  dropoffAddress: string;
  dropoffLat: number;
  dropoffLng: number;
  itemName?: string;
  actualWeightGram?: number;
  distanceKm: number;
  pickupDistanceKm: number;
  shippingFee: number;
  codAmount: number;
  paymentParty?: string;
  driverCommissionAmount: number;
  driverNetAmount: number;
  paymentMethod?: string;
  instantDispatchStatus?: string;
}

export interface DriverCancelOrderResponse {
  order?: Record<string, unknown>;
  driverId: number;
  driverDailyCancelCount: number;
  driverDailyCancelLimit: number;
  driverLocked: boolean;
  driverCancelLockedUntil?: string | null;
  orderAutoCancelled: boolean;
  orderDriverCancelCount: number;
  message: string;
}

export interface DemandHotspotZone {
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
