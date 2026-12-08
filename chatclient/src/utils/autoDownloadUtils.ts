/**
 * Utility functions for auto-download media settings
 */

export type AutoDownloadSetting = 'ALWAYS' | 'WIFI_ONLY' | 'NEVER';

/**
 * Check if we're on a WiFi connection
 * Uses Navigator.connection API if available
 */
export function isOnWifi(): boolean {
  // Check if the Network Information API is available
  const connection = (navigator as unknown as { connection?: { type?: string; effectiveType?: string } }).connection;

  if (!connection) {
    // If we can't detect, assume we should auto-download (desktop browser likely on WiFi/ethernet)
    return true;
  }

  // Check connection type
  // 'wifi' and 'ethernet' are considered WiFi/unlimited connections
  const connectionType = connection.type;
  if (connectionType === 'wifi' || connectionType === 'ethernet') {
    return true;
  }

  // If type is 'cellular' or similar, it's not WiFi
  if (connectionType === 'cellular' || connectionType === 'bluetooth' || connectionType === 'wimax') {
    return false;
  }

  // Fallback: check effective type (4g might be on phone, but could also be desktop)
  // If no connection type info, default to true for better UX
  return true;
}

/**
 * Check if media should be auto-downloaded based on setting and network
 */
export function shouldAutoDownload(setting: AutoDownloadSetting): boolean {
  switch (setting) {
    case 'ALWAYS':
      return true;
    case 'NEVER':
      return false;
    case 'WIFI_ONLY':
      return isOnWifi();
    default:
      return true;
  }
}
