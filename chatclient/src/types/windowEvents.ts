import type { Poll } from './poll';

// Custom DOM events that useWebSocket dispatches on `window` for poll components
declare global {
  interface WindowEventMap {
    'poll-updated': CustomEvent<Poll>;
    'poll-deleted': CustomEvent<{ pollId: number; messageId: number }>;
  }
}

export {};
