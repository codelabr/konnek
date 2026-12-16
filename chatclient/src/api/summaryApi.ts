import apiClient from './axiosConfig';
import type { RoomSummaryCatchUp, RoomSummaryPage, SummaryRefreshResult } from '../types/summary';

export const summaryApi = {
  /** Summaries of a room, newest first; `before` is the previous page's nextCursor */
  list: async (roomId: number, before?: number | null, limit = 10): Promise<RoomSummaryPage> => {
    const response = await apiClient.get(`/rooms/${roomId}/summaries`, {
      params: { before: before ?? undefined, limit },
    });
    return response.data;
  },

  /** Segments covering the caller's unread messages, for the "You missed" card */
  catchUp: async (roomId: number): Promise<RoomSummaryCatchUp> => {
    const response = await apiClient.get(`/rooms/${roomId}/summaries/catch-up`);
    return response.data;
  },

  /**
   * "Summarize now": 202 QUEUED or 200 UP_TO_DATE. Limits answer 429 (quota, room cooldown) or 503 (unavailable,
   * busy) with a Retry-After header and `details.retryAfterSeconds`.
   */
  refresh: async (roomId: number): Promise<SummaryRefreshResult> => {
    const response = await apiClient.post(`/rooms/${roomId}/summaries/refresh`);
    return response.data;
  },

  /** Per-room switch (DM participants, the group creator, admins); turning off deletes the room's summaries */
  setRoomDisabled: async (roomId: number, disabled: boolean): Promise<{ summariesDisabled: boolean }> => {
    const response = await apiClient.put(`/rooms/${roomId}/summary-settings`, { disabled });
    return response.data;
  },
};
