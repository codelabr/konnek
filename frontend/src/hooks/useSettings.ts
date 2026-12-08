import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { settingsService, type ConnectionTestService } from '@/services/settingsService';
import { AUDIT_LOG_KEY } from '@/hooks/useAuditLog';
import type { CleanupOptions, ServerSettings } from '@/types';

export const ADMIN_PROFILE_KEY = ['admin-profile'] as const;
export const SERVER_SETTINGS_KEY = ['server-settings'] as const;
export const INTEGRATION_SETTINGS_KEY = ['integration-settings'] as const;
export const SYSTEM_INFO_KEY = ['system-info'] as const;
export const CLIENT_SETTINGS_KEY = ['client-settings'] as const;

export const DEFAULT_SERVER_NAME = 'Konnek';
const CLIENT_SETTINGS_STALE_MS = 5 * 60 * 1000;

/** Server name from the admin settings (fallback "Konnek"); also keeps the document title in sync. */
export function useServerName(): string {
  const { data } = useQuery({
    queryKey: CLIENT_SETTINGS_KEY,
    queryFn: settingsService.getClientSettings,
    staleTime: CLIENT_SETTINGS_STALE_MS,
  });
  const name = data?.serverName?.trim() || DEFAULT_SERVER_NAME;
  useEffect(() => {
    document.title = `${name} - Admin Portal`;
  }, [name]);
  return name;
}

export function useAdminProfile() {
  return useQuery({ queryKey: ADMIN_PROFILE_KEY, queryFn: settingsService.getAdminProfile });
}

export function useServerSettings() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: SERVER_SETTINGS_KEY, queryFn: settingsService.getServerSettings });
  const update = useMutation({
    mutationFn: (settings: ServerSettings) => settingsService.updateServerSettings(settings),
    onSuccess: (updated) => {
      queryClient.setQueryData(SERVER_SETTINGS_KEY, updated);
      queryClient.invalidateQueries({ queryKey: CLIENT_SETTINGS_KEY });
      queryClient.invalidateQueries({ queryKey: AUDIT_LOG_KEY });
    },
  });
  return { ...query, update };
}

/** Loading this runs live connection tests on the server, so it is not refetched on window focus. */
export function useIntegrationSettings() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: INTEGRATION_SETTINGS_KEY,
    queryFn: settingsService.getIntegrationSettings,
    refetchOnWindowFocus: false,
  });
  const testConnection = useMutation({
    mutationFn: (service: ConnectionTestService) => settingsService.testConnection(service),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: INTEGRATION_SETTINGS_KEY });
    },
  });
  return { ...query, testConnection };
}

export function useSystemInfo() {
  return useQuery({ queryKey: SYSTEM_INFO_KEY, queryFn: settingsService.getSystemInfo });
}

export function useMaintenanceActions() {
  const queryClient = useQueryClient();
  const runCleanup = useMutation({
    mutationFn: (options: CleanupOptions) => settingsService.runCleanup(options),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SYSTEM_INFO_KEY });
      queryClient.invalidateQueries({ queryKey: INTEGRATION_SETTINGS_KEY });
      queryClient.invalidateQueries({ queryKey: AUDIT_LOG_KEY });
    },
  });
  const clearCache = useMutation({
    mutationFn: settingsService.clearCache,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: AUDIT_LOG_KEY });
    },
  });
  return { runCleanup, clearCache };
}
