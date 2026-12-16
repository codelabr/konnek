import { useMemo, useCallback, useState, useEffect, useRef } from 'react';
import { Phone, Video, Info, Search, Loader2, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../common/Avatar';
import { Tooltip } from '../common/Tooltip';
import { HamburgerButton } from '../common/HamburgerButton';
import { CallButtonDropdown } from '../call/CallButtonDropdown';
import { useChatStore } from '../../store/chatStore';
import { useUIStore } from '../../store/uiStore';
import { useAuthStore } from '../../store/authStore';
import { usePresenceStore } from '../../store/presenceStore';
import { useToastStore } from '../../store/toastStore';
import { getCallStartErrorMessage } from '../../utils/callErrors';
import { useSettingsStore } from '../../store/settingsStore';
import { useCallStore } from '../../store/callStore';
import { useGroupCallStore } from '../../store/groupCallStore';
import { useDisplayName } from '../../hooks/useDisplayName';
import { useCallPermissions } from '../../hooks/useCallPermissions';
import { getStatusDisplay } from '../../utils/dateUtils';
import { callApi } from '../../api/callApi';
import { groupCallApi } from '../../api/groupCallApi';
import { summariesOnForType } from '../../utils/summaries';
import type { CallEligibility } from '../../types/call';
import type { GroupCall } from '../../types/groupCall';

interface TopBarProps {
  isMobileView: boolean;
}

export function TopBar({ isMobileView }: TopBarProps) {
  const { t, i18n } = useTranslation();
  const activeRoomId = useChatStore((state) => state.activeRoomId);
  const rooms = useChatStore((state) => state.rooms);
  const activeRoom = rooms.find((r) => r.id === activeRoomId);
  const toggleRightPanel = useUIStore((state) => state.toggleRightPanel);
  const toggleMobileMenu = useUIStore((state) => state.toggleMobileMenu);
  const openSearchPanel = useUIStore((state) => state.openSearchPanel);
  const openSummaryPanel = useUIStore((state) => state.openSummaryPanel);
  const summariesAvailable = useSettingsStore((state) => state.clientSettings?.summariesAvailable ?? false);
  const userSettings = useSettingsStore((state) => state.synced);
  const setViewProfileUserId = useUIStore((state) => state.setViewProfileUserId);
  const currentUser = useAuthStore((state) => state.user);
  const userStatuses = usePresenceStore((state) => state.userStatuses);
  const timeFormat = useSettingsStore((state) => state.local.timeFormat);

  // Call state
  const { activeCall, isInitiating, initiateCall } = useCallStore();
  const { canMakeAudioCall, canMakeVideoCall, requestAudioPermission, requestAllPermissions } = useCallPermissions();

  // Group call state
  const {
    activeCall: activeGroupCall,
    incomingCall: incomingGroupCall,
    lastEndedCallId,
    isStarting: isStartingGroupCall,
    startGroupCall,
  } = useGroupCallStore();
  const [roomActiveGroupCall, setRoomActiveGroupCall] = useState<GroupCall | null>(null);
  const [isCheckingGroupCall, setIsCheckingGroupCall] = useState(false);

  // Call eligibility state
  const [callEligibility, setCallEligibility] = useState<CallEligibility | null>(null);
  const [isCheckingEligibility, setIsCheckingEligibility] = useState(false);

  // Refresh key to trigger re-check when other user's settings change
  const callEligibilityRefreshKey = useChatStore((state) => state.callEligibilityRefreshKey);

  // For DIRECT rooms, find the other participant
  const otherParticipant = useMemo(() => {
    if (!activeRoom || activeRoom.type !== 'DIRECT' || !currentUser) {
      return null;
    }
    return activeRoom.participants.find((p) => p.id !== currentUser.id) || null;
  }, [activeRoom, currentUser]);

  // Use nickname if set, otherwise fallback to original displayName
  const otherParticipantDisplayName = useDisplayName(
    otherParticipant?.id,
    otherParticipant?.displayName || ''
  );

  // Get status display for the other participant (real-time from presenceStore)
  const statusDisplay = useMemo(() => {
    if (!otherParticipant) return null;
    // Use real-time status from presenceStore, fallback to participant data
    const status = userStatuses.get(otherParticipant.id) || otherParticipant.status;
    return getStatusDisplay(
      status,
      otherParticipant.lastSeen,
      i18n.language,
      t,
      timeFormat
    );
  }, [otherParticipant, userStatuses, i18n.language, t, timeFormat]);

  // Check call eligibility when room changes or when another user's settings change
  useEffect(() => {
    const checkEligibility = async () => {
      if (!activeRoom || activeRoom.type !== 'DIRECT') {
        setCallEligibility(null);
        return;
      }

      setIsCheckingEligibility(true);
      try {
        const eligibility = await callApi.checkCallEligibility(activeRoom.id);
        setCallEligibility(eligibility);
      } catch (err) {
        console.error('Failed to check call eligibility:', err);
        setCallEligibility(null);
      } finally {
        setIsCheckingEligibility(false);
      }
    };

    checkEligibility();
  }, [activeRoom?.id, activeRoom?.type, callEligibilityRefreshKey]);

  // Check for active group call in GROUP rooms
  useEffect(() => {
    const checkGroupCall = async () => {
      if (!activeRoom || activeRoom.type !== 'GROUP') {
        setRoomActiveGroupCall(null);
        return;
      }

      setIsCheckingGroupCall(true);
      try {
        const call = await groupCallApi.getActiveCallForRoom(activeRoom.id);
        setRoomActiveGroupCall(call);
      } catch (err) {
        console.error('Failed to check group call:', err);
        setRoomActiveGroupCall(null);
      } finally {
        setIsCheckingGroupCall(false);
      }
    };

    checkGroupCall();
  }, [activeRoom?.id, activeRoom?.type]);

  // Sync roomActiveGroupCall with activeGroupCall when user starts/joins a call in this room
  useEffect(() => {
    if (activeGroupCall && activeRoom && activeGroupCall.roomId === activeRoom.id) {
      setRoomActiveGroupCall(activeGroupCall);
    } else if (!activeGroupCall && activeRoom?.type === 'GROUP') {
      // When user leaves a call, refetch to see if call is still ongoing
      groupCallApi.getActiveCallForRoom(activeRoom.id).then(setRoomActiveGroupCall).catch(() => setRoomActiveGroupCall(null));
    }
  }, [activeGroupCall, activeRoom]);

  // Track previous incoming call to detect when it's cleared
  const prevIncomingGroupCallRef = useRef(incomingGroupCall);

  // Refresh roomActiveGroupCall when there's an incoming call for the current room
  // or when the incoming call is cleared (declined/dismissed)
  useEffect(() => {
    const prevIncoming = prevIncomingGroupCallRef.current;
    prevIncomingGroupCallRef.current = incomingGroupCall;

    if (activeRoom?.type !== 'GROUP') return;

    // Refresh when incoming call arrives for this room
    if (incomingGroupCall?.roomId === activeRoom.id) {
      groupCallApi.getActiveCallForRoom(activeRoom.id).then(setRoomActiveGroupCall).catch(() => setRoomActiveGroupCall(null));
    }
    // Also refresh when incoming call is cleared (user declined) and it was for this room
    else if (!incomingGroupCall && prevIncoming?.roomId === activeRoom.id) {
      groupCallApi.getActiveCallForRoom(activeRoom.id).then(setRoomActiveGroupCall).catch(() => setRoomActiveGroupCall(null));
    }
  }, [activeRoom?.id, activeRoom?.type, incomingGroupCall]);

  // Clear roomActiveGroupCall when the call ends (via WebSocket event)
  useEffect(() => {
    if (lastEndedCallId && roomActiveGroupCall?.id === lastEndedCallId) {
      setRoomActiveGroupCall(null);
    }
  }, [lastEndedCallId, roomActiveGroupCall?.id]);

  // Handle starting an audio call
  const handleAudioCall = useCallback(async () => {
    if (!activeRoom || activeCall || isInitiating) return;

    // Check if we need to request permission
    if (!canMakeAudioCall) {
      const granted = await requestAudioPermission();
      if (!granted) {
        useToastStore.getState().addToast({
          message: t('call.microphonePermissionDenied', 'Microphone permission denied'),
          type: 'error',
        });
        return;
      }
    }

    // Check eligibility
    if (callEligibility && !callEligibility.eligible) {
      if (callEligibility.friendshipRequired) {
        useToastStore.getState().addToast({
          message: t('call.friendshipRequired', 'You need to be friends to make a call'),
          type: 'warning',
        });
      } else if (callEligibility.strangerCallsDisabled) {
        useToastStore.getState().addToast({
          message: t('call.strangerCallsDisabled', 'This user does not accept calls from non-contacts'),
          type: 'warning',
        });
      } else {
        useToastStore.getState().addToast({
          message: callEligibility.message || t('call.cannotCall', 'Cannot make a call'),
          type: 'warning',
        });
      }
      return;
    }

    try {
      await initiateCall(activeRoom.id, 'AUDIO');
    } catch (err) {
      useToastStore.getState().addToast({ message: getCallStartErrorMessage(err, t), type: 'error' });
    }
  }, [activeRoom, activeCall, isInitiating, canMakeAudioCall, requestAudioPermission, callEligibility, initiateCall, t]);

  // Handle starting a video call
  const handleVideoCall = useCallback(async () => {
    if (!activeRoom || activeCall || isInitiating) return;

    // Check if we need to request permissions
    if (!canMakeVideoCall) {
      const result = await requestAllPermissions();
      if (!result.audio || !result.video) {
        useToastStore.getState().addToast({
          message: t('call.cameraPermissionDenied', 'Camera or microphone permission denied'),
          type: 'error',
        });
        return;
      }
    }

    // Check eligibility
    if (callEligibility && !callEligibility.eligible) {
      if (callEligibility.friendshipRequired) {
        useToastStore.getState().addToast({
          message: t('call.friendshipRequired', 'You need to be friends to make a call'),
          type: 'warning',
        });
      } else if (callEligibility.strangerCallsDisabled) {
        useToastStore.getState().addToast({
          message: t('call.strangerCallsDisabled', 'This user does not accept calls from non-contacts'),
          type: 'warning',
        });
      } else {
        useToastStore.getState().addToast({
          message: callEligibility.message || t('call.cannotCall', 'Cannot make a call'),
          type: 'warning',
        });
      }
      return;
    }

    try {
      await initiateCall(activeRoom.id, 'VIDEO');
    } catch (err) {
      useToastStore.getState().addToast({ message: getCallStartErrorMessage(err, t), type: 'error' });
    }
  }, [activeRoom, activeCall, isInitiating, canMakeVideoCall, requestAllPermissions, callEligibility, initiateCall, t]);

  // Handle starting a group audio call
  const handleGroupAudioCall = useCallback(async () => {
    if (!activeRoom || activeGroupCall || isStartingGroupCall) return;

    if (!canMakeAudioCall) {
      const granted = await requestAudioPermission();
      if (!granted) {
        useToastStore.getState().addToast({
          message: t('call.microphonePermissionDenied', 'Microphone permission denied'),
          type: 'error',
        });
        return;
      }
    }

    await startGroupCall(activeRoom.id, 'AUDIO');
  }, [activeRoom, activeGroupCall, isStartingGroupCall, canMakeAudioCall, requestAudioPermission, startGroupCall, t]);

  // Handle starting a group video call
  const handleGroupVideoCall = useCallback(async () => {
    if (!activeRoom || activeGroupCall || isStartingGroupCall) return;

    if (!canMakeVideoCall) {
      const result = await requestAllPermissions();
      if (!result.audio || !result.video) {
        useToastStore.getState().addToast({
          message: t('call.cameraPermissionDenied', 'Camera or microphone permission denied'),
          type: 'error',
        });
        return;
      }
    }

    await startGroupCall(activeRoom.id, 'VIDEO');
  }, [activeRoom, activeGroupCall, isStartingGroupCall, canMakeVideoCall, requestAllPermissions, startGroupCall, t]);

  // Determine if call buttons should be disabled
  const isCallDisabled = useMemo(() => {
    return isInitiating || !!activeCall || isCheckingEligibility;
  }, [isInitiating, activeCall, isCheckingEligibility]);

  // Get tooltip text for call buttons
  const getCallTooltip = useCallback((type: 'audio' | 'video') => {
    if (activeCall) {
      return t('call.alreadyInCall', 'You are already in a call');
    }
    if (isInitiating) {
      return t('call.initiating', 'Starting call...');
    }
    if (isCheckingEligibility) {
      return t('call.checking', 'Checking...');
    }
    if (callEligibility && !callEligibility.eligible) {
      if (callEligibility.friendshipRequired) {
        return t('call.friendshipRequired', 'You need to be friends to make a call');
      }
      if (callEligibility.strangerCallsDisabled) {
        return t('call.strangerCallsDisabled', 'This user does not accept calls from non-contacts');
      }
      return callEligibility.message || t('call.cannotCall', 'Cannot make a call');
    }
    return type === 'audio' ? t('call.startAudioCall', 'Start audio call') : t('call.startVideoCall', 'Start video call');
  }, [activeCall, isInitiating, isCheckingEligibility, callEligibility, t]);

  // Don't render if no room is selected
  if (!activeRoom) return null;

  const isDirectRoom = activeRoom.type === 'DIRECT';

  // Handle click on user info area (for DIRECT rooms)
  const handleUserInfoClick = (e: React.MouseEvent) => {
    if (isDirectRoom && otherParticipant) {
      setViewProfileUserId(otherParticipant.id, e);
    }
  };

  return (
    <div className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-6">
      <div className="flex items-center gap-3">
        {isMobileView && (
          <HamburgerButton
            onClick={toggleMobileMenu}
            tooltip={t('common.menu')}
            size="sm"
            className="mr-2"
          />
        )}

        {isDirectRoom && otherParticipant ? (
          // DIRECT room: Show other participant's info with click handler
          <button
            onClick={handleUserInfoClick}
            className="flex items-center gap-3 hover:bg-gray-50 rounded-lg px-2 py-1 -mx-2 transition-colors"
          >
            {/* Avatar with online indicator */}
            <div className="relative">
              <Avatar
                src={otherParticipant.avatarUrl}
                alt={otherParticipantDisplayName}
                size="md"
                positionX={otherParticipant.avatarPositionX}
                positionY={otherParticipant.avatarPositionY}
                zoom={otherParticipant.avatarZoom}
              />
              {statusDisplay && (
                <div
                  className={`absolute bottom-0 right-0 w-3 h-3 rounded-full ring-2 ring-white ${statusDisplay.dotColor}`}
                />
              )}
            </div>

            {/* Name and status */}
            <div className="text-left">
              <h2 className="text-base font-semibold text-gray-800">
                {otherParticipantDisplayName}
              </h2>
              {statusDisplay && (
                <p className={`text-xs ${statusDisplay.textColor}`}>
                  {statusDisplay.text}
                </p>
              )}
            </div>
          </button>
        ) : (
          // GROUP/CHANNEL room: Show room info (clickable to open right panel)
          <button
            onClick={toggleRightPanel}
            className="flex items-center gap-3 hover:bg-gray-50 rounded-lg px-2 py-1 -mx-2 transition-colors"
          >
            <Avatar
              src={activeRoom.avatarUrl}
              alt={activeRoom.name}
              size="md"
              positionX={activeRoom.avatarPositionX}
              positionY={activeRoom.avatarPositionY}
              zoom={activeRoom.avatarZoom}
            />
            <div className="text-left">
              <h2 className="text-base font-semibold text-gray-800">{activeRoom.name}</h2>
              <p className="text-xs text-gray-500">
                {t('topBar.participants', { count: activeRoom.participants.length })}
              </p>
            </div>
          </button>
        )}
      </div>

      <div className="flex items-center gap-2">
        {/* AI summary, set apart from the call and room actions */}
        {summariesAvailable && !activeRoom.summariesDisabled && summariesOnForType(userSettings, activeRoom.type) && (
          <>
            <Tooltip text={t('summary.open')} position="bottom">
              <button
                onClick={openSummaryPanel}
                aria-label={t('summary.open')}
                className="p-2 hover:bg-gray-100 rounded-md transition-colors"
              >
                <Sparkles className="w-5 h-5 text-gray-600" />
              </button>
            </Tooltip>
            <div className="w-px h-5 bg-gray-300" role="separator" aria-orientation="vertical" />
          </>
        )}

        {/* Audio/Video call buttons - Only for DIRECT rooms */}
        {activeRoom.type === 'DIRECT' && (
          <>
            <CallButtonDropdown
              onDirectCall={handleAudioCall}
              isDisabled={isCallDisabled || !!(callEligibility && !callEligibility.eligible)}
              isInitiating={isInitiating}
              tooltipText={getCallTooltip('audio')}
              hasOtherUserPhone={!!otherParticipant?.phone}
              otherUserPhoneNumber={otherParticipant?.phone}
              otherUserDisplayName={otherParticipantDisplayName}
            />
            <Tooltip text={getCallTooltip('video')} position="bottom">
              <button
                onClick={handleVideoCall}
                disabled={isCallDisabled || !!(callEligibility && !callEligibility.eligible)}
                className={`p-2 rounded-md transition-colors ${
                  isCallDisabled || (callEligibility && !callEligibility.eligible)
                    ? 'opacity-50 cursor-not-allowed'
                    : 'hover:bg-gray-100'
                }`}
              >
                <Video className={`w-5 h-5 ${
                  callEligibility && !callEligibility.eligible ? 'text-gray-400' : 'text-gray-600'
                }`} />
              </button>
            </Tooltip>
          </>
        )}

        {/* Group call buttons - For GROUP rooms */}
        {activeRoom.type === 'GROUP' && (
          <>
            {activeGroupCall && activeGroupCall.roomId === activeRoom.id ? (
              // User is in this call - show "In Call" indicator
              <div className="flex items-center gap-2 px-3 py-1.5 bg-green-100 text-green-700 rounded-lg text-sm font-medium">
                <div className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
                </div>
                {activeGroupCall.type === 'VIDEO' ? (
                  <Video className="w-4 h-4" />
                ) : (
                  <Phone className="w-4 h-4" />
                )}
                {t('groupCall.inCall', 'In call')}
              </div>
            ) : (
              // Show start call buttons (disabled if there's an active call in room)
              <>
                <Tooltip
                  text={roomActiveGroupCall
                    ? t('groupCall.callAlreadyActive', 'A call is already in progress')
                    : t('groupCall.startAudioCall', 'Start group audio call')}
                  position="bottom"
                >
                  <button
                    onClick={handleGroupAudioCall}
                    disabled={!!activeGroupCall || !!roomActiveGroupCall || isStartingGroupCall || isCheckingGroupCall}
                    className={`p-2 rounded-md transition-colors ${
                      activeGroupCall || roomActiveGroupCall || isStartingGroupCall || isCheckingGroupCall
                        ? 'opacity-50 cursor-not-allowed'
                        : 'hover:bg-gray-100'
                    }`}
                  >
                    {isStartingGroupCall ? (
                      <Loader2 className="w-5 h-5 text-gray-600 animate-spin" />
                    ) : (
                      <Phone className="w-5 h-5 text-gray-600" />
                    )}
                  </button>
                </Tooltip>
                <Tooltip
                  text={roomActiveGroupCall
                    ? t('groupCall.callAlreadyActive', 'A call is already in progress')
                    : t('groupCall.startVideoCall', 'Start group video call')}
                  position="bottom"
                >
                  <button
                    onClick={handleGroupVideoCall}
                    disabled={!!activeGroupCall || !!roomActiveGroupCall || isStartingGroupCall || isCheckingGroupCall}
                    className={`p-2 rounded-md transition-colors ${
                      activeGroupCall || roomActiveGroupCall || isStartingGroupCall || isCheckingGroupCall
                        ? 'opacity-50 cursor-not-allowed'
                        : 'hover:bg-gray-100'
                    }`}
                  >
                    <Video className="w-5 h-5 text-gray-600" />
                  </button>
                </Tooltip>
              </>
            )}
          </>
        )}

        <Tooltip text={t('topBar.searchMessages')} position="bottom">
          <button
            onClick={openSearchPanel}
            className="p-2 hover:bg-gray-100 rounded-md transition-colors"
          >
            <Search className="w-5 h-5 text-gray-600" />
          </button>
        </Tooltip>
        <Tooltip text={t('topBar.details')} position="bottom" align="end">
          <button
            onClick={toggleRightPanel}
            className="p-2 hover:bg-gray-100 rounded-md transition-colors"
          >
            <Info className="w-5 h-5 text-gray-600" />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
