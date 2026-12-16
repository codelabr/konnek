import apiClient from './axiosConfig';

/** Admin-controlled server settings (`GET /api/settings/client`, also pushed as SETTINGS_UPDATED on /topic/settings). */
export interface ClientSettings {
  serverName: string;
  messageEditTimeLimitMinutes: number;
  messageWithdrawTimeLimitMinutes: number;
  maxMessageLength: number;
  /** Effective per-file upload limit (stricter of the admin setting and the server's multipart limit); may be fractional */
  maxFileUploadSizeMB: number;
  maxFileUploadSizeBytes: number;
  maxRoomMembers: number;
  maxRoomsPerUser: number;
  /** Room summaries are on for the server and an LLM is configured */
  summariesAvailable?: boolean;
}

// Enums matching backend
export type ImageQuality = 'ORIGINAL' | 'STANDARD';
export type AutoDownload = 'ALWAYS' | 'WIFI_ONLY' | 'NEVER';
export type AudioQuality = 'STANDARD' | 'HIGH';
export type VideoResolution = 'SD_360P' | 'HD_720P' | 'FHD_1080P';

export interface UserSettings {
  // Notifications
  desktopNotifications: boolean;
  notificationSounds: boolean;
  showMessagePreview: boolean;
  notificationDelaySeconds: number;
  notificationDisplaySeconds: number;

  // Chat
  emoticonConversion: boolean;
  enterKeySends: boolean;
  showLinkPreviews: boolean;

  // Privacy
  showOnlineStatus: boolean;
  sendReadReceipts: boolean;
  showTypingIndicator: boolean;

  // Media
  imageSendQuality: ImageQuality;
  autoDownloadMedia: AutoDownload;
  audioRecordingQuality: AudioQuality;
  maxAudioDurationMinutes: number;

  // Appearance
  emojiAnimations: boolean;

  // Calls
  allowStrangersToCall: boolean;
  callTimeoutSeconds: number;
  videoResolution: VideoResolution;
  bandwidthAdaptation: boolean;
  dataSaverMode: boolean;
  shareAudioOnScreenShare: boolean;
  reconnectTimeoutSeconds: number;

  // Language
  language: string;

  // Room summaries: shown only for the room types switched on here
  summaryEnabled: boolean;
  summaryDirect: boolean;
  summaryGroup: boolean;
  summaryChannel: boolean;
}

export const settingsApi = {
  getClientSettings: async (): Promise<ClientSettings> => {
    const response = await apiClient.get('/settings/client');
    return response.data;
  },

  getUserSettings: async (): Promise<UserSettings> => {
    const response = await apiClient.get('/settings');
    return response.data;
  },

  updateUserSettings: async (settings: Partial<UserSettings>): Promise<UserSettings> => {
    const response = await apiClient.put('/settings', settings);
    return response.data;
  },

  resetUserSettings: async (): Promise<UserSettings> => {
    const response = await apiClient.post('/settings/reset');
    return response.data;
  },
};
