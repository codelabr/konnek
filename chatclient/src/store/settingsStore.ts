import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { settingsApi, type ClientSettings, type UserSettings, type ImageQuality, type AutoDownload, type AudioQuality, type VideoResolution } from '../api/settingsApi';
import { DEFAULT_LANGUAGE } from '../i18n';

// ===== Local Settings (device-specific, stored in localStorage) =====
interface LocalSettings {
  // Appearance
  fontSize: 'small' | 'medium' | 'large';
  messageDensity: 'compact' | 'comfortable' | 'spacious';
  timeFormat: '12h' | '24h';

  // Notifications
  soundVolume: number; // 0-100

  // Internal tracking
  hasPromptedNotificationPermission: boolean;
}

// ===== Default Values =====
const DEFAULT_LOCAL_SETTINGS: LocalSettings = {
  fontSize: 'medium',
  messageDensity: 'comfortable',
  timeFormat: '24h',
  soundVolume: 50,
  hasPromptedNotificationPermission: false,
};

const DEFAULT_USER_SETTINGS: UserSettings = {
  // Notifications
  desktopNotifications: true,
  notificationSounds: true,
  showMessagePreview: true,
  notificationDelaySeconds: 3,
  notificationDisplaySeconds: 5,
  // Chat
  emoticonConversion: true,
  enterKeySends: true,
  showLinkPreviews: true,
  // Privacy
  showOnlineStatus: true,
  sendReadReceipts: true,
  showTypingIndicator: true,
  // Media
  imageSendQuality: 'STANDARD',
  autoDownloadMedia: 'ALWAYS',
  audioRecordingQuality: 'STANDARD',
  maxAudioDurationMinutes: 5,
  // Appearance
  emojiAnimations: true,
  // Calls
  allowStrangersToCall: true,
  callTimeoutSeconds: 30,
  videoResolution: 'HD_720P',
  bandwidthAdaptation: true,
  dataSaverMode: false,
  shareAudioOnScreenShare: false,
  reconnectTimeoutSeconds: 30,
  // Language
  language: DEFAULT_LANGUAGE, // same default as i18n (fallbackLng) and App.tsx
  // Room summaries (off until the user turns them on)
  summaryEnabled: false,
  summaryDirect: true,
  summaryGroup: true,
  summaryChannel: true,
};

// Server settings are reloaded at most this often (on window focus and by the periodic refresh)
export const CACHE_DURATION_MS = 5 * 60 * 1000;

// Default server config values
const DEFAULT_MESSAGE_EDIT_TIME_LIMIT_MINUTES = 60;
const DEFAULT_MESSAGE_WITHDRAW_TIME_LIMIT_MINUTES = 60;

interface SettingsState {
  // Local settings (persisted to localStorage)
  local: LocalSettings;

  // Synced settings (from backend)
  synced: UserSettings;
  syncedLoading: boolean;
  syncedError: string | null;
  syncedLastFetched: number | null;

  // Server configuration settings (read-only)
  clientSettings: ClientSettings | null;
  clientSettingsLoading: boolean;
  clientSettingsError: string | null;
  clientSettingsLastFetched: number | null;

  // ===== Local Settings Actions =====
  setFontSize: (size: 'small' | 'medium' | 'large') => void;
  setMessageDensity: (density: 'compact' | 'comfortable' | 'spacious') => void;
  setTimeFormat: (format: '12h' | '24h') => void;
  setSoundVolume: (volume: number) => void;
  setHasPromptedNotificationPermission: (prompted: boolean) => void;

  // ===== Synced Settings Actions =====
  fetchUserSettings: () => Promise<void>;
  updateUserSettings: (settings: Partial<UserSettings>) => Promise<void>;
  resetUserSettings: () => Promise<void>;

  // Convenience setters for synced settings (updates local state immediately, syncs to backend)
  setSyncedSetting: <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => void;

  // ===== Server Config Actions =====
  /** Loads server settings unless the cached copy is younger than CACHE_DURATION_MS; `force` skips the cache. */
  fetchClientSettings: (force?: boolean) => Promise<void>;
  /** Applies settings pushed by the server (SETTINGS_UPDATED). */
  applyClientSettings: (settings: ClientSettings) => void;
  getMessageEditTimeLimitMinutes: () => number;
  getMessageWithdrawTimeLimitMinutes: () => number;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      // Initial state
      local: DEFAULT_LOCAL_SETTINGS,
      synced: DEFAULT_USER_SETTINGS,
      syncedLoading: false,
      syncedError: null,
      syncedLastFetched: null,
      clientSettings: null,
      clientSettingsLoading: false,
      clientSettingsError: null,
      clientSettingsLastFetched: null,

      // ===== Local Settings Actions =====
      setFontSize: (size) =>
        set((state) => ({
          local: { ...state.local, fontSize: size },
        })),

      setMessageDensity: (density) =>
        set((state) => ({
          local: { ...state.local, messageDensity: density },
        })),

      setTimeFormat: (format) =>
        set((state) => ({
          local: { ...state.local, timeFormat: format },
        })),

      setSoundVolume: (volume) =>
        set((state) => ({
          local: { ...state.local, soundVolume: Math.max(0, Math.min(100, volume)) },
        })),

      setHasPromptedNotificationPermission: (prompted) =>
        set((state) => ({
          local: { ...state.local, hasPromptedNotificationPermission: prompted },
        })),

      // ===== Synced Settings Actions =====
      fetchUserSettings: async () => {
        const { syncedLastFetched, syncedLoading } = get();

        // Skip if already loading
        if (syncedLoading) return;

        // Skip if cache is still valid
        if (syncedLastFetched && Date.now() - syncedLastFetched < CACHE_DURATION_MS) {
          return;
        }

        set({ syncedLoading: true, syncedError: null });

        try {
          const settings = await settingsApi.getUserSettings();
          set({
            synced: settings,
            syncedLoading: false,
            syncedLastFetched: Date.now(),
          });
        } catch (error) {
          console.error('Failed to fetch user settings:', error);
          set({
            syncedLoading: false,
            syncedError: 'Failed to fetch settings',
          });
        }
      },

      updateUserSettings: async (settings) => {
        // Optimistic update
        set((state) => ({
          synced: { ...state.synced, ...settings },
        }));

        try {
          const updated = await settingsApi.updateUserSettings(settings);
          set({
            synced: updated,
            syncedLastFetched: Date.now(),
          });
        } catch (error) {
          console.error('Failed to update user settings:', error);
          // Revert optimistic update by re-fetching
          get().fetchUserSettings();
          throw error;
        }
      },

      resetUserSettings: async () => {
        set({ syncedLoading: true });

        try {
          const defaults = await settingsApi.resetUserSettings();
          set({
            synced: defaults,
            syncedLoading: false,
            syncedLastFetched: Date.now(),
          });
        } catch (error) {
          console.error('Failed to reset user settings:', error);
          set({ syncedLoading: false });
          throw error;
        }
      },

      setSyncedSetting: (key, value) => {
        set((state) => ({
          synced: { ...state.synced, [key]: value },
        }));
      },

      // ===== Server Config Actions =====
      fetchClientSettings: async (force = false) => {
        const { clientSettingsLastFetched, clientSettingsLoading } = get();

        // Skip if already loading
        if (clientSettingsLoading) return;

        // Skip if cache is still valid
        if (!force && clientSettingsLastFetched && Date.now() - clientSettingsLastFetched < CACHE_DURATION_MS) {
          return;
        }

        set({ clientSettingsLoading: true, clientSettingsError: null });

        try {
          const settings = await settingsApi.getClientSettings();
          set({
            clientSettings: settings,
            clientSettingsLoading: false,
            clientSettingsLastFetched: Date.now(),
          });
        } catch (error) {
          console.error('Failed to fetch client settings:', error);
          set({
            clientSettingsLoading: false,
            clientSettingsError: 'Failed to fetch settings',
          });
        }
      },

      applyClientSettings: (settings) => {
        set({ clientSettings: settings, clientSettingsError: null, clientSettingsLastFetched: Date.now() });
      },

      getMessageEditTimeLimitMinutes: () => {
        const { clientSettings } = get();
        return clientSettings?.messageEditTimeLimitMinutes ?? DEFAULT_MESSAGE_EDIT_TIME_LIMIT_MINUTES;
      },

      getMessageWithdrawTimeLimitMinutes: () => {
        const { clientSettings } = get();
        return clientSettings?.messageWithdrawTimeLimitMinutes ?? DEFAULT_MESSAGE_WITHDRAW_TIME_LIMIT_MINUTES;
      },
    }),
    {
      name: 'settings-storage',
      partialize: (state) => ({
        // Only persist local settings to localStorage
        local: state.local,
        // Also persist synced settings as a cache (will be refreshed from server)
        synced: state.synced,
      }),
    }
  )
);

// ===== Convenience Hooks =====

// Re-export types for use in components
export type { LocalSettings, UserSettings, ImageQuality, AutoDownload, AudioQuality, VideoResolution };
