import apiClient from './axiosConfig';
import type { RoomSettings, UpdateRoomSettingsRequest } from '../types/classification';

export const roomSettingsApi = {
  /**
   * Get all room settings for the current user
   */
  getAllRoomSettings: async (): Promise<RoomSettings[]> => {
    const response = await apiClient.get('/rooms/settings');
    return response.data;
  },

  /**
   * Get settings for a specific room
   */
  getRoomSettings: async (roomId: number): Promise<RoomSettings | null> => {
    const response = await apiClient.get(`/rooms/${roomId}/settings`);
    return response.data;
  },

  /**
   * Update settings for a specific room
   */
  updateRoomSettings: async (
    roomId: number,
    request: UpdateRoomSettingsRequest
  ): Promise<RoomSettings> => {
    const response = await apiClient.put(`/rooms/${roomId}/settings`, request);
    return response.data;
  },

  /**
   * Pin a room
   */
  pinRoom: async (roomId: number): Promise<RoomSettings> => {
    const response = await apiClient.post(`/rooms/${roomId}/pin`);
    return response.data;
  },

  /**
   * Unpin a room
   */
  unpinRoom: async (roomId: number): Promise<RoomSettings> => {
    const response = await apiClient.delete(`/rooms/${roomId}/pin`);
    return response.data;
  },

  /**
   * Classify a room (set or clear classification)
   * @param classificationId - The classification ID, or 0/null to clear
   */
  classifyRoom: async (roomId: number, classificationId: number | null): Promise<RoomSettings> => {
    const response = await apiClient.post(`/rooms/${roomId}/classify`, {
      classificationId: classificationId ?? 0,
    });
    return response.data;
  },

  /**
   * Mark a room as unread (manually)
   */
  markAsUnread: async (roomId: number): Promise<RoomSettings> => {
    const response = await apiClient.post(`/rooms/${roomId}/mark-unread`);
    return response.data;
  },

  /**
   * Mark a room as read (clear manual unread flag)
   */
  markAsRead: async (roomId: number): Promise<RoomSettings> => {
    const response = await apiClient.post(`/rooms/${roomId}/mark-read`);
    return response.data;
  },

  /**
   * Mute a room (disable notifications)
   */
  muteRoom: async (roomId: number): Promise<RoomSettings> => {
    const response = await apiClient.post(`/rooms/${roomId}/mute`);
    return response.data;
  },

  /**
   * Unmute a room (enable notifications)
   */
  unmuteRoom: async (roomId: number): Promise<RoomSettings> => {
    const response = await apiClient.delete(`/rooms/${roomId}/mute`);
    return response.data;
  },

  /**
   * Delete (soft) a conversation (hide from view)
   */
  deleteRoom: async (roomId: number): Promise<RoomSettings> => {
    const response = await apiClient.delete(`/rooms/${roomId}`);
    return response.data;
  },

  /**
   * Restore a deleted conversation
   */
  restoreRoom: async (roomId: number): Promise<RoomSettings> => {
    const response = await apiClient.post(`/rooms/${roomId}/restore`);
    return response.data;
  },

  /**
   * Clear conversation history (hide all messages but keep room visible)
   * Unlike deleteRoom, the room remains in the room list.
   */
  clearHistory: async (roomId: number): Promise<RoomSettings> => {
    const response = await apiClient.post(`/rooms/${roomId}/clear-history`);
    return response.data;
  },
};
