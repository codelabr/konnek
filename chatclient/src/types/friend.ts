import type { User } from './user';

export interface Friend {
  id: number;
  user: User;
  friend: User;
  status: FriendStatus;
  requestedBy: number;
  nickname?: string | null;
  requestMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type FriendStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'BLOCKED';

export interface SendFriendRequestRequest {
  targetUserId: number;
  message?: string;
}
