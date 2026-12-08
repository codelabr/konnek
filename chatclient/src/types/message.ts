import type { User } from './user';

export interface Media {
  id: number;
  filename: string;
  mimeType: string;
  size: number;
  storageUrl: string;
  thumbnailUrl?: string;
  isEncrypted?: boolean;
  extractionStatus?: 'PENDING' | 'COMPLETED' | 'FAILED';
}

export interface QuoteContent {
  text: string;
  messageId?: number;
  senderId?: number;
  senderName?: string;
  // Media support for quoted messages
  mediaType?: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'FILE' | 'IMAGE_GALLERY' | 'LOCATION';
  thumbnailUrl?: string;
  filename?: string;
  mimeType?: string;
  duration?: number;
  location?: { latitude: number; longitude: number };
  galleryCount?: number;
}

export interface TextMessageContent {
  text: string;
  quote?: QuoteContent;
}

// Mirrors the backend's JSON `content` column (Map<String, Object>): its shape depends on
// `Message.type` (text, media URLs, poll, location, forwarded, call data...). Kept loose
// until it is modelled as a discriminated union per message type.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type MessageContent = Record<string, any>;

export interface Message {
  id: number;
  content: MessageContent;
  sender: User;
  roomId: number;
  type: MessageType;
  media?: Media;
  mediaUrl?: string;
  mediaType?: string;
  thumbnailUrl?: string;
  location?: Location;
  timestamp: string;
  updatedAt?: string;
  isEdited: boolean;
  reactions?: Reaction[];
  replyTo?: string;
  /** Readers (capped list; the current user first when they have read it) — derived from read watermarks */
  readBy?: number[];
  /** Full number of members who have read the message */
  readCount?: number;
  isPinned?: boolean;
  pinnedAt?: string;
  pinnedBy?: User;
  /** Echo of the sender's `clientMessageId` on the MESSAGE_NEW broadcast of a message they sent */
  clientMessageId?: string | null;
}

export type MessageType =
  | 'TEXT'
  | 'FILE'
  | 'IMAGE'
  | 'IMAGE_GALLERY'
  | 'VIDEO'
  | 'AUDIO'
  | 'VIDEO_MESSAGE'
  | 'LOCATION'
  | 'LIVE_LOCATION'
  | 'POLL'
  | 'SYSTEM'
  | 'CALL'
  | 'GIF';

export interface GalleryImage {
  mediaId: number;
  filename: string;
  width?: number;
  height?: number;
}

export type ImageQuality = 'original' | 'standard';

export interface Location {
  latitude: number;
  longitude: number;
  address?: string;
  isLive?: boolean;
  expiresAt?: string;
}

export interface Reaction {
  emoji: string;
  users: User[];
  count: number;
}

export interface SendMessageRequest {
  roomId: number;
  content: string;
  type: MessageType;
  mediaId?: string;
  replyToId?: string;
}

export interface TypingIndicator {
  roomId: number;
  userId: number;
  username: string;
  isTyping: boolean;
}
