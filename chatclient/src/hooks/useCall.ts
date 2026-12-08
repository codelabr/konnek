import { useCallback, useEffect, useRef, useState } from 'react';
import { useCallStore } from '../store/callStore';
import { useSettingsStore } from '../store/settingsStore';
import { useCallPermissions } from './useCallPermissions';
import { useLiveKit } from './useLiveKit';
import { callApi, isFriendshipRequiredError, isUserBusyError } from '../api/callApi';
import type { Call, CallType, CallStatus, CallEligibility } from '../types/call';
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

interface UseCallOptions {
  onCallEnded?: () => void;
  onCallFailed?: (error: string) => void;
  onIncomingCall?: () => void;
}

interface UseCallReturn {
  // Call state from store
  activeCall: Call | null;
  incomingCall: Call | null;
  callStatus: CallStatus | null;
  isCallDialogOpen: boolean;
  isCallMinimized: boolean;
  isIncomingCallVisible: boolean;
  error: string | null;

  // Media state
  isLocalAudioEnabled: boolean;
  isLocalVideoEnabled: boolean;
  isScreenSharing: boolean;
  isStartingScreenShare: boolean;
  isRemoteAudioEnabled: boolean;
  isRemoteVideoEnabled: boolean;
  isRemoteScreenSharing: boolean;

  // Video upgrade
  pendingVideoUpgradeRequest: boolean;
  videoUpgradeRequestFrom: number | null;

  // Reconnection
  isReconnecting: boolean;
  reconnectingUserId: number | null;

  // Loading states
  isInitiating: boolean;
  isAccepting: boolean;

  // Permissions
  permissions: ReturnType<typeof useCallPermissions>['permissions'];
  canMakeAudioCall: boolean;
  canMakeVideoCall: boolean;

  // Eligibility check
  checkEligibility: (roomId: number) => Promise<CallEligibility | null>;

  // Call actions
  startCall: (roomId: number, type: CallType) => Promise<boolean>;
  acceptIncomingCall: () => Promise<boolean>;
  declineIncomingCall: () => Promise<void>;
  cancelOutgoingCall: () => Promise<void>;
  endActiveCall: () => Promise<void>;

  // Media actions
  toggleAudio: () => Promise<void>;
  toggleVideo: () => Promise<void>;
  /** Rejects when the server refuses screen sharing (the other participant is already sharing). */
  startScreenShare: (withAudio?: boolean) => Promise<void>;
  stopScreenShare: () => void;

  // Video upgrade actions
  requestVideoUpgrade: () => Promise<void>;
  respondToVideoUpgrade: (accept: boolean) => Promise<void>;

  // UI actions
  minimizeCall: () => void;
  maximizeCall: () => void;
  closeCallDialog: () => void;

  // LiveKit state
  isLiveKitConnected: boolean;
  isLiveKitConnecting: boolean;
  localAudioTrack: LocalAudioTrack | null;
  localVideoTrack: LocalVideoTrack | null;
  localScreenTrack: LocalVideoTrack | null;
  remoteParticipants: Map<string, ParticipantState>;
  isSpeaking: boolean;
}

export function useCall(options: UseCallOptions = {}): UseCallReturn {
  const { onCallEnded, onCallFailed, onIncomingCall } = options;

  // Store state
  const {
    activeCall,
    incomingCall,
    callStatus,
    isCallDialogOpen,
    isCallMinimized,
    isIncomingCallVisible,
    error,
    isRemoteAudioEnabled,
    isRemoteVideoEnabled,
    isRemoteScreenSharing,
    pendingVideoUpgradeRequest,
    videoUpgradeRequestFrom,
    shouldEnableLocalVideoAfterUpgrade,
    isReconnecting,
    reconnectingUserId,
    isInitiating,
    isAccepting,
    initiateCall,
    acceptCall,
    declineCall,
    cancelCall,
    endCall,
    markConnected,
    setLocalAudioEnabled,
    setLocalVideoEnabled,
    setScreenSharing,
    updateMediaState,
    requestVideoUpgrade: storeRequestVideoUpgrade,
    respondToVideoUpgrade: storeRespondToVideoUpgrade,
    clearPendingVideoEnable,
    setCallDialogOpen,
    setCallMinimized,
    clearError,
  } = useCallStore();

  // User call settings (Settings dialog)
  const videoResolution = useSettingsStore((state) => state.synced?.videoResolution);
  const shareAudioOnScreenShare = useSettingsStore((state) => state.synced?.shareAudioOnScreenShare ?? false);

  // Permissions
  const {
    permissions,
    canMakeAudioCall,
    canMakeVideoCall,
    requestAudioPermission,
    requestVideoPermission,
    requestAllPermissions,
  } = useCallPermissions();

  // LiveKit
  const liveKit = useLiveKit({
    videoResolution: videoResolution || 'HD_720P',
  });

  // Store liveKit in a ref for cleanup effects (to avoid dependency on liveKit object)
  const liveKitRef = useRef(liveKit);
  useEffect(() => {
    liveKitRef.current = liveKit;
  });

  // Track if we've connected to LiveKit for this call
  const hasConnectedRef = useRef(false);
  const [eligibilityError, setEligibilityError] = useState<string | null>(null);

  // Track previous screen sharing state to detect when stopped via browser's native button
  const prevScreenSharingRef = useRef(false);

  // Check call eligibility
  const checkEligibility = useCallback(async (roomId: number): Promise<CallEligibility | null> => {
    try {
      const eligibility = await callApi.checkCallEligibility(roomId);
      return eligibility;
    } catch (err) {
      console.error('Failed to check call eligibility:', err);
      return null;
    }
  }, []);

  // Start a new call
  const startCall = useCallback(async (roomId: number, type: CallType): Promise<boolean> => {
    clearError();
    setEligibilityError(null);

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

    try {
      await initiateCall(roomId, type);
      hasConnectedRef.current = false;
      return true;
    } catch (err) {
      if (isFriendshipRequiredError(err)) {
        setEligibilityError('You must be friends to make a call');
      } else if (isUserBusyError(err)) {
        setEligibilityError('User is currently in another call');
      }
      return false;
    }
  }, [canMakeAudioCall, canMakeVideoCall, requestAllPermissions, requestAudioPermission, initiateCall, clearError]);

  // Accept incoming call
  const acceptIncomingCall = useCallback(async (): Promise<boolean> => {
    if (!incomingCall) return false;

    clearError();

    // Check permissions based on call type
    if (incomingCall.type === 'VIDEO') {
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

    const call = await acceptCall(incomingCall.id);
    if (call) {
      hasConnectedRef.current = false;
      return true;
    }
    return false;
  }, [incomingCall, canMakeAudioCall, canMakeVideoCall, requestAllPermissions, requestAudioPermission, acceptCall, clearError]);

  // Decline incoming call
  const declineIncomingCall = useCallback(async (): Promise<void> => {
    if (!incomingCall) return;
    await declineCall(incomingCall.id);
  }, [incomingCall, declineCall]);

  // Cancel outgoing call
  const cancelOutgoingCall = useCallback(async (): Promise<void> => {
    if (!activeCall) return;
    await liveKit.disconnect();
    await cancelCall(activeCall.id);
  }, [activeCall, cancelCall, liveKit]);

  // End active call
  const endActiveCall = useCallback(async (): Promise<void> => {
    if (!activeCall) return;
    await liveKit.disconnect();
    await endCall(activeCall.id);
  }, [activeCall, endCall, liveKit]);

  // Toggle audio
  const toggleAudio = useCallback(async (): Promise<void> => {
    const newState = !liveKit.isAudioEnabled;
    await liveKit.toggleAudio();
    setLocalAudioEnabled(newState);

    if (activeCall) {
      await updateMediaState(activeCall.id, newState, undefined, undefined);
    }
  }, [liveKit, activeCall, setLocalAudioEnabled, updateMediaState]);

  // Toggle video
  const toggleVideo = useCallback(async (): Promise<void> => {
    if (!liveKit.isConnected) {
      return;
    }

    if (!liveKit.isVideoEnabled && !canMakeVideoCall) {
      const granted = await requestVideoPermission();
      if (!granted) {
        return;
      }
    }

    const newState = !liveKit.isVideoEnabled;

    try {
      await liveKit.toggleVideo();
      setLocalVideoEnabled(newState);

      if (activeCall) {
        await updateMediaState(activeCall.id, undefined, newState, undefined);
      }
    } catch (err) {
      console.error('[Call] Failed to toggle video:', err);
    }
  }, [liveKit, canMakeVideoCall, requestVideoPermission, activeCall, setLocalVideoEnabled, updateMediaState]);

  // Start screen share
  // The server allows one screen sharer per call: claim it first, publish only when accepted
  const startScreenShare = useCallback(async (withAudio: boolean = false): Promise<void> => {
    if (activeCall) {
      const accepted = await updateMediaState(activeCall.id, undefined, undefined, true);
      if (!accepted) {
        throw new Error('Screen sharing was rejected');
      }
    }

    const published = await liveKit.startScreenShare(withAudio || shareAudioOnScreenShare);
    if (published) {
      setScreenSharing(true);
    } else if (activeCall) {
      // Cancelled or failed after the server accepted: release the claim
      await updateMediaState(activeCall.id, undefined, undefined, false);
    }
  }, [liveKit, shareAudioOnScreenShare, activeCall, setScreenSharing, updateMediaState]);

  // Stop screen share
  const stopScreenShare = useCallback((): void => {
    liveKit.stopScreenShare();
    setScreenSharing(false);

    if (activeCall) {
      updateMediaState(activeCall.id, undefined, undefined, false);
    }
  }, [liveKit, activeCall, setScreenSharing, updateMediaState]);

  // Request video upgrade
  const requestVideoUpgrade = useCallback(async (): Promise<void> => {
    if (!activeCall) return;
    await storeRequestVideoUpgrade(activeCall.id);
  }, [activeCall, storeRequestVideoUpgrade]);

  // Respond to video upgrade
  const respondToVideoUpgrade = useCallback(async (accept: boolean): Promise<void> => {
    if (!activeCall) return;
    await storeRespondToVideoUpgrade(activeCall.id, accept);
    if (accept) {
      await liveKit.enableVideo();
    }
  }, [activeCall, storeRespondToVideoUpgrade, liveKit]);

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

          // Notify backend that we're connected
          await markConnected(activeCall.id);
        } catch (err) {
          console.error('Failed to connect to LiveKit:', err);
          onCallFailed?.('Failed to connect to call');
        }
      }
    };

    connectToLiveKit();
  }, [activeCall, markConnected, onCallFailed]);

  // Track previous activeCall to detect when call ends
  const prevActiveCallRef = useRef<Call | null>(null);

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
      onCallEnded?.();
    }
  }, [activeCall, onCallEnded]);

  // Also handle explicit status changes (e.g., when we end the call ourselves)
  useEffect(() => {
    if (callStatus === 'ENDED' || callStatus === 'DECLINED' || callStatus === 'MISSED') {
      liveKitRef.current.disconnect();
      hasConnectedRef.current = false;
    }
  }, [callStatus]);

  // Handle call failed
  useEffect(() => {
    if (callStatus === 'FAILED') {
      liveKitRef.current.disconnect();
      hasConnectedRef.current = false;
      onCallFailed?.(error || 'Call failed');
    }
  }, [callStatus, error, onCallFailed]);

  // Handle incoming call notification
  useEffect(() => {
    if (incomingCall && isIncomingCallVisible) {
      onIncomingCall?.();
    }
  }, [incomingCall, isIncomingCallVisible, onIncomingCall]);

  // Sync screen sharing state with backend when stopped via browser's native button
  // This catches the case where user clicks browser's "Stop sharing" button
  useEffect(() => {
    const wasScreenSharing = prevScreenSharingRef.current;
    const isNowScreenSharing = liveKit.isScreenSharing;

    // Update ref for next comparison
    prevScreenSharingRef.current = isNowScreenSharing;

    // Only notify backend when screen sharing STOPS (was true, now false)
    // and we have an active call. Starting is already handled by startScreenShare()
    if (wasScreenSharing && !isNowScreenSharing && activeCall) {
      setScreenSharing(false);
      updateMediaState(activeCall.id, undefined, undefined, false);
    }
  }, [liveKit.isScreenSharing, activeCall, setScreenSharing, updateMediaState]);

  // Enable local video when video upgrade is accepted (for the requester - User A)
  useEffect(() => {
    const enableVideoAfterUpgrade = async () => {
      const currentLiveKit = liveKitRef.current;

      if (!shouldEnableLocalVideoAfterUpgrade || !activeCall) {
        return;
      }

      if (!currentLiveKit.isConnected) {
        return; // Effect will re-run when isConnected changes
      }

      // Check if video is already enabled (avoid duplicate calls)
      if (currentLiveKit.isVideoEnabled) {
        clearPendingVideoEnable();
        setLocalVideoEnabled(true);
        return;
      }

      try {
        await currentLiveKit.enableVideo();
        setLocalVideoEnabled(true);
        await updateMediaState(activeCall.id, undefined, true, undefined);
        // Clear flag only after successful enable
        clearPendingVideoEnable();
      } catch (err) {
        console.error('[Call] Failed to enable video after upgrade:', err);
        // Clear flag even on error to prevent infinite retries
        clearPendingVideoEnable();
      }
    };

    enableVideoAfterUpgrade();
  }, [shouldEnableLocalVideoAfterUpgrade, activeCall, liveKit.isConnected, clearPendingVideoEnable, setLocalVideoEnabled, updateMediaState]);

  // Cleanup on unmount only (empty dependency array)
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
    incomingCall,
    callStatus,
    isCallDialogOpen,
    isCallMinimized,
    isIncomingCallVisible,
    error: error || eligibilityError,

    // Media state
    isLocalAudioEnabled: liveKit.isAudioEnabled,
    isLocalVideoEnabled: liveKit.isVideoEnabled,
    isScreenSharing: liveKit.isScreenSharing,
    isStartingScreenShare: liveKit.isStartingScreenShare,
    isRemoteAudioEnabled,
    isRemoteVideoEnabled,
    isRemoteScreenSharing,

    // Video upgrade
    pendingVideoUpgradeRequest,
    videoUpgradeRequestFrom,

    // Reconnection
    isReconnecting,
    reconnectingUserId,

    // Loading states
    isInitiating,
    isAccepting,

    // Permissions
    permissions,
    canMakeAudioCall,
    canMakeVideoCall,

    // Eligibility
    checkEligibility,

    // Call actions
    startCall,
    acceptIncomingCall,
    declineIncomingCall,
    cancelOutgoingCall,
    endActiveCall,

    // Media actions
    toggleAudio,
    toggleVideo,
    startScreenShare,
    stopScreenShare,

    // Video upgrade actions
    requestVideoUpgrade,
    respondToVideoUpgrade,

    // UI actions
    minimizeCall,
    maximizeCall,
    closeCallDialog,

    // LiveKit state
    isLiveKitConnected: liveKit.isConnected,
    isLiveKitConnecting: liveKit.isConnecting,
    localAudioTrack: liveKit.localAudioTrack,
    localVideoTrack: liveKit.localVideoTrack,
    localScreenTrack: liveKit.localScreenTrack,
    remoteParticipants: liveKit.remoteParticipants,
    isSpeaking: liveKit.isSpeaking,
  };
}
