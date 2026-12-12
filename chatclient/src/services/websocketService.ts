import { Client, TickerStrategy, type IMessage } from '@stomp/stompjs';
import { getApiBaseUrl } from '../api/axiosConfig';
import { useConnectionStore } from '../store/connectionStore';

type ConnectionCallback = (connected: boolean) => void;
type MessageCallback = (message: unknown) => void;

function getWebSocketUrl(): string {
  const url = new URL(`${getApiBaseUrl()}/ws/websocket`, window.location.href);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.toString();
}

// Reconnect backoff: 1 s, 2 s, 4 s ... capped at 30 s, with +/-20 % jitter so clients don't reconnect in lockstep
const RECONNECT_BASE_DELAY_MS = 1000;
const RECONNECT_MAX_DELAY_MS = 30000;

class WebSocketService {
  private client: Client | null = null;
  private subscriptions: Map<string, MessageCallback> = new Map();
  private activeSubscriptions: Map<string, { unsubscribe: () => void }> = new Map();
  private isConnected: boolean = false;
  private connectionCallbacks: Set<ConnectionCallback> = new Set();
  private reconnectCallbacks: Set<() => void> = new Set();
  private hasConnected = false;
  private manualDisconnect: boolean = false;
  private reconnectTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private connectPromise: Promise<void> | null = null;
  private cancelPendingConnect: (() => void) | null = null;

  /**
   * Opens the STOMP connection. Settles once per attempt: resolves on CONNECTED, rejects when the socket
   * closes (or the server answers ERROR) first. Every unexpected close, including a failed attempt,
   * schedules the next attempt until disconnect() is called.
   */
  connect(): Promise<void> {
    if (this.isConnected) return Promise.resolve();
    if (this.connectPromise) return this.connectPromise;

    if (!navigator.onLine) {
      useConnectionStore.getState().setStatus('offline');
      return Promise.reject(new Error('Browser is offline'));
    }

    this.manualDisconnect = false;
    this.clearReconnectTimer();
    this.teardownClient();

    this.connectPromise = new Promise<void>((resolve, reject) => {
      let settled = false;
      const settle = (error?: Error) => {
        if (settled) return;
        settled = true;
        this.connectPromise = null;
        this.cancelPendingConnect = null;
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      };

      // Plain WebSocket to the SockJS endpoint's raw-WebSocket URL (/ws/websocket). SockJS itself is not
      // used: every supported browser has WebSocket, and SockJS registers an `unload` listener that
      // Chrome's Permissions Policy now blocks. Auth is the session cookie sent with the handshake.
      const client = new Client({
        webSocketFactory: () => new WebSocket(getWebSocketUrl()),
        connectHeaders: {},
        // stompjs' own fixed-delay reconnect is off; scheduleReconnect() does it with backoff
        reconnectDelay: 0,
        // Heartbeats are ticked from a Web Worker: Chrome throttles timers in background tabs, and late
        // heartbeats make RabbitMQ close the relay connection ("missed client heartbeats"), which would show
        // the user as briefly offline to their contacts.
        heartbeatIncoming: 10000,
        heartbeatOutgoing: 10000,
        heartbeatStrategy: TickerStrategy.Worker,
      });
      this.client = client;
      this.cancelPendingConnect = () => settle(new Error('Disconnected'));

      client.onConnect = () => {
        if (this.client !== client) return;
        this.isConnected = true;
        this.reconnectAttempt = 0;
        useConnectionStore.getState().setWebSocketConnected(true);
        this.restoreSubscriptions();
        this.notifyConnectionChange(true);
        if (this.hasConnected) {
          this.reconnectCallbacks.forEach(cb => cb());
        }
        this.hasConnected = true;
        settle();
      };

      client.onStompError = (frame) => {
        settle(new Error(frame.headers['message'] || 'STOMP error'));
      };

      client.onWebSocketClose = () => {
        // A client replaced by a newer attempt (or by disconnect()) must not touch the current state
        if (this.client !== client) return;
        this.handleSocketClosed();
        settle(new Error('WebSocket closed'));
      };

      client.activate();
    });
    return this.connectPromise;
  }

  private handleSocketClosed() {
    const wasConnected = this.isConnected;
    this.isConnected = false;
    this.activeSubscriptions.clear();

    if (wasConnected) {
      useConnectionStore.getState().setWebSocketConnected(false);
      this.notifyConnectionChange(false);
    }

    if (!this.manualDisconnect) {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    this.clearReconnectTimer();

    if (!navigator.onLine) {
      // The 'online' listener reconnects as soon as the network is back
      useConnectionStore.getState().setStatus('offline');
      return;
    }

    const backoff = Math.min(RECONNECT_MAX_DELAY_MS, RECONNECT_BASE_DELAY_MS * 2 ** this.reconnectAttempt);
    const delay = Math.round(backoff * (0.8 + Math.random() * 0.4));
    this.reconnectAttempt++;

    useConnectionStore.getState().setReconnecting(true);
    useConnectionStore.getState().incrementReconnectAttempts();

    this.reconnectTimeoutId = setTimeout(() => {
      this.reconnectTimeoutId = null;
      if (this.isConnected || this.manualDisconnect) return;
      // A failure closes the socket, which schedules the next attempt
      this.connect().catch(() => {});
    }, delay);
  }

  private clearReconnectTimer() {
    if (this.reconnectTimeoutId) {
      clearTimeout(this.reconnectTimeoutId);
      this.reconnectTimeoutId = null;
    }
  }

  private teardownClient() {
    const old = this.client;
    this.client = null; // detach first so the old client's close event is ignored
    if (old) {
      old.deactivate().catch(() => {});
    }
  }

  /** Network back, or tab back in the foreground (timers are throttled in background tabs): retry now. */
  retryNow() {
    if (this.isConnected || this.manualDisconnect || this.connectPromise) return;
    this.reconnectAttempt = 0;
    this.connect().catch(() => {});
  }

  // Manual reconnect triggered by user: try immediately; on failure the automatic retries carry on
  async manualReconnect(): Promise<boolean> {
    if (this.isConnected) return true;
    if (!navigator.onLine) return false;

    this.reconnectAttempt = 0;
    useConnectionStore.getState().setReconnecting(true);
    try {
      await this.connect();
      return true;
    } catch {
      return false;
    }
  }

  private restoreSubscriptions() {
    this.subscriptions.forEach((_callback, destination) => {
      this.doSubscribe(destination);
    });
  }

  // The STOMP subscription looks up the current callback on every message, so subscribing again to an
  // active destination only swaps the callback, without an UNSUBSCRIBE + SUBSCRIBE round trip on the
  // relay's per-session user queues.
  private doSubscribe(destination: string) {
    if (!this.client || !this.isConnected || this.activeSubscriptions.has(destination)) {
      return;
    }

    const subscription = this.client.subscribe(destination, (message: IMessage) => {
      const callback = this.subscriptions.get(destination);
      if (!callback) return;
      try {
        callback(JSON.parse(message.body));
      } catch (error) {
        console.error('[WebSocket] Error parsing message:', error);
      }
    });

    this.activeSubscriptions.set(destination, subscription);
  }

  onConnectionChange(callback: ConnectionCallback) {
    this.connectionCallbacks.add(callback);
    // Immediately call with current state
    callback(this.isConnected);
    return () => {
      this.connectionCallbacks.delete(callback);
    };
  }

  /**
   * Called after every reconnect (not the first connect). Events broadcast while the socket was down are
   * not replayed, so listeners reload whatever they show from the REST API.
   */
  onReconnect(callback: () => void) {
    this.reconnectCallbacks.add(callback);
    return () => {
      this.reconnectCallbacks.delete(callback);
    };
  }

  private notifyConnectionChange(connected: boolean) {
    this.connectionCallbacks.forEach(cb => cb(connected));
  }

  // T is the payload shape the caller expects; the body is parsed JSON from the backend
  subscribe<T = unknown>(destination: string, callback: (message: T) => void) {
    const handler = callback as MessageCallback;
    // Store the subscription for later restoration on reconnect
    this.subscriptions.set(destination, handler);
    this.doSubscribe(destination);
  }

  unsubscribe(destination: string) {
    this.subscriptions.delete(destination);
    const active = this.activeSubscriptions.get(destination);
    if (active) {
      active.unsubscribe();
      this.activeSubscriptions.delete(destination);
    }
  }

  send(destination: string, body: unknown): boolean {
    if (!this.client || !this.isConnected) {
      return false;
    }

    // With cookie-based auth, no need to send token in headers
    // Authentication is handled during the WebSocket handshake
    this.client.publish({
      destination,
      headers: {},
      body: JSON.stringify(body),
    });
    return true;
  }

  disconnect() {
    this.manualDisconnect = true;
    this.clearReconnectTimer();
    this.teardownClient();
    this.cancelPendingConnect?.();
    this.isConnected = false;
    this.subscriptions.clear();
    this.activeSubscriptions.clear();
  }

  getConnectionStatus(): boolean {
    return this.isConnected;
  }
}

export const websocketService = new WebSocketService();

// Reconnect right away when the network comes back or the tab is shown again
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    websocketService.retryNow();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      websocketService.retryNow();
    }
  });
}
