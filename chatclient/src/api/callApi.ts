import apiClient from './axiosConfig';
import type {
  Call,
  CallInitiateRequest,
  CallEligibility,
  CallError,
  CallEvent,
  MediaStateRequest,
  UnifiedCall,
} from '../types/call';

export interface CallHistoryResponse {
  content: Call[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

export const callApi = {
  /**
   * Initiate a call to another user in a room
   */
  initiateCall: async (request: CallInitiateRequest): Promise<Call> => {
    const response = await apiClient.post('/calls/initiate', request);
    return response.data;
  },

  /**
   * Accept an incoming call
   */
  acceptCall: async (callId: number): Promise<Call> => {
    const response = await apiClient.post(`/calls/${callId}/accept`);
    return response.data;
  },

  /**
   * Decline an incoming call
   */
  declineCall: async (callId: number): Promise<void> => {
    await apiClient.post(`/calls/${callId}/decline`);
  },

  /**
   * Cancel an outgoing call (before it's answered)
   */
  cancelCall: async (callId: number): Promise<void> => {
    await apiClient.post(`/calls/${callId}/cancel`);
  },

  /**
   * End an active call
   */
  endCall: async (callId: number): Promise<void> => {
    await apiClient.post(`/calls/${callId}/end`);
  },

  /**
   * Notify that the user has connected to LiveKit
   */
  markConnected: async (callId: number): Promise<void> => {
    await apiClient.post(`/calls/${callId}/connected`);
  },

  /**
   * Update media state (audio/video/screen share)
   */
  updateMediaState: async (callId: number, request: MediaStateRequest): Promise<void> => {
    await apiClient.post(`/calls/${callId}/media`, request);
  },

  /**
   * Request video upgrade during an audio call
   */
  requestVideoUpgrade: async (callId: number): Promise<void> => {
    await apiClient.post(`/calls/${callId}/request-video`);
  },

  /**
   * Respond to a video upgrade request
   */
  respondToVideoUpgrade: async (callId: number, accept: boolean): Promise<void> => {
    await apiClient.post(`/calls/${callId}/respond-video`, { accept });
  },

  /**
   * Notify that the user is reconnecting to the call
   */
  handleReconnecting: async (callId: number): Promise<void> => {
    await apiClient.post(`/calls/${callId}/reconnecting`);
  },

  /**
   * Notify that the user has reconnected to the call
   */
  handleReconnected: async (callId: number): Promise<void> => {
    await apiClient.post(`/calls/${callId}/reconnected`);
  },

  /**
   * Get call history for the current user
   */
  getCallHistory: async (page: number = 0, size: number = 20, sort: 'asc' | 'desc' = 'desc'): Promise<CallHistoryResponse> => {
    const response = await apiClient.get('/calls/history', {
      params: { page, size, sort },
    });
    return response.data;
  },

  /**
   * Get call history before a cursor (for loading older items)
   */
  getCallHistoryBeforeCursor: async (cursor: string, limit: number = 20): Promise<Call[]> => {
    const response = await apiClient.get('/calls/history/before', {
      params: { cursor, limit },
    });
    return response.data;
  },

  /**
   * Get call history after a cursor (for loading newer items)
   */
  getCallHistoryAfterCursor: async (cursor: string, limit: number = 20): Promise<Call[]> => {
    const response = await apiClient.get('/calls/history/after', {
      params: { cursor, limit },
    });
    return response.data;
  },

  /**
   * Delete a call log entry (soft delete)
   */
  deleteCallLog: async (callId: number): Promise<void> => {
    await apiClient.delete(`/calls/history/${callId}`);
  },

  /**
   * Get active call for the current user (for rejoin after page refresh)
   */
  getActiveCall: async (): Promise<Call | null> => {
    try {
      const response = await apiClient.get('/calls/active');
      // 204 No Content means no active call
      if (response.status === 204 || !response.data) {
        return null;
      }
      return response.data;
    } catch {
      // Handle case where there's no active call
      return null;
    }
  },

  /**
   * Call still ringing for the current user (INCOMING_CALL event), for when the STOMP event was
   * missed because of a page refresh or reconnect
   */
  getIncomingCall: async (): Promise<CallEvent | null> => {
    try {
      const response = await apiClient.get('/calls/incoming');
      if (response.status === 204 || !response.data) {
        return null;
      }
      return response.data;
    } catch {
      return null;
    }
  },

  /**
   * Check if user can make a call in a room
   */
  checkCallEligibility: async (roomId: number): Promise<CallEligibility> => {
    const response = await apiClient.get('/calls/eligibility', {
      params: { roomId },
    });
    return response.data;
  },

  // ==================== UNIFIED CALL HISTORY ====================

  /**
   * Get unified call history (both in-app calls and SIP phone calls)
   */
  getUnifiedCallHistory: async (limit: number = 50): Promise<UnifiedCall[]> => {
    const response = await apiClient.get('/calls/unified', {
      params: { limit },
    });
    return response.data;
  },

  /**
   * Get unified call history before a cursor (for loading older items)
   */
  getUnifiedCallHistoryBeforeCursor: async (cursor: string, limit: number = 20): Promise<UnifiedCall[]> => {
    const response = await apiClient.get('/calls/unified/before', {
      params: { cursor, limit },
    });
    return response.data;
  },

  /**
   * Get unified call history after a cursor (for loading newer items)
   */
  getUnifiedCallHistoryAfterCursor: async (cursor: string, limit: number = 20): Promise<UnifiedCall[]> => {
    const response = await apiClient.get('/calls/unified/after', {
      params: { cursor, limit },
    });
    return response.data;
  },
};

/**
 * Type guard to check if an error response is a CallError
 */
export function isCallError(error: unknown): error is { response: { data: CallError } } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'response' in error &&
    typeof (error as { response?: unknown }).response === 'object' &&
    (error as { response?: { data?: unknown } }).response !== null &&
    'data' in (error as { response: { data?: unknown } }).response &&
    typeof (error as { response: { data?: unknown } }).response.data === 'object' &&
    (error as { response: { data?: { error?: unknown } } }).response.data !== null &&
    'error' in (error as { response: { data: { error?: unknown } } }).response.data
  );
}

/**
 * Check if error is a friendship required error
 */
export function isFriendshipRequiredError(error: unknown): boolean {
  return isCallError(error) && error.response.data.error === 'FRIENDSHIP_REQUIRED';
}

/**
 * Check if error is a user busy error
 */
export function isUserBusyError(error: unknown): boolean {
  return isCallError(error) && error.response.data.error === 'USER_BUSY';
}
