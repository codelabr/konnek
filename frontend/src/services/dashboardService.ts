import { apiClient } from './api';
import type { DashboardData } from '@/types';

export const dashboardService = {
  getDashboardData: async (): Promise<DashboardData> => {
    const response = await apiClient.get('/api/admin/dashboard');
    return response.data;
  },
};
