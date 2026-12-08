import { useSettingsStore } from '../store/settingsStore';
import type { ClientSettings } from '../api/settingsApi';

/** Shown until the server settings are loaded, and when the server has no name configured. */
export const DEFAULT_SERVER_NAME = 'Konnek';

// Same values as the server's seeded defaults, used until /api/settings/client has answered
const DEFAULT_MAX_MESSAGE_LENGTH = 5000;
const DEFAULT_MAX_UPLOAD_MB = 100;
const DEFAULT_MAX_ROOM_MEMBERS = 1000;
const BYTES_PER_MB = 1024 * 1024;

export function serverNameOf(settings: ClientSettings | null | undefined): string {
  const name = settings?.serverName?.trim();
  return name ? name : DEFAULT_SERVER_NAME;
}

/**
 * Message length as the server measures it: Unicode code points, so an emoji counts as one character
 * (`String.length` counts UTF-16 units and would count most emoji twice).
 */
export function messageLength(text: string): number {
  let count = 0;
  for (const _ of text) count++;
  return count;
}

export function maxMessageLengthOf(settings: ClientSettings | null | undefined): number {
  return settings?.maxMessageLength && settings.maxMessageLength > 0
    ? settings.maxMessageLength
    : DEFAULT_MAX_MESSAGE_LENGTH;
}

/** Effective per-file upload limit in bytes (avatars, covers and room avatars use the same limit). */
export function maxUploadBytesOf(settings: ClientSettings | null | undefined): number {
  if (settings?.maxFileUploadSizeBytes && settings.maxFileUploadSizeBytes > 0) {
    return settings.maxFileUploadSizeBytes;
  }
  const mb = settings?.maxFileUploadSizeMB && settings.maxFileUploadSizeMB > 0
    ? settings.maxFileUploadSizeMB
    : DEFAULT_MAX_UPLOAD_MB;
  return Math.floor(mb * BYTES_PER_MB);
}

export function maxRoomMembersOf(settings: ClientSettings | null | undefined): number {
  return settings?.maxRoomMembers && settings.maxRoomMembers > 0
    ? settings.maxRoomMembers
    : DEFAULT_MAX_ROOM_MEMBERS;
}

/** Formats a byte limit as megabytes for messages ("25", "2.5"). */
export function formatMegabytes(bytes: number): string {
  const mb = bytes / BYTES_PER_MB;
  return Number.isInteger(mb) ? String(mb) : mb.toFixed(1);
}

export const getServerName = () => serverNameOf(useSettingsStore.getState().clientSettings);
export const getMaxMessageLength = () => maxMessageLengthOf(useSettingsStore.getState().clientSettings);
export const getMaxUploadBytes = () => maxUploadBytesOf(useSettingsStore.getState().clientSettings);
export const getMaxRoomMembers = () => maxRoomMembersOf(useSettingsStore.getState().clientSettings);
