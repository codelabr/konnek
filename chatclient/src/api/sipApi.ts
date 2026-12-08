import apiClient from './axiosConfig';
import type {
  SipConfiguration,
  SipConfigurationRequest,
  UserServiceCode,
  UserServiceCodeRequest,
  SipCallLog,
  SipCallLogRequest,
  SipAccessResponse,
  PagedResponse,
} from '../types/sip';

export const sipApi = {
  // ==================== SIP Configuration ====================

  /**
   * Get SIP configuration (if user has access)
   */
  getConfiguration: async (): Promise<SipConfiguration | null> => {
    try {
      const response = await apiClient.get('/sip/config');
      return response.data;
    } catch {
      return null;
    }
  },

  /**
   * Check if current user has SIP access
   */
  checkAccess: async (): Promise<boolean> => {
    try {
      const response = await apiClient.get<SipAccessResponse>('/sip/access');
      return response.data.hasAccess;
    } catch {
      return false;
    }
  },

  /**
   * Get current user's service code
   */
  getMyServiceCode: async (): Promise<UserServiceCode | null> => {
    try {
      const response = await apiClient.get('/sip/my-service-code');
      return response.data;
    } catch {
      return null;
    }
  },

  // ==================== Admin Endpoints ====================

  /**
   * Get SIP configuration (admin view)
   */
  getAdminConfiguration: async (): Promise<SipConfiguration | null> => {
    try {
      const response = await apiClient.get('/sip/admin/config');
      return response.data;
    } catch {
      return null;
    }
  },

  /**
   * Save SIP configuration (admin only)
   */
  saveConfiguration: async (request: SipConfigurationRequest): Promise<SipConfiguration> => {
    const response = await apiClient.post('/sip/admin/config', request);
    return response.data;
  },

  /**
   * Assign service code to a user (admin only)
   */
  assignServiceCode: async (request: UserServiceCodeRequest): Promise<UserServiceCode> => {
    const response = await apiClient.post('/sip/admin/service-codes', request);
    return response.data;
  },

  /**
   * Revoke service code from a user (admin only)
   */
  revokeServiceCode: async (userId: number): Promise<void> => {
    await apiClient.delete(`/sip/admin/service-codes/${userId}`);
  },

  /**
   * Get all service code assignments (admin only)
   */
  getAllServiceCodes: async (): Promise<UserServiceCode[]> => {
    const response = await apiClient.get('/sip/admin/service-codes');
    return response.data;
  },

  // ==================== SIP Call Logs ====================

  /**
   * Log a SIP call
   */
  logCall: async (request: SipCallLogRequest): Promise<SipCallLog> => {
    const response = await apiClient.post('/sip/calls', request);
    return response.data;
  },

  /**
   * Update a SIP call log
   */
  updateCallLog: async (id: number, request: SipCallLogRequest): Promise<SipCallLog> => {
    const response = await apiClient.put(`/sip/calls/${id}`, request);
    return response.data;
  },

  /**
   * Get SIP call history
   */
  getCallHistory: async (page: number = 0, size: number = 20): Promise<PagedResponse<SipCallLog>> => {
    const response = await apiClient.get('/sip/calls/history', {
      params: { page, size },
    });
    return response.data;
  },

  /**
   * Get SIP call history before cursor (for infinite scroll)
   */
  getCallHistoryBeforeCursor: async (cursor: string, size: number = 20): Promise<SipCallLog[]> => {
    const response = await apiClient.get('/sip/calls/history/before', {
      params: { cursor, size },
    });
    return response.data;
  },

  /**
   * Get SIP call history after cursor (for infinite scroll)
   */
  getCallHistoryAfterCursor: async (cursor: string, size: number = 20): Promise<SipCallLog[]> => {
    const response = await apiClient.get('/sip/calls/history/after', {
      params: { cursor, size },
    });
    return response.data;
  },

  /**
   * Delete a SIP call log
   */
  deleteCallLog: async (id: number): Promise<void> => {
    await apiClient.delete(`/sip/calls/${id}`);
  },

  /**
   * Get calls with a specific phone number
   */
  getCallsWithPhoneNumber: async (phoneNumber: string): Promise<SipCallLog[]> => {
    const response = await apiClient.get('/sip/calls/by-phone', {
      params: { phoneNumber },
    });
    return response.data;
  },
};
