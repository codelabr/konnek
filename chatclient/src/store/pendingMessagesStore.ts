import { create } from 'zustand';
import { websocketService } from '../services/websocketService';
import { useConnectionStore } from './connectionStore';
import type { MessageContent } from '../types';

export type PendingMessageStatus = 'sending' | 'queued' | 'failed';

export interface PendingMessage {
  id: string;
  roomId: number;
  type: string;
  content: MessageContent;
  status: PendingMessageStatus;
  createdAt: number;
  retryCount: number;
  timeoutId?: NodeJS.Timeout;
  /** Why the server rejected the message (from /user/queue/errors) */
  failureReason?: string;
  /** False when the server refused the message itself (4xx): sending it again would fail the same way */
  retryable?: boolean;
}

interface PendingMessagesState {
  messages: Map<string, PendingMessage>;

  // Actions
  addMessage: (roomId: number, type: string, content: MessageContent) => string;
  removeMessage: (id: string) => void;
  markAsFailed: (id: string, reason?: string, retryable?: boolean) => void;
  /** The server confirmed the message (MESSAGE_NEW carrying this clientMessageId). */
  confirmSent: (id: string) => void;
  retryMessage: (id: string) => void;
  retryAllFailed: (roomId: number) => void;

  // Getters
  getMessagesForRoom: (roomId: number) => PendingMessage[];
  getFailedMessages: (roomId: number) => PendingMessage[];
  hasPendingMessages: (roomId: number) => boolean;
}

const SEND_TIMEOUT = 30000; // 30 seconds before marking as failed
const MAX_RETRIES = 3;

/** Id sent as `clientMessageId` with /app/message.send; the server echoes it on MESSAGE_NEW and on send errors. */
export function newClientMessageId(): string {
  return `pending-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

export const usePendingMessagesStore = create<PendingMessagesState>((set, get) => ({
  messages: new Map(),

  addMessage: (roomId: number, type: string, content: MessageContent) => {
    const id = newClientMessageId();
    const { isWebSocketConnected } = useConnectionStore.getState();

    const message: PendingMessage = {
      id,
      roomId,
      type,
      content,
      status: isWebSocketConnected ? 'sending' : 'queued',
      createdAt: Date.now(),
      retryCount: 0,
    };

    // Try to send immediately if connected
    if (isWebSocketConnected) {
      const sent = websocketService.send('/app/message.send', {
        roomId,
        type,
        content,
        clientMessageId: id, // Include client ID so server can echo it back
      });

      if (sent) {
        // Set timeout to mark as failed if no confirmation
        const timeoutId = setTimeout(() => {
          const currentMessage = get().messages.get(id);
          if (currentMessage && currentMessage.status === 'sending') {
            get().markAsFailed(id);
          }
        }, SEND_TIMEOUT);

        message.timeoutId = timeoutId;
      } else {
        message.status = 'queued';
      }
    }

    set((state) => {
      const newMessages = new Map(state.messages);
      newMessages.set(id, message);
      return { messages: newMessages };
    });

    return id;
  },

  removeMessage: (id: string) => {
    set((state) => {
      const newMessages = new Map(state.messages);
      const message = newMessages.get(id);
      if (message?.timeoutId) {
        clearTimeout(message.timeoutId);
      }
      newMessages.delete(id);
      return { messages: newMessages };
    });
  },

  markAsFailed: (id: string, reason?: string, retryable = true) => {
    set((state) => {
      const newMessages = new Map(state.messages);
      const message = newMessages.get(id);
      if (message) {
        if (message.timeoutId) {
          clearTimeout(message.timeoutId);
        }
        newMessages.set(id, {
          ...message,
          status: 'failed',
          timeoutId: undefined,
          failureReason: reason ?? message.failureReason,
          retryable,
        });
      }
      return { messages: newMessages };
    });
  },

  confirmSent: (id: string) => {
    if (get().messages.has(id)) {
      get().removeMessage(id);
    }
  },

  retryMessage: (id: string) => {
    const message = get().messages.get(id);
    if (!message || message.status !== 'failed' || message.retryable === false) return;

    const { isWebSocketConnected } = useConnectionStore.getState();

    if (!isWebSocketConnected) {
      // Queue it if not connected
      set((state) => {
        const newMessages = new Map(state.messages);
        newMessages.set(id, { ...message, status: 'queued' });
        return { messages: newMessages };
      });
      return;
    }

    if (message.retryCount >= MAX_RETRIES) {
      // Too many retries, keep as failed
      return;
    }

    // Try to send again
    const sent = websocketService.send('/app/message.send', {
      roomId: message.roomId,
      type: message.type,
      content: message.content,
      clientMessageId: id,
    });

    if (sent) {
      const timeoutId = setTimeout(() => {
        const currentMessage = get().messages.get(id);
        if (currentMessage && currentMessage.status === 'sending') {
          get().markAsFailed(id);
        }
      }, SEND_TIMEOUT);

      set((state) => {
        const newMessages = new Map(state.messages);
        newMessages.set(id, {
          ...message,
          status: 'sending',
          retryCount: message.retryCount + 1,
          timeoutId,
        });
        return { messages: newMessages };
      });
    }
  },

  retryAllFailed: (roomId: number) => {
    const messages = get().getFailedMessages(roomId).filter((m) => m.retryable !== false);
    messages.forEach((msg) => {
      get().retryMessage(msg.id);
    });
  },

  getMessagesForRoom: (roomId: number) => {
    return Array.from(get().messages.values()).filter((m) => m.roomId === roomId);
  },

  getFailedMessages: (roomId: number) => {
    return Array.from(get().messages.values()).filter(
      (m) => m.roomId === roomId && m.status === 'failed'
    );
  },

  hasPendingMessages: (roomId: number) => {
    return Array.from(get().messages.values()).some(
      (m) => m.roomId === roomId && (m.status === 'sending' || m.status === 'queued')
    );
  },
}));

// Listen for connection restoration to retry queued messages
if (typeof window !== 'undefined') {
  useConnectionStore.subscribe((state, prevState) => {
    // When WebSocket reconnects, retry all queued messages
    if (state.isWebSocketConnected && !prevState.isWebSocketConnected) {
      const store = usePendingMessagesStore.getState();
      const queuedMessages = Array.from(store.messages.values()).filter(
        (m) => m.status === 'queued'
      );

      // Retry queued messages with a small delay between each
      queuedMessages.forEach((msg, index) => {
        setTimeout(() => {
          store.retryMessage(msg.id);
        }, index * 100);
      });
    }
  });
}
