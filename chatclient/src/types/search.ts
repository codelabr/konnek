import type { User, UserStatus } from './user';
import type { RoomType } from './room';

export type SearchCategory = 'all' | 'contacts' | 'messages' | 'files';

export interface SearchParams {
  q: string;
  categories?: string;
  limit?: number;
  messageLimit?: number;
  fileLimit?: number;
  messageOffset?: number;
  fileOffset?: number;
}

export interface UniversalSearchResponse {
  query: string;
  rooms: RoomSearchResult;
  publicChannels: ChannelSearchResult;
  friends: FriendSearchResult;
  strangers: StrangerSearchResult;
  messages: MessageSearchResult;
  files: FileSearchResult;
  contacts?: ContactSearchResult; // Merged contacts for "All" tab
}

export interface RoomSearchResult {
  items: RoomSearchItem[];
  total: number;
  hasMore: boolean;
}

export interface ChannelSearchResult {
  items: ChannelSearchItem[];
  total: number;
  hasMore: boolean;
}

export interface FriendSearchResult {
  items: FriendSearchItem[];
  total: number;
  hasMore: boolean;
}

export interface StrangerSearchResult {
  items: StrangerSearchItem[];
  total: number;
  hasMore: boolean;
}

export interface MessageSearchResult {
  items: MessageSearchItem[];
  total: number;
  hasMore: boolean;
}

export interface FileSearchResult {
  items: FileSearchItem[];
  total: number;
  hasMore: boolean;
}

export interface ContactSearchResult {
  items: ContactSearchItem[];
  total: number;
  hasMore: boolean;
}

export interface RoomSearchItem {
  id: number;
  name: string;
  type: RoomType;
  avatarUrl?: string;
  avatarPositionX?: number;
  avatarPositionY?: number;
  avatarZoom?: number;
  otherParticipant?: User;
}

export interface ChannelSearchItem {
  id: number;
  name: string;
  description?: string;
  avatarUrl?: string;
  avatarPositionX?: number;
  avatarPositionY?: number;
  avatarZoom?: number;
  memberCount: number;
}

export interface FriendSearchItem {
  id: number;
  friendUserId: number;
  username: string;
  displayName?: string;
  avatarUrl?: string;
  avatarPositionX?: number;
  avatarPositionY?: number;
  avatarZoom?: number;
  status: UserStatus;
}

export interface StrangerSearchItem {
  id: number;
  username: string;
  displayName?: string;
  avatarUrl?: string;
  avatarPositionX?: number;
  avatarPositionY?: number;
  avatarZoom?: number;
}

export interface MessageSearchItem {
  id: number;
  snippet: string; // ~100 chars around keyword with <mark> highlighting
  senderId: number;
  senderName: string;
  senderAvatarUrl?: string;
  roomId: number;
  roomName: string;
  roomType: RoomType;
  timestamp: string;
}

export interface FileSearchItem {
  id: number;
  messageId?: number;
  filename: string;
  mimeType: string;
  fileSize: number;
  senderId: number;
  senderName: string;
  roomId: number;
  roomName: string;
  roomType: RoomType;
  timestamp: string;
}

export type ContactType = 'ROOM' | 'FRIEND' | 'CHANNEL' | 'STRANGER';

export interface ContactSearchItem {
  id: number;
  name: string;
  subtitle: string; // e.g., "@username", "45 members", "Online"
  avatarUrl?: string;
  avatarPositionX?: number;
  avatarPositionY?: number;
  avatarZoom?: number;
  type: ContactType;
  status?: UserStatus;
}
