import apiClient from './client';
import { ApiResponse, Post, PostSummary, PostPageResponse } from '../types';

export const postApi = {
  // Admin endpoints
  uploadPostImage: async (file: File): Promise<ApiResponse<{ url: string }>> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.postForm<ApiResponse<{ url: string }>>('/admin/posts/upload-image', formData);
    return res.data;
  },

  createPost: async (data: Partial<Post>): Promise<ApiResponse<Post>> => {
    const res = await apiClient.post<ApiResponse<Post>>('/admin/posts', data);
    return res.data;
  },

  updatePost: async (id: number, data: Partial<Post>): Promise<ApiResponse<Post>> => {
    const res = await apiClient.put<ApiResponse<Post>>(`/admin/posts/${id}`, data);
    return res.data;
  },

  deletePost: async (id: number): Promise<ApiResponse<void>> => {
    const res = await apiClient.delete<ApiResponse<void>>(`/admin/posts/${id}`);
    return res.data;
  },

  getPostById: async (id: number): Promise<ApiResponse<Post>> => {
    const res = await apiClient.get<ApiResponse<Post>>(`/admin/posts/${id}`);
    return res.data;
  },

  getAdminPosts: async (params?: {
    status?: string;
    category?: string;
    keyword?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    size?: number;
  }): Promise<ApiResponse<PostPageResponse>> => {
    const res = await apiClient.get<ApiResponse<PostPageResponse>>('/admin/posts', { params });
    return res.data;
  },

  // Public endpoints
  getPublicPosts: async (params?: {
    category?: string;
    keyword?: string;
    page?: number;
    size?: number;
  }): Promise<ApiResponse<PostPageResponse>> => {
    const res = await apiClient.get<ApiResponse<PostPageResponse>>('/posts/public', { params });
    return res.data;
  },

  getPublicPostBySlug: async (slug: string): Promise<ApiResponse<Post>> => {
    const res = await apiClient.get<ApiResponse<Post>>(`/posts/public/${slug}`);
    return res.data;
  },

  getFeaturedPosts: async (): Promise<ApiResponse<PostSummary[]>> => {
    const res = await apiClient.get<ApiResponse<PostSummary[]>>('/posts/public/featured');
    return res.data;
  },

  getPolicyPosts: async (): Promise<ApiResponse<PostSummary[]>> => {
    const res = await apiClient.get<ApiResponse<PostSummary[]>>('/posts/public/policy');
    return res.data;
  },

  getLatestNews: async (): Promise<ApiResponse<PostSummary[]>> => {
    const res = await apiClient.get<ApiResponse<PostSummary[]>>('/posts/public/latest');
    return res.data;
  },
};
