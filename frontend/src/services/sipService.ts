import apiClient from './api';
import { getHttpStatus } from '../utils/apiError';

export interface SipConfiguration {
  id?: number;
  name: string;
  /** SIP domain the extensions register on */
  sipUri: string;
  wsServer: string;
  description?: string;
  active?: boolean;
  updatedAt?: string;
}

export interface SipConfigurationRequest {
  name: string;
  /** SIP domain (field name kept by the API) */
  sipUri: string;
  wsServer: string;
  description?: string;
}

export const sipService = {
  /**
   * Get current SIP configuration (admin view, no password)
   */
  getConfiguration: async (): Promise<SipConfiguration | null> => {
    try {
      const response = await apiClient.get<SipConfiguration>('/api/sip/admin/config');
      return response.data;
    } catch (error) {
      if (getHttpStatus(error) === 404) {
        return null;
      }
      throw error;
    }
  },

  /**
   * Create or update SIP configuration
   */
  saveConfiguration: async (config: SipConfigurationRequest): Promise<SipConfiguration> => {
    const response = await apiClient.post<SipConfiguration>('/api/sip/admin/config', config);
    return response.data;
  },
};
