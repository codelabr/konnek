import apiClient from './axiosConfig';
import type { ForwardTargetResponse } from '../types';

export interface GetForwardTargetsParams {
  query?: string;
  filter?: string;
  limit?: number;
  offset?: number;
}

export const forwardApi = {
  getForwardTargets: async (params: GetForwardTargetsParams = {}): Promise<ForwardTargetResponse> => {
    const response = await apiClient.get('/forward/targets', {
      params: {
        query: params.query || undefined,
        filter: params.filter || undefined,
        limit: params.limit ?? 20,
        offset: params.offset ?? 0,
      },
    });
    return response.data;
  },
};
