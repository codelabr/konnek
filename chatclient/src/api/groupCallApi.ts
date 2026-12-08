import apiClient from './axiosConfig';
import type { GroupCall, GroupCallType, StartGroupCallRequest } from '../types/groupCall';

export const groupCallApi = {
  /**
   * Start a new group call in a room
   */
  startGroupCall: async (roomId: number, type: GroupCallType): Promise<GroupCall> => {
    const request: StartGroupCallRequest = { roomId, type };
    const response = await apiClient.post('/group-calls/start', request);
    return response.data;
  },

  /**
   * Join an existing group call
   */
  joinGroupCall: async (callId: number): Promise<GroupCall> => {
    const response = await apiClient.post(`/group-calls/${callId}/join`);
    return response.data;
  },

  /**
   * Decline an incoming group call notification
   */
  declineGroupCall: async (callId: number): Promise<void> => {
    await apiClient.post(`/group-calls/${callId}/decline`);
  },

  /**
   * Leave a group call
   */
  leaveGroupCall: async (callId: number): Promise<void> => {
    await apiClient.post(`/group-calls/${callId}/leave`);
  },

  /**
   * End a group call for everyone
   */
  endGroupCall: async (callId: number): Promise<void> => {
    await apiClient.post(`/group-calls/${callId}/end`);
  },

  /**
   * Get active call for a room
   */
  getActiveCallForRoom: async (roomId: number): Promise<GroupCall | null> => {
    try {
      const response = await apiClient.get(`/group-calls/room/${roomId}`);
      if (response.status === 204 || !response.data) {
        return null;
      }
      return response.data;
    } catch {
      return null;
    }
  },

  /**
   * Get user's active group call (for rejoin after page refresh)
   */
  getActiveCall: async (): Promise<GroupCall | null> => {
    try {
      const response = await apiClient.get('/group-calls/active');
      if (response.status === 204 || !response.data) {
        return null;
      }
      return response.data;
    } catch {
      return null;
    }
  },

  /**
   * Request a participant to mute (soft mute - they can unmute themselves)
   * Only admins, moderators, and room creators can use this
   */
  requestMuteParticipant: async (callId: number, userId: number): Promise<void> => {
    await apiClient.post(`/group-calls/${callId}/mute/${userId}`);
  },
};
