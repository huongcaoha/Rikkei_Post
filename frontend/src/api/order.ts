import apiClient from './client';
import {
  CreateOrderRequest,
  Order,
  DashboardStats,
  OrderTrackingLog,
  MerchantAddress,
  RoleOverviewResponse,
  OrderRiskAssessmentRequest,
  OrderRiskAssessmentResponse,
  OcrOrderExtractionResponse,
  OrderChatMessage,
  OrderChatSession,
  OrderChatThreadSummary,
  RateInstantDriverRequest,
} from '../types';

export const orderApi = {
  createOrder: async (data: CreateOrderRequest): Promise<Order> => {
    const res = await apiClient.post('/orders', data);
    return res.data.data;
  },

  getDefaultSenderAddress: async (): Promise<MerchantAddress | null> => {
    const res = await apiClient.get('/orders/default-sender-address');
    return res.data.data;
  },

  saveDefaultSenderAddress: async (data: MerchantAddress): Promise<MerchantAddress> => {
    const res = await apiClient.post('/orders/default-sender-address', data);
    return res.data.data;
  },

  createBatchOrders: async (orders: CreateOrderRequest[]): Promise<any> => {
    const res = await apiClient.post('/orders/batch', { orders });
    return res.data.data;
  },

  getMyOrders: async (
    page = 0,
    size = 10,
    status?: string,
    startDate?: string,
    endDate?: string
  ): Promise<{ content: Order[]; totalElements: number; totalPages: number }> => {
    const params: any = { page, size };
    if (status && status !== 'ALL') {
      params.status = status;
    }
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;
    const res = await apiClient.get('/orders/merchant/my-orders', { params });
    return res.data.data;
  },

  getDashboardStats: async (startDate?: string, endDate?: string): Promise<DashboardStats> => {
    const params: any = {};
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;
    const res = await apiClient.get('/orders/merchant/dashboard-stats', { params });
    return res.data.data;
  },

  getRoleOverview: async (startDate?: string, endDate?: string): Promise<RoleOverviewResponse> => {
    const params: any = {};
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;
    const res = await apiClient.get('/dashboard/overview', { params });
    return res.data.data;
  },

  getOrderByTrackingCode: async (trackingCode: string): Promise<Order> => {
    const res = await apiClient.get(`/orders/${trackingCode}`);
    return res.data.data;
  },

  trackOrderPublic: async (trackingCode: string): Promise<{ order: Order; timeline: OrderTrackingLog[]; routeWaypoints?: any[] }> => {
    const res = await apiClient.get(`/orders/track/${trackingCode}`);
    return res.data.data;
  },

  cancelOrder: async (trackingCode: string, reason?: string): Promise<Order> => {
    const res = await apiClient.post(`/orders/${encodeURIComponent(trackingCode)}/cancel`, {
      reason: reason?.trim() || undefined,
    });
    return res.data.data;
  },

  rateInstantDriver: async (trackingCode: string, data: RateInstantDriverRequest): Promise<Order> => {
    const res = await apiClient.post(`/orders/${encodeURIComponent(trackingCode)}/rate-driver`, data);
    return res.data.data;
  },

  getMyOrderChatSessions: async (): Promise<OrderChatThreadSummary[]> => {
    const res = await apiClient.get('/orders/chat/sessions');
    return res.data.data || [];
  },

  getOrderChat: async (trackingCode: string): Promise<OrderChatSession> => {
    const res = await apiClient.get(`/orders/${encodeURIComponent(trackingCode)}/chat`);
    return res.data.data;
  },

  sendOrderChatMessage: async (trackingCode: string, content: string): Promise<OrderChatMessage> => {
    const res = await apiClient.post(`/orders/${encodeURIComponent(trackingCode)}/chat/messages`, {
      content: content.trim(),
    });
    return res.data.data;
  },

  assessRisk: async (data: OrderRiskAssessmentRequest): Promise<OrderRiskAssessmentResponse> => {
    const res = await apiClient.post('/orders/assess-risk', data);
    return res.data.data;
  },

  extractOrderFromImage: async (file: File): Promise<OcrOrderExtractionResponse> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.postForm('/orders/ocr-extract', formData);
    return res.data.data;
  },
};
