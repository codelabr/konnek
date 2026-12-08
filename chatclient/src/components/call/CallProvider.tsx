import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useCallStore } from '../../store/callStore';
import { useGroupCallStore } from '../../store/groupCallStore';
import { useAuthStore } from '../../store/authStore';
import { useChatStore } from '../../store/chatStore';
import { useCall } from '../../hooks/useCall';
import { useGroupCall } from '../../hooks/useGroupCall';
import { useCallSounds } from '../../hooks/useCallSounds';
import { CallDialog } from './CallDialog';
import { GroupCallDialog } from './GroupCallDialog';
import { IncomingCallOverlay } from './IncomingCallOverlay';
import { IncomingGroupCallOverlay } from './IncomingGroupCallOverlay';
import { toast } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import type { LocalVideoTrack } from 'livekit-client';

interface CallProviderProps {
  children: React.ReactNode;
}

export function CallProvider({ children }: CallProviderProps) {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const hasRole = useAuthStore((state) => state.hasRole);
  const rooms = useChatStore((state) => state.rooms);
  const { checkActiveCall, resetCallState } = useCallStore();
  const previousCallStatusRef = useRef<string | null>(null);
  const { setOnMuteRequest } = useGroupCallStore();

  // Group call state from store (for incoming calls)
  const {
    incomingCall: incomingGroupCall,
    isIncomingCallVisible: isGroupCallIncomingVisible,
    isJoining: isJoiningGroupCall,
    joinGroupCall,
    declineGroupCall,
    checkActiveCall: checkActiveGroupCall,
  } = useGroupCallStore();

  // Group call hook (for active group call)
  const groupCall = useGroupCall();

  const {
    activeCall,
    incomingCall,
    callStatus,
    isCallDialogOpen,
    isCallMinimized,
    isIncomingCallVisible,
    error,
    isLocalAudioEnabled,
    isLocalVideoEnabled,
    isScreenSharing,
    isStartingScreenShare,
    isRemoteAudioEnabled,
    isRemoteVideoEnabled,
    isReconnecting,
    reconnectingUserId,
    pendingVideoUpgradeRequest,
    videoUpgradeRequestFrom,
    isAccepting,
    toggleAudio,
    toggleVideo,
    startScreenShare,
    stopScreenShare,
    acceptIncomingCall,
    declineIncomingCall,
    cancelOutgoingCall,
    endActiveCall,
    minimizeCall,
    maximizeCall,
    closeCallDialog,
    requestVideoUpgrade,
    respondToVideoUpgrade,
    localVideoTrack,
    localAudioTrack,
    localScreenTrack,
    remoteParticipants,
    isSpeaking: isLocalSpeaking,
  } = useCall();

  // Call sounds
  const { handleCallStatusChange, stopAllSounds } = useCallSounds();

  // Check for active call on mount (for page refresh recovery)
  useEffect(() => {
    if (user) {
      checkActiveCall();
      checkActiveGroupCall();
    }
  }, [user, checkActiveCall, checkActiveGroupCall]);

  // Handle call status changes for sounds
  useEffect(() => {
    if (callStatus !== previousCallStatusRef.current) {
      const isOutgoing = activeCall ? activeCall.caller.id === user?.id : false;

      // For terminal states (DECLINED, MISSED, BUSY, FAILED), pass callback to reset after sound
      const needsDelayedReset = isOutgoing &&
        (callStatus === 'DECLINED' || callStatus === 'MISSED' || callStatus === 'BUSY' || callStatus === 'FAILED');

      const onBusyEnd = needsDelayedReset ? () => {
        resetCallState();
      } : undefined;

      handleCallStatusChange(callStatus, isOutgoing, onBusyEnd);
      previousCallStatusRef.current = callStatus;
    }
  }, [callStatus, activeCall, user?.id, handleCallStatusChange, resetCallState]);

  // Cleanup sounds on unmount
  useEffect(() => {
    return () => {
      stopAllSounds();
    };
  }, [stopAllSounds]);

  // Get remote participant video track
  const getRemoteVideoTrack = useCallback((): LocalVideoTrack | null => {
    const participants = Array.from(remoteParticipants.values());
    if (participants.length > 0 && participants[0].videoTrack) {
      return participants[0].videoTrack as unknown as LocalVideoTrack;
    }
    return null;
  }, [remoteParticipants]);

  // Get remote participant speaking state
  const getRemoteSpeaking = useCallback((): boolean => {
    const participants = Array.from(remoteParticipants.values());
    if (participants.length > 0) {
      return participants[0].isSpeaking;
    }
    return false;
  }, [remoteParticipants]);

  // Get remote participant screen share track
  // Only return the track if the participant is actively screen sharing
  const getRemoteScreenTrack = useCallback((): LocalVideoTrack | null => {
    const participants = Array.from(remoteParticipants.values());
    if (participants.length > 0 && participants[0].screenTrack && participants[0].isScreenSharing) {
      return participants[0].screenTrack as unknown as LocalVideoTrack;
    }
    return null;
  }, [remoteParticipants]);

  // Check if remote participant is screen sharing (from LiveKit state)
  const getRemoteScreenSharing = useCallback((): boolean => {
    const participants = Array.from(remoteParticipants.values());
    if (participants.length > 0) {
      return participants[0].isScreenSharing;
    }
    return false;
  }, [remoteParticipants]);

  // Check if remote participant has camera enabled (from LiveKit state)
  // This is more accurate than the store value since it reflects real LiveKit state
  const getRemoteCameraEnabled = useCallback((): boolean => {
    const participants = Array.from(remoteParticipants.values());
    if (participants.length > 0) {
      // If we have a participant, use their actual camera state
      return !participants[0].isCameraOff;
    }
    // Fallback to store value if no LiveKit participant yet
    return isRemoteVideoEnabled;
  }, [remoteParticipants, isRemoteVideoEnabled]);

  // Check if remote participant has microphone enabled (from LiveKit state)
  const getRemoteAudioEnabled = useCallback((): boolean => {
    const participants = Array.from(remoteParticipants.values());
    if (participants.length > 0) {
      return !participants[0].isMuted;
    }
    return isRemoteAudioEnabled;
  }, [remoteParticipants, isRemoteAudioEnabled]);

  // Handle screen share toggle
  const handleToggleScreenShare = useCallback(() => {
    if (isScreenSharing) {
      stopScreenShare();
    } else {
      startScreenShare().catch(() => {
        toast.error(t('call.screenShareRejected', 'Cannot share your screen while the other participant is sharing'));
      });
    }
  }, [isScreenSharing, startScreenShare, stopScreenShare, t]);

  // Determine if the active call is outgoing
  const isOutgoing = activeCall && user ? activeCall.caller.id === user.id : false;

  // Handle join group call
  const handleJoinGroupCall = useCallback(async () => {
    if (incomingGroupCall) {
      await joinGroupCall(incomingGroupCall.callId);
    }
  }, [incomingGroupCall, joinGroupCall]);

  // Handle decline group call
  const handleDeclineGroupCall = useCallback(async () => {
    if (incomingGroupCall) {
      await declineGroupCall(incomingGroupCall.callId);
    }
  }, [incomingGroupCall, declineGroupCall]);

  // Determine if user can mute participants (admin, moderator, or room creator)
  const canMuteParticipants = useMemo(() => {
    if (!user || !groupCall.activeCall) return false;

    // Check if user is admin or moderator
    const isAdmin = hasRole('KONNEK_ADMIN');
    const isModerator = hasRole('KONNEK_MODERATOR');
    if (isAdmin || isModerator) return true;

    // Check if user is room creator
    const room = rooms.find((r) => r.id === groupCall.activeCall?.roomId);
    if (room && room.createdBy.id === user.id) return true;

    return false;
  }, [user, groupCall.activeCall, hasRole, rooms]);

  // Keep a ref to groupCall functions to avoid dependency issues
  const groupCallRef = useRef(groupCall);
  useEffect(() => {
    groupCallRef.current = groupCall;
  });

  // Handle mute participant
  const handleMuteParticipant = useCallback(async (userId: number) => {
    try {
      await groupCallRef.current.muteParticipant(userId);
      toast.success(t('call.muteRequestSent', 'Mute request sent'));
    } catch {
      toast.error(t('call.muteRequestFailed', 'Failed to send mute request'));
    }
  }, [t]);

  // ── Reactions (via LiveKit data channel) ──
  const [isHandRaised, setIsHandRaised] = useState(false);

  const handleSendReaction = useCallback((emoji: string) => {
    groupCallRef.current.sendDataMessage?.(
      { type: 'reaction', emoji, timestamp: Date.now() },
      false, // lossy — ephemeral
    );
    // Show the sender's own reaction locally
    const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
    useGroupCallStore.getState().addReaction({
      id,
      identity: user?.id?.toString() ?? '',
      emoji,
      createdAt: Date.now(),
    });
  }, [user?.id]);

  const handleToggleHand = useCallback(() => {
    const newRaised = !isHandRaised;
    setIsHandRaised(newRaised);
    // Update local store
    useGroupCallStore.getState().setHandRaised(
      user?.id?.toString() ?? '',
      newRaised,
    );
    // Broadcast via data channel (reliable)
    groupCallRef.current.sendDataMessage?.(
      { type: 'hand', raised: newRaised, timestamp: Date.now() },
      true,
    );
  }, [isHandRaised, user?.id]);

  // Set up mute request handler
  useEffect(() => {
    const handleMuteRequest = (requestedByName: string) => {
      // Auto-mute the local user
      groupCallRef.current.disableAudio();
      // Show toast notification
      toast(
        t('call.youWereMuted', '{{name}} asked you to mute', { name: requestedByName }),
        { duration: 5000, icon: '🔇' }
      );
    };

    setOnMuteRequest(handleMuteRequest);

    return () => {
      setOnMuteRequest(null);
    };
  }, [setOnMuteRequest, t]);

  return (
    <>
      {children}

      {/* Incoming call overlay */}
      {incomingCall && (
        <IncomingCallOverlay
          call={incomingCall}
          isVisible={isIncomingCallVisible}
          isAccepting={isAccepting}
          onAccept={acceptIncomingCall}
          onDecline={declineIncomingCall}
        />
      )}

      {/* Incoming group call overlay */}
      {incomingGroupCall && (
        <IncomingGroupCallOverlay
          event={incomingGroupCall}
          isVisible={isGroupCallIncomingVisible}
          isJoining={isJoiningGroupCall}
          onJoin={handleJoinGroupCall}
          onDecline={handleDeclineGroupCall}
        />
      )}

      {/* Call dialog */}
      {activeCall && (
        <CallDialog
          call={activeCall}
          callStatus={callStatus}
          isOpen={isCallDialogOpen}
          isMinimized={isCallMinimized}
          isOutgoing={isOutgoing}
          localVideoTrack={localVideoTrack}
          localAudioTrack={localAudioTrack}
          localScreenTrack={localScreenTrack}
          remoteVideoTrack={getRemoteVideoTrack()}
          remoteScreenTrack={getRemoteScreenTrack()}
          isLocalAudioEnabled={isLocalAudioEnabled}
          isLocalVideoEnabled={isLocalVideoEnabled}
          isLocalScreenSharing={isScreenSharing}
          isStartingScreenShare={isStartingScreenShare}
          isRemoteAudioEnabled={getRemoteAudioEnabled()}
          isRemoteVideoEnabled={getRemoteCameraEnabled()}
          isRemoteScreenSharing={getRemoteScreenSharing()}
          isLocalSpeaking={isLocalSpeaking}
          isRemoteSpeaking={getRemoteSpeaking()}
          isReconnecting={isReconnecting}
          reconnectingUserId={reconnectingUserId}
          pendingVideoUpgradeRequest={pendingVideoUpgradeRequest}
          videoUpgradeRequestFrom={videoUpgradeRequestFrom}
          error={error}
          onToggleAudio={toggleAudio}
          onToggleVideo={toggleVideo}
          onToggleScreenShare={handleToggleScreenShare}
          onEndCall={endActiveCall}
          onCancelCall={cancelOutgoingCall}
          onMinimize={minimizeCall}
          onMaximize={maximizeCall}
          onClose={closeCallDialog}
          onRequestVideoUpgrade={requestVideoUpgrade}
          onRespondToVideoUpgrade={respondToVideoUpgrade}
        />
      )}

      {/* Group call dialog */}
      {groupCall.activeCall && (
        <GroupCallDialog
          call={groupCall.activeCall}
          isOpen={groupCall.isCallDialogOpen}
          isMinimized={groupCall.isCallMinimized}
          localVideoTrack={groupCall.localVideoTrack}
          localAudioTrack={groupCall.localAudioTrack}
          localScreenTrack={groupCall.localScreenTrack}
          isLocalAudioEnabled={groupCall.isLocalAudioEnabled}
          isLocalVideoEnabled={groupCall.isLocalVideoEnabled}
          isLocalScreenSharing={groupCall.isScreenSharing}
          isStartingScreenShare={groupCall.isStartingScreenShare}
          isLocalSpeaking={groupCall.isSpeaking}
          isAloneInCall={groupCall.isAloneInCall}
          showAlonePrompt={groupCall.showAlonePrompt}
          isReconnecting={groupCall.isLiveKitReconnecting}
          error={groupCall.error}
          remoteParticipants={groupCall.remoteParticipants}
          canMuteParticipants={canMuteParticipants}
          onMuteParticipant={handleMuteParticipant}
          onToggleAudio={groupCall.toggleAudio}
          onToggleVideo={groupCall.toggleVideo}
          onToggleScreenShare={() => {
            if (groupCall.isScreenSharing) {
              groupCall.stopScreenShare();
            } else {
              groupCall.startScreenShare();
            }
          }}
          onLeaveCall={groupCall.leaveCall}
          onMinimize={groupCall.minimizeCall}
          onMaximize={groupCall.maximizeCall}
          onClose={groupCall.closeCallDialog}
          onDismissAlonePrompt={groupCall.dismissAlonePrompt}
          onSendReaction={handleSendReaction}
          isHandRaised={isHandRaised}
          onToggleHand={handleToggleHand}
          raisedHands={groupCall.raisedHands}
        />
      )}
    </>
  );
}
