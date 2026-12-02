import apiClient from './client';

export interface BackupHistoryItem {
  id: number;
  fileName: string;
  fileSize: number;
  fileSizeFormatted: string;
  backupType: string;
  status: string;
  errorMessage?: string;
  durationMs?: number;
  sha256Checksum?: string;
  r2ObjectKey?: string;
  r2Url?: string;
  storageLocation?: 'LOCAL_AND_R2' | 'LOCAL_ONLY' | 'R2_ONLY' | string;
  r2ErrorMessage?: string;
  createdAt: string;
}

export interface BackupStatusData {
  enabled: boolean;
  cronExpression: string;
  lastBackupTime?: string;
  lastBackupStatus: string;
  totalBackups: number;
  totalStorageBytes: number;
  totalStorageFormatted: string;
  r2Configured: boolean;
  r2Connected: boolean;
  r2BucketName?: string;
  r2Endpoint?: string;
  r2Message?: string;
  r2TotalObjects: number;
  r2TotalStorageBytes: number;
  r2TotalStorageFormatted: string;
}

export interface R2ObjectItem {
  objectKey: string;
  fileName: string;
  sizeBytes: number;
  sizeFormatted: string;
  lastModified: string;
  etag: string;
  url: string;
}

export const backupApi = {
  getStatus: (): Promise<BackupStatusData> =>
    apiClient.get<BackupStatusData>('/admin/backup/status').then((r) => r.data),

  getHistory: (): Promise<BackupHistoryItem[]> =>
    apiClient.get<BackupHistoryItem[]>('/admin/backup/history').then((r) => r.data),

  triggerBackup: (): Promise<BackupHistoryItem> =>
    apiClient.post<BackupHistoryItem>('/admin/backup/trigger').then((r) => r.data),

  syncToR2: (id: number): Promise<BackupHistoryItem> =>
    apiClient.post<BackupHistoryItem>(`/admin/backup/${id}/sync-r2`).then((r) => r.data),

  restoreFromHistory: (id: number): Promise<{ message: string }> =>
    apiClient.post<{ message: string }>(`/admin/backup/restore/history/${id}`).then((r) => r.data),

  restoreFromUpload: (file: File): Promise<{ message: string }> => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient
      .postForm<{ message: string }>('/admin/backup/restore/upload', formData)
      .then((r) => r.data);
  },

  downloadBackupBlob: (id: number): Promise<Blob> =>
    apiClient.get(`/admin/backup/download/${id}`, { responseType: 'blob' }).then((r) => r.data),

  listR2Objects: (): Promise<R2ObjectItem[]> =>
    apiClient.get<R2ObjectItem[]>('/admin/backup/r2/objects').then((r) => r.data),

  downloadR2Blob: (objectKey: string): Promise<Blob> =>
    apiClient
      .get('/admin/backup/r2/download', { params: { key: objectKey }, responseType: 'blob' })
      .then((r) => r.data),

  restoreFromR2: (objectKey: string): Promise<{ message: string }> =>
    apiClient
      .post<{ message: string }>('/admin/backup/r2/restore', null, { params: { key: objectKey } })
      .then((r) => r.data),

  deleteR2Object: (objectKey: string): Promise<{ message: string }> =>
    apiClient
      .delete<{ message: string }>('/admin/backup/r2/objects', { params: { key: objectKey } })
      .then((r) => r.data),
};
