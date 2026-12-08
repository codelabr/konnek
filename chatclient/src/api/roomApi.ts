import apiClient from './axiosConfig';
import type { Room } from '../types';

export const roomApi = {
  getRooms: async (): Promise<Room[]> => {
    const response = await apiClient.get('/rooms');
    return response.data;
  },

  getRoomById: async (roomId: number): Promise<Room> => {
    const response = await apiClient.get(`/rooms/${roomId}`);
    return response.data;
  },

  updateRoom: async (roomId: number, updates: Partial<Room>): Promise<Room> => {
    const response = await apiClient.put(`/rooms/${roomId}`, updates);
    return response.data;
  },

  joinRoom: async (roomId: number): Promise<void> => {
    await apiClient.post(`/rooms/${roomId}/join`);
  },

  leaveRoom: async (roomId: number): Promise<void> => {
    await apiClient.post(`/rooms/${roomId}/leave`);
  },
  createDirectRoom: async (targetUserId: number): Promise<Room> => {
    const response = await apiClient.post('/rooms/direct', { targetUserId });
    return response.data;
  },

  createGroupRoom: async (params: {
    name: string;
    participantIds: number[];
    avatar?: File | null;
    avatarPositionX?: number;
    avatarPositionY?: number;
    avatarZoom?: number;
  }): Promise<Room> => {
    const formData = new FormData();
    formData.append('name', params.name);
    params.participantIds.forEach((id) => {
      formData.append('participantIds', id.toString());
    });
    if (params.avatar) {
      formData.append('avatar', params.avatar);
    }
    if (params.avatarPositionX !== undefined) {
      formData.append('avatarPositionX', params.avatarPositionX.toString());
    }
    if (params.avatarPositionY !== undefined) {
      formData.append('avatarPositionY', params.avatarPositionY.toString());
    }
    if (params.avatarZoom !== undefined) {
      formData.append('avatarZoom', params.avatarZoom.toString());
    }
    const response = await apiClient.post('/rooms/group', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  searchPublicChannels: async (params?: {
    search?: string;
    sortBy?: 'members' | 'name';
    sortOrder?: 'asc' | 'desc';
    limit?: number;
    offset?: number;
  }): Promise<{ channels: Room[]; total: number; hasMore: boolean }> => {
    const response = await apiClient.get('/rooms/channels/public', {
      params: {
        search: params?.search,
        sortBy: params?.sortBy || 'members',
        sortOrder: params?.sortOrder || 'desc',
        limit: params?.limit || 10,
        offset: params?.offset || 0,
      },
    });
    return response.data;
  },

  getRoomMembers: async (
    roomId: number,
    params?: { limit?: number; offset?: number }
  ): Promise<{ members: Room['participants']; total: number; hasMore: boolean }> => {
    const response = await apiClient.get(`/rooms/${roomId}/members`, {
      params: {
        limit: params?.limit || 20,
        offset: params?.offset || 0,
      },
    });
    return response.data;
  },

  addMembers: async (roomId: number, memberIds: number[]): Promise<Room> => {
    const response = await apiClient.post(`/rooms/${roomId}/members`, { memberIds });
    return response.data;
  },

  removeMember: async (roomId: number, memberId: number): Promise<Room> => {
    const response = await apiClient.delete(`/rooms/${roomId}/members/${memberId}`);
    return response.data;
  },

  deleteRoomForEveryone: async (roomId: number): Promise<void> => {
    await apiClient.delete(`/rooms/${roomId}/for-everyone`);
  },

  uploadRoomAvatar: async (roomId: number, file: File): Promise<Room> => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post(`/rooms/${roomId}/avatar`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  deleteRoomAvatar: async (roomId: number): Promise<Room> => {
    const response = await apiClient.delete(`/rooms/${roomId}/avatar`);
    return response.data;
  },

  createPublicChannel: async (params: {
    name: string;
    description?: string;
    avatar?: File | null;
    avatarPositionX?: number;
    avatarPositionY?: number;
    avatarZoom?: number;
  }): Promise<Room> => {
    const formData = new FormData();
    formData.append('name', params.name);
    if (params.description) {
      formData.append('description', params.description);
    }
    if (params.avatar) {
      formData.append('avatar', params.avatar);
    }
    if (params.avatarPositionX !== undefined) {
      formData.append('avatarPositionX', params.avatarPositionX.toString());
    }
    if (params.avatarPositionY !== undefined) {
      formData.append('avatarPositionY', params.avatarPositionY.toString());
    }
    if (params.avatarZoom !== undefined) {
      formData.append('avatarZoom', params.avatarZoom.toString());
    }
    const response = await apiClient.post('/rooms/channels/public', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  getChannelNameSuggestions: async (query: string, limit: number = 5): Promise<{ names: string[]; exactMatch: boolean }> => {
    const response = await apiClient.get('/rooms/channels/suggestions', {
      params: { query, limit },
    });
    return response.data;
  },
};

