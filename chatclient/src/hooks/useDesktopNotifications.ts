import { useEffect, useRef, useCallback } from 'react';
import { notificationService } from '../services/notificationService';
import { useChatStore } from '../store/chatStore';
import { useAuthStore } from '../store/authStore';
import { useSettingsStore } from '../store/settingsStore';
import type { Message } from '../types';

interface NewMessageEvent {
  message: Message;
  roomId: number;
}

/**
 * Hook that handles desktop notifications for new messages.
 *
 * Notifications are shown when:
 * - Browser tab/window is not in focus
 * - Room is not muted
 * - Message is from another user (not current user)
 * - Notifications are enabled in settings
 * - Browser has granted notification permission
 */
export function useDesktopNotifications() {
  const isTabVisibleRef = useRef(true);
  const currentUser = useAuthStore((state) => state.user);
  const notificationsEnabled = useSettingsStore((state) => state.synced.desktopNotifications);
  const notificationDelaySeconds = useSettingsStore((state) => state.synced.notificationDelaySeconds);
  const notificationDisplaySeconds = useSettingsStore((state) => state.synced.notificationDisplaySeconds);
  const soundVolume = useSettingsStore((state) => state.local.soundVolume);

  // Sync sound volume setting to the service
  useEffect(() => {
    notificationService.setVolume(soundVolume);
  }, [soundVolume]);

  // Sync notification delay setting to the service
  useEffect(() => {
    notificationService.setDelaySeconds(notificationDelaySeconds);
  }, [notificationDelaySeconds]);

  // Sync notification display duration setting to the service
  useEffect(() => {
    notificationService.setDisplaySeconds(notificationDisplaySeconds);
  }, [notificationDisplaySeconds]);

  // Track tab visibility
  useEffect(() => {
    const handleVisibilityChange = () => {
      isTabVisibleRef.current = document.visibilityState === 'visible';

      // Clear pending notifications when tab becomes visible
      if (isTabVisibleRef.current) {
        notificationService.clearPending();
      }
    };

    // Set initial state
    isTabVisibleRef.current = document.visibilityState === 'visible';

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Handle notification click - navigate to room
  const handleNotificationClick = useCallback((roomId: number) => {
    // Focus the window
    window.focus();

    // Navigate to the room
    useChatStore.getState().setActiveRoom(roomId);
  }, []);

  // Listen for new messages via custom event
  useEffect(() => {
    const handleNewMessage = (event: CustomEvent<NewMessageEvent>) => {
      const { message, roomId } = event.detail;

      // Skip if tab is visible
      if (isTabVisibleRef.current) {
        return;
      }

      // Skip if notifications are disabled
      if (!notificationsEnabled) {
        return;
      }

      // Skip if permission not granted
      if (!notificationService.isPermitted()) {
        return;
      }

      // Skip if message is from current user
      if (currentUser && message.sender.id === currentUser.id) {
        return;
      }

      // Skip system messages
      if (message.type === 'SYSTEM') {
        return;
      }

      // Get room to check if muted
      const room = useChatStore.getState().rooms.find((r) => r.id === roomId);
      if (!room) {
        return;
      }

      // Skip if room is muted
      if (room.isMuted) {
        return;
      }

      // Get current settings
      const currentSoundEnabled = useSettingsStore.getState().synced.notificationSounds;
      const currentShowPreview = useSettingsStore.getState().synced.showMessagePreview;

      // Queue notification (with throttling)
      notificationService.queueNotification(message, room, handleNotificationClick, currentSoundEnabled, currentShowPreview);
    };

    window.addEventListener('new-message', handleNewMessage as EventListener);
    return () => {
      window.removeEventListener('new-message', handleNewMessage as EventListener);
    };
  }, [currentUser, notificationsEnabled, handleNotificationClick]);

  return {
    isSupported: notificationService.isSupported(),
    permissionStatus: notificationService.getPermissionStatus(),
    requestPermission: notificationService.requestPermission.bind(notificationService),
    isEnabled: notificationsEnabled,
  };
}
