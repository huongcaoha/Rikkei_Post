import apiClient from './client';

export interface LlmConfigItem {
  id: number;
  provider: 'GEMINI' | 'OPENAI' | 'ANTHROPIC' | 'DEEPSEEK';
  modelName: string;
  maskedApiKey: string;
  baseUrl?: string;
  temperature: number;
  maxTokens: number;
  isActive: boolean;
  isDefault: boolean;
  lastTestedAt?: string;
  lastTestStatus?: 'SUCCESS' | 'FAILED' | 'PENDING';
  lastTestLatencyMs?: number;
  description?: string;
  createdAt?: string;
}

export interface CreateLlmConfigRequest {
  provider: string;
  modelName: string;
  apiKey: string;
  baseUrl?: string;
  temperature?: number;
  maxTokens?: number;
  isActive?: boolean;
  isDefault?: boolean;
  description?: string;
}

export interface UpdateLlmConfigRequest {
  modelName?: string;
  apiKey?: string;
  baseUrl?: string;
  temperature?: number;
  maxTokens?: number;
  isActive?: boolean;
  isDefault?: boolean;
  description?: string;
}

export interface TestKeyRequest {
  provider: string;
  apiKey: string;
  modelName?: string;
  baseUrl?: string;
}

export interface TestKeyResponse {
  success: boolean;
  message: string;
  latencyMs: number;
  testedAt: string;
}

// RAG Documents
export interface RagDocumentItem {
  id: number;
  fileName: string;
  title: string;
  documentType: string;
  fileSize: number;
  chunkCount: number;
  status: string;
  uploadedBy: string;
  createdAt: string;
}

export interface RagChunkItem {
  id: number;
  documentId: number;
  chunkIndex: number;
  title: string;
  content: string;
  similarityScore?: number;
  tokenCount?: number;
  createdAt?: string;
}

export interface RagQueryTestRequest {
  query: string;
  topK?: number;
}

export interface RagQueryTestResponse {
  query: string;
  relevantChunks: RagChunkItem[];
  generatedAnswer: string;
  searchTimeMs: number;
}

// AI Marketing
export interface AutoBlogLogItem {
  id: number;
  title: string;
  slug: string;
  category: string;
  occasion: string;
  generationType: 'SCHEDULED' | 'MANUAL';
  postId?: number;
  viewCount: number;
  thumbnailUrl: string;
  summary: string;
  createdAt: string;
}

export interface SocialLeadItem {
  id: number;
  platform: 'FACEBOOK' | 'GOOGLE' | 'TIKTOK' | 'INSTAGRAM';
  authorName: string;
  postTitle?: string;
  postUrl?: string;
  inquiryContent: string;
  aiComment?: string;
  aiGeneratedComment?: string;
  status: string;
  potentialScore?: number;
  sentiment?: string;
  sourceContext?: string;
  createdAt: string;
}

export const adminAiApi = {
  // LLM Configurations
  getLlmConfigs: () => apiClient.get('/admin/llm-configs').then((r) => r.data.data),
  createLlmConfig: (data: CreateLlmConfigRequest) =>
    apiClient.post('/admin/llm-configs', data).then((r) => r.data.data),
  updateLlmConfig: (id: number, data: UpdateLlmConfigRequest) =>
    apiClient.put(`/admin/llm-configs/${id}`, data).then((r) => r.data.data),
  deleteLlmConfig: (id: number) =>
    apiClient.delete(`/admin/llm-configs/${id}`).then((r) => r.data.data),
  setDefaultLlmConfig: (id: number) =>
    apiClient.post(`/admin/llm-configs/${id}/set-default`).then((r) => r.data.data),
  testLlmKey: (data: TestKeyRequest) =>
    apiClient.post<any, { data: { data: TestKeyResponse } }>('/admin/llm-configs/test', data).then((r) => r.data.data),

  // RAG Knowledge Base
  getRagDocuments: () => apiClient.get('/admin/rag/documents').then((r) => r.data.data),
  uploadRagDocument: (formData: FormData) =>
    apiClient.post('/admin/rag/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then((r) => r.data.data),
  uploadRagPdf: (formData: FormData) =>
    apiClient.post('/admin/rag/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then((r) => r.data.data),
  deleteRagDocument: (id: number) =>
    apiClient.delete(`/admin/rag/documents/${id}`).then((r) => r.data.data),
  getDocumentChunks: (docId: number) =>
    apiClient.get(`/admin/rag/documents/${docId}/chunks`).then((r) => r.data.data),
  deleteDocumentChunks: (docId: number) =>
    apiClient.delete(`/admin/rag/documents/${docId}/chunks`).then((r) => r.data.data),
  deleteChunk: (chunkId: number) =>
    apiClient.delete(`/admin/rag/chunks/${chunkId}`).then((r) => r.data.data),
  bulkDeleteChunks: (chunkIds: number[]) =>
    apiClient.post('/admin/rag/chunks/bulk-delete', { chunkIds }).then((r) => r.data.data),
  testRagQuery: (data: RagQueryTestRequest) =>
    apiClient.post('/admin/rag/test-query', data).then((r) => r.data.data),

  // AI Marketing
  getAutoBlogLogs: () => apiClient.get('/admin/ai-marketing/auto-blog-logs').then((r) => r.data.data),
  triggerAutoBlog: (customOccasion?: string) =>
    apiClient.post('/admin/ai-marketing/auto-blog/trigger', { customOccasion }).then((r) => r.data.data),
  getSocialLeads: () => apiClient.get('/admin/ai-marketing/social-leads').then((r) => r.data.data),
  scanSocialLeads: () => apiClient.post('/admin/ai-marketing/social-leads/scan').then((r) => r.data.data),
  simulateSocialLead: (data: { platform: string; author: string; inquiryText: string }) =>
    apiClient.post('/admin/ai-marketing/social-leads/simulate', data).then((r) => r.data.data),
};
