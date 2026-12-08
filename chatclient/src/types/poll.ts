import type { User } from './user';

export interface Poll {
  id: number;
  roomId: number;
  messageId?: number;
  creator: User;
  question: string;
  options: PollOption[];
  isAnonymous: boolean;
  expiresAt?: string;
  closedAt?: string;
  createdAt: string;
  totalVotes: number;
  myVote?: number; // Current user's selected option ID
  isActive: boolean;
}

export interface PollOption {
  id: number;
  text: string;
  displayOrder: number;
  voteCount: number;
  voters?: User[]; // Only populated if poll is not anonymous
}

export interface CreatePollRequest {
  roomId: number;
  question: string;
  options: string[];
  isAnonymous?: boolean;
  expiresAt?: string;
}

export interface UpdatePollRequest {
  question?: string;
  options?: string[];
  isAnonymous?: boolean;
  expiresAt?: string;
}

export type PollExpiration = 'none' | '1h' | '24h' | '1w' | 'custom';

export function getExpirationDate(expiration: PollExpiration, customDate?: Date): string | undefined {
  const now = new Date();

  switch (expiration) {
    case 'none':
      return undefined;
    case '1h':
      return new Date(now.getTime() + 60 * 60 * 1000).toISOString();
    case '24h':
      return new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
    case '1w':
      return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
    case 'custom':
      return customDate?.toISOString();
    default:
      return undefined;
  }
}
