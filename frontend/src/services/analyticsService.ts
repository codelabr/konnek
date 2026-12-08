import { apiClient } from './api';
import type {
  AnalyticsOverview,
  UserAnalytics,
  MessageAnalytics,
  RoomAnalytics,
  MediaAnalytics,
} from '@/types';

const API_URL = '/api/analytics';

/**
 * A resolved analytics range: [from, to) as UTC ISO instants, plus the browser's IANA time zone in which the
 * server groups day and hour series (so per-day counts are per local day).
 */
export interface DateRange {
  from: string;
  to: string;
  tz: string;
}

function rangeParams(range: DateRange) {
  return { from: range.from, to: range.to, tz: range.tz };
}

export const analyticsService = {
  getOverview: async (range: DateRange): Promise<AnalyticsOverview> => {
    const response = await apiClient.get<AnalyticsOverview>(`${API_URL}/overview`, { params: rangeParams(range) });
    return response.data;
  },

  getUserAnalytics: async (range: DateRange): Promise<UserAnalytics> => {
    const response = await apiClient.get<UserAnalytics>(`${API_URL}/users`, { params: rangeParams(range) });
    return response.data;
  },

  getMessageAnalytics: async (range: DateRange): Promise<MessageAnalytics> => {
    const response = await apiClient.get<MessageAnalytics>(`${API_URL}/messages`, { params: rangeParams(range) });
    return response.data;
  },

  getRoomAnalytics: async (range: DateRange): Promise<RoomAnalytics> => {
    const response = await apiClient.get<RoomAnalytics>(`${API_URL}/rooms`, { params: rangeParams(range) });
    return response.data;
  },

  getMediaAnalytics: async (range: DateRange): Promise<MediaAnalytics> => {
    const response = await apiClient.get<MediaAnalytics>(`${API_URL}/media`, { params: rangeParams(range) });
    return response.data;
  },
};
