import { useEffect, useRef, useCallback } from 'react';
import { userApi } from '../api/userApi';
import { useAuthStore } from '../store/authStore';
import { usePresenceStore } from '../store/presenceStore';
import { useSettingsStore } from '../store/settingsStore';
import { useActivityTracker } from './useActivityTracker';
import { websocketService } from '../services/websocketService';

const HEARTBEAT_INTERVAL = 30000; // 30 seconds

// User-specific queue for presence updates (scoped broadcasting)
const PRESENCE_DESTINATION = '/user/queue/presence';

interface PresenceUpdate {
  type: string;
  timestamp: string;
  data: {
    userId: number;
    status: 'ONLINE' | 'OFFLINE' | 'AWAY';
    timestamp: string;
  };
}

export function usePresence() {
  const user = useAuthStore((state) => state.user);
  const setUserStatus = usePresenceStore((state) => state.setUserStatus);
  const setBatchUserStatuses = usePresenceStore((state) => state.setBatchUserStatuses);
  const heartbeatIntervalRef = useRef<number | null>(null);
  const isSubscribedRef = useRef(false);
  const { getIsActive } = useActivityTracker();

  // Send heartbeat with activity status
  const sendHeartbeat = useCallback(async () => {
    if (!user) return;

    // Check showOnlineStatus setting at call time
    const showOnlineStatus = useSettingsStore.getState().synced?.showOnlineStatus ?? true;

    // If showOnlineStatus is disabled, don't send heartbeats
    // This effectively makes the user appear offline to others
    if (!showOnlineStatus) {
      // Still update own status locally as OFFLINE
      setUserStatus(user.id, 'OFFLINE');
      return;
    }

    try {
      const isActive = getIsActive();
      await userApi.heartbeat(isActive);

      // Update own presence status in the store
      // This ensures the current user's status is always accurate in the UI
      setUserStatus(user.id, isActive ? 'ONLINE' : 'AWAY');
    } catch {
      // Heartbeat failed silently
    }
  }, [user, getIsActive, setUserStatus]);

  // Handle presence updates from WebSocket
  const handlePresenceUpdate = useCallback(
    (message: PresenceUpdate) => {
      if (message.type === 'PRESENCE_CHANGED' && message.data) {
        const { userId, status } = message.data;
        setUserStatus(userId, status);
      }
    },
    [setUserStatus]
  );

  // Start heartbeat when user is authenticated
  useEffect(() => {
    if (!user) return;

    // Send initial heartbeat
    sendHeartbeat();

    // Set up interval
    heartbeatIntervalRef.current = window.setInterval(sendHeartbeat, HEARTBEAT_INTERVAL);

    return () => {
      if (heartbeatIntervalRef.current) {
        clearInterval(heartbeatIntervalRef.current);
        heartbeatIntervalRef.current = null;
      }
    };
  }, [user, sendHeartbeat]);

  // Load contacts' presence. Runs on every (re)connect, not only once: PRESENCE_CHANGED events sent while
  // this client's socket was down are lost, and without a reload the view stays wrong until a page refresh.
  const loadContactsPresence = useCallback(async () => {
    if (!user) return;

    try {
      const contactsPresence = await userApi.getContactsPresence();
      if (contactsPresence.length > 0) {
        const statusMap = new Map<number, 'ONLINE' | 'OFFLINE' | 'AWAY'>();
        contactsPresence.forEach((contact) => {
          statusMap.set(contact.userId, contact.status);
        });
        setBatchUserStatuses(statusMap);
      }
    } catch {
      // Failed to load initial presence silently
    }
  }, [user, setBatchUserStatuses]);

  // Subscribe to presence updates (user-specific queue for scoped broadcasting)
  useEffect(() => {
    if (!user || isSubscribedRef.current) return;

    // Subscribe once (the WebSocket service restores it on every reconnect), then reload the snapshot on
    // every connect so presence changes missed while disconnected are picked up
    const unsubscribe = websocketService.onConnectionChange((connected) => {
      if (!connected) return;
      if (!isSubscribedRef.current) {
        websocketService.subscribe(PRESENCE_DESTINATION, handlePresenceUpdate);
        isSubscribedRef.current = true;
      }
      loadContactsPresence();
    });

    return () => {
      unsubscribe();
      if (isSubscribedRef.current) {
        websocketService.unsubscribe(PRESENCE_DESTINATION);
        isSubscribedRef.current = false;
      }
    };
  }, [user, handlePresenceUpdate, loadContactsPresence]);

  // Handle page visibility changes
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && user) {
        // Page became visible, send heartbeat with active status
        sendHeartbeat();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user, sendHeartbeat]);

  return {
    sendHeartbeat,
  };
}
