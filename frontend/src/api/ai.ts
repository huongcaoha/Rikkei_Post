import type { AxiosResponse } from 'axios';
import api from './client';
import { ApiResponse, VrpOptimizeResult } from '../types';

export interface AiChatResponsePayload {
  reply: string;
  detectedIntent: string;
  structuredData?: any;
  suggestions?: string[];
}

export interface PredictEtaParams {
  senderProvinceId: number;
  receiverProvinceId: number;
  serviceType?: string;
  distanceKm?: number;
  senderDistrictId?: number;
  receiverDistrictId?: number;
  senderWardName?: string;
  receiverWardName?: string;
  senderLat?: number;
  senderLng?: number;
  receiverLat?: number;
  receiverLng?: number;
  departureHour?: number;
  weatherCondition?: 'CLEAR' | 'RAIN' | 'HEAVY_RAIN' | 'STORM' | string;
}

export interface PredictEtaPayload {
  estimatedDeliveryAt: string;
  minHours: number;
  maxHours: number;
  transitDescription: string;
  confidenceLevel: string;
  sampleSize?: number;
  osrmDistanceKm?: number;
  weatherFactor?: number;
  basisSummary?: string;
  appliedFactors?: string[];
}

function predictEta(params: PredictEtaParams): Promise<AxiosResponse<ApiResponse<PredictEtaPayload>>>;
function predictEta(
  senderProvinceId: number,
  receiverProvinceId: number,
  serviceType?: string,
  distanceKm?: number
): Promise<AxiosResponse<ApiResponse<PredictEtaPayload>>>;
function predictEta(
  senderProvinceIdOrParams: number | PredictEtaParams,
  receiverProvinceId?: number,
  serviceType: string = 'STANDARD',
  distanceKm?: number
) {
  const payload: PredictEtaParams =
    typeof senderProvinceIdOrParams === 'object'
      ? {
          ...senderProvinceIdOrParams,
          serviceType: senderProvinceIdOrParams.serviceType || 'STANDARD',
        }
      : {
          senderProvinceId: senderProvinceIdOrParams,
          receiverProvinceId: receiverProvinceId as number,
          serviceType,
          distanceKm,
        };

  return api.post<ApiResponse<PredictEtaPayload>>('/ai/predict-eta', payload);
}

export const aiApi = {
  chat: (message: string, history?: Array<{ role: string; content: string }>) =>
    api.post<ApiResponse<AiChatResponsePayload>>('/ai/chat', { message, history }),

  optimizeRoute: (data: {
    trackingCodes?: string[];
    startLat?: number;
    startLng?: number;
    startAddress?: string;
    shipperId?: number;
    applyToShipper?: boolean;
  }) => api.post<ApiResponse<VrpOptimizeResult>>('/ai/vrp/optimize', data),

  optimizeShipperRoute: (shipperId: number, lat?: number, lng?: number, applySequence: boolean = true) =>
    api.post<ApiResponse<VrpOptimizeResult>>(`/ai/vrp/shipper/${shipperId}/optimize`, null, {
      params: { lat, lng, applySequence },
    }),

  predictEta,
};
