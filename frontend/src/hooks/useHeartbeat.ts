import { useEffect } from 'react';
import { userService } from '@/services/userService';
import { useAuth } from './useAuth';

const HEARTBEAT_INTERVAL = 60000; // 60 seconds

function sendHeartbeat() {
  // Active while the portal is on screen; a hidden tab lets presence turn AWAY
  const isActive = document.visibilityState === 'visible';
  userService.sendHeartbeat(isActive).catch((error) => {
    console.error('Failed to send heartbeat:', error);
  });
}

/** Presence pings every minute while signed in (and right away when the tab becomes visible again). */
export function useHeartbeat() {
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    sendHeartbeat();
    const intervalId = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isAuthenticated]);
}
