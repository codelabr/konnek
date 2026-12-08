import apiClient from './axiosConfig';
import type { Friend, SendFriendRequestRequest } from '../types/friend';

export interface FriendSearchResponse {
  items: Friend[];
  hasMore: boolean;
  total: number;
}

export interface FriendSearchParams {
  query?: string;
  offset?: number;
  limit?: number;
}

export const friendApi = {
  sendFriendRequest: async (request: SendFriendRequestRequest): Promise<Friend> => {
    const response = await apiClient.post('/friends/request', request);
    return response.data;
  },

  acceptFriendRequest: async (friendshipId: number): Promise<Friend> => {
    const response = await apiClient.post(`/friends/${friendshipId}/accept`);
    return response.data;
  },

  rejectFriendRequest: async (friendshipId: number): Promise<void> => {
    await apiClient.post(`/friends/${friendshipId}/reject`);
  },

  blockUser: async (targetUserId: number): Promise<void> => {
    await apiClient.post(`/friends/${targetUserId}/block`);
  },

  unblockUser: async (targetUserId: number): Promise<void> => {
    await apiClient.delete(`/friends/${targetUserId}/unblock`);
  },

  getFriends: async (): Promise<Friend[]> => {
    const response = await apiClient.get('/friends');
    return response.data;
  },

  getPendingRequests: async (): Promise<Friend[]> => {
    const response = await apiClient.get('/friends/requests');
    return response.data;
  },

  getBlockedUsers: async (): Promise<Friend[]> => {
    const response = await apiClient.get('/friends/blocked');
    return response.data;
  },

  getSentRequests: async (): Promise<Friend[]> => {
    const response = await apiClient.get('/friends/sent');
    return response.data;
  },

  withdrawFriendRequest: async (friendshipId: number): Promise<void> => {
    await apiClient.delete(`/friends/${friendshipId}/withdraw`);
  },

  removeFriend: async (friendshipId: number): Promise<void> => {
    await apiClient.delete(`/friends/${friendshipId}`);
  },

  getFriendship: async (userId: number): Promise<Friend | null> => {
    const response = await apiClient.get(`/friends/user/${userId}`);
    return response.data;
  },

  updateNickname: async (friendId: number, nickname: string | null): Promise<Friend> => {
    const response = await apiClient.put(`/friends/${friendId}/nickname`, { nickname });
    return response.data;
  },

  getNickname: async (friendId: number): Promise<string | null> => {
    const response = await apiClient.get(`/friends/${friendId}/nickname`);
    return response.data;
  },

  searchFriends: async (params: FriendSearchParams = {}): Promise<FriendSearchResponse> => {
    const response = await apiClient.get('/friends/search', {
      params: {
        query: params.query,
        offset: params.offset ?? 0,
        limit: params.limit ?? 10,
      },
    });
    return response.data;
  },
};
