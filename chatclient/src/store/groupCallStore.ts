import { create } from 'zustand';
import type {
  GroupCall,
  GroupCallEvent,
  GroupCallInvitation,
  GroupCallType,
} from '../types/groupCall';
import { groupCallApi } from '../api/groupCallApi';
import { ringtoneService } from '../services/ringtoneService';
import { useCallStore } from './callStore';

// Hides an invitation overlay when the invitation's expiresAt passes
let invitationExpiryTimer: ReturnType<typeof setTimeout> | null = null;

function clearInvitationExpiry() {
  if (invitationExpiryTimer) {
    clearTimeout(invitationExpiryTimer);
    invitationExpiryTimer = null;
  }
}

interface GroupCallState {
  // Current group call state
  activeCall: GroupCall | null;
  incomingCall: GroupCallEvent | null;

  // UI state
  isCallDialogOpen: boolean;
  isCallMinimized: boolean;
  isIncomingCallVisible: boolean;

  // Alone notification
  isAloneInCall: boolean;
  showAlonePrompt: boolean;

  // Loading states
  isStarting: boolean;
  isJoining: boolean;

  // Error state
  error: string | null;

  // Track ended calls so components can react
  lastEndedCallId: number | null;

  // Mute request callback (set by GroupCallDialog to handle mute requests)
  onMuteRequest: ((requestedByName: string) => void) | null;

  // Reactions + hand raise (via LiveKit data channel)
  raisedHands: string[];
  floatingReactions: Array<{ id: string; identity: string; emoji: string; createdAt: number }>;
}

interface GroupCallActions {
  // Call lifecycle actions
  startGroupCall: (roomId: number, type: GroupCallType) => Promise<GroupCall | null>;
  joinGroupCall: (callId: number) => Promise<GroupCall | null>;
  declineGroupCall: (callId: number) => Promise<void>;
  leaveGroupCall: (callId: number) => Promise<void>;
  endGroupCall: (callId: number) => Promise<void>;

  // Room state check
  getActiveCallForRoom: (roomId: number) => Promise<GroupCall | null>;
  checkActiveCall: () => Promise<GroupCall | null>;

  // UI actions
  setCallDialogOpen: (open: boolean) => void;
  setCallMinimized: (minimized: boolean) => void;
  setIncomingCallVisible: (visible: boolean) => void;
  dismissAlonePrompt: () => void;

  // State setters
  setActiveCall: (call: GroupCall | null) => void;
  setIncomingCall: (event: GroupCallEvent | null) => void;

  // WebSocket event handlers
  handleGroupCallEvent: (event: GroupCallEvent) => void;
  handleGroupCallInvitation: (invitation: GroupCallInvitation) => void;

  // Mute functionality
  requestMuteParticipant: (callId: number, userId: number) => Promise<void>;
  setOnMuteRequest: (callback: ((requestedByName: string) => void) | null) => void;

  // Reactions + hand raise
  setHandRaised: (identity: string, raised: boolean) => void;
  addReaction: (reaction: { id: string; identity: string; emoji: string; createdAt: number }) => void;
  removeReaction: (id: string) => void;
  handleDataMessage: (payload: unknown, fromIdentity: string) => void;

  // Utility
  setError: (error: string | null) => void;
  clearError: () => void;
  resetCallState: () => void;
}

const initialState: GroupCallState = {
  activeCall: null,
  incomingCall: null,
  isCallDialogOpen: false,
  isCallMinimized: false,
  isIncomingCallVisible: false,
  isAloneInCall: false,
  showAlonePrompt: false,
  isStarting: false,
  isJoining: false,
  error: null,
  lastEndedCallId: null,
  onMuteRequest: null,
  raisedHands: [],
  floatingReactions: [],
};

export const useGroupCallStore = create<GroupCallState & GroupCallActions>()(
  (set, get) => ({
    ...initialState,

    // Call lifecycle actions
    startGroupCall: async (roomId: number, type: GroupCallType) => {
      set({ isStarting: true, error: null });
      try {
        const call = await groupCallApi.startGroupCall(roomId, type);
        set({
          activeCall: call,
          isCallDialogOpen: true,
          isStarting: false,
        });
        return call;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to start group call';
        set({ error: message, isStarting: false });
        return null;
      }
    },

    joinGroupCall: async (callId: number) => {
      // Stop ringtone when joining
      ringtoneService.stop();
      clearInvitationExpiry();

      set({ isJoining: true, error: null });
      try {
        const call = await groupCallApi.joinGroupCall(callId);
        set({
          activeCall: call,
          incomingCall: null,
          isCallDialogOpen: true,
          isIncomingCallVisible: false,
          isJoining: false,
        });
        return call;
      } catch (error: unknown) {
        // Extract error message from API response
        let message = 'Failed to join group call';
        if (error && typeof error === 'object' && 'response' in error) {
          const axiosError = error as { response?: { data?: { error?: string } } };
          if (axiosError.response?.data?.error) {
            message = axiosError.response.data.error;
          }
        } else if (error instanceof Error) {
          message = error.message;
        }
        console.error('Join group call error:', message, error);
        set({ error: message, isJoining: false });
        return null;
      }
    },

    declineGroupCall: async (callId: number) => {
      // Stop ringtone when declining
      ringtoneService.stop();
      clearInvitationExpiry();

      // An invitation has no RINGING participant row to decline on the server; dismiss it locally
      const incoming = get().incomingCall;
      if (incoming?.callId === callId && incoming.invitedBy) {
        set({ incomingCall: null, isIncomingCallVisible: false });
        return;
      }

      try {
        await groupCallApi.declineGroupCall(callId);
        set({
          incomingCall: null,
          isIncomingCallVisible: false,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to decline group call';
        set({ error: message });
      }
    },

    leaveGroupCall: async (callId: number) => {
      try {
        await groupCallApi.leaveGroupCall(callId);
        get().resetCallState();
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to leave group call';
        set({ error: message });
      }
    },

    endGroupCall: async (callId: number) => {
      try {
        await groupCallApi.endGroupCall(callId);
        get().resetCallState();
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to end group call';
        set({ error: message });
      }
    },

    // Room state check
    getActiveCallForRoom: async (roomId: number) => {
      try {
        return await groupCallApi.getActiveCallForRoom(roomId);
      } catch {
        return null;
      }
    },

    checkActiveCall: async () => {
      try {
        const call = await groupCallApi.getActiveCall();
        if (call) {
          set({
            activeCall: call,
            isCallDialogOpen: true,
          });
        }
        return call;
      } catch {
        return null;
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

    dismissAlonePrompt: () => {
      set({ showAlonePrompt: false });
    },

    // State setters
    setActiveCall: (call: GroupCall | null) => {
      set({ activeCall: call });
    },

    setIncomingCall: (event: GroupCallEvent | null) => {
      set({ incomingCall: event, isIncomingCallVisible: event !== null });
    },

    // WebSocket event handlers
    handleGroupCallEvent: (event: GroupCallEvent) => {
      const state = get();

      switch (event.eventType) {
        case 'INCOMING_CALL':
          // Don't show incoming call if we already have an active call
          if (!state.activeCall) {
            clearInvitationExpiry();
            set({
              incomingCall: event,
              isIncomingCallVisible: true,
            });
            // Start ringtone
            ringtoneService.play();
          }
          break;

        case 'CALL_ACTIVE':
          // Call has transitioned from RINGING to ACTIVE
          if (state.activeCall?.id === event.callId) {
            set({
              activeCall: {
                ...state.activeCall,
                status: 'ACTIVE',
              },
              isAloneInCall: false,
              showAlonePrompt: false,
            });
          }
          break;

        case 'CALL_ENDED':
          // Stop ringtone in case it's still playing
          ringtoneService.stop();

          // Always track the ended call so components can react
          set({ lastEndedCallId: event.callId });

          if (state.activeCall?.id === event.callId || state.incomingCall?.callId === event.callId) {
            get().resetCallState();
          }
          break;

        case 'PARTICIPANT_JOINED':
          // Update activeCall's participants if we're in the call
          if (state.activeCall?.id === event.callId && event.participant) {
            // Someone joined, so we're not alone anymore
            set({
              isAloneInCall: false,
              showAlonePrompt: false,
            });
          }
          break;

        case 'PARTICIPANT_LEFT':
          // Could update participant count here if needed
          break;

        case 'ALONE_IN_CALL':
          // Everyone else has left, you're alone
          if (state.activeCall?.id === event.callId) {
            set({
              isAloneInCall: true,
            });
          }
          break;

        case 'ALONE_AFTER_TIMEOUT':
          // Ring timeout passed and you're alone
          if (state.activeCall?.id === event.callId) {
            set({
              isAloneInCall: true,
              showAlonePrompt: true,
            });
          }
          break;

        case 'MUTE_REQUEST':
          // Admin/moderator/creator requested you to mute
          if (state.activeCall?.id === event.callId && state.onMuteRequest) {
            const requestedByName = event.startedBy?.displayName || event.startedBy?.username || 'Someone';
            state.onMuteRequest(requestedByName);
          }
          break;
      }
    },

    handleGroupCallInvitation: (invitation: GroupCallInvitation) => {
      const state = get();
      const expiresInMs = new Date(invitation.expiresAt).getTime() - Date.now();
      // Ignore when already in a group or 1:1 call, or when the invitation expired before it arrived (e.g. after a reconnect)
      if (state.activeCall || useCallStore.getState().activeCall || !(expiresInMs > 0)) return;

      clearInvitationExpiry();
      set({
        incomingCall: {
          eventType: 'INCOMING_CALL',
          callId: invitation.callId,
          roomId: invitation.roomId,
          callType: invitation.callType,
          callStatus: 'ACTIVE',
          startedBy: invitation.invitedBy,
          invitedBy: invitation.invitedBy,
          expiresAt: invitation.expiresAt,
          timestamp: new Date().toISOString(),
        },
        isIncomingCallVisible: true,
      });
      ringtoneService.play();

      invitationExpiryTimer = setTimeout(() => {
        invitationExpiryTimer = null;
        const current = get();
        if (current.incomingCall?.callId === invitation.callId && current.incomingCall.invitedBy && !current.isJoining) {
          ringtoneService.stop();
          set({ incomingCall: null, isIncomingCallVisible: false });
        }
      }, expiresInMs);
    },

    // Mute functionality
    requestMuteParticipant: async (callId: number, userId: number) => {
      try {
        await groupCallApi.requestMuteParticipant(callId, userId);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to mute participant';
        set({ error: message });
        throw error;
      }
    },

    setOnMuteRequest: (callback: ((requestedByName: string) => void) | null) => {
      set({ onMuteRequest: callback });
    },

    // Utility
    setError: (error: string | null) => {
      set({ error });
    },

    clearError: () => {
      set({ error: null });
    },

    // ── Reactions + hand raise ──

    setHandRaised: (identity: string, raised: boolean) => {
      const current = get().raisedHands;
      if (raised) {
        if (!current.includes(identity)) {
          set({ raisedHands: [...current, identity] });
        }
      } else {
        set({ raisedHands: current.filter((id) => id !== identity) });
      }
    },

    addReaction: (reaction) => {
      set({ floatingReactions: [...get().floatingReactions, reaction] });
      setTimeout(() => {
        get().removeReaction(reaction.id);
      }, 3000);
    },

    removeReaction: (id: string) => {
      set({ floatingReactions: get().floatingReactions.filter((r) => r.id !== id) });
    },

    handleDataMessage: (payload: unknown, fromIdentity: string) => {
      if (!payload || typeof payload !== 'object') return;
      const msg = payload as Record<string, unknown>;
      switch (msg.type) {
        case 'reaction': {
          if (typeof msg.emoji !== 'string') return;
          const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
          get().addReaction({
            id,
            identity: fromIdentity,
            emoji: msg.emoji,
            createdAt: Date.now(),
          });
          break;
        }
        case 'hand': {
          if (typeof msg.raised !== 'boolean') return;
          get().setHandRaised(fromIdentity, msg.raised);
          break;
        }
        default:
          console.warn('[GroupCallStore] Unknown data message type:', msg.type);
      }
    },

    resetCallState: () => {
      clearInvitationExpiry();
      set({
        activeCall: null,
        incomingCall: null,
        isCallDialogOpen: false,
        isCallMinimized: false,
        isIncomingCallVisible: false,
        isAloneInCall: false,
        showAlonePrompt: false,
        isStarting: false,
        isJoining: false,
        onMuteRequest: null,
        raisedHands: [],
        floatingReactions: [],
      });
    },
  })
);
