import type {
  AdminRoom,
  AdminRoomDetail,
  AdminRoomListParams,
  AdminRoomUpdateRequest,
  CreateRoomRequest,
  PageResponse,
  Room,
} from '../types';
import apiClient from './api';

const ADMIN_ROOMS = '/api/admin/rooms';

export const roomService = {
  /** Every room (not only the admin's own), newest activity first */
  getRooms: async ({ search, type, archived, page, size }: AdminRoomListParams = {}): Promise<PageResponse<AdminRoom>> => {
    const response = await apiClient.get<PageResponse<AdminRoom>>(ADMIN_ROOMS, {
      params: { search: search || undefined, type, archived, page, size },
    });
    return response.data;
  },

  getRoom: async (roomId: number): Promise<AdminRoomDetail> => {
    const response = await apiClient.get<AdminRoomDetail>(`${ADMIN_ROOMS}/${roomId}`);
    return response.data;
  },

  updateRoom: async (roomId: number, data: AdminRoomUpdateRequest): Promise<AdminRoomDetail> => {
    const response = await apiClient.put<AdminRoomDetail>(`${ADMIN_ROOMS}/${roomId}`, data);
    return response.data;
  },

  addMembers: async (roomId: number, userIds: number[]): Promise<AdminRoomDetail> => {
    const response = await apiClient.post<AdminRoomDetail>(`${ADMIN_ROOMS}/${roomId}/members`, { userIds });
    return response.data;
  },

  removeMember: async (roomId: number, userId: number): Promise<AdminRoomDetail> => {
    const response = await apiClient.delete<AdminRoomDetail>(`${ADMIN_ROOMS}/${roomId}/members/${userId}`);
    return response.data;
  },

  setArchived: async (roomId: number, archived: boolean): Promise<AdminRoomDetail> => {
    const response = await apiClient.post<AdminRoomDetail>(
      `${ADMIN_ROOMS}/${roomId}/${archived ? 'archive' : 'unarchive'}`
    );
    return response.data;
  },

  /** ADMIN only */
  deleteRoom: async (roomId: number): Promise<void> => {
    await apiClient.delete(`${ADMIN_ROOMS}/${roomId}`);
  },

  /** Creates the room with the admin as its first member (regular rooms API) */
  createRoom: async (data: CreateRoomRequest): Promise<Room> => {
    const response = await apiClient.post<Room>('/api/rooms', data);
    return response.data;
  },

  /** Channel avatars only: the rooms API lets admins and moderators change a channel's avatar */
  uploadChannelAvatar: async (roomId: number, file: File): Promise<void> => {
    const formData = new FormData();
    formData.append('file', file);
    await apiClient.post(`/api/rooms/${roomId}/avatar`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  deleteChannelAvatar: async (roomId: number): Promise<void> => {
    await apiClient.delete(`/api/rooms/${roomId}/avatar`);
  },
};
