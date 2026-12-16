// Room summaries written by the server's LLM (matches the backend RoomSummary*DTO classes)

export interface SummaryTopic {
  title: string;
  points: string[];
}

export interface SummaryActionItem {
  owner: string | null;
  task: string;
  due: string | null;
}

/** The structured summary. Plain text only: never render it as HTML or Markdown. */
export interface SummaryContent {
  overview: string;
  topics?: SummaryTopic[];
  decisions?: string[];
  actionItems?: SummaryActionItem[];
  openQuestions?: string[];
}

/** One summary of the messages (fromMessageId, toMessageId]. */
export interface RoomSummarySegment {
  id: number;
  roomId: number;
  fromMessageId: number;
  toMessageId: number;
  /** First message the member can open; null when none is left */
  firstMessageId: number | null;
  firstMessageAt: string | null;
  lastMessageAt: string | null;
  messageCount: number;
  language: string;
  content: SummaryContent;
  createdAt: string;
  updatedAt: string;
}

export interface RoomSummaryState {
  /** The server has summaries on and an LLM configured */
  available: boolean;
  /** The caller has summaries on for this room's type */
  enabledForUser: boolean;
  roomDisabled: boolean;
  /** The caller may turn summaries on or off for this room */
  canManage: boolean;
  pendingMessages: number;
  /** A summary job for the room is waiting or running */
  queued: boolean;
  nextScheduledAt: string | null;
  /** "Summarize now" is blocked for the room until then */
  cooldownUntil: string | null;
  /** 0 hides "Summarize now" */
  manualPerHour: number;
  manualPerDay: number;
  manualMinNewMessages: number;
}

export interface RoomSummaryPage {
  segments: RoomSummarySegment[];
  /** Pass back as `before` for older segments; null when there are none */
  nextCursor: number | null;
  state: RoomSummaryState;
}

/** "You missed N messages": segments covering the unread messages, oldest first */
export interface RoomSummaryCatchUp {
  unreadCount: number;
  lastReadMessageId: number | null;
  segments: RoomSummarySegment[];
}

export interface SummaryRefreshResult {
  status: 'QUEUED' | 'UP_TO_DATE';
  remainingThisHour?: number;
  remainingToday?: number;
}

/** Payload of ROOM_SUMMARY_UPDATED on /topic/room.{id} (never carries summary text) */
export interface RoomSummaryUpdatedEvent {
  roomId: number;
  segmentId?: number;
  summariesDisabled?: boolean;
}
