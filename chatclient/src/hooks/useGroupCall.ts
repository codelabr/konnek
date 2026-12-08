import { useCallback, useEffect, useRef } from 'react';
import { useGroupCallStore } from '../store/groupCallStore';
import { useCallPermissions } from './useCallPermissions';
import { useLiveKit } from './useLiveKit';
import { useSettingsStore } from '../store/settingsStore';
import type { GroupCall, GroupCallType } from '../types/groupCall';
import type { LocalVideoTrack, LocalAudioTrack, RemoteTrack } from 'livekit-client';

interface ParticipantState {
  identity: string;
  name: string;
  avatarUrl?: string;
  isSpeaking: boolean;
  audioTrack: RemoteTrack | null;
  videoTrack: RemoteTrack | null;
  screenTrack: RemoteTrack | null;
  isMuted: boolean;
  isCameraOff: boolean;
  isScreenSharing: boolean;
}

interface UseGroupCallReturn {
  // Call state from store
  activeCall: GroupCall | null;
  isCallDialogOpen: boolean;
  isCallMinimized: boolean;
  error: string | null;

  // Alone state
  isAloneInCall: boolean;
  showAlonePrompt: boolean;

  // Media state
  isLocalAudioEnabled: boolean;
  isLocalVideoEnabled: boolean;
  isScreenSharing: boolean;
  isStartingScreenShare: boolean;

  // Loading states
  isStarting: boolean;
  isJoining: boolean;

  // Permissions
  canMakeAudioCall: boolean;
  canMakeVideoCall: boolean;

  // Call actions
  startCall: (roomId: number, type: GroupCallType) => Promise<boolean>;
  joinCall: (callId: number) => Promise<boolean>;
  leaveCall: () => Promise<void>;
  endCall: () => Promise<void>;

  // Media actions
  toggleAudio: () => Promise<void>;
  toggleVideo: () => Promise<void>;
  startScreenShare: (withAudio?: boolean) => Promise<void>;
  stopScreenShare: () => void;
  disableAudio: () => void;

  // Mute actions
  muteParticipant: (userId: number) => Promise<void>;

  // UI actions
  minimizeCall: () => void;
  maximizeCall: () => void;
  closeCallDialog: () => void;
  dismissAlonePrompt: () => void;

  // LiveKit state
  isLiveKitConnected: boolean;
  isLiveKitConnecting: boolean;
  isLiveKitReconnecting: boolean;
  localAudioTrack: LocalAudioTrack | null;
  localVideoTrack: LocalVideoTrack | null;
  localScreenTrack: LocalVideoTrack | null;
  remoteParticipants: Map<string, ParticipantState>;
  isSpeaking: boolean;

  // Data channel (reactions, hand raise)
  sendDataMessage: (payload: object, reliable?: boolean) => Promise<void>;
  raisedHands: string[];
}

export function useGroupCall(): UseGroupCallReturn {
  // Store state
  const {
    activeCall,
    isCallDialogOpen,
    isCallMinimized,
    error,
    isAloneInCall,
    showAlonePrompt,
    isStarting,
    isJoining,
    startGroupCall,
    joinGroupCall,
    leaveGroupCall,
    endGroupCall,
    setCallDialogOpen,
    setCallMinimized,
    dismissAlonePrompt,
    setError,
    clearError,
    requestMuteParticipant,
  } = useGroupCallStore();

  // Settings
  const videoResolution = useSettingsStore((state) => state.synced?.videoResolution);
  const shareAudioOnScreenShare = useSettingsStore((state) => state.synced?.shareAudioOnScreenShare ?? false);

  // Permissions
  const {
    canMakeAudioCall,
    canMakeVideoCall,
    requestAudioPermission,
    requestAllPermissions,
  } = useCallPermissions();

  // LiveKit
  const liveKit = useLiveKit({
    videoResolution: videoResolution || 'HD_720P',
  });

  // Store liveKit in a ref for cleanup effects
  const liveKitRef = useRef(liveKit);
  useEffect(() => {
    liveKitRef.current = liveKit;
  });

  // Track if we've connected to LiveKit for this call
  const hasConnectedRef = useRef(false);

  // Start a new group call
  const startCall = useCallback(async (roomId: number, type: GroupCallType): Promise<boolean> => {
    clearError();

    // Check permissions first
    if (type === 'VIDEO') {
      if (!canMakeVideoCall) {
        const result = await requestAllPermissions();
        if (!result.audio || !result.video) {
          return false;
        }
      }
    } else {
      if (!canMakeAudioCall) {
        const result = await requestAudioPermission();
        if (!result) {
          return false;
        }
      }
    }

    const call = await startGroupCall(roomId, type);
    if (call) {
      hasConnectedRef.current = false;
      return true;
    }
    return false;
  }, [canMakeAudioCall, canMakeVideoCall, requestAllPermissions, requestAudioPermission, startGroupCall, clearError]);

  // Join an existing group call
  const joinCall = useCallback(async (callId: number): Promise<boolean> => {
    clearError();

    const call = await joinGroupCall(callId);
    if (call) {
      hasConnectedRef.current = false;
      return true;
    }
    return false;
  }, [joinGroupCall, clearError]);

  // Leave group call
  const leaveCall = useCallback(async (): Promise<void> => {
    if (!activeCall) return;
    await liveKit.disconnect();
    await leaveGroupCall(activeCall.id);
  }, [activeCall, leaveGroupCall, liveKit]);

  // End group call
  const endCall = useCallback(async (): Promise<void> => {
    if (!activeCall) return;
    await liveKit.disconnect();
    await endGroupCall(activeCall.id);
  }, [activeCall, endGroupCall, liveKit]);

  // Toggle audio
  const toggleAudio = useCallback(async (): Promise<void> => {
    await liveKit.toggleAudio();
  }, [liveKit]);

  // Toggle video
  const toggleVideo = useCallback(async (): Promise<void> => {
    if (!liveKit.isConnected) {
      return;
    }
    await liveKit.toggleVideo();
  }, [liveKit]);

  // Start screen share
  const startScreenShare = useCallback(async (withAudio: boolean = shareAudioOnScreenShare): Promise<void> => {
    await liveKit.startScreenShare(withAudio);
  }, [liveKit, shareAudioOnScreenShare]);

  // Stop screen share
  const stopScreenShare = useCallback((): void => {
    liveKit.stopScreenShare();
  }, [liveKit]);

  // Disable audio (used when muted by admin)
  const disableAudio = useCallback((): void => {
    liveKit.disableAudio();
  }, [liveKit]);

  // Mute another participant (admin/moderator/creator only)
  const muteParticipant = useCallback(async (userId: number): Promise<void> => {
    if (!activeCall) return;
    await requestMuteParticipant(activeCall.id, userId);
  }, [activeCall, requestMuteParticipant]);

  // UI actions
  const minimizeCall = useCallback(() => {
    setCallMinimized(true);
  }, [setCallMinimized]);

  const maximizeCall = useCallback(() => {
    setCallMinimized(false);
  }, [setCallMinimized]);

  const closeCallDialog = useCallback(() => {
    setCallDialogOpen(false);
  }, [setCallDialogOpen]);

  // Connect to LiveKit when call becomes active with token
  useEffect(() => {
    const connectToLiveKit = async () => {
      const currentLiveKit = liveKitRef.current;
      if (
        activeCall &&
        activeCall.livekitToken &&
        activeCall.livekitWsUrl &&
        !hasConnectedRef.current &&
        !currentLiveKit.isConnected &&
        !currentLiveKit.isConnecting
      ) {
        hasConnectedRef.current = true;

        try {
          await currentLiveKit.connect(activeCall.livekitWsUrl, activeCall.livekitToken);

          // Enable audio/video based on call type
          if (activeCall.type === 'VIDEO') {
            await currentLiveKit.enableAudio();
            await currentLiveKit.enableVideo();
          } else {
            await currentLiveKit.enableAudio();
          }
        } catch {
          // Set error in store so UI can display it
          setError('Failed to connect to call. Please check your internet connection.');
          hasConnectedRef.current = false;
        }
      }
    };

    connectToLiveKit();
  }, [activeCall]);

  // Track previous activeCall to detect when call ends
  const prevActiveCallRef = useRef<GroupCall | null>(null);

  // Handle call ended - detect when activeCall becomes null
  useEffect(() => {
    const wasInCall = prevActiveCallRef.current !== null;
    const isNowInCall = activeCall !== null;

    // Update ref for next comparison
    prevActiveCallRef.current = activeCall;

    // Call ended: was in call, now not in call
    if (wasInCall && !isNowInCall) {
      liveKitRef.current.disconnect();
      hasConnectedRef.current = false;
    }
  }, [activeCall]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (liveKitRef.current.isConnected) {
        liveKitRef.current.disconnect();
      }
    };
  }, []);

  return {
    // Call state
    activeCall,
    isCallDialogOpen,
    isCallMinimized,
    error,

    // Alone state
    isAloneInCall,
    showAlonePrompt,

    // Media state
    isLocalAudioEnabled: liveKit.isAudioEnabled,
    isLocalVideoEnabled: liveKit.isVideoEnabled,
    isScreenSharing: liveKit.isScreenSharing,
    isStartingScreenShare: liveKit.isStartingScreenShare,

    // Loading states
    isStarting,
    isJoining,

    // Permissions
    canMakeAudioCall,
    canMakeVideoCall,

    // Call actions
    startCall,
    joinCall,
    leaveCall,
    endCall,

    // Media actions
    toggleAudio,
    toggleVideo,
    startScreenShare,
    stopScreenShare,
    disableAudio,

    // Mute actions
    muteParticipant,

    // UI actions
    minimizeCall,
    maximizeCall,
    closeCallDialog,
    dismissAlonePrompt,

    // LiveKit state
    isLiveKitConnected: liveKit.isConnected,
    isLiveKitConnecting: liveKit.isConnecting,
    isLiveKitReconnecting: liveKit.isReconnecting,
    localAudioTrack: liveKit.localAudioTrack,
    localVideoTrack: liveKit.localVideoTrack,
    localScreenTrack: liveKit.localScreenTrack,
    remoteParticipants: liveKit.remoteParticipants,
    isSpeaking: liveKit.isSpeaking,

    // Reactions (via LiveKit data channel)
    sendDataMessage: liveKit.sendDataMessage,
    raisedHands: useGroupCallStore((s) => s.raisedHands),
  };
}
