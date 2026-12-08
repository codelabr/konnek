import type { Message } from '../types';
import type { Room } from '../types';
import { serviceWorkerManager } from './serviceWorkerRegistration';
import i18n from '../i18n';
import { soundUrl } from '../utils/soundUrl';
import { getServerName } from '../utils/serverSettings';

// Notification sound - water droplet sound from Pixabay (royalty-free)
const NOTIFICATION_SOUND_URL = soundUrl('notification.mp3');

/**
 * Convert mention tokens to plain text with @displayName
 * Converts {{mention:userId:displayName:avatarUrl}} to @displayName
 */
function stripMentionsToPlainText(text: string): string {
  const mentionRegex = /\{\{mention:(\d+):([^:}]+)(?::([^}]*))?\}\}/g;
  return text.replace(mentionRegex, (_match, _userId, displayName) => `@${displayName}`);
}

interface NotificationPayload {
  title: string;
  body: string;
  icon?: string;
  tag?: string;
  data?: {
    roomId: number;
    messageId: number;
  };
}

interface CallNotificationPayload {
  callId: number;
  callerName: string;
  callerAvatar?: string;
  isVideo: boolean;
}

interface CallNotificationCallbacks {
  onAnswer: () => void;
  onDecline: () => void;
  onFocus: () => void;
}

interface PendingNotification {
  roomId: number;
  message: Message;
  room: Room;
  timestamp: number;
  playSound: boolean;
  showPreview: boolean;
}

class NotificationService {
  private audio: HTMLAudioElement | null = null;
  private pendingNotifications: PendingNotification[] = [];
  private throttleTimer: ReturnType<typeof setTimeout> | null = null;
  private throttleWindowMs: number = 3000; // Default 3 seconds, can be changed via setDelaySeconds
  private displayDurationMs: number = 5000; // Default 5 seconds, can be changed via setDisplaySeconds
  private avatarCache: Map<string, string> = new Map(); // Cache for base64 avatars
  private activeCallNotification: Notification | null = null;
  // Store callbacks for potential future use with service worker message handling
  // @ts-expect-error - stored for cleanup tracking, read happens in service worker context
  private callNotificationCallbacks: CallNotificationCallbacks | null = null;

  constructor() {
    // Initialize audio element
    if (typeof window !== 'undefined') {
      this.audio = new Audio(NOTIFICATION_SOUND_URL);
      this.audio.volume = 0.5;
    }
  }

  /**
   * Set the notification delay in seconds
   * @param seconds - Delay in seconds (0 for instant, 1-5 for delayed)
   */
  setDelaySeconds(seconds: number): void {
    this.throttleWindowMs = Math.max(0, seconds) * 1000;
  }

  /**
   * Get the current notification delay in seconds
   */
  getDelaySeconds(): number {
    return this.throttleWindowMs / 1000;
  }

  /**
   * Set the notification display duration in seconds
   * @param seconds - Duration in seconds (3, 5, 10, 15, 30)
   */
  setDisplaySeconds(seconds: number): void {
    this.displayDurationMs = Math.max(1, seconds) * 1000;
  }

  /**
   * Get the current notification display duration in seconds
   */
  getDisplaySeconds(): number {
    return this.displayDurationMs / 1000;
  }

  /**
   * Set the notification sound volume
   * @param volume - Volume level (0-100)
   */
  setVolume(volume: number): void {
    if (this.audio) {
      // Convert 0-100 to 0-1
      this.audio.volume = Math.max(0, Math.min(100, volume)) / 100;
    }
  }

  /**
   * Get the current notification sound volume (0-100)
   */
  getVolume(): number {
    return this.audio ? Math.round(this.audio.volume * 100) : 50;
  }

  /**
   * Check if the browser supports notifications
   */
  isSupported(): boolean {
    return typeof window !== 'undefined' && 'Notification' in window;
  }

  /**
   * Get current permission status
   */
  getPermissionStatus(): NotificationPermission | 'unsupported' {
    if (!this.isSupported()) return 'unsupported';
    return Notification.permission;
  }

  /**
   * Request notification permission from user
   */
  async requestPermission(): Promise<NotificationPermission> {
    if (!this.isSupported()) {
      return 'denied';
    }

    try {
      const permission = await Notification.requestPermission();
      return permission;
    } catch {
      // Fallback for older browsers
      return Notification.permission;
    }
  }

  /**
   * Check if notifications are currently permitted
   */
  isPermitted(): boolean {
    return this.getPermissionStatus() === 'granted';
  }

  /**
   * Play notification sound
   */
  playSound(): void {
    if (this.audio) {
      // Reset to beginning and play
      this.audio.currentTime = 0;
      this.audio.play().catch(() => {
        // Audio play failed (likely due to autoplay policy)
        // This is expected if user hasn't interacted with the page
      });
    }
  }

  /**
   * Fetch an image URL and convert to base64 data URL
   * Uses cache to avoid re-fetching the same avatar
   */
  private async fetchAvatarAsBase64(url: string): Promise<string | undefined> {
    // Check cache first
    if (this.avatarCache.has(url)) {
      return this.avatarCache.get(url);
    }

    try {
      const response = await fetch(url, {
        credentials: 'include', // Include cookies for authenticated requests
      });

      if (!response.ok) {
        return undefined;
      }

      const blob = await response.blob();

      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = reader.result as string;
          // Cache the result
          this.avatarCache.set(url, base64);
          resolve(base64);
        };
        reader.onerror = () => resolve(undefined);
        reader.readAsDataURL(blob);
      });
    } catch {
      return undefined;
    }
  }

  /**
   * Get message preview based on message type
   */
  getMessagePreview(message: Message): string {
    const type = message.type;
    const content = message.content;
    const t = i18n.t.bind(i18n);

    switch (type) {
      case 'TEXT': {
        // Strip mentions and truncate long messages
        const rawText = content?.text || '';
        const text = stripMentionsToPlainText(rawText);
        return text.length > 100 ? text.substring(0, 97) + '...' : text;
      }
      case 'IMAGE':
        return `\ud83d\udcf7 ${t('notifications.preview.sentPhoto', 'sent a photo')}`;
      case 'IMAGE_GALLERY': {
        const count = content?.images?.length || 0;
        return `\ud83d\udcf7 ${t('notifications.preview.sentPhotos', { count, defaultValue: `sent ${count} photos` })}`;
      }
      case 'VIDEO':
        return `\ud83c\udfa5 ${t('notifications.preview.sentVideo', 'sent a video')}`;
      case 'AUDIO':
        return `\ud83c\udf99\ufe0f ${t('notifications.preview.sentAudio', 'sent an audio message')}`;
      case 'FILE': {
        const filename = content?.filename || message.media?.filename || 'a file';
        return `\ud83d\udcc4 ${t('notifications.preview.sentFile', { filename, defaultValue: `sent ${filename}` })}`;
      }
      case 'LOCATION':
        return `\ud83d\udccd ${t('notifications.preview.sharedLocation', 'shared a location')}`;
      case 'LIVE_LOCATION':
        return `\ud83d\udccd ${t('notifications.preview.sharingLiveLocation', 'sharing live location')}`;
      case 'POLL': {
        const question = content?.question || 'Poll';
        return `\ud83d\udcca ${t('notifications.preview.createdPoll', { question, defaultValue: `created a poll: ${question}` })}`;
      }
      case 'GIF':
        return `GIF`;
      default:
        return t('notifications.preview.sentMessage', 'sent a message');
    }
  }

  /**
   * Get notification title based on room
   */
  getNotificationTitle(room: Room, senderName: string): string {
    if (room.type === 'DIRECT') {
      return senderName;
    }
    // For GROUP and CHANNEL, show room name
    return room.name;
  }

  /**
   * Get notification body with emoji separator for clarity
   */
  getNotificationBody(room: Room, senderName: string, message: Message, showPreview: boolean = true): string {
    const t = i18n.t.bind(i18n);

    if (!showPreview) {
      // When preview is disabled, show generic message
      if (room.type === 'DIRECT') {
        return t('notifications.preview.sentYouMessage', 'sent you a message');
      }
      return t('notifications.preview.senderSentMessage', { senderName, defaultValue: `${senderName} sent a message` });
    }

    const preview = this.getMessagePreview(message);

    if (room.type === 'DIRECT') {
      // For direct messages, just show the message with emoji
      return `\u{1F4AC} ${preview}`;
    }
    // For GROUP and CHANNEL, include sender name with emoji
    return `\u{1F4AC} ${senderName}: ${preview}`;
  }

  /**
   * Get notification icon based on room type
   * - For DIRECT: show sender's avatar
   * - For GROUP/CHANNEL: show room avatar
   */
  getNotificationIcon(room: Room, message: Message): string | undefined {
    if (room.type === 'DIRECT') {
      // For direct messages, show sender's avatar
      return message.sender.avatarUrl;
    }
    // For GROUP and CHANNEL, show room avatar
    return room.avatarUrl;
  }

  /**
   * Show a desktop notification
   */
  private showNotification(payload: NotificationPayload): Notification | null {
    if (!this.isPermitted()) {
      return null;
    }

    try {
      const notification = new Notification(payload.title, {
        body: payload.body,
        icon: payload.icon,
        tag: payload.tag,
        data: payload.data,
        requireInteraction: false,
        silent: true, // Disable browser's default sound - we play our own
      });

      // Auto close after display duration
      setTimeout(() => {
        notification.close();
      }, this.displayDurationMs);

      return notification;
    } catch {
      return null;
    }
  }

  /**
   * Queue a notification for throttling
   */
  queueNotification(message: Message, room: Room, onClick?: (roomId: number) => void, playSound: boolean = true, showPreview: boolean = true): void {
    // If delay is 0, send immediately without throttling
    if (this.throttleWindowMs === 0) {
      this.sendImmediate(message, room, onClick, playSound, showPreview);
      return;
    }

    const pending: PendingNotification = {
      roomId: room.id,
      message,
      room,
      timestamp: Date.now(),
      playSound,
      showPreview,
    };

    this.pendingNotifications.push(pending);

    // If no throttle timer is running, start one
    if (!this.throttleTimer) {
      this.throttleTimer = setTimeout(() => {
        this.flushNotifications(onClick);
      }, this.throttleWindowMs);
    }
  }

  /**
   * Immediately send a notification (bypassing throttle)
   */
  async sendImmediate(message: Message, room: Room, onClick?: (roomId: number) => void, playSound: boolean = true, showPreview: boolean = true): Promise<void> {
    const senderName = message.sender.displayName;
    const title = this.getNotificationTitle(room, senderName);
    const body = this.getNotificationBody(room, senderName, message, showPreview);
    const iconUrl = this.getNotificationIcon(room, message);

    // Fetch avatar as base64 if URL exists
    let icon: string | undefined;
    if (iconUrl) {
      icon = await this.fetchAvatarAsBase64(iconUrl);
    }

    const notification = this.showNotification({
      title,
      body,
      icon,
      tag: `room-${room.id}`,
      data: { roomId: room.id, messageId: message.id },
    });

    if (notification && onClick) {
      notification.onclick = () => {
        onClick(room.id);
        notification.close();
      };
    }

    // Play sound if enabled
    if (playSound) {
      this.playSound();
    }
  }

  /**
   * Flush pending notifications (called after throttle window)
   */
  private async flushNotifications(onClick?: (roomId: number) => void): Promise<void> {
    this.throttleTimer = null;

    const pending = [...this.pendingNotifications];
    this.pendingNotifications = [];

    if (pending.length === 0) return;

    // Check if any pending notification wants sound
    const shouldPlaySound = pending.some((p) => p.playSound);

    if (pending.length === 1) {
      // Single notification - show full details
      const { message, room, playSound, showPreview } = pending[0];
      await this.sendImmediate(message, room, onClick, playSound, showPreview);
    } else {
      // Multiple notifications - show batched summary
      const t = i18n.t.bind(i18n);
      const uniqueRooms = new Set(pending.map((p) => p.roomId));
      const appName = getServerName();
      const title = `\u{1F4E9} ${appName}`;
      const body =
        uniqueRooms.size === 1
          ? `\u{1F4AC} ${t('notifications.batched.messagesInRoom', { count: pending.length, room: pending[0].room.name, defaultValue: `${pending.length} new messages in ${pending[0].room.name}` })}`
          : `\u{1F4AC} ${t('notifications.batched.messagesInConversations', { count: pending.length, rooms: uniqueRooms.size, defaultValue: `${pending.length} new messages in ${uniqueRooms.size} conversations` })}`;

      const notification = this.showNotification({
        title,
        body,
        tag: 'batched',
      });

      if (notification && onClick) {
        // Click navigates to the most recent message's room
        const lastPending = pending[pending.length - 1];
        notification.onclick = () => {
          onClick(lastPending.roomId);
          notification.close();
        };
      }

      // Play sound once if enabled
      if (shouldPlaySound) {
        this.playSound();
      }
    }
  }

  /**
   * Clear pending notifications (e.g., when user focuses the tab)
   */
  clearPending(): void {
    this.pendingNotifications = [];
    if (this.throttleTimer) {
      clearTimeout(this.throttleTimer);
      this.throttleTimer = null;
    }
  }

  /**
   * Show incoming call notification with action buttons
   * Uses Service Worker for action button support
   */
  async showIncomingCallNotification(
    payload: CallNotificationPayload,
    callbacks: CallNotificationCallbacks
  ): Promise<void> {
    // Close any existing call notification
    this.closeCallNotification();

    if (!this.isPermitted()) {
      // Try to request permission
      const permission = await this.requestPermission();
      if (permission !== 'granted') {
        console.warn('[NotificationService] Notification permission not granted');
        return;
      }
    }

    this.callNotificationCallbacks = callbacks;

    const t = i18n.t.bind(i18n);
    const title = payload.isVideo
      ? t('notifications.call.incomingVideoCall', 'Incoming Video Call')
      : t('notifications.call.incomingCall', 'Incoming Call');
    const body = payload.callerName;
    const tag = `call-${payload.callId}`;

    // Fetch avatar as base64 if available
    let icon: string | undefined;
    if (payload.callerAvatar) {
      icon = await this.fetchAvatarAsBase64(payload.callerAvatar);
    }

    // Get translated action button titles
    const answerTitle = t('notifications.call.answer', 'Answer');
    const declineTitle = t('notifications.call.decline', 'Decline');

    try {
      // Try to use Service Worker for notification with action buttons
      const registration = serviceWorkerManager.getRegistration();

      if (registration) {
        // Use Service Worker's showNotification for action button support
        await registration.showNotification(title, {
          body,
          icon,
          tag,
          requireInteraction: true, // Don't auto-dismiss
          silent: true, // We play our own ringtone
          data: {
            type: 'incoming_call',
            callId: payload.callId,
          },
          actions: [
            { action: 'answer', title: answerTitle },
            { action: 'decline', title: declineTitle },
          ],
        } as NotificationOptions);
      } else {
        // Fallback to regular Notification API (without action buttons)
        console.warn('[NotificationService] Service Worker not available, using fallback notification');
        this.activeCallNotification = new Notification(title, {
          body,
          icon,
          tag,
          requireInteraction: true,
          silent: true,
        });

        // Handle notification click (for browsers without action button support)
        this.activeCallNotification.onclick = (event) => {
          event.preventDefault();
          // Focus the window
          window.focus();
          callbacks.onFocus();
        };

        // Handle notification close
        this.activeCallNotification.onclose = () => {
          this.activeCallNotification = null;
          this.callNotificationCallbacks = null;
        };
      }
    } catch (error) {
      console.error('[NotificationService] Failed to show call notification:', error);
    }
  }

  /**
   * Close the active call notification
   */
  async closeCallNotification(): Promise<void> {
    // Close regular notification if exists
    if (this.activeCallNotification) {
      this.activeCallNotification.close();
      this.activeCallNotification = null;
    }

    // Also close any Service Worker notifications with call tags
    try {
      const registration = serviceWorkerManager.getRegistration();
      if (registration) {
        const notifications = await registration.getNotifications();
        for (const notification of notifications) {
          if (notification.tag?.startsWith('call-')) {
            notification.close();
          }
        }
      }
    } catch (error) {
      console.error('[NotificationService] Failed to close SW notifications:', error);
    }

    this.callNotificationCallbacks = null;
  }

  /**
   * Check if there's an active call notification
   */
  hasActiveCallNotification(): boolean {
    return this.activeCallNotification !== null;
  }
}

// Export singleton instance
export const notificationService = new NotificationService();
