import type { User } from './user';
import type { MessageType } from './message';
import type { Classification } from './classification';

export interface CallData {
  callId: number;
  callType: 'VIDEO' | 'AUDIO';
  status: 'ENDED' | 'MISSED' | 'DECLINED' | 'CANCELLED' | 'FAILED';
  durationSeconds?: number;
  callerId: number;
  callerName: string;
}

export interface LastMessage {
  id?: number;
  content: string | null;
  sender: string;
  senderId: number;
  type: MessageType;
  timestamp: string;
  callData?: CallData;
}

export interface Room {
  id: number;
  name: string;
  type: RoomType;
  avatarUrl?: string;
  avatarPositionX?: number;
  avatarPositionY?: number;
  avatarZoom?: number;
  description?: string;
  isEncrypted: boolean;
  isArchived: boolean;
  /** Room summaries are turned off for this room */
  summariesDisabled?: boolean;
  createdBy: User;
  participants: User[];
  createdAt: string;
  updatedAt: string;
  lastMessage?: LastMessage;
  unreadCount?: number;

  // User-specific settings
  isPinned?: boolean;
  pinnedAt?: string;
  isMuted?: boolean;
  mutedAt?: string;
  classification?: Classification;
  isManuallyUnread?: boolean;
}

export type RoomType = 'DIRECT' | 'GROUP' | 'CHANNEL';
