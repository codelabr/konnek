import apiClient from './axiosConfig';
import type { User, Gender } from '../types';
import type { SupportedLanguage } from '../i18n';

export const userApi = {
  getCurrentUser: async (): Promise<User> => {
    const response = await apiClient.get('/users/me');
    return response.data;
  },

  getAllUsers: async (): Promise<User[]> => {
    const response = await apiClient.get('/users');
    return response.data;
  },

  getUserById: async (userId: number): Promise<User> => {
    const response = await apiClient.get(`/users/${userId}`);
    return response.data;
  },

  heartbeat: async (isActive: boolean = true): Promise<void> => {
    await apiClient.post('/users/heartbeat', { isActive });
  },

  logout: async (): Promise<void> => {
    await apiClient.post('/users/logout');
  },
  searchUsers: async (query: string): Promise<User[]> => {
    const response = await apiClient.get('/users/search', {
      params: { query },
    });
    return response.data;
  },

  updateProfile: async (data: {
    displayName?: string;
    avatarUrl?: string;
    avatarPositionX?: number;
    avatarPositionY?: number;
    avatarZoom?: number;
    coverPhotoUrl?: string;
    coverPositionY?: number;
    phone?: string;
    email?: string;
    dateOfBirth?: string;
    gender?: Gender;
    language?: SupportedLanguage;
  }): Promise<User> => {
    const response = await apiClient.put('/users/me', data);
    return response.data;
  },

  removeAvatar: async (): Promise<User> => {
    const response = await apiClient.delete('/users/me/avatar');
    return response.data;
  },

  removeCoverPhoto: async (): Promise<User> => {
    const response = await apiClient.delete('/users/me/cover');
    return response.data;
  },

  updateLanguage: async (language: SupportedLanguage): Promise<User> => {
    const response = await apiClient.put('/users/me', { language });
    return response.data;
  },

  uploadAvatar: async (formData: FormData): Promise<{ url: string }> => {
    const response = await apiClient.post('/media/avatar', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  uploadCoverPhoto: async (formData: FormData): Promise<{ url: string }> => {
    const response = await apiClient.post('/media/cover', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  /**
   * Get presence status for all contacts (friends + room members).
   * Used for initial batch loading when user logs in.
   */
  getContactsPresence: async (): Promise<ContactPresence[]> => {
    const response = await apiClient.get('/users/contacts/presence');
    return response.data;
  },

  /**
   * Search users for starting a new chat.
   * Returns friends and non-friends (others) in separate groups with pagination.
   */
  searchForChat: async (params: ChatUserSearchParams): Promise<ChatUserSearchResponse> => {
    const response = await apiClient.get('/users/search-for-chat', {
      params: {
        q: params.query || undefined,
        friendsOffset: params.friendsOffset,
        friendsLimit: params.friendsLimit,
        othersOffset: params.othersOffset,
        othersLimit: params.othersLimit,
      },
    });
    return response.data;
  },

  /**
   * Search for strangers (non-friends) to send friend requests.
   * Returns users who are not friends, with their request status.
   */
  searchStrangers: async (params: StrangerSearchParams): Promise<StrangerSearchResponse> => {
    const response = await apiClient.get('/users/search-strangers', {
      params: {
        q: params.query || undefined,
        offset: params.offset ?? 0,
        limit: params.limit ?? 10,
      },
    });
    return response.data;
  },
};

export interface ContactPresence {
  userId: number;
  status: 'ONLINE' | 'OFFLINE' | 'AWAY';
  lastSeen: string | null;
}

export interface ChatUserSearchParams {
  query?: string;
  friendsOffset: number;
  friendsLimit: number;
  othersOffset: number;
  othersLimit: number;
}

export interface ChatUserSearchResponse {
  friends: UserGroup;
  others: UserGroup;
}

export interface UserGroup {
  items: User[];
  hasMore: boolean;
  total: number;
}

// Types for searching strangers (Add Friend modal)
export type FriendRequestStatus = 'NONE' | 'PENDING_SENT' | 'PENDING_RECEIVED';

export interface StrangerUser extends User {
  requestStatus: FriendRequestStatus;
  pendingRequestId?: number; // If status is PENDING_SENT or PENDING_RECEIVED, this is the friendship ID
}

export interface StrangerSearchParams {
  query?: string;
  offset?: number;
  limit?: number;
}

export interface StrangerSearchResponse {
  items: StrangerUser[];
  hasMore: boolean;
  total: number;
}

