import { apiClient } from './api';
import type { AuditEvent, AuditLogParams, PageResponse, ReencryptResult } from '@/types';

const API_URL = '/api/admin/security';

export const securityService = {
  getAuditLog: async ({ action, actor, from, to, page, size }: AuditLogParams = {}): Promise<PageResponse<AuditEvent>> => {
    const response = await apiClient.get<PageResponse<AuditEvent>>(`${API_URL}/audit`, {
      params: {
        action: action || undefined,
        actor: actor || undefined,
        from: from || undefined,
        to: to || undefined,
        page,
        size,
      },
    });
    return response.data;
  },

  // Only needed after rotating DATA_ENCRYPTION_KEY: rewrites sensitive columns with the active key
  reencryptData: async (): Promise<ReencryptResult> => {
    const response = await apiClient.post<ReencryptResult>(`${API_URL}/reencrypt`);
    return response.data;
  },
};
