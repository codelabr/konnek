import apiClient from './axiosConfig';
import type {
  Classification,
  CreateClassificationRequest,
  UpdateClassificationRequest,
} from '../types/classification';

export const classificationApi = {
  /**
   * Get all classifications for the current user
   */
  getClassifications: async (): Promise<Classification[]> => {
    const response = await apiClient.get('/classifications');
    return response.data;
  },

  /**
   * Get a specific classification by ID
   */
  getClassification: async (id: number): Promise<Classification> => {
    const response = await apiClient.get(`/classifications/${id}`);
    return response.data;
  },

  /**
   * Create a new classification
   */
  createClassification: async (request: CreateClassificationRequest): Promise<Classification> => {
    const response = await apiClient.post('/classifications', request);
    return response.data;
  },

  /**
   * Update an existing classification
   */
  updateClassification: async (
    id: number,
    request: UpdateClassificationRequest
  ): Promise<Classification> => {
    const response = await apiClient.put(`/classifications/${id}`, request);
    return response.data;
  },

  /**
   * Delete a classification
   */
  deleteClassification: async (id: number): Promise<void> => {
    await apiClient.delete(`/classifications/${id}`);
  },

  /**
   * Reorder classifications
   */
  reorderClassifications: async (orderedIds: number[]): Promise<Classification[]> => {
    const response = await apiClient.post('/classifications/reorder', { orderedIds });
    return response.data;
  },
};
