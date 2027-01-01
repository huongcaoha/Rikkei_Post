import api from './client';
import {
  ApiResponse,
  MerchantWallet,
  ReconciliationSheet,
  ReconciliationDetail,
  WalletTransaction,
  AccountantWithdrawalItem,
  WithdrawalStatsResponse,
} from '../types';

const extractDownloadFilename = (contentDisposition: string | undefined, fallback: string): string => {
  if (!contentDisposition) return fallback;
  const utf8Match = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      const decoded = decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, ''));
      if (decoded) return decoded;
    } catch {
      // Fallback to standard filename parsing
    }
  }
  const plainMatch = contentDisposition.match(/filename=["']?([^;"']+)["']?/i);
  if (plainMatch?.[1]?.trim()) {
    return plainMatch[1].trim();
  }
  return fallback;
};

export const billingApi = {
  getWallet: (merchantId?: number) =>
    api.get<ApiResponse<MerchantWallet>>('/billing/wallet', {
      params: merchantId ? { merchantId } : {},
    }),

  updateWalletBank: (bankName: string, bankAccountNumber: string, bankAccountHolder: string) =>
    api.put<ApiResponse<MerchantWallet>>('/billing/wallet/bank', null, {
      params: { bankName, bankAccountNumber, bankAccountHolder },
    }),

  createReconciliationSheet: (data: { merchantId?: number; startDate?: string; endDate?: string; trackingCodes?: string[] }) =>
    api.post<ApiResponse<ReconciliationSheet>>('/billing/reconciliations', data),

  getReconciliationSheets: (params?: { merchantId?: number; status?: string; page?: number; size?: number }) =>
    api.get<ApiResponse<{ content: ReconciliationSheet[]; totalElements: number; totalPages: number }>>('/billing/reconciliations', { params }),

  getSheetDetail: (id: number) =>
    api.get<ApiResponse<ReconciliationDetail>>(`/billing/reconciliations/${id}`),

  getSheetDetailByCode: (code: string) =>
    api.get<ApiResponse<ReconciliationDetail>>(`/billing/reconciliations/code/${code}`),

  approveAndPayout: (id: number, data?: { bankTransactionCode?: string; notes?: string }) =>
    api.post<ApiResponse<ReconciliationSheet>>(`/billing/reconciliations/${id}/approve`, data || {}),

  requestWithdrawal: (data: { amount: number; bankName?: string; bankAccountNumber?: string; bankAccountHolder?: string; notes?: string }) =>
    api.post<ApiResponse<WalletTransaction>>('/billing/wallet/withdraw', data),

  getWalletTransactions: (params?: { merchantId?: number; page?: number; size?: number }) =>
    api.get<ApiResponse<{ content: WalletTransaction[]; totalElements: number; totalPages: number }>>('/billing/wallet/transactions', { params }),

  exportCsvUrl: (id: number) => `${api.defaults.baseURL}/billing/reconciliations/${id}/export-csv`,

  downloadReconciliationCsv: async (id: number): Promise<{ blob: Blob; filename: string }> => {
    const res = await api.get(`/billing/reconciliations/${id}/export-csv`, {
      responseType: 'blob',
    });
    const contentDisposition =
      res.headers?.['content-disposition'] || res.headers?.['Content-Disposition'];
    const filename = extractDownloadFilename(contentDisposition, `doi-soat-${id}.csv`);
    return {
      blob: res.data as Blob,
      filename,
    };
  },

  getAccountantWithdrawals: (params?: {
    day?: string;
    month?: number;
    year?: number;
    startDate?: string;
    endDate?: string;
    status?: string;
    search?: string;
    page?: number;
    size?: number;
  }) =>
    api.get<ApiResponse<{ content: AccountantWithdrawalItem[]; totalElements: number; totalPages: number }>>(
      '/billing/accountant/withdrawals',
      { params }
    ),

  getAccountantWithdrawalStats: (params?: { date?: string; month?: number; year?: number }) =>
    api.get<ApiResponse<WithdrawalStatsResponse>>('/billing/accountant/withdrawals/stats', { params }),

  downloadWithdrawalsCsv: async (params?: {
    day?: string;
    month?: number;
    year?: number;
    startDate?: string;
    endDate?: string;
    status?: string;
    search?: string;
  }) => {
    const res = await api.get('/billing/accountant/withdrawals/export-csv', {
      params,
      responseType: 'blob',
    });
    return res.data as Blob;
  },

  updateWithdrawalStatus: (id: number, data: { status: string; auditNote?: string }) =>
    api.patch<ApiResponse<AccountantWithdrawalItem>>(`/billing/accountant/withdrawals/${id}/status`, data),
};
