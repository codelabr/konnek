import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { clsx } from 'clsx';
import {
  Minus,
  Phone,
  Video,
  Loader2,
  AlertCircle,
  WifiOff,
  Maximize2,
  Minimize2,
  Users,
} from 'lucide-react';

// Responsive breakpoints
const BREAKPOINT_LARGE = 1024;
const BREAKPOINT_MEDIUM = 768;

type ResponsiveMode = 'large' | 'medium' | 'small';
import { useTranslation } from 'react-i18next';
import { useDraggable } from '../../hooks/useDraggable';
import { useResizable } from '../../hooks/useResizable';
import { ResizeHandles } from './ResizeHandles';
import { CallControls, CallControlsCompact } from './CallControls';
import { GroupVideoGrid } from './GroupVideoGrid';
import { Portal } from '../common/Portal';
import { Avatar } from '../common/Avatar';
import { Tooltip } from '../common/Tooltip';
import { PortalContainerProvider } from '../../contexts/PortalContainerContext';
import { CallReactionPicker } from './CallReactionPicker';
import { FloatingReactions } from './FloatingReactions';
import { useChatStore } from '../../store/chatStore';
import type { GroupCall } from '../../types/groupCall';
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

interface GroupCallDialogProps {
  call: GroupCall;
  isOpen: boolean;
  isMinimized: boolean;
  localVideoTrack?: LocalVideoTrack | null;
  localAudioTrack?: LocalAudioTrack | null;
  localScreenTrack?: LocalVideoTrack | null;
  isLocalAudioEnabled: boolean;
  isLocalVideoEnabled: boolean;
  isLocalScreenSharing: boolean;
  isStartingScreenShare?: boolean;
  isLocalSpeaking?: boolean;
  isAloneInCall?: boolean;
  showAlonePrompt?: boolean;
  isReconnecting?: boolean;
  error?: string | null;
  remoteParticipants: Map<string, ParticipantState>;
  canMuteParticipants?: boolean;
  onMuteParticipant?: (userId: number) => void;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onToggleScreenShare: () => void;
  onLeaveCall: () => void;
  onMinimize: () => void;
  onMaximize: () => void;
  onClose: () => void;
  onDismissAlonePrompt?: () => void;
  // Reactions
  onSendReaction?: (emoji: string) => void;
  isHandRaised?: boolean;
  onToggleHand?: () => void;
  raisedHands?: string[];
}

export function GroupCallDialog({
  call,
  isOpen,
  isMinimized,
  localVideoTrack,
  localScreenTrack,
  isLocalAudioEnabled,
  isLocalVideoEnabled,
  isLocalScreenSharing,
  isStartingScreenShare = false,
  isLocalSpeaking = false,
  isAloneInCall = false,
  showAlonePrompt = false,
  isReconnecting = false,
  error,
  remoteParticipants,
  canMuteParticipants = false,
  onMuteParticipant,
  onToggleAudio,
  onToggleVideo,
  onToggleScreenShare,
  onLeaveCall,
  onMinimize,
  onMaximize,
  onClose: _onClose,
  onDismissAlonePrompt,
  onSendReaction,
  isHandRaised = false,
  onToggleHand,
  raisedHands,
}: GroupCallDialogProps) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDivElement>(null);
  // Mirrors dialogRef as state so the portal container updates once the element mounts
  const [dialogEl, setDialogEl] = useState<HTMLDivElement | null>(null);
  const setDialogRef = useCallback((el: HTMLDivElement | null) => {
    dialogRef.current = el;
    setDialogEl(el);
  }, []);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const controlsAreaRef = useRef<HTMLDivElement>(null);

  // Responsive mode based on window size
  const [windowSize, setWindowSize] = useState({ width: window.innerWidth, height: window.innerHeight });

  const responsiveMode: ResponsiveMode = useMemo(() => {
    if (windowSize.width >= BREAKPOINT_LARGE) return 'large';
    if (windowSize.width >= BREAKPOINT_MEDIUM) return 'medium';
    return 'small';
  }, [windowSize.width]);

  // Track window resize
  useEffect(() => {
    const handleResize = () => {
      setWindowSize({ width: window.innerWidth, height: window.innerHeight });
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Get room info
  const rooms = useChatStore((state) => state.rooms);
  const room = rooms.find((r) => r.id === call.roomId);
  const roomName = room?.name || 'Group Call';

  // Mirror video state
  const [isMirrored, setIsMirrored] = useState(() => {
    try {
      const saved = localStorage.getItem('call-video-mirrored');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });

  // Participant panel state - default to open when screen sharing
  const [isParticipantsPanelOpen, setIsParticipantsPanelOpen] = useState(true);

  const toggleParticipantsPanel = useCallback(() => {
    setIsParticipantsPanelOpen((prev) => !prev);
  }, []);

  const handleMirrorToggle = useCallback((mirrored: boolean) => {
    setIsMirrored(mirrored);
    try {
      localStorage.setItem('call-video-mirrored', JSON.stringify(mirrored));
    } catch {
      // Ignore
    }
  }, []);

  // Only enable drag/resize in large mode
  const isDragResizeEnabled = responsiveMode === 'large' && !isMinimized && !isFullscreen;

  // Draggable
  const { position, handleMouseDown: handleDragMouseDown, isDragging } = useDraggable({
    initialPosition: { x: window.innerWidth / 2 - 400, y: window.innerHeight / 2 - 300 },
    storageKey: 'group-call-dialog-position',
    disabled: !isDragResizeEnabled,
  });

  // Resizable
  const { size, isResizing, resizeHandleProps } = useResizable({
    initialSize: { width: 800, height: 600 },
    minSize: { width: 500, height: 400 },
    maxSize: { width: window.innerWidth * 0.95, height: window.innerHeight * 0.95 },
    storageKey: 'group-call-dialog-size',
    disabled: !isDragResizeEnabled,
  });

  // Reset the duration as soon as the call leaves ACTIVE (adjusting state during render, not in an effect)
  const [prevCallStatus, setPrevCallStatus] = useState(call.status);
  if (prevCallStatus !== call.status) {
    setPrevCallStatus(call.status);
    if (call.status !== 'ACTIVE') setCallDuration(0);
  }

  // Call duration timer
  useEffect(() => {
    if (call.status !== 'ACTIVE') return;

    const interval = setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, [call.status]);

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Fullscreen
  const toggleFullscreen = useCallback(() => {
    if (!isFullscreen && dialogRef.current) {
      dialogRef.current.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  }, [isFullscreen]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      const isFs = !!document.fullscreenElement;
      setIsFullscreen(isFs);
      setControlsVisible(true);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const showControls = useCallback(() => {
    setControlsVisible(true);
  }, []);

  const handleMinimize = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().then(onMinimize).catch(onMinimize);
    } else {
      onMinimize();
    }
  }, [onMinimize]);

  // Auto-hide controls in fullscreen or small screen mode
  const shouldAutoHideControls = isFullscreen || responsiveMode === 'small';

  // Entering or leaving auto-hide mode always reveals the controls first
  const [prevShouldAutoHide, setPrevShouldAutoHide] = useState(shouldAutoHideControls);
  if (prevShouldAutoHide !== shouldAutoHideControls) {
    setPrevShouldAutoHide(shouldAutoHideControls);
    setControlsVisible(true);
  }

  // In auto-hide mode, hide the controls again after 2 seconds
  useEffect(() => {
    if (shouldAutoHideControls) {
      controlsTimeoutRef.current = setTimeout(() => {
        setControlsVisible(false);
      }, 2000);
    } else {
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
      }
    }

    return () => {
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
      }
    };
  }, [shouldAutoHideControls]);

  const handleControlsMouseEnter = useCallback(() => {
    if (controlsTimeoutRef.current) {
      clearTimeout(controlsTimeoutRef.current);
    }
    setControlsVisible(true);
  }, []);

  const handleControlsMouseLeave = useCallback(() => {
    if (shouldAutoHideControls) {
      controlsTimeoutRef.current = setTimeout(() => {
        setControlsVisible(false);
      }, 1000);
    }
  }, [shouldAutoHideControls]);

  // Get status text
  const getStatusText = (): string => {
    if (call.status === 'RINGING') {
      return t('groupCall.waitingForOthers', 'Waiting for others to join...');
    }
    if (call.status === 'ACTIVE') {
      const participantCount = remoteParticipants.size + 1; // +1 for self
      const participantText = t('groupCall.participantCount', { count: participantCount });
      return `${formatDuration(callDuration)} • ${participantText}`;
    }
    return '';
  };

  if (!isOpen) return null;

  // Minimized view
  if (isMinimized) {
    return (
      <Portal>
        <div className="fixed bottom-6 right-6 z-50">
          <CallControlsCompact
            isAudioEnabled={isLocalAudioEnabled}
            onToggleAudio={onToggleAudio}
            onEndCall={onLeaveCall}
            callerName={roomName}
            callDuration={getStatusText()}
            avatarUrl={room?.avatarUrl}
            onExpand={onMaximize}
          />
        </div>
      </Portal>
    );
  }

  // Calculate dialog styles based on responsive mode
  const getDialogStyles = () => {
    if (isFullscreen || responsiveMode === 'small') {
      return undefined; // Full screen uses inset-0
    }
    if (responsiveMode === 'medium') {
      // Centered modal at 90% viewport
      return {
        width: Math.min(windowSize.width * 0.9, 900),
        height: Math.min(windowSize.height * 0.9, 700),
        left: '50%',
        top: '50%',
        transform: 'translate(-50%, -50%)',
      };
    }
    // Large mode - use drag position and resize, clamped to viewport
    const clampedHeight = Math.min(size.height, windowSize.height - 20);
    const clampedWidth = Math.min(size.width, windowSize.width - 20);
    const clampedTop = Math.max(0, Math.min(position.y, windowSize.height - clampedHeight - 10));
    const clampedLeft = Math.max(0, Math.min(position.x, windowSize.width - clampedWidth - 10));
    return {
      left: clampedLeft,
      top: clampedTop,
      width: clampedWidth,
      height: clampedHeight,
    };
  };

  const isEffectivelyFullscreen = isFullscreen || responsiveMode === 'small';

  return (
    <Portal>
      {/* Backdrop for medium mode */}
      {responsiveMode === 'medium' && !isFullscreen && (
        <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm" />
      )}

      <div
        ref={setDialogRef}
        data-draggable
        className={clsx(
          'fixed z-50 flex flex-col',
          'bg-gray-900 shadow-2xl overflow-hidden',
          isEffectivelyFullscreen ? 'inset-0' : 'rounded-xl border border-gray-700/50 max-h-screen max-w-screen',
          (isDragging || isResizing) && 'select-none'
        )}
        style={getDialogStyles()}
      >
        {/* Resize handles - only in large mode */}
        {responsiveMode === 'large' && !isFullscreen && (
          <ResizeHandles resizeHandleProps={resizeHandleProps} />
        )}

        {/* Header */}
        {isEffectivelyFullscreen ? (
          <PortalContainerProvider container={dialogEl}>
            <div
              className="absolute top-0 left-0 right-0 z-20 flex justify-center pt-4"
              onMouseEnter={handleControlsMouseEnter}
              onMouseLeave={handleControlsMouseLeave}
            >
              <div
                className={clsx(
                  'flex flex-col items-center transition-transform duration-300 ease-in-out',
                  'bg-gray-800/90 backdrop-blur-md rounded-full shadow-lg shadow-black/30',
                  'border border-white/10',
                  controlsVisible ? 'translate-y-0' : '-translate-y-[calc(100%+1rem)]'
                )}
                onClick={!controlsVisible ? showControls : undefined}
              >
                <div className="flex items-center gap-3 pl-2 pr-3 py-2">
                  {/* Room avatar/icon */}
                  <div className="relative">
                    {room?.avatarUrl ? (
                      <Avatar
                        src={room.avatarUrl}
                        alt={roomName}
                        size="sm"
                        className="ring-2 ring-white/20"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-brand-600 flex items-center justify-center ring-2 ring-white/20">
                        <Users className="w-4 h-4 text-white" />
                      </div>
                    )}
                    <div className="absolute bg-green-500 rounded-full border-2 border-gray-800 -bottom-0.5 -right-0.5 w-2.5 h-2.5" />
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-white font-medium text-sm">{roomName}</span>
                    <span className="text-gray-400 text-xs flex items-center gap-1">
                      {call.type === 'VIDEO' ? <Video className="w-3 h-3" /> : <Phone className="w-3 h-3" />}
                      <span>{getStatusText()}</span>
                    </span>
                  </div>

                  <div className="w-px h-5 bg-white/20" />

                  <div className="flex items-center gap-0.5">
                    {/* Only show fullscreen toggle when in actual fullscreen mode */}
                    {isFullscreen && (
                      <Tooltip text={t('call.exitFullscreen', 'Exit fullscreen')}>
                        <button
                          onClick={toggleFullscreen}
                          className="p-1.5 rounded-full hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
                        >
                          <Minimize2 className="w-4 h-4" />
                        </button>
                      </Tooltip>
                    )}
                    <Tooltip text={t('call.minimize', 'Minimize')}>
                      <button
                        onClick={handleMinimize}
                        className="p-1.5 rounded-full hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                    </Tooltip>
                  </div>
                </div>

                <div className="flex items-center justify-center gap-1 pb-1.5 -mt-0.5 cursor-pointer">
                  <div className="w-1 h-1 rounded-full bg-gray-500/50" />
                  <div className="w-8 h-1 rounded-full bg-gray-500/60" />
                  <div className="w-1 h-1 rounded-full bg-gray-500/50" />
                </div>
              </div>
            </div>
          </PortalContainerProvider>
        ) : (
          <div
            className={clsx(
              'flex items-center justify-between px-4 py-3 bg-gray-800/80 backdrop-blur-sm border-b border-gray-700/50',
              responsiveMode === 'large' ? 'cursor-move' : 'cursor-default'
            )}
            onMouseDown={responsiveMode === 'large' ? handleDragMouseDown : undefined}
          >
            <div className="flex items-center min-w-0 gap-3">
              <div className="relative">
                {room?.avatarUrl ? (
                  <Avatar
                    src={room.avatarUrl}
                    alt={roomName}
                    size="md"
                    className="ring-2 ring-gray-700"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-brand-600 flex items-center justify-center ring-2 ring-gray-700">
                    <Users className="w-5 h-5 text-white" />
                  </div>
                )}
                <div className="absolute bg-green-500 rounded-full border-2 border-gray-800 -bottom-0.5 -right-0.5 w-3 h-3" />
              </div>
              <div className="min-w-0">
                <h3 className="text-white font-medium truncate">{roomName}</h3>
                <p className="text-gray-400 text-sm flex items-center gap-1.5">
                  {call.type === 'VIDEO' ? <Video className="w-3.5 h-3.5" /> : <Phone className="w-3.5 h-3.5" />}
                  <span>{getStatusText()}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={toggleFullscreen}
                className="p-2 rounded-lg hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
                title={t('call.fullscreen', 'Fullscreen')}
              >
                <Maximize2 className="w-4 h-4" />
              </button>
              <button
                onClick={handleMinimize}
                className="p-2 rounded-lg hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
                title={t('call.minimize', 'Minimize')}
              >
                <Minus className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Video area */}
        <div className="flex-1 relative bg-gray-900 min-h-0 overflow-hidden">
          {/* Error display */}
          {error && (
            <div className="absolute inset-0 flex items-center justify-center z-20 bg-black/70 backdrop-blur-sm">
              <div className="text-center p-6">
                <div className="w-16 h-16 rounded-full bg-red-500/20 flex items-center justify-center mx-auto mb-4">
                  <AlertCircle className="w-8 h-8 text-red-500" />
                </div>
                <p className="text-white font-medium">{error}</p>
              </div>
            </div>
          )}

          {/* Reconnecting overlay */}
          {isReconnecting && (
            <div className="absolute inset-0 flex items-center justify-center z-20 bg-black/70 backdrop-blur-sm">
              <div className="text-center">
                <div className="w-16 h-16 rounded-full bg-yellow-500/20 flex items-center justify-center mx-auto mb-4">
                  <WifiOff className="w-8 h-8 text-yellow-500 animate-pulse" />
                </div>
                <p className="text-white font-medium mb-2">{t('call.reconnecting', 'Reconnecting...')}</p>
                <p className="text-gray-400 text-sm mb-4">{t('connection.unstable', 'Connection unstable')}</p>
                <button
                  onClick={onLeaveCall}
                  className="px-6 py-2 bg-red-500/80 hover:bg-red-500 text-white rounded-full text-sm font-medium transition-colors"
                >
                  {t('groupCall.leave', 'Leave')}
                </button>
              </div>
            </div>
          )}

          {/* Alone prompt */}
          {showAlonePrompt && (
            <div className="absolute top-4 left-1/2 transform -translate-x-1/2 z-20">
              <div className="bg-gray-800/95 backdrop-blur-sm rounded-xl shadow-xl p-4 border border-gray-700/50">
                <p className="text-white mb-4">
                  {t('groupCall.aloneAfterTimeout', 'No one else joined the call')}
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={onDismissAlonePrompt}
                    className="flex-1 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-lg font-medium transition-colors"
                  >
                    {t('groupCall.waitMore', 'Wait more')}
                  </button>
                  <button
                    onClick={onLeaveCall}
                    className="flex-1 py-2.5 bg-red-500 hover:bg-red-600 text-white rounded-lg font-medium transition-colors"
                  >
                    {t('groupCall.leave', 'Leave')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Starting screen share indicator */}
          {isStartingScreenShare && (
            <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
              <div className="flex items-center gap-2 px-4 py-2 bg-gray-800/90 backdrop-blur-sm rounded-full shadow-lg border border-white/10">
                <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />
                <span className="text-white text-sm font-medium">
                  {t('call.preparingScreenShare', 'Preparing screen share...')}
                </span>
              </div>
            </div>
          )}

          {/* Video grid */}
          <GroupVideoGrid
            localVideoTrack={localVideoTrack}
            localScreenTrack={localScreenTrack}
            isLocalMuted={!isLocalAudioEnabled}
            isLocalCameraOff={!isLocalVideoEnabled}
            isLocalSpeaking={isLocalSpeaking}
            isLocalScreenSharing={isLocalScreenSharing}
            remoteParticipants={remoteParticipants}
            isFullscreen={isFullscreen}
            isMirrored={isMirrored}
            isParticipantsPanelOpen={isParticipantsPanelOpen}
            onCloseParticipantsPanel={() => setIsParticipantsPanelOpen(false)}
            canMuteParticipants={canMuteParticipants}
            onMuteParticipant={onMuteParticipant}
            raisedHands={raisedHands}
          />

          {/* Floating reactions overlay */}
          <FloatingReactions liveParticipants={remoteParticipants} />

          {/* Alone indicator */}
          {isAloneInCall && !showAlonePrompt && remoteParticipants.size === 0 && (
            <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 z-10">
              <div className="flex items-center gap-2 px-4 py-2 bg-yellow-500/20 backdrop-blur-sm rounded-full border border-yellow-500/30">
                <span className="text-yellow-400 text-sm">
                  {t('groupCall.aloneInCall', 'You are alone in this call')}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Controls */}
        {isEffectivelyFullscreen ? (
          <PortalContainerProvider container={dialogEl}>
            <div
              ref={controlsAreaRef}
              className="absolute bottom-0 left-0 right-0 flex justify-center"
              onMouseEnter={handleControlsMouseEnter}
              onMouseLeave={handleControlsMouseLeave}
            >
              <div
                className={clsx(
                  'flex flex-col items-center transition-transform duration-300 ease-in-out cursor-pointer',
                  controlsVisible ? 'translate-y-0' : 'translate-y-[60%]'
                )}
                onClick={!controlsVisible ? showControls : undefined}
              >
                <div className="flex items-center justify-center gap-1 py-2 px-6">
                  <div className="w-1 h-1 rounded-full bg-gray-400/50" />
                  <div className="w-1 h-1 rounded-full bg-gray-400/50" />
                  <div className="w-10 h-1 rounded-full bg-gray-400/60" />
                  <div className="w-1 h-1 rounded-full bg-gray-400/50" />
                  <div className="w-1 h-1 rounded-full bg-gray-400/50" />
                </div>

                <div className="pb-6">
                  <CallControls
                    isAudioEnabled={isLocalAudioEnabled}
                    isVideoEnabled={isLocalVideoEnabled}
                    isScreenSharing={isLocalScreenSharing}
                    isStartingScreenShare={isStartingScreenShare}
                    canToggleVideo={call.type === 'VIDEO'}
                    showScreenShare
                    showParticipants
                    participantCount={remoteParticipants.size + 1}
                    isParticipantsPanelOpen={isParticipantsPanelOpen}
                    onToggleParticipantsPanel={toggleParticipantsPanel}
                    onToggleAudio={onToggleAudio}
                    onToggleVideo={onToggleVideo}
                    onToggleScreenShare={onToggleScreenShare}
                    onEndCall={onLeaveCall}
                    isMirrored={isMirrored}
                    onMirrorToggle={handleMirrorToggle}
                    className="shadow-2xl shadow-black/50"
                  />
                </div>
              </div>
            </div>
          </PortalContainerProvider>
        ) : (
          <div className="relative p-4 bg-gray-800/80 backdrop-blur-sm border-t border-gray-700/50 flex justify-center">
            {/* Reaction picker (floats above the controls) */}
            {showReactionPicker && onSendReaction && (
              <CallReactionPicker
                onSelectEmoji={(emoji) => {
                  onSendReaction(emoji);
                  setShowReactionPicker(false);
                }}
                onClose={() => setShowReactionPicker(false)}
              />
            )}

            <CallControls
              isAudioEnabled={isLocalAudioEnabled}
              isVideoEnabled={isLocalVideoEnabled}
              isScreenSharing={isLocalScreenSharing}
              isStartingScreenShare={isStartingScreenShare}
              canToggleVideo={call.type === 'VIDEO'}
              showScreenShare
              showParticipants
              participantCount={remoteParticipants.size + 1}
              isParticipantsPanelOpen={isParticipantsPanelOpen}
              onToggleParticipantsPanel={toggleParticipantsPanel}
              onToggleAudio={onToggleAudio}
              onToggleVideo={onToggleVideo}
              onToggleScreenShare={onToggleScreenShare}
              onEndCall={onLeaveCall}
              isMirrored={isMirrored}
              onMirrorToggle={handleMirrorToggle}
              onReactPress={onSendReaction ? () => setShowReactionPicker(!showReactionPicker) : undefined}
              isHandRaised={isHandRaised}
              onToggleHand={onToggleHand}
            />
          </div>
        )}
      </div>
    </Portal>
  );
}
