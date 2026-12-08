import { useCallback } from 'react';
import { useConnectionStore, type ConnectionStatus } from '../store/connectionStore';
import { websocketService } from '../services/websocketService';

interface UseConnectionReturn {
  // Connection state
  status: ConnectionStatus;
  isOnline: boolean;
  isConnected: boolean;
  isReconnecting: boolean;
  isOffline: boolean;

  // Actions
  reconnect: () => Promise<boolean>;
}

export function useConnection(): UseConnectionReturn {
  const status = useConnectionStore((state) => state.status);
  const isOnline = useConnectionStore((state) => state.isOnline);
  const isWebSocketConnected = useConnectionStore((state) => state.isWebSocketConnected);

  const reconnect = useCallback(async (): Promise<boolean> => {
    return websocketService.manualReconnect();
  }, []);

  return {
    status,
    isOnline,
    isConnected: isWebSocketConnected && isOnline,
    isReconnecting: status === 'reconnecting',
    isOffline: status === 'offline' || !isOnline,
    reconnect,
  };
}
