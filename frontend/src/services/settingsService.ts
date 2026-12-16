import { apiClient } from './api';
import type {
  AdminProfile,
  CacheClearResult,
  ClientSettings,
  CleanupOptions,
  CleanupResult,
  IntegrationSettings,
  ServerSettings,
  SystemInfo,
} from '@/types';

export type ConnectionTestService = 's3' | 'redis' | 'keycloak' | 'livekit' | 'sip' | 'llm';

export const settingsService = {
  getAdminProfile: async (): Promise<AdminProfile> => {
    const response = await apiClient.get('/api/admin/settings/profile');
    return response.data;
  },

  // Readable by moderators too (the admin settings endpoints are ADMIN only)
  getClientSettings: async (): Promise<ClientSettings> => {
    const response = await apiClient.get('/api/settings/client');
    return response.data;
  },

  getServerSettings: async (): Promise<ServerSettings> => {
    const response = await apiClient.get('/api/admin/settings/server');
    return response.data;
  },

  updateServerSettings: async (settings: ServerSettings): Promise<ServerSettings> => {
    const response = await apiClient.put('/api/admin/settings/server', settings);
    return response.data;
  },

  // Read-only; every status is a live connection test made by the server
  getIntegrationSettings: async (): Promise<IntegrationSettings> => {
    const response = await apiClient.get('/api/admin/settings/integrations');
    return response.data;
  },

  testConnection: async (
    service: ConnectionTestService
  ): Promise<{ success: boolean; message: string; timestamp: string }> => {
    const response = await apiClient.post(`/api/admin/settings/test-connection/${service}`);
    return response.data;
  },

  getSystemInfo: async (): Promise<SystemInfo> => {
    const response = await apiClient.get('/api/admin/settings/system-info');
    return response.data;
  },

  runCleanup: async (options: CleanupOptions): Promise<CleanupResult> => {
    const response = await apiClient.post('/api/admin/settings/maintenance/cleanup', options);
    return response.data;
  },

  // Clears the Redis caches that are rebuilt from the database (contacts, room membership)
  clearCache: async (): Promise<CacheClearResult> => {
    const response = await apiClient.post('/api/admin/settings/maintenance/cache/clear');
    return response.data;
  },

  // Deletes every room summary; rooms are not summarized again from the start
  deleteAllSummaries: async (): Promise<{ segmentsDeleted: number }> => {
    const response = await apiClient.delete('/api/admin/settings/summaries');
    return response.data;
  },

  // Rebuilds the Meilisearch message index in the background; searchEnabled is false when MEILI_URL is not set
  reindexSearch: async (): Promise<{ searchEnabled: boolean; queuedMessages: number }> => {
    const response = await apiClient.post('/api/admin/search/reindex');
    return response.data;
  },
};
