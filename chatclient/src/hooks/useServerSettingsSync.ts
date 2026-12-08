import { useEffect } from 'react';
import { useAuthStore } from '../store/authStore';
import { CACHE_DURATION_MS, useSettingsStore } from '../store/settingsStore';
import { websocketService } from '../services/websocketService';
import { handleMessageSendError, type MessageSendError } from '../utils/messageSendErrors';
import { serverNameOf } from '../utils/serverSettings';
import type { ClientSettings } from '../api/settingsApi';

const SETTINGS_DESTINATION = '/topic/settings';
const ERRORS_DESTINATION = '/user/queue/errors';

interface ServerFrame<T> {
  type: string;
  data: T;
}

/**
 * Keeps the admin-controlled server settings current: applies SETTINGS_UPDATED pushes, reloads them on window
 * focus and periodically (both respect the store's cache), shows the server name as the document title, and
 * routes failed /app/message.send frames (/user/queue/errors) to the pending-message store or a toast.
 */
export function useServerSettingsSync() {
  const user = useAuthStore((state) => state.user);
  const serverName = useSettingsStore((state) => serverNameOf(state.clientSettings));

  useEffect(() => {
    document.title = serverName;
  }, [serverName]);

  useEffect(() => {
    if (!user) return;

    // Subscribing again to an active destination only swaps the callback; re-run on every (re)connect because a
    // full disconnect clears the service's subscription list
    const subscribe = () => {
      websocketService.subscribe<ServerFrame<ClientSettings>>(SETTINGS_DESTINATION, (frame) => {
        if (frame?.type === 'SETTINGS_UPDATED' && frame.data) {
          useSettingsStore.getState().applyClientSettings(frame.data);
        }
      });
      websocketService.subscribe<ServerFrame<MessageSendError>>(ERRORS_DESTINATION, (frame) => {
        if (frame?.type === 'ERROR' && frame.data) {
          handleMessageSendError(frame.data);
        }
      });
    };
    const stopListening = websocketService.onConnectionChange((connected) => {
      if (connected) subscribe();
    });

    const refresh = () => {
      void useSettingsStore.getState().fetchClientSettings();
    };
    window.addEventListener('focus', refresh);
    // Slightly longer than the cache so each tick finds an expired copy
    const interval = window.setInterval(refresh, CACHE_DURATION_MS + 1000);

    return () => {
      stopListening();
      window.removeEventListener('focus', refresh);
      window.clearInterval(interval);
      websocketService.unsubscribe(SETTINGS_DESTINATION);
      websocketService.unsubscribe(ERRORS_DESTINATION);
    };
  }, [user]);
}
