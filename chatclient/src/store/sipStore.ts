import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  SipConfiguration,
  UserServiceCode,
  SipConnectionStatus,
  SipCallState,
  ActiveSipCall,
  SipCallLog,
} from '../types/sip';
import { sipApi } from '../api/sipApi';

interface SipState {
  // Access and configuration
  hasSipAccess: boolean;
  serviceCode: UserServiceCode | null;
  configuration: SipConfiguration | null;
  connectionStatus: SipConnectionStatus;

  // Active call state
  activeCall: ActiveSipCall | null;
  incomingCall: ActiveSipCall | null;
  isCallDialogOpen: boolean;

  // Call history (SIP only - for unified view, see callStore)
  sipCallHistory: SipCallLog[];
  sipCallHistoryLoading: boolean;

  // UI state
  isSipCallDialogOpen: boolean; // The dial pad / contacts dialog

  // Error
  error: string | null;

  // Actions - Access
  checkSipAccess: () => Promise<boolean>;
  loadConfiguration: () => Promise<SipConfiguration | null>;

  // Actions - Connection
  setConnectionStatus: (status: SipConnectionStatus) => void;

  // Actions - Calls
  startOutgoingCall: (phoneNumber: string, contactName?: string) => void;
  setIncomingCall: (phoneNumber: string, contactName?: string) => void;
  updateCallState: (state: SipCallState) => void;
  answerCall: () => void;
  declineCall: () => void;
  endCall: () => void;
  setCallDuration: (duration: number) => void;

  // Actions - UI
  openSipCallDialog: () => void;
  closeSipCallDialog: () => void;
  setCallDialogOpen: (open: boolean) => void;

  // Actions - Call history
  loadSipCallHistory: () => Promise<void>;
  addToSipCallHistory: (call: SipCallLog) => void;

  // Actions - Utility
  setError: (error: string | null) => void;
  reset: () => void;
}

const initialState = {
  hasSipAccess: false,
  serviceCode: null,
  configuration: null,
  connectionStatus: 'disconnected' as SipConnectionStatus,
  activeCall: null,
  incomingCall: null,
  isCallDialogOpen: false,
  sipCallHistory: [],
  sipCallHistoryLoading: false,
  isSipCallDialogOpen: false,
  error: null,
};

export const useSipStore = create<SipState>()(
  persist(
    (set, get) => ({
      ...initialState,

      // Check if user has SIP access
      checkSipAccess: async () => {
        try {
          const hasAccess = await sipApi.checkAccess();
          set({ hasSipAccess: hasAccess });

          if (hasAccess) {
            // Load service code and configuration
            const [serviceCode, configuration] = await Promise.all([
              sipApi.getMyServiceCode(),
              sipApi.getConfiguration(),
            ]);
            set({ serviceCode, configuration });
          }

          return hasAccess;
        } catch {
          set({ hasSipAccess: false });
          return false;
        }
      },

      // Load SIP configuration
      loadConfiguration: async () => {
        try {
          const configuration = await sipApi.getConfiguration();
          set({ configuration });
          return configuration;
        } catch {
          return null;
        }
      },

      // Set connection status
      setConnectionStatus: (status) => set({ connectionStatus: status }),

      // Start an outgoing call
      startOutgoingCall: (phoneNumber, contactName) => {
        const call: ActiveSipCall = {
          phoneNumber,
          contactName,
          direction: 'OUTBOUND',
          state: 'CONNECTING',
          duration: 0,
        };
        set({ activeCall: call, isCallDialogOpen: true });
      },

      // Set incoming call
      setIncomingCall: (phoneNumber, contactName) => {
        const call: ActiveSipCall = {
          phoneNumber,
          contactName,
          direction: 'INBOUND',
          state: 'INCOMING',
          duration: 0,
        };
        set({ incomingCall: call });
      },

      // Update call state
      updateCallState: (state) => {
        const { activeCall, incomingCall } = get();

        if (activeCall) {
          set({
            activeCall: { ...activeCall, state },
            // Set startedAt when call becomes active
            ...(state === 'ACTIVE' && !activeCall.startedAt
              ? { activeCall: { ...activeCall, state, startedAt: new Date() } }
              : {}),
          });
        } else if (incomingCall && state !== 'INCOMING') {
          // Incoming call answered - move to active
          set({
            activeCall: { ...incomingCall, state },
            incomingCall: null,
            isCallDialogOpen: true,
          });
        }
      },

      // Answer incoming call
      answerCall: () => {
        const { incomingCall } = get();
        if (incomingCall) {
          set({
            activeCall: { ...incomingCall, state: 'ANSWERED', startedAt: new Date() },
            incomingCall: null,
            isCallDialogOpen: true,
          });
        }
      },

      // Decline incoming call
      declineCall: () => {
        set({ incomingCall: null });
      },

      // End call
      endCall: () => {
        set({
          activeCall: null,
          isCallDialogOpen: false,
        });
      },

      // Set call duration
      setCallDuration: (duration) => {
        const { activeCall } = get();
        if (activeCall) {
          set({ activeCall: { ...activeCall, duration } });
        }
      },

      // Open SIP call dialog (dial pad / contacts)
      openSipCallDialog: () => set({ isSipCallDialogOpen: true }),

      // Close SIP call dialog
      closeSipCallDialog: () => set({ isSipCallDialogOpen: false }),

      // Set call dialog open (active call dialog)
      setCallDialogOpen: (open) => set({ isCallDialogOpen: open }),

      // Load SIP call history
      loadSipCallHistory: async () => {
        set({ sipCallHistoryLoading: true });
        try {
          const response = await sipApi.getCallHistory(0, 50);
          set({ sipCallHistory: response.content, sipCallHistoryLoading: false });
        } catch {
          set({ sipCallHistoryLoading: false });
        }
      },

      // Add to SIP call history
      addToSipCallHistory: (call) => {
        set((state) => ({
          sipCallHistory: [call, ...state.sipCallHistory].slice(0, 50),
        }));
      },

      // Set error
      setError: (error) => set({ error }),

      // Reset state
      reset: () => set(initialState),
    }),
    {
      name: 'sip-store',
      partialize: (state) => ({
        // Only persist access status
        hasSipAccess: state.hasSipAccess,
      }),
    }
  )
);
