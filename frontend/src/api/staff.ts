import apiClient from './client';
import {
  StaffUser,
  CreateStaffRequest,
  UpdateStaffRequest,
  EmployeeProfile,
  StaffProfileSummary,
} from '../types';

export const staffApi = {
  getStaffList: async (role?: string, provinceId?: number, postOfficeId?: number): Promise<StaffUser[]> => {
    const params: any = {};
    if (role) params.role = role;
    if (provinceId) params.provinceId = provinceId;
    if (postOfficeId) params.postOfficeId = postOfficeId;
    const res = await apiClient.get('/management/staff', { params });
    return res.data.data;
  },

  getAssignableRoles: async (): Promise<string[]> => {
    const res = await apiClient.get('/management/staff/assignable-roles');
    return res.data.data;
  },

  createStaff: async (data: CreateStaffRequest): Promise<StaffUser> => {
    const res = await apiClient.post('/management/staff', data);
    return res.data.data;
  },

  updateStaff: async (id: number, data: UpdateStaffRequest): Promise<StaffUser> => {
    const res = await apiClient.put(`/management/staff/${id}`, data);
    return res.data.data;
  },

  toggleStaffStatus: async (id: number): Promise<StaffUser> => {
    const res = await apiClient.put(`/management/staff/${id}/toggle-status`);
    return res.data.data;
  },

  deleteStaff: async (id: number): Promise<void> => {
    await apiClient.delete(`/management/staff/${id}`);
  },

  // === HỒ SƠ NHÂN VIÊN & DUYỆT TÀI XẾ HỎA TỐC ===
  getStaffProfiles: async (params?: { approvalStatus?: string; role?: string }): Promise<StaffProfileSummary[]> => {
    const query: any = {};
    if (params?.approvalStatus) query.approvalStatus = params.approvalStatus;
    if (params?.role) query.role = params.role;
    const res = await apiClient.get('/staff/profiles', { params: query });
    return res.data.data;
  },

  getStaffProfile: async (userId: number): Promise<EmployeeProfile> => {
    const res = await apiClient.get(`/staff/${userId}/profile`);
    return res.data.data;
  },

  upsertStaffProfile: async (userId: number, data: Partial<EmployeeProfile>): Promise<EmployeeProfile> => {
    const res = await apiClient.put(`/staff/${userId}/profile`, data);
    return res.data.data;
  },

  approveInstantDriver: async (
    userId: number,
    action: 'APPROVE' | 'REJECT',
    rejectionReason?: string
  ): Promise<EmployeeProfile | StaffProfileSummary> => {
    const res = await apiClient.patch(`/staff/${userId}/approval`, {
      action,
      status: action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
      rejectionReason: rejectionReason || undefined,
    });
    return res.data.data;
  },

  deleteDriverProfile: async (userId: number): Promise<void> => {
    await apiClient.delete(`/staff/${userId}/profile`);
  },
};
