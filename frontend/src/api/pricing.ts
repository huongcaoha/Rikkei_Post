import apiClient from './client';
import {
  PriceEstimate,
  PricingMatrixItem,
  PricingMatrixRequest,
  PricingPolicy,
  InstantPricingConfig,
  PricingSurgeRule,
  PricingSurgeRuleRequest,
  InstantQuoteRequest,
  InstantQuoteResponse,
  SurgeSuggestionResponse,
} from '../types';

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
    merchantTotalOrders?: number;
  }): Promise<PriceEstimate> => {
    const res = await apiClient.post('/pricing/calculate', data);
    return res.data.data;
  },

  getActivePricing: async (): Promise<PricingMatrixItem[]> => {
    const res = await apiClient.get('/pricing/matrix');
    return res.data.data;
  },

  getAllPricingMatrices: async (): Promise<PricingMatrixItem[]> => {
    const res = await apiClient.get('/pricing/matrix/all');
    return res.data.data;
  },

  createPricingMatrix: async (data: PricingMatrixRequest): Promise<PricingMatrixItem> => {
    const res = await apiClient.post('/pricing/matrix', data);
    return res.data.data;
  },

  updatePricingMatrix: async (id: number, data: PricingMatrixRequest): Promise<PricingMatrixItem> => {
    const res = await apiClient.put(`/pricing/matrix/${id}`, data);
    return res.data.data;
  },

  deletePricingMatrix: async (id: number): Promise<void> => {
    await apiClient.delete(`/pricing/matrix/${id}`);
  },

  togglePricingMatrixActive: async (id: number): Promise<PricingMatrixItem> => {
    const res = await apiClient.patch(`/pricing/matrix/${id}/toggle-active`);
    return res.data.data;
  },

  getPricingPolicy: async (): Promise<PricingPolicy> => {
    const res = await apiClient.get('/pricing/policy');
    return res.data.data;
  },

  updatePricingPolicy: async (data: PricingPolicy): Promise<PricingPolicy> => {
    const res = await apiClient.put('/pricing/policy', data);
    return res.data.data;
  },

  // === GIÁ HỎA TỐC (INSTANT) & PHỤ THU ĐỘNG (SURGE RULES) ===
  getInstantConfig: async (): Promise<InstantPricingConfig> => {
    const res = await apiClient.get('/pricing/instant/config');
    return res.data.data;
  },

  updateInstantConfig: async (data: InstantPricingConfig): Promise<InstantPricingConfig> => {
    const res = await apiClient.put('/pricing/instant/config', data);
    return res.data.data;
  },

  getSurgeRules: async (activeOnly?: boolean): Promise<PricingSurgeRule[]> => {
    const params: any = {};
    if (typeof activeOnly === 'boolean') params.activeOnly = activeOnly;
    const res = await apiClient.get('/pricing/instant/surge-rules', { params });
    return res.data.data;
  },

  createSurgeRule: async (data: PricingSurgeRuleRequest): Promise<PricingSurgeRule> => {
    const res = await apiClient.post('/pricing/instant/surge-rules', data);
    return res.data.data;
  },

  updateSurgeRule: async (id: number, data: PricingSurgeRuleRequest): Promise<PricingSurgeRule> => {
    const res = await apiClient.put(`/pricing/instant/surge-rules/${id}`, data);
    return res.data.data;
  },

  toggleSurgeRule: async (id: number): Promise<PricingSurgeRule> => {
    const res = await apiClient.patch(`/pricing/instant/surge-rules/${id}/toggle`);
    return res.data.data;
  },

  deleteSurgeRule: async (id: number): Promise<void> => {
    await apiClient.delete(`/pricing/instant/surge-rules/${id}`);
  },

  quoteInstant: async (data: InstantQuoteRequest): Promise<InstantQuoteResponse> => {
    const res = await apiClient.post('/pricing/instant/quote', data);
    return res.data.data;
  },

  getSurgeSuggestions: async (): Promise<SurgeSuggestionResponse> => {
    const res = await apiClient.get('/pricing/instant/surge-suggestions');
    return res.data.data;
  },

  applySurgeSuggestion: async (data?: {
    action?: 'ENABLE' | 'DISABLE';
    multiplier?: number;
  }): Promise<PricingSurgeRule | null> => {
    const res = await apiClient.post('/pricing/instant/surge-suggestions/apply', data || {});
    return res.data.data;
  },
};
