import apiClient from './axiosConfig';
import type { Message, SendMessageRequest } from '../types';

export interface CursorPageResponse {
  content: Message[];
  nextCursor: number | null;
  hasMore: boolean;
}

export const messageApi = {
  getMessages: async (roomId: number, page = 0, size = 50): Promise<Message[]> => {
    const response = await apiClient.get(`/messages/room/${roomId}`, {
      params: { page, size },
    });
    return response.data.content || response.data;
  },

  getMessagesWithCursor: async (
    roomId: number,
    cursor?: number | null,
    limit = 30
  ): Promise<CursorPageResponse> => {
    const response = await apiClient.get(`/messages/room/${roomId}/cursor`, {
      params: { cursor, limit },
    });
    return response.data;
  },

  sendMessage: async (request: SendMessageRequest): Promise<Message> => {
    const response = await apiClient.post('/messages', request);
    return response.data;
  },

  deleteMessage: async (messageId: string, type: 'FOR_ME' | 'FOR_EVERYONE' = 'FOR_ME'): Promise<void> => {
    await apiClient.delete(`/messages/${messageId}`, {
      params: { type },
    });
  },

  editMessage: async (messageId: string, content: string): Promise<Message> => {
    const response = await apiClient.put(`/messages/${messageId}`, { content });
    return response.data;
  },

  /**
   * Add, toggle, or replace a reaction.
   * - If user has no reaction: adds the new reaction
   * - If user has same emoji: removes it (toggle off)
   * - If user has different emoji: replaces it
   */
  addReaction: async (messageId: number, emoji: string): Promise<void> => {
    await apiClient.post(`/messages/${messageId}/reactions`, null, {
      params: { emoji }
    });
  },

  /**
   * Remove the user's reaction from a message (regardless of emoji)
   */
  removeReaction: async (messageId: number): Promise<void> => {
    await apiClient.delete(`/messages/${messageId}/reactions`);
  },

  markAsRead: async (messageIds: number[]): Promise<void> => {
    await apiClient.post('/messages/read', { messageIds });
  },

  pinMessage: async (messageId: number): Promise<void> => {
    await apiClient.post(`/messages/${messageId}/pin`);
  },

  unpinMessage: async (messageId: number): Promise<void> => {
    await apiClient.delete(`/messages/${messageId}/unpin`);
  },

  getPinnedMessages: async (roomId: number): Promise<Message[]> => {
    const response = await apiClient.get(`/rooms/${roomId}/pinned`);
    return response.data;
  },

  searchMessages: async (
    roomId: number,
    params: {
      keyword: string;
      senderId?: number;
      fromDate?: string;
      toDate?: string;
      limit?: number;
      offset?: number;
    }
  ): Promise<{ results: Message[]; total: number; hasMore: boolean }> => {
    const response = await apiClient.get(`/messages/room/${roomId}/search`, {
      params: {
        ...params,
        limit: params.limit || 20,
        offset: params.offset || 0,
      },
    });
    return response.data;
  },

  getMessagesAroundId: async (
    roomId: number,
    messageId: number,
    limit = 15
  ): Promise<Message[]> => {
    const response = await apiClient.get(`/messages/room/${roomId}/around/${messageId}`, {
      params: { limit },
    });
    return response.data;
  },
};
