import { create } from 'zustand';

export type ConnectionStatus = 'online' | 'offline' | 'reconnecting' | 'unstable';

interface ConnectionState {
  // Connection status
  status: ConnectionStatus;
  isOnline: boolean;
  isWebSocketConnected: boolean;
  lastConnectedAt: number | null;
  lastDisconnectedAt: number | null;
  reconnectAttempts: number;

  // Actions
  setOnline: (online: boolean) => void;
  setWebSocketConnected: (connected: boolean) => void;
  setStatus: (status: ConnectionStatus) => void;
  setReconnecting: (reconnecting: boolean) => void;
  incrementReconnectAttempts: () => void;
  resetReconnectAttempts: () => void;
}

export const useConnectionStore = create<ConnectionState>((set, get) => ({
  status: navigator.onLine ? 'online' : 'offline',
  isOnline: navigator.onLine,
  isWebSocketConnected: false,
  lastConnectedAt: null,
  lastDisconnectedAt: null,
  reconnectAttempts: 0,

  setOnline: (online: boolean) => {
    set({ isOnline: online });
    // Update status based on both browser and WebSocket state
    const { isWebSocketConnected } = get();
    if (!online) {
      set({ status: 'offline' });
    } else if (isWebSocketConnected) {
      set({ status: 'online' });
    } else {
      set({ status: 'reconnecting' });
    }
  },

  setWebSocketConnected: (connected: boolean) => {
    const now = Date.now();
    if (connected) {
      set({
        isWebSocketConnected: true,
        lastConnectedAt: now,
        status: 'online',
        reconnectAttempts: 0,
      });
    } else {
      const { isOnline } = get();
      set({
        isWebSocketConnected: false,
        lastDisconnectedAt: now,
        status: isOnline ? 'reconnecting' : 'offline',
      });
    }
  },

  setStatus: (status: ConnectionStatus) => {
    set({ status });
  },

  setReconnecting: (reconnecting: boolean) => {
    if (reconnecting) {
      set({ status: 'reconnecting' });
    } else {
      const { isOnline, isWebSocketConnected } = get();
      if (!isOnline) {
        set({ status: 'offline' });
      } else if (isWebSocketConnected) {
        set({ status: 'online' });
      }
    }
  },

  incrementReconnectAttempts: () => {
    set((state) => ({ reconnectAttempts: state.reconnectAttempts + 1 }));
  },

  resetReconnectAttempts: () => {
    set({ reconnectAttempts: 0 });
  },
}));

// Initialize browser online/offline listeners
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    useConnectionStore.getState().setOnline(true);
  });

  window.addEventListener('offline', () => {
    useConnectionStore.getState().setOnline(false);
  });
}
