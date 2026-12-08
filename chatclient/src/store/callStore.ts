import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  Call,
  CallStatus,
  CallType,
  CallEvent,
  CallHistoryItem,
  UnifiedCall,
} from '../types/call';

export type CallSortOrder = 'desc' | 'asc';
import { callApi } from '../api/callApi';
import type { CallHistoryResponse } from '../api/callApi';
import { ringtoneService } from '../services/ringtoneService';
import { notificationService } from '../services/notificationService';
import { useAuthStore } from './authStore';
import { getErrorMessage } from '../utils/apiError';

// How long the dialog shows "Call ended" (and ended.wav plays) before the call state is cleared
const ENDED_RESET_DELAY_MS = 1200;
let endedResetTimer: ReturnType<typeof setTimeout> | null = null;

function clearEndedResetTimer() {
  if (endedResetTimer) {
    clearTimeout(endedResetTimer);
    endedResetTimer = null;
  }
}

const TERMINAL_STATUSES: ReadonlySet<CallStatus> = new Set<CallStatus>([
  'ENDED', 'MISSED', 'DECLINED', 'CANCELLED', 'FAILED', 'BUSY',
]);

interface CallState {
  // Current call state
  activeCall: Call | null;
  incomingCall: Call | null;
  callStatus: CallStatus | null;

  // Local media state
  isLocalAudioEnabled: boolean;
  isLocalVideoEnabled: boolean;
  isScreenSharing: boolean;

  // Remote media state
  isRemoteAudioEnabled: boolean;
  isRemoteVideoEnabled: boolean;
  isRemoteScreenSharing: boolean;

  // UI state
  isCallDialogOpen: boolean;
  isCallMinimized: boolean;
  isIncomingCallVisible: boolean;

  // Video upgrade request
  pendingVideoUpgradeRequest: boolean;
  videoUpgradeRequestFrom: number | null;
  // Flag to signal that local video should be enabled after upgrade acceptance
  shouldEnableLocalVideoAfterUpgrade: boolean;

  // Reconnection state
  isReconnecting: boolean;
  reconnectingUserId: number | null;

  // Call history with sliding window
  callHistory: CallHistoryItem[];
  callHistoryLoading: boolean;
  callHistoryLoadingAbove: boolean;
  callHistoryLoadingBelow: boolean;
  callHistoryHasMoreAbove: boolean;
  callHistoryHasMoreBelow: boolean;
  callHistoryPage: number;
  // Track if items were removed from top/bottom for scroll adjustment
  removedFromTop: number;
  removedFromBottom: number;

  // Unified call history (includes both app and SIP calls)
  unifiedCallHistory: UnifiedCall[];
  unifiedCallHistoryLoading: boolean;
  unifiedCallHistoryLoadingAbove: boolean;
  unifiedCallHistoryLoadingBelow: boolean;
  unifiedCallHistoryHasMoreAbove: boolean;
  unifiedCallHistoryHasMoreBelow: boolean;
  unifiedRemovedFromTop: number;
  unifiedRemovedFromBottom: number;

  // Missed calls tracking (persisted) - roomId -> count
  missedCallsPerRoom: Record<number, number>;

  // Sort order for call history (persisted)
  callSortOrder: CallSortOrder;

  // Error state
  error: string | null;

  // Loading states
  isInitiating: boolean;
  isAccepting: boolean;
}

interface CallActions {
  // Call lifecycle actions
  /** Starts a call; rejects with the API error (e.g. USER_BUSY) when the server refuses. */
  initiateCall: (roomId: number, type: CallType) => Promise<Call>;
  acceptCall: (callId: number) => Promise<Call | null>;
  declineCall: (callId: number) => Promise<void>;
  cancelCall: (callId: number) => Promise<void>;
  endCall: (callId: number) => Promise<void>;
  markConnected: (callId: number) => Promise<void>;

  // Media actions
  setLocalAudioEnabled: (enabled: boolean) => void;
  setLocalVideoEnabled: (enabled: boolean) => void;
  setScreenSharing: (sharing: boolean) => void;
  /** Posts the local media state; resolves to false when the server rejects it. */
  updateMediaState: (callId: number, audio?: boolean, video?: boolean, screen?: boolean) => Promise<boolean>;

  // Video upgrade actions
  requestVideoUpgrade: (callId: number) => Promise<void>;
  respondToVideoUpgrade: (callId: number, accept: boolean) => Promise<void>;
  clearVideoUpgradeRequest: () => void;
  clearPendingVideoEnable: () => void;

  // Reconnection actions
  handleReconnecting: (callId: number) => Promise<void>;
  handleReconnected: (callId: number) => Promise<void>;

  // UI actions
  setCallDialogOpen: (open: boolean) => void;
  setCallMinimized: (minimized: boolean) => void;
  setIncomingCallVisible: (visible: boolean) => void;

  // Call state setters
  setActiveCall: (call: Call | null) => void;
  setIncomingCall: (call: Call | null) => void;
  setCallStatus: (status: CallStatus | null) => void;
  setRemoteMediaState: (audio: boolean, video: boolean, screen: boolean) => void;

  // WebSocket event handlers
  handleCallEvent: (event: CallEvent) => void;

  // Call history with sliding window
  loadCallHistory: (reset?: boolean) => Promise<void>;
  loadCallHistoryAbove: () => Promise<void>;
  loadCallHistoryBelow: () => Promise<void>;
  addToCallHistory: (call: Call, isOutgoing: boolean) => void;
  clearRemovedCounts: () => void;

  // Unified call history (includes both app and SIP calls)
  loadUnifiedCallHistory: (reset?: boolean) => Promise<void>;
  loadUnifiedCallHistoryAbove: () => Promise<void>;
  loadUnifiedCallHistoryBelow: () => Promise<void>;
  clearUnifiedRemovedCounts: () => void;

  // Missed calls tracking
  incrementMissedCall: (roomId: number) => void;
  clearMissedCalls: (roomId: number) => void;
  getMissedCallCount: (roomId: number) => number;

  // Sort order
  setCallSortOrder: (order: CallSortOrder) => void;

  // Active call recovery
  checkActiveCall: () => Promise<Call | null>;
  checkIncomingCall: () => Promise<void>;

  // Utility
  clearError: () => void;
  resetCallState: () => void;
}

const initialState: CallState = {
  activeCall: null,
  incomingCall: null,
  callStatus: null,
  isLocalAudioEnabled: true,
  isLocalVideoEnabled: false,
  isScreenSharing: false,
  isRemoteAudioEnabled: true,
  isRemoteVideoEnabled: false,
  isRemoteScreenSharing: false,
  isCallDialogOpen: false,
  isCallMinimized: false,
  isIncomingCallVisible: false,
  pendingVideoUpgradeRequest: false,
  videoUpgradeRequestFrom: null,
  shouldEnableLocalVideoAfterUpgrade: false,
  isReconnecting: false,
  reconnectingUserId: null,
  callHistory: [],
  callHistoryLoading: false,
  callHistoryLoadingAbove: false,
  callHistoryLoadingBelow: false,
  callHistoryHasMoreAbove: false,
  callHistoryHasMoreBelow: true,
  callHistoryPage: 0,
  removedFromTop: 0,
  removedFromBottom: 0,
  // Unified call history initial state
  unifiedCallHistory: [],
  unifiedCallHistoryLoading: false,
  unifiedCallHistoryLoadingAbove: false,
  unifiedCallHistoryLoadingBelow: false,
  unifiedCallHistoryHasMoreAbove: false,
  unifiedCallHistoryHasMoreBelow: true,
  unifiedRemovedFromTop: 0,
  unifiedRemovedFromBottom: 0,
  missedCallsPerRoom: {},
  callSortOrder: 'desc',
  error: null,
  isInitiating: false,
  isAccepting: false,
};

export const useCallStore = create<CallState & CallActions>()(
  persist(
    (set, get) => ({
      ...initialState,

      // Call lifecycle actions
      initiateCall: async (roomId: number, type: CallType) => {
        set({ isInitiating: true, error: null });
        try {
          const call = await callApi.initiateCall({ roomId, type });
          set({
            activeCall: call,
            callStatus: call.status,
            isCallDialogOpen: true,
            isLocalVideoEnabled: type === 'VIDEO',
            isInitiating: false,
          });
          return call;
        } catch (error) {
          set({ error: getErrorMessage(error) ?? 'Failed to initiate call', isInitiating: false });
          throw error;
        }
      },

      acceptCall: async (callId: number) => {
        // Stop ringtone and close notification immediately
        ringtoneService.stop();
        notificationService.closeCallNotification();

        set({ isAccepting: true, error: null });
        try {
          const call = await callApi.acceptCall(callId);
          set({
            activeCall: call,
            incomingCall: null,
            callStatus: call.status,
            isCallDialogOpen: true,
            isIncomingCallVisible: false,
            isLocalVideoEnabled: call.type === 'VIDEO',
            isAccepting: false,
          });
          return call;
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Failed to accept call';
          set({ error: message, isAccepting: false });
          return null;
        }
      },

      declineCall: async (callId: number) => {
        // Stop ringtone and close notification immediately
        ringtoneService.stop();
        notificationService.closeCallNotification();

        try {
          await callApi.declineCall(callId);
          set({
            incomingCall: null,
            isIncomingCallVisible: false,
          });
          // Refresh call history for the user who declined
          get().loadCallHistory(true);
          get().loadUnifiedCallHistory(true);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Failed to decline call';
          set({ error: message });
        }
      },

      cancelCall: async (callId: number) => {
        try {
          await callApi.cancelCall(callId);
          get().resetCallState();
          // Refresh call history for the user who cancelled
          get().loadCallHistory(true);
          get().loadUnifiedCallHistory(true);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Failed to cancel call';
          set({ error: message });
        }
      },

      endCall: async (callId: number) => {
        try {
          await callApi.endCall(callId);
          showEndedThenReset(callId);
          // Refresh call history for the user who ended the call
          get().loadCallHistory(true);
          get().loadUnifiedCallHistory(true);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Failed to end call';
          set({ error: message });
        }
      },

      markConnected: async (callId: number) => {
        try {
          await callApi.markConnected(callId);
        } catch (error) {
          console.error('Failed to mark call connected:', error);
        }
      },

      // Media actions
      setLocalAudioEnabled: (enabled: boolean) => {
        set({ isLocalAudioEnabled: enabled });
      },

      setLocalVideoEnabled: (enabled: boolean) => {
        set({ isLocalVideoEnabled: enabled });
      },

      setScreenSharing: (sharing: boolean) => {
        set({ isScreenSharing: sharing });
      },

      updateMediaState: async (callId: number, audio?: boolean, video?: boolean, screen?: boolean) => {
        try {
          await callApi.updateMediaState(callId, {
            audioEnabled: audio,
            videoEnabled: video,
            screenSharing: screen,
          });
          if (audio !== undefined) set({ isLocalAudioEnabled: audio });
          if (video !== undefined) set({ isLocalVideoEnabled: video });
          if (screen !== undefined) set({ isScreenSharing: screen });
          return true;
        } catch (error) {
          console.error('Failed to update media state:', error);
          return false;
        }
      },

      // Video upgrade actions
      requestVideoUpgrade: async (callId: number) => {
        try {
          await callApi.requestVideoUpgrade(callId);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Failed to request video upgrade';
          set({ error: message });
        }
      },

      respondToVideoUpgrade: async (callId: number, accept: boolean) => {
        try {
          await callApi.respondToVideoUpgrade(callId, accept);
          if (accept) {
            set({ isLocalVideoEnabled: true });
          }
          get().clearVideoUpgradeRequest();
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Failed to respond to video upgrade';
          set({ error: message });
        }
      },

      clearVideoUpgradeRequest: () => {
        set({
          pendingVideoUpgradeRequest: false,
          videoUpgradeRequestFrom: null,
        });
      },

      clearPendingVideoEnable: () => {
        set({ shouldEnableLocalVideoAfterUpgrade: false });
      },

      // Reconnection actions
      handleReconnecting: async (callId: number) => {
        try {
          await callApi.handleReconnecting(callId);
          set({ isReconnecting: true });
        } catch (error) {
          console.error('Failed to handle reconnecting:', error);
        }
      },

      handleReconnected: async (callId: number) => {
        try {
          await callApi.handleReconnected(callId);
          set({ isReconnecting: false, reconnectingUserId: null });
        } catch (error) {
          console.error('Failed to handle reconnected:', error);
        }
      },

      // UI actions
      setCallDialogOpen: (open: boolean) => {
        set({ isCallDialogOpen: open });
      },

      setCallMinimized: (minimized: boolean) => {
        set({ isCallMinimized: minimized });
      },

      setIncomingCallVisible: (visible: boolean) => {
        set({ isIncomingCallVisible: visible });
      },

      // Call state setters
      setActiveCall: (call: Call | null) => {
        set({ activeCall: call, callStatus: call?.status ?? null });
      },

      setIncomingCall: (call: Call | null) => {
        set({ incomingCall: call, isIncomingCallVisible: call !== null });
      },

      setCallStatus: (status: CallStatus | null) => {
        set({ callStatus: status });
        if (get().activeCall) {
          set({ activeCall: { ...get().activeCall!, status: status! } });
        }
      },

      setRemoteMediaState: (audio: boolean, video: boolean, screen: boolean) => {
        set({
          isRemoteAudioEnabled: audio,
          isRemoteVideoEnabled: video,
          isRemoteScreenSharing: screen,
        });
      },

      // WebSocket event handlers
      handleCallEvent: (event: CallEvent) => {
        const state = get();

        switch (event.eventType) {
          case 'INCOMING_CALL':
            // A finished call that is only showing its end state does not block a new incoming call
            if (state.activeCall && state.callStatus && TERMINAL_STATUSES.has(state.callStatus)) {
              get().resetCallState();
            }
            // Don't show incoming call if we already have an active call
            if (!get().activeCall) {
              const incomingCall: Call = {
                id: event.callId,
                roomId: event.roomId!,
                caller: event.caller!,
                callee: event.callee!,
                type: event.callType!,
                status: event.callStatus!,
                livekitRoomName: event.livekitRoomName!,
                createdAt: event.timestamp,
                isStrangerCall: event.isStrangerCall,
              };

              set({
                incomingCall,
                isIncomingCallVisible: true,
              });

              // Start ringtone
              ringtoneService.play();

              // Show desktop notification (only if app is not focused)
              if (document.hidden) {
                const callerName = event.caller?.displayName || event.caller?.username || 'Unknown';
                notificationService.showIncomingCallNotification(
                  {
                    callId: event.callId,
                    callerName,
                    callerAvatar: event.caller?.avatarUrl,
                    isVideo: event.callType === 'VIDEO',
                  },
                  {
                    onAnswer: () => {
                      // User will use in-app UI after window is focused
                    },
                    onDecline: () => {
                      // User will use in-app UI after window is focused
                    },
                    onFocus: () => {
                      // Window focused, user can use in-app UI
                    },
                  }
                );
              }
            }
            break;

          case 'CALL_CANCELLED':
            if (state.incomingCall?.id === event.callId) {
              // Stop ringtone and close notification
              ringtoneService.stop();
              notificationService.closeCallNotification();
              set({ incomingCall: null, isIncomingCallVisible: false });
            }
            // Refresh call history to show the cancelled call
            get().loadCallHistory(true);
            get().loadUnifiedCallHistory(true);
            break;

          case 'CALL_ACCEPTED':
            // Stop ringtone and close notification (in case callee accepted)
            ringtoneService.stop();
            notificationService.closeCallNotification();

            if (state.activeCall?.id === event.callId) {
              set({
                callStatus: 'CONNECTING',
                activeCall: {
                  ...state.activeCall,
                  status: 'CONNECTING',
                  livekitToken: event.livekitToken ?? state.activeCall.livekitToken,
                  livekitWsUrl: event.livekitWsUrl ?? state.activeCall.livekitWsUrl,
                },
              });
            }
            break;

          case 'CALL_DECLINED':
            // Stop ringtone and close notification
            ringtoneService.stop();
            notificationService.closeCallNotification();

            if (state.activeCall?.id === event.callId) {
              // Set status to DECLINED - let CallProvider handle the busy tone and delayed reset
              set({
                callStatus: 'DECLINED',
                activeCall: { ...state.activeCall, status: 'DECLINED' },
              });
            }
            // Refresh call history to show the declined call
            get().loadCallHistory(true);
            get().loadUnifiedCallHistory(true);
            break;

          case 'CALL_CONNECTED':
            if (state.activeCall?.id === event.callId) {
              // For video calls, assume both parties have video enabled initially
              const isVideoCall = state.activeCall.type === 'VIDEO';
              set({
                callStatus: 'ACTIVE',
                activeCall: { ...state.activeCall, status: 'ACTIVE' },
                isRemoteVideoEnabled: isVideoCall,
                isRemoteAudioEnabled: true,
              });
            }
            break;

          case 'CALL_ENDED':
            // Stop ringtone and close notification
            ringtoneService.stop();
            notificationService.closeCallNotification();

            if (state.activeCall?.id === event.callId) {
              const isCaller = state.activeCall.caller.id === useAuthStore.getState().user?.id;
              const unanswered = event.callStatus === 'MISSED' || event.endReason === 'TIMEOUT';
              if (isCaller && unanswered) {
                // Ring timeout: the caller gets CALL_ENDED (the callee gets CALL_MISSED).
                // CallProvider plays the busy tone once and resets afterwards, as for DECLINED.
                set({
                  callStatus: 'MISSED',
                  activeCall: { ...state.activeCall, status: 'MISSED' },
                });
              } else {
                showEndedThenReset(event.callId);
              }
            } else if (state.incomingCall?.id === event.callId) {
              set({ incomingCall: null, isIncomingCallVisible: false });
            }
            // Refresh call history to show the ended call
            get().loadCallHistory(true);
            get().loadUnifiedCallHistory(true);
            break;

          case 'CALL_MISSED':
            // Stop ringtone and close notification
            ringtoneService.stop();
            notificationService.closeCallNotification();

            // Always track missed calls when we receive this event (it's user-specific)
            if (event.roomId) {
              get().incrementMissedCall(event.roomId);
            }
            // For caller: set status to MISSED - let CallProvider handle the busy tone and delayed reset
            if (state.activeCall?.id === event.callId) {
              set({
                callStatus: 'MISSED',
                activeCall: { ...state.activeCall, status: 'MISSED' },
              });
            }
            // For callee: clear incoming call immediately
            if (state.incomingCall?.id === event.callId) {
              set({ incomingCall: null, isIncomingCallVisible: false });
            }
            // Refresh call history to show the missed call
            get().loadCallHistory(true);
            get().loadUnifiedCallHistory(true);
            break;

          case 'CALL_FAILED':
            // Stop ringtone and close notification
            ringtoneService.stop();
            notificationService.closeCallNotification();

            if (state.activeCall?.id === event.callId) {
              // Set status to FAILED - let CallProvider handle the busy tone and delayed reset
              set({
                callStatus: 'FAILED',
                activeCall: { ...state.activeCall, status: 'FAILED' },
                error: event.message || 'Call failed',
              });
            }
            // Refresh call history to show the failed call
            get().loadCallHistory(true);
            get().loadUnifiedCallHistory(true);
            break;

          case 'CALL_BUSY':
            // Stop ringtone and close notification
            ringtoneService.stop();
            notificationService.closeCallNotification();

            if (state.activeCall?.id === event.callId) {
              // Set status to BUSY - let CallProvider handle the busy tone and delayed reset
              set({
                callStatus: 'BUSY',
                activeCall: { ...state.activeCall, status: 'BUSY' },
                error: event.message || 'User is busy',
              });
            }
            // Refresh call history to show the busy call
            get().loadCallHistory(true);
            get().loadUnifiedCallHistory(true);
            break;

          case 'AUDIO_TOGGLED':
          case 'VIDEO_TOGGLED':
          case 'SCREEN_SHARE_STARTED':
          case 'SCREEN_SHARE_STOPPED':
            if (state.activeCall?.id === event.callId && event.userId) {
              // Only update remote state if it's from the other participant
              const currentUserId = useAuthStore.getState().user?.id;

              if (event.userId !== currentUserId) {
                set({
                  isRemoteAudioEnabled: event.audioEnabled ?? state.isRemoteAudioEnabled,
                  isRemoteVideoEnabled: event.videoEnabled ?? state.isRemoteVideoEnabled,
                  isRemoteScreenSharing: event.screenSharing ?? state.isRemoteScreenSharing,
                });
              }
            }
            break;

          case 'VIDEO_UPGRADE_REQUEST':
            if (state.activeCall?.id === event.callId) {
              set({
                pendingVideoUpgradeRequest: true,
                videoUpgradeRequestFrom: event.userId!,
              });
            }
            break;

          case 'VIDEO_UPGRADE_ACCEPTED':
            if (state.activeCall?.id === event.callId) {
              set({
                activeCall: { ...state.activeCall, type: 'VIDEO' },
                isRemoteVideoEnabled: true,
                // Signal that the requester (User A) should enable their video
                shouldEnableLocalVideoAfterUpgrade: true,
              });
              get().clearVideoUpgradeRequest();
            }
            break;

          case 'VIDEO_UPGRADE_DECLINED':
            get().clearVideoUpgradeRequest();
            break;

          case 'PARTICIPANT_RECONNECTING':
            if (state.activeCall?.id === event.callId) {
              set({
                isReconnecting: true,
                reconnectingUserId: event.userId!,
              });
            }
            break;

          case 'PARTICIPANT_RECONNECTED':
            if (state.activeCall?.id === event.callId) {
              set({
                isReconnecting: false,
                reconnectingUserId: null,
              });
            }
            break;

          case 'RECONNECT_FAILED':
            if (state.activeCall?.id === event.callId) {
              set({ error: 'Reconnection failed' });
              get().resetCallState();
            }
            break;
        }
      },

      // Call history with sliding window (max 50 items)
      loadCallHistory: async (reset: boolean = false) => {
        const state = get();
        if (state.callHistoryLoading) return;

        const page = reset ? 0 : state.callHistoryPage;
        set({ callHistoryLoading: true });

        try {
          const sortOrder = state.callSortOrder;
          const response: CallHistoryResponse = await callApi.getCallHistory(page, 20, sortOrder);
          const newHistory = response.content.map((call) => ({
            ...call,
            isOutgoing: false, // Will be determined by comparing with current user in component
          }));

          set({
            callHistory: reset ? newHistory : [...state.callHistory, ...newHistory],
            callHistoryPage: page + 1,
            callHistoryHasMoreBelow: !response.last,
            callHistoryHasMoreAbove: !reset && page > 0, // If not first page, there's more above
            callHistoryLoading: false,
            removedFromTop: 0,
            removedFromBottom: 0,
          });
        } catch (error) {
          console.error('Failed to load call history:', error);
          set({ callHistoryLoading: false });
        }
      },

      // Load more calls when scrolling down (direction depends on sort order)
      loadCallHistoryBelow: async () => {
        const state = get();
        if (state.callHistoryLoadingBelow || !state.callHistoryHasMoreBelow || state.callHistory.length === 0) return;

        set({ callHistoryLoadingBelow: true });

        try {
          // Get the last item's timestamp as cursor
          const lastCall = state.callHistory[state.callHistory.length - 1];
          const cursor = lastCall.createdAt;

          // In DESC mode: last item is oldest, load older (before cursor)
          // In ASC mode: last item is newest, load newer (after cursor)
          const newCalls = state.callSortOrder === 'desc'
            ? await callApi.getCallHistoryBeforeCursor(cursor, 20)
            : await callApi.getCallHistoryAfterCursor(cursor, 20);

          // Deduplicate: filter out calls that already exist in the current history
          const existingIds = new Set(state.callHistory.map((c) => c.id));
          const newHistory = newCalls
            .filter((call) => !existingIds.has(call.id))
            .map((call) => ({
              ...call,
              isOutgoing: false,
            }));

          if (newHistory.length === 0) {
            set({ callHistoryHasMoreBelow: newCalls.length < 20, callHistoryLoadingBelow: false });
            return;
          }

          // Sliding window: if total exceeds 50, remove from top
          const MAX_ITEMS = 50;
          let updatedHistory = [...state.callHistory, ...newHistory];
          let removedFromTop = 0;

          if (updatedHistory.length > MAX_ITEMS) {
            removedFromTop = updatedHistory.length - MAX_ITEMS;
            updatedHistory = updatedHistory.slice(removedFromTop);
          }

          set({
            callHistory: updatedHistory,
            callHistoryHasMoreBelow: newCalls.length === 20, // If we got full page, there might be more
            callHistoryHasMoreAbove: removedFromTop > 0 || state.callHistoryHasMoreAbove,
            callHistoryLoadingBelow: false,
            removedFromTop,
            removedFromBottom: 0,
          });
        } catch (error) {
          console.error('Failed to load call history below:', error);
          set({ callHistoryLoadingBelow: false });
        }
      },

      // Load more calls when scrolling up (direction depends on sort order)
      loadCallHistoryAbove: async () => {
        const state = get();
        if (state.callHistoryLoadingAbove || !state.callHistoryHasMoreAbove || state.callHistory.length === 0) return;

        set({ callHistoryLoadingAbove: true });

        try {
          // Get the first item's timestamp as cursor
          const firstCall = state.callHistory[0];
          const cursor = firstCall.createdAt;

          // In DESC mode: first item is newest, load newer (after cursor)
          // In ASC mode: first item is oldest, load older (before cursor)
          const newCalls = state.callSortOrder === 'desc'
            ? await callApi.getCallHistoryAfterCursor(cursor, 20)
            : await callApi.getCallHistoryBeforeCursor(cursor, 20);

          // Deduplicate: filter out calls that already exist in the current history
          const existingIds = new Set(state.callHistory.map((c) => c.id));
          const newHistory = newCalls
            .filter((call) => !existingIds.has(call.id))
            .map((call) => ({
              ...call,
              isOutgoing: false,
            }));

          if (newHistory.length === 0) {
            set({ callHistoryHasMoreAbove: newCalls.length < 20, callHistoryLoadingAbove: false });
            return;
          }

          // Sliding window: if total exceeds 50, remove from bottom
          const MAX_ITEMS = 50;
          let updatedHistory = [...newHistory, ...state.callHistory];
          let removedFromBottom = 0;

          if (updatedHistory.length > MAX_ITEMS) {
            removedFromBottom = updatedHistory.length - MAX_ITEMS;
            updatedHistory = updatedHistory.slice(0, MAX_ITEMS);
          }

          set({
            callHistory: updatedHistory,
            callHistoryHasMoreAbove: newCalls.length === 20, // If we got full page, there might be more
            callHistoryHasMoreBelow: removedFromBottom > 0 || state.callHistoryHasMoreBelow,
            callHistoryLoadingAbove: false,
            removedFromTop: 0,
            removedFromBottom,
          });
        } catch (error) {
          console.error('Failed to load call history above:', error);
          set({ callHistoryLoadingAbove: false });
        }
      },

      addToCallHistory: (call: Call, isOutgoing: boolean) => {
        const state = get();
        // Only add if we're at the top of the list (hasMoreAbove is false)
        // Otherwise the new call would appear in a strange position
        if (!state.callHistoryHasMoreAbove) {
          const MAX_ITEMS = 50;
          let updatedHistory = [{ ...call, isOutgoing }, ...state.callHistory];
          let removedFromBottom = 0;

          if (updatedHistory.length > MAX_ITEMS) {
            removedFromBottom = updatedHistory.length - MAX_ITEMS;
            updatedHistory = updatedHistory.slice(0, MAX_ITEMS);
          }

          set({
            callHistory: updatedHistory,
            callHistoryHasMoreBelow: removedFromBottom > 0 || state.callHistoryHasMoreBelow,
            removedFromBottom,
          });
        }
      },

      clearRemovedCounts: () => {
        set({ removedFromTop: 0, removedFromBottom: 0 });
      },

      // ==================== UNIFIED CALL HISTORY ====================

      loadUnifiedCallHistory: async (reset: boolean = false) => {
        const state = get();
        if (state.unifiedCallHistoryLoading) return;

        set({ unifiedCallHistoryLoading: true });

        try {
          const calls = await callApi.getUnifiedCallHistory(50);

          set({
            unifiedCallHistory: reset ? calls : [...state.unifiedCallHistory, ...calls],
            unifiedCallHistoryHasMoreBelow: calls.length === 50,
            unifiedCallHistoryHasMoreAbove: false,
            unifiedCallHistoryLoading: false,
            unifiedRemovedFromTop: 0,
            unifiedRemovedFromBottom: 0,
          });
        } catch (error) {
          console.error('Failed to load unified call history:', error);
          set({ unifiedCallHistoryLoading: false });
        }
      },

      loadUnifiedCallHistoryBelow: async () => {
        const state = get();
        if (state.unifiedCallHistoryLoadingBelow || !state.unifiedCallHistoryHasMoreBelow || state.unifiedCallHistory.length === 0) return;

        set({ unifiedCallHistoryLoadingBelow: true });

        try {
          const lastCall = state.unifiedCallHistory[state.unifiedCallHistory.length - 1];
          const cursor = lastCall.createdAt;

          const newCalls = await callApi.getUnifiedCallHistoryBeforeCursor(cursor, 20);

          // Deduplicate
          const existingIds = new Set(state.unifiedCallHistory.map((c) => `${c.callSource}-${c.id}`));
          const filteredCalls = newCalls.filter((call) => !existingIds.has(`${call.callSource}-${call.id}`));

          if (filteredCalls.length === 0) {
            set({ unifiedCallHistoryHasMoreBelow: newCalls.length < 20, unifiedCallHistoryLoadingBelow: false });
            return;
          }

          // Sliding window: max 50 items
          const MAX_ITEMS = 50;
          let updatedHistory = [...state.unifiedCallHistory, ...filteredCalls];
          let removedFromTop = 0;

          if (updatedHistory.length > MAX_ITEMS) {
            removedFromTop = updatedHistory.length - MAX_ITEMS;
            updatedHistory = updatedHistory.slice(removedFromTop);
          }

          set({
            unifiedCallHistory: updatedHistory,
            unifiedCallHistoryHasMoreBelow: newCalls.length === 20,
            unifiedCallHistoryHasMoreAbove: removedFromTop > 0 || state.unifiedCallHistoryHasMoreAbove,
            unifiedCallHistoryLoadingBelow: false,
            unifiedRemovedFromTop: removedFromTop,
            unifiedRemovedFromBottom: 0,
          });
        } catch (error) {
          console.error('Failed to load unified call history below:', error);
          set({ unifiedCallHistoryLoadingBelow: false });
        }
      },

      loadUnifiedCallHistoryAbove: async () => {
        const state = get();
        if (state.unifiedCallHistoryLoadingAbove || !state.unifiedCallHistoryHasMoreAbove || state.unifiedCallHistory.length === 0) return;

        set({ unifiedCallHistoryLoadingAbove: true });

        try {
          const firstCall = state.unifiedCallHistory[0];
          const cursor = firstCall.createdAt;

          const newCalls = await callApi.getUnifiedCallHistoryAfterCursor(cursor, 20);

          // Deduplicate
          const existingIds = new Set(state.unifiedCallHistory.map((c) => `${c.callSource}-${c.id}`));
          const filteredCalls = newCalls.filter((call) => !existingIds.has(`${call.callSource}-${call.id}`));

          if (filteredCalls.length === 0) {
            set({ unifiedCallHistoryHasMoreAbove: newCalls.length < 20, unifiedCallHistoryLoadingAbove: false });
            return;
          }

          // Sliding window: max 50 items
          const MAX_ITEMS = 50;
          let updatedHistory = [...filteredCalls, ...state.unifiedCallHistory];
          let removedFromBottom = 0;

          if (updatedHistory.length > MAX_ITEMS) {
            removedFromBottom = updatedHistory.length - MAX_ITEMS;
            updatedHistory = updatedHistory.slice(0, MAX_ITEMS);
          }

          set({
            unifiedCallHistory: updatedHistory,
            unifiedCallHistoryHasMoreAbove: newCalls.length === 20,
            unifiedCallHistoryHasMoreBelow: removedFromBottom > 0 || state.unifiedCallHistoryHasMoreBelow,
            unifiedCallHistoryLoadingAbove: false,
            unifiedRemovedFromTop: 0,
            unifiedRemovedFromBottom: removedFromBottom,
          });
        } catch (error) {
          console.error('Failed to load unified call history above:', error);
          set({ unifiedCallHistoryLoadingAbove: false });
        }
      },

      clearUnifiedRemovedCounts: () => {
        set({ unifiedRemovedFromTop: 0, unifiedRemovedFromBottom: 0 });
      },

      // Missed calls tracking
      incrementMissedCall: (roomId: number) => {
        set((state) => ({
          missedCallsPerRoom: {
            ...state.missedCallsPerRoom,
            [roomId]: (state.missedCallsPerRoom[roomId] || 0) + 1,
          },
        }));
      },

      clearMissedCalls: (roomId: number) => {
        set((state) => {
          const { [roomId]: _, ...rest } = state.missedCallsPerRoom;
          return { missedCallsPerRoom: rest };
        });
      },

      getMissedCallCount: (roomId: number) => {
        return get().missedCallsPerRoom[roomId] || 0;
      },

      // Sort order
      setCallSortOrder: (order: CallSortOrder) => {
        set({ callSortOrder: order });
        // Reload call history with the new sort order
        get().loadCallHistory(true);
      },

      // Active call recovery
      checkActiveCall: async () => {
        try {
          const call = await callApi.getActiveCall();
          if (call) {
            set({
              activeCall: call,
              callStatus: call.status,
              isCallDialogOpen: true,
              isLocalVideoEnabled: call.type === 'VIDEO',
            });
          } else {
            await get().checkIncomingCall();
          }
          return call;
        } catch (error) {
          console.error('Failed to check active call:', error);
          return null;
        }
      },

      // Ringing call recovery: show the incoming call again if its STOMP event was missed
      checkIncomingCall: async () => {
        if (get().activeCall || get().incomingCall) return;
        const event = await callApi.getIncomingCall();
        if (event && !get().activeCall && !get().incomingCall) {
          get().handleCallEvent(event);
        }
      },

      // Utility
      clearError: () => {
        set({ error: null });
      },

      resetCallState: () => {
        clearEndedResetTimer();
        set({
          activeCall: null,
          incomingCall: null,
          callStatus: null,
          isLocalAudioEnabled: true,
          isLocalVideoEnabled: false,
          isScreenSharing: false,
          isRemoteAudioEnabled: true,
          isRemoteVideoEnabled: false,
          isRemoteScreenSharing: false,
          isCallDialogOpen: false,
          isCallMinimized: false,
          isIncomingCallVisible: false,
          pendingVideoUpgradeRequest: false,
          videoUpgradeRequestFrom: null,
          shouldEnableLocalVideoAfterUpgrade: false,
          isReconnecting: false,
          reconnectingUserId: null,
          isInitiating: false,
          isAccepting: false,
        });
      },
    }),
    {
      name: 'call-settings',
      partialize: (state) => ({
        missedCallsPerRoom: state.missedCallsPerRoom,
        callSortOrder: state.callSortOrder,
      }),
    }
  )
);

/**
 * Shows the ENDED state (CallProvider plays ended.wav) and clears the call shortly after.
 * Does nothing if another call has replaced this one in the meantime.
 */
function showEndedThenReset(callId: number) {
  const { activeCall } = useCallStore.getState();
  if (!activeCall || activeCall.id !== callId) return;

  clearEndedResetTimer();
  useCallStore.setState({
    callStatus: 'ENDED',
    activeCall: { ...activeCall, status: 'ENDED' },
  });
  endedResetTimer = setTimeout(() => {
    endedResetTimer = null;
    const current = useCallStore.getState();
    if (current.activeCall?.id === callId && current.callStatus === 'ENDED') {
      current.resetCallState();
    }
  }, ENDED_RESET_DELAY_MS);
}
