import type { Poll } from './poll';
import type { RoomSummaryUpdatedEvent } from './summary';

// Custom DOM events that useWebSocket dispatches on `window` for poll and summary components
declare global {
  interface WindowEventMap {
    'poll-updated': CustomEvent<Poll>;
    'poll-deleted': CustomEvent<{ pollId: number; messageId: number }>;
    'room-summary-updated': CustomEvent<RoomSummaryUpdatedEvent>;
  }
}

export {};
