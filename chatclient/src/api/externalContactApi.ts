import apiClient from './axiosConfig';
import type {
  ExternalContact,
  ExternalContactRequest,
  PagedResponse,
} from '../types/sip';

export const externalContactApi = {
  /**
   * Get all external contacts for the current user
   */
  getContacts: async (): Promise<ExternalContact[]> => {
    const response = await apiClient.get('/contacts/external');
    return response.data;
  },

  /**
   * Get contacts with pagination
   */
  getContactsPaged: async (page: number = 0, size: number = 20): Promise<PagedResponse<ExternalContact>> => {
    const response = await apiClient.get('/contacts/external/paged', {
      params: { page, size },
    });
    return response.data;
  },

  /**
   * Search contacts by name or phone number
   */
  searchContacts: async (query: string): Promise<ExternalContact[]> => {
    const response = await apiClient.get('/contacts/external/search', {
      params: { query },
    });
    return response.data;
  },

  /**
   * Get a specific contact by ID
   */
  getContact: async (id: number): Promise<ExternalContact> => {
    const response = await apiClient.get(`/contacts/external/${id}`);
    return response.data;
  },

  /**
   * Find contact by phone number
   */
  findByPhoneNumber: async (phoneNumber: string): Promise<ExternalContact | null> => {
    try {
      const response = await apiClient.get('/contacts/external/by-phone', {
        params: { phoneNumber },
      });
      return response.data;
    } catch {
      return null;
    }
  },

  /**
   * Create a new external contact
   */
  createContact: async (request: ExternalContactRequest): Promise<ExternalContact> => {
    const response = await apiClient.post('/contacts/external', request);
    return response.data;
  },

  /**
   * Update an existing contact
   */
  updateContact: async (id: number, request: ExternalContactRequest): Promise<ExternalContact> => {
    const response = await apiClient.put(`/contacts/external/${id}`, request);
    return response.data;
  },

  /**
   * Delete a contact
   */
  deleteContact: async (id: number): Promise<void> => {
    await apiClient.delete(`/contacts/external/${id}`);
  },
};
