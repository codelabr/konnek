import apiClient from './axiosConfig';
import type { Message } from '../types';

export interface LocationPoint {
  id: number;
  latitude: number;
  longitude: number;
  accuracy?: number;
  recordedAt: string;
}

export interface LocationData {
  id: number;
  locationShareId: number;
  latitude: number;
  longitude: number;
  accuracy?: number;
  isLive: boolean;
  status: 'ACTIVE' | 'ENDED';
  durationMinutes?: number;
  startedAt: string;
  endedAt?: string;
  expiresAt?: string;
  lastUpdate?: string;
  updatedAt?: string;
  endReason?: 'EXPIRED' | 'STOPPED' | 'OFFLINE';
  points?: LocationPoint[];
}

export interface ShareLocationRequest {
  roomId: number;
  latitude: number;
  longitude: number;
  accuracy?: number;
}

export interface StartLiveLocationRequest {
  roomId: number;
  latitude: number;
  longitude: number;
  accuracy?: number;
  durationMinutes: number;
}

export interface UpdateLocationRequest {
  latitude: number;
  longitude: number;
  accuracy?: number;
}

export const locationApi = {
  /**
   * Share current location (one-time)
   */
  shareCurrentLocation: async (request: ShareLocationRequest): Promise<Message> => {
    const response = await apiClient.post('/locations/current', request);
    return response.data;
  },

  /**
   * Start live location sharing
   */
  startLiveLocation: async (request: StartLiveLocationRequest): Promise<Message> => {
    const response = await apiClient.post('/locations/live/start', request);
    return response.data;
  },

  /**
   * Update live location position
   */
  updateLiveLocation: async (locationId: number, request: UpdateLocationRequest): Promise<void> => {
    await apiClient.put(`/locations/${locationId}/update`, request);
  },

  /**
   * Stop live location sharing
   */
  stopLiveLocation: async (locationId: number): Promise<void> => {
    await apiClient.post(`/locations/${locationId}/stop`);
  },

  /**
   * Get location with full history for replay
   */
  getLocation: async (locationId: number): Promise<LocationData> => {
    const response = await apiClient.get(`/locations/${locationId}`);
    return response.data;
  },

  /**
   * Get location points for a time range
   */
  getLocationPoints: async (
    locationId: number,
    from?: string,
    to?: string
  ): Promise<LocationPoint[]> => {
    const params: Record<string, string> = {};
    if (from) params.from = from;
    if (to) params.to = to;

    const response = await apiClient.get(`/locations/${locationId}/points`, { params });
    return response.data;
  },

  /**
   * Get active live locations for current user
   */
  getActiveLiveLocations: async (): Promise<LocationData[]> => {
    const response = await apiClient.get('/locations/active');
    return response.data;
  },
};
