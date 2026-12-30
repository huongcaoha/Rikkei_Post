import apiClient from './client';

export type ComplaintCategory =
  | 'NOT_DELIVERED'
  | 'RUDE_BEHAVIOR'
  | 'OVERCHARGED'
  | 'DAMAGED_GOODS'
  | 'WRONG_COD'
  | 'OTHER';

export interface OrderComplaintItem {
  id: number;
  orderId: number;
  trackingCode: string;
  orderStatus?: string;
  serviceType?: string;
  itemName?: string;
  codAmount?: number;
  totalFee?: number;
  paymentParty?: string;
  paymentMethod?: string;
  deliveredAt?: string;
  merchantId: number;
  merchantName?: string;
  merchantPhone?: string;
  senderName?: string;
  senderPhone?: string;
  senderAddress?: string;
  receiverName?: string;
  receiverPhone?: string;
  receiverAddress?: string;
  driverId?: number;
  driverName?: string;
  driverPhone?: string;
  driverAvatarUrl?: string;
  driverVehiclePlate?: string;
  driverVehicleBrand?: string;
  driverTypeLabel?: string;
  category: ComplaintCategory | string;
  categoryLabel: string;
  title: string;
  description: string;
  evidenceUrls?: string;
  status: 'OPEN' | 'INVESTIGATING' | 'RESOLVED' | 'REJECTED' | string;
  resolutionNote?: string;
  resolvedBy?: number;
  resolvedByName?: string;
  resolvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateOrderComplaintPayload {
  trackingCode: string;
  category: ComplaintCategory | string;
  title?: string;
  description: string;
  evidenceUrls?: string;
}

export interface ResolveOrderComplaintPayload {
  status: 'INVESTIGATING' | 'RESOLVED' | 'REJECTED';
  resolutionNote: string;
}

export interface ComplaintCopilotPolicyReference {
  title: string;
  excerpt: string;
  similarityScore?: number;
}

export interface ComplaintCopilotSuggestionResponse {
  complaintId: number;
  trackingCode: string;
  timelineSummary: string;
  keyFindings: string[];
  recommendedStatus: 'INVESTIGATING' | 'RESOLVED' | 'REJECTED' | string;
  suggestedAction: string;
  draftResolutionNote: string;
  matchedPolicies: ComplaintCopilotPolicyReference[];
  aiPowered: boolean;
}

export interface DriverCancelReasonEntry {
  attempt: number;
  driverId?: number;
  driverName?: string;
  driverPhone?: string;
  reason: string;
  cancelledAt?: string;
}

export const COMPLAINT_CATEGORY_OPTIONS: { value: ComplaintCategory; label: string }[] = [
  { value: 'NOT_DELIVERED', label: 'Tài xế chưa giao hàng nhưng đã bấm hoàn thành' },
  { value: 'RUDE_BEHAVIOR', label: 'Tài xế bất lịch sự / thái độ kém' },
  { value: 'OVERCHARGED', label: 'Tài xế thu thêm tiền / thu thừa tiền của khách' },
  { value: 'DAMAGED_GOODS', label: 'Hàng hóa bị hư hỏng / mất mát' },
  { value: 'WRONG_COD', label: 'Sai sót đối soát / thu sai tiền COD' },
  { value: 'OTHER', label: 'Khiếu nại khác' },
];

export function parseDriverCancelReasons(raw?: string): DriverCancelReasonEntry[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return raw
      .split(/\r?\n|;\s*/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((reason, idx) => ({ attempt: idx + 1, reason }));
  }
}

export const complaintApi = {
  createComplaint: async (payload: CreateOrderComplaintPayload): Promise<OrderComplaintItem> => {
    const res = await apiClient.post('/complaints', payload);
    return res.data.data;
  },

  getMyComplaints: async (
    page = 0,
    size = 20
  ): Promise<{ content: OrderComplaintItem[]; totalElements: number }> => {
    const res = await apiClient.get('/complaints/my', { params: { page, size } });
    return res.data.data;
  },

  getByTrackingCode: async (trackingCode: string): Promise<OrderComplaintItem[]> => {
    const res = await apiClient.get(`/complaints/order/${encodeURIComponent(trackingCode)}`);
    return res.data.data || [];
  },

  getAllComplaints: async (
    status?: string,
    page = 0,
    size = 20
  ): Promise<{ content: OrderComplaintItem[]; totalElements: number }> => {
    const params: Record<string, any> = { page, size };
    if (status && status !== 'ALL') params.status = status;
    const res = await apiClient.get('/complaints', { params });
    return res.data.data;
  },

  resolveComplaint: async (
    complaintId: number,
    payload: ResolveOrderComplaintPayload
  ): Promise<OrderComplaintItem> => {
    const res = await apiClient.patch(`/complaints/${complaintId}/resolve`, payload);
    return res.data.data;
  },

  getAiCopilotAssist: async (complaintId: number): Promise<ComplaintCopilotSuggestionResponse> => {
    const res = await apiClient.post(`/complaints/${complaintId}/ai-assist`);
    return res.data.data;
  },
};
