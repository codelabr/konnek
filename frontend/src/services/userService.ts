import type { User, AdminUserDetail, AdminUpdateUserRequest, PageResponse, UserListParams } from '../types';
import apiClient from './api';

export const userService = {
  getCurrentUser: async (): Promise<User> => {
    const response = await apiClient.get('/api/users/me');
    return response.data;
  },

  getUsers: async ({ search, status, page, size }: UserListParams = {}): Promise<PageResponse<User>> => {
    const response = await apiClient.get<PageResponse<User>>('/api/users', {
      // undefined params are omitted by axios, so "all" filters are simply not sent
      params: { search: search || undefined, status, page, size },
    });
    return response.data;
  },

  /** Presence ping; `isActive: false` lets the server mark the user AWAY after its inactivity timeout. */
  sendHeartbeat: async (isActive: boolean): Promise<void> => {
    await apiClient.post('/api/users/heartbeat', { isActive });
  },

  setUserEnabled: async (userId: number, enabled: boolean): Promise<User> => {
    const response = await apiClient.patch(`/api/users/${userId}/enabled`, { enabled });
    return response.data;
  },

  // Admin endpoints
  getUserForAdmin: async (userId: number): Promise<AdminUserDetail> => {
    const response = await apiClient.get(`/api/users/${userId}/admin`);
    return response.data;
  },

  updateUserByAdmin: async (userId: number, data: AdminUpdateUserRequest): Promise<AdminUserDetail> => {
    const response = await apiClient.put(`/api/users/${userId}/admin`, data);
    return response.data;
  },
};
