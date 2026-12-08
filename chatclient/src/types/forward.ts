import type { RoomType } from './room';

export interface ForwardTarget {
  id: number | null;         // Room ID (null for contacts without DIRECT room)
  type: 'ROOM' | 'CONTACT';
  name: string;
  avatarUrl?: string;
  roomType?: RoomType;       // DIRECT/GROUP/CHANNEL (null for contacts)
  participantCount?: number; // For groups/channels
  lastActivity?: string;
  contactUserId?: number;    // User ID for contacts
}

export interface ForwardTargetResponse {
  items: ForwardTarget[];
  hasMore: boolean;
  totalCount: number;
}
