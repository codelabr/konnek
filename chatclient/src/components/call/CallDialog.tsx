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
} from 'lucide-react';

// Responsive breakpoints (same as GroupCallDialog)
const BREAKPOINT_LARGE = 1024;
const BREAKPOINT_MEDIUM = 768;

type ResponsiveMode = 'large' | 'medium' | 'small';
import { useTranslation } from 'react-i18next';
import { useDraggable } from '../../hooks/useDraggable';
import { useResizable } from '../../hooks/useResizable';
import { ResizeHandles } from './ResizeHandles';
import { CallControls, CallControlsCompact } from './CallControls';
import { VideoGrid } from './VideoGrid';
import { ScreenShareView } from './ScreenShareView';
import { ConnectingAnimation } from './ConnectingAnimation';
import type { Call, CallStatus } from '../../types/call';
import type { LocalVideoTrack, LocalAudioTrack } from 'livekit-client';
import { Portal } from '../common/Portal';
import { Avatar } from '../common/Avatar';
import { Tooltip } from '../common/Tooltip';
import { PortalContainerProvider } from '../../contexts/PortalContainerContext';

interface CallDialogProps {
  call: Call;
  callStatus: CallStatus | null;
  isOpen: boolean;
  isMinimized: boolean;
  isOutgoing: boolean;
  localVideoTrack?: LocalVideoTrack | null;
  localAudioTrack?: LocalAudioTrack | null;
  localScreenTrack?: LocalVideoTrack | null;
  remoteVideoTrack?: LocalVideoTrack | null;
  remoteScreenTrack?: LocalVideoTrack | null;
  isLocalAudioEnabled: boolean;
  isLocalVideoEnabled: boolean;
  isLocalScreenSharing: boolean;
  isStartingScreenShare?: boolean;
  isRemoteAudioEnabled: boolean;
  isRemoteVideoEnabled: boolean;
  isRemoteScreenSharing: boolean;
  isLocalSpeaking?: boolean;
  isRemoteSpeaking?: boolean;
  isReconnecting: boolean;
  reconnectingUserId?: number | null;
  pendingVideoUpgradeRequest?: boolean;
  videoUpgradeRequestFrom?: number | null;
  error?: string | null;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onToggleScreenShare: () => void;
  onEndCall: () => void;
  onCancelCall: () => void;
  onMinimize: () => void;
  onMaximize: () => void;
  onClose: () => void;
  onRequestVideoUpgrade?: () => void;
  onRespondToVideoUpgrade?: (accept: boolean) => void;
}

export function CallDialog({
  call,
  callStatus,
  isOpen,
  isMinimized,
  isOutgoing,
  localVideoTrack,
  localScreenTrack,
  remoteVideoTrack,
  remoteScreenTrack,
  isLocalAudioEnabled,
  isLocalVideoEnabled,
  isLocalScreenSharing,
  isStartingScreenShare = false,
  isRemoteAudioEnabled,
  isRemoteVideoEnabled,
  isRemoteScreenSharing,
  isLocalSpeaking = false,
  isRemoteSpeaking = false,
  isReconnecting,
  pendingVideoUpgradeRequest,
  error,
  onToggleAudio,
  onToggleVideo,
  onToggleScreenShare,
  onEndCall,
  onCancelCall,
  onMinimize,
  onMaximize,
  onClose,
  onRequestVideoUpgrade,
  onRespondToVideoUpgrade,
}: CallDialogProps) {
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

  // Mirror video state (persisted to localStorage)
  const [isMirrored, setIsMirrored] = useState(() => {
    try {
      const saved = localStorage.getItem('call-video-mirrored');
      return saved !== null ? JSON.parse(saved) : true; // Default to mirrored
    } catch {
      return true;
    }
  });

  // Handle mirror toggle with persistence
  const handleMirrorToggle = useCallback((mirrored: boolean) => {
    setIsMirrored(mirrored);
    try {
      localStorage.setItem('call-video-mirrored', JSON.stringify(mirrored));
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  // Only enable drag/resize in large mode
  const isDragResizeEnabled = responsiveMode === 'large' && !isMinimized && !isFullscreen;

  // Draggable functionality
  const { position, handleMouseDown: handleDragMouseDown, isDragging } = useDraggable({
    initialPosition: { x: window.innerWidth / 2 - 300, y: window.innerHeight / 2 - 250 },
    storageKey: 'call-dialog-position',
    disabled: !isDragResizeEnabled,
  });

  // Resizable functionality
  const { size, isResizing, resizeHandleProps } = useResizable({
    initialSize: { width: 640, height: 520 },
    minSize: { width: 400, height: 320 },
    maxSize: { width: window.innerWidth * 0.95, height: window.innerHeight * 0.95 },
    storageKey: 'call-dialog-size',
    disabled: !isDragResizeEnabled,
  });

  // Get the other participant
  const otherUser = isOutgoing ? call.callee : call.caller;
  const currentUser = isOutgoing ? call.caller : call.callee;

  // Reset the duration as soon as the call leaves ACTIVE (adjusting state during render, not in an effect)
  const [prevCallStatus, setPrevCallStatus] = useState(callStatus);
  if (prevCallStatus !== callStatus) {
    setPrevCallStatus(callStatus);
    if (callStatus !== 'ACTIVE') setCallDuration(0);
  }

  // Call duration timer
  useEffect(() => {
    if (callStatus !== 'ACTIVE') return;

    const interval = setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, [callStatus]);

  // Format duration
  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Toggle fullscreen
  const toggleFullscreen = useCallback(() => {
    if (!isFullscreen && dialogRef.current) {
      dialogRef.current.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  }, [isFullscreen]);

  // Listen for fullscreen changes
  useEffect(() => {
    const handleFullscreenChange = () => {
      const isFs = !!document.fullscreenElement;
      setIsFullscreen(isFs);
      // Reset controls visibility when entering/exiting fullscreen
      setControlsVisible(true);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  // Show controls (used when clicking the grip)
  const showControls = useCallback(() => {
    setControlsVisible(true);
  }, []);

  // Handle minimize - exit fullscreen first if needed
  const handleMinimize = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().then(() => {
        onMinimize();
      }).catch(() => {
        // If exitFullscreen fails, still try to minimize
        onMinimize();
      });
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

  // Controls area mouse handlers - only show/hide when hovering control bar area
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
    switch (callStatus) {
      case 'INITIATING':
        return isOutgoing ? t('call.calling', 'Calling...') : t('call.incoming', 'Incoming call...');
      case 'RINGING':
        return isOutgoing ? t('call.ringing', 'Ringing...') : t('call.incoming', 'Incoming call...');
      case 'CONNECTING':
        return t('call.connecting', 'Connecting...');
      case 'ACTIVE':
        return formatDuration(callDuration);
      case 'ENDED':
        return t('call.ended', 'Call ended');
      case 'DECLINED':
        return t('call.declined', 'Call declined');
      case 'MISSED':
        return t('call.missed', 'Missed call');
      case 'FAILED':
        return t('call.failed', 'Call failed');
      case 'BUSY':
        return t('call.busy', 'User busy');
      default:
        return '';
    }
  };

  // Determine if we should show video
  const showVideo = callStatus === 'ACTIVE';
  const isConnecting = callStatus === 'CONNECTING';
  const isWaiting = callStatus === 'INITIATING' || callStatus === 'RINGING';
  const isEnded = callStatus === 'ENDED' || callStatus === 'DECLINED' || callStatus === 'MISSED' || callStatus === 'FAILED' || callStatus === 'BUSY';

  // Calculate dialog styles based on responsive mode
  const getDialogStyles = () => {
    if (isFullscreen || responsiveMode === 'small') {
      return undefined; // Full screen uses inset-0
    }
    if (responsiveMode === 'medium') {
      // Centered modal at 90% viewport
      return {
        width: Math.min(windowSize.width * 0.9, 700),
        height: Math.min(windowSize.height * 0.9, 560),
        left: '50%',
        top: '50%',
        transform: 'translate(-50%, -50%)',
      };
    }
    // Large mode - use drag position and resize
    return {
      left: position.x,
      top: position.y,
      width: size.width,
      height: size.height,
    };
  };

  const isEffectivelyFullscreen = isFullscreen || responsiveMode === 'small';

  if (!isOpen) return null;

  // Minimized view - Compact floating bar
  if (isMinimized) {
    return (
      <Portal>
        <div className="fixed bottom-6 right-6 z-50">
          <CallControlsCompact
            isAudioEnabled={isLocalAudioEnabled}
            onToggleAudio={onToggleAudio}
            onEndCall={isWaiting && isOutgoing ? onCancelCall : onEndCall}
            callerName={otherUser.displayName || otherUser.username}
            callDuration={getStatusText()}
            avatarUrl={otherUser.avatarUrl}
            onExpand={onMaximize}
          />
        </div>
      </Portal>
    );
  }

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
          isEffectivelyFullscreen ? 'inset-0' : 'rounded-xl border border-gray-700/50',
          (isDragging || isResizing) && 'select-none'
        )}
        style={getDialogStyles()}
      >
        {/* Resize handles - only in large mode */}
        {responsiveMode === 'large' && !isFullscreen && (
          <ResizeHandles resizeHandleProps={resizeHandleProps} />
        )}

        {/* Header - compact and auto-hide in fullscreen/small mode */}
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
                {/* Header content */}
                <div className="flex items-center gap-3 pl-2 pr-3 py-2">
                  {/* Avatar */}
                  <div className="relative">
                    <Avatar
                      src={otherUser.avatarUrl}
                      alt={otherUser.displayName || otherUser.username}
                      size="sm"
                      className="ring-2 ring-white/20"
                    />
                    <div className="absolute bg-green-500 rounded-full border-2 border-gray-800 -bottom-0.5 -right-0.5 w-2.5 h-2.5" />
                  </div>

                  {/* Name and status */}
                  <div className="flex items-center gap-2">
                    <span className="text-white font-medium text-sm">
                      {otherUser.displayName || otherUser.username}
                    </span>
                    <span className="text-gray-400 text-xs flex items-center gap-1">
                      {call.type === 'VIDEO' ? (
                        <Video className="w-3 h-3" />
                      ) : (
                        <Phone className="w-3 h-3" />
                      )}
                      <span>{getStatusText()}</span>
                    </span>
                  </div>

                  {/* Divider */}
                  <div className="w-px h-5 bg-white/20" />

                  {/* Action buttons */}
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

                {/* Grip pattern inside pill at bottom */}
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
                <Avatar
                  src={otherUser.avatarUrl}
                  alt={otherUser.displayName || otherUser.username}
                  size="md"
                  className="ring-2 ring-gray-700"
                />
                {/* Online indicator */}
                <div className="absolute bg-green-500 rounded-full border-2 border-gray-800 -bottom-0.5 -right-0.5 w-3 h-3" />
              </div>
              <div className="min-w-0">
                <h3 className="text-white font-medium truncate">
                  {otherUser.displayName || otherUser.username}
                </h3>
                <p className="text-gray-400 text-sm flex items-center gap-1.5">
                  {call.type === 'VIDEO' ? (
                    <Video className="w-3.5 h-3.5" />
                  ) : (
                    <Phone className="w-3.5 h-3.5" />
                  )}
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
                  onClick={onEndCall}
                  className="px-6 py-2 bg-red-500/80 hover:bg-red-500 text-white rounded-full text-sm font-medium transition-colors"
                >
                  {t('call.endCall', 'End call')}
                </button>
              </div>
            </div>
          )}

          {/* Video upgrade request */}
          {pendingVideoUpgradeRequest && onRespondToVideoUpgrade && (
            <div className="absolute top-4 left-1/2 transform -translate-x-1/2 z-20">
              <div className="bg-gray-800/95 backdrop-blur-sm rounded-xl shadow-xl p-4 border border-gray-700/50">
                <p className="text-white mb-4">
                  {t('call.videoUpgradeRequest', '{{name}} wants to enable video', {
                    name: otherUser.displayName || otherUser.username,
                  })}
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => onRespondToVideoUpgrade(true)}
                    className="flex-1 py-2.5 bg-blue-500 hover:bg-blue-600 text-white rounded-lg font-medium transition-colors"
                  >
                    {t('call.accept', 'Accept')}
                  </button>
                  <button
                    onClick={() => onRespondToVideoUpgrade(false)}
                    className="flex-1 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-lg font-medium transition-colors"
                  >
                    {t('call.decline', 'Decline')}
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

          {/* Main content */}
          {showVideo ? (
            // Active call with video
            isLocalScreenSharing || isRemoteScreenSharing ? (
              <ScreenShareView
                screenTrack={isLocalScreenSharing ? localScreenTrack : remoteScreenTrack}
                sharerName={
                  isLocalScreenSharing
                    ? currentUser.displayName || currentUser.username
                    : otherUser.displayName || otherUser.username
                }
                isLocal={isLocalScreenSharing}
                localVideoTrack={localVideoTrack}
                localName={currentUser.displayName || currentUser.username}
                localAvatarUrl={currentUser.avatarUrl}
                isLocalMuted={!isLocalAudioEnabled}
                isLocalCameraOff={!isLocalVideoEnabled}
                remoteVideoTrack={isLocalScreenSharing ? remoteVideoTrack : undefined}
                remoteName={isLocalScreenSharing ? otherUser.displayName || otherUser.username : undefined}
                remoteAvatarUrl={otherUser.avatarUrl}
                isRemoteMuted={!isRemoteAudioEnabled}
                isRemoteCameraOff={!isRemoteVideoEnabled}
              />
            ) : (
              <VideoGrid
                localVideoTrack={localVideoTrack}
                localName={currentUser.displayName || currentUser.username}
                localAvatarUrl={currentUser.avatarUrl}
                isLocalMuted={!isLocalAudioEnabled}
                isLocalCameraOff={!isLocalVideoEnabled}
                isLocalSpeaking={isLocalSpeaking}
                remoteVideoTrack={remoteVideoTrack}
                remoteName={otherUser.displayName || otherUser.username}
                remoteAvatarUrl={otherUser.avatarUrl}
                isRemoteMuted={!isRemoteAudioEnabled}
                isRemoteCameraOff={!isRemoteVideoEnabled}
                isRemoteSpeaking={isRemoteSpeaking}
                isFullscreen={isFullscreen}
              />
            )
          ) : isConnecting ? (
            // Connecting state - show animation
            <ConnectingAnimation
              avatarUrl={otherUser.avatarUrl}
              displayName={otherUser.displayName || otherUser.username}
            />
          ) : (
            // Waiting/ended state
            <div className="flex flex-col items-center justify-center h-full bg-gradient-to-b from-gray-900 to-gray-800">
              <div className="relative mb-6">
                {isWaiting && (
                  <div className="absolute inset-0 rounded-full bg-blue-500/20 animate-ping" style={{ transform: 'scale(1.2)' }} />
                )}
                {otherUser.avatarUrl ? (
                  <img
                    src={otherUser.avatarUrl}
                    alt={otherUser.displayName || otherUser.username}
                    className={clsx(
                      'w-28 h-28 rounded-full object-cover relative z-10',
                      isWaiting ? 'ring-4 ring-blue-500/50' : 'ring-4 ring-gray-700'
                    )}
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none';
                      const fallback = (e.target as HTMLImageElement).nextElementSibling as HTMLElement;
                      if (fallback) fallback.style.display = 'flex';
                    }}
                  />
                ) : null}
                <div
                  className={clsx(
                    'w-28 h-28 rounded-full bg-brand-600 items-center justify-center text-white font-bold text-3xl relative z-10',
                    isWaiting ? 'ring-4 ring-blue-500/50' : 'ring-4 ring-gray-700'
                  )}
                  style={{ display: otherUser.avatarUrl ? 'none' : 'flex' }}
                >
                  {(otherUser.displayName || otherUser.username || '?').charAt(0).toUpperCase()}
                </div>
              </div>
              <h2 className="text-white text-xl font-medium mb-2">
                {otherUser.displayName || otherUser.username}
              </h2>
              <p className="text-gray-400 flex items-center gap-2">
                {isWaiting && <Loader2 className="w-4 h-4 animate-spin" />}
                {getStatusText()}
              </p>
            </div>
          )}
        </div>

        {/* Controls - with auto-hide in fullscreen/small mode */}
        {isEffectivelyFullscreen ? (
          <PortalContainerProvider container={dialogEl}>
            <div
              ref={controlsAreaRef}
              className="absolute bottom-0 left-0 right-0 flex justify-center"
              onMouseEnter={handleControlsMouseEnter}
              onMouseLeave={handleControlsMouseLeave}
            >
              {/* Single control bar that slides partially */}
              <div
                className={clsx(
                  'flex flex-col items-center transition-transform duration-300 ease-in-out cursor-pointer',
                  controlsVisible ? 'translate-y-0' : 'translate-y-[60%]'
                )}
                onClick={!controlsVisible ? showControls : undefined}
              >
                {/* Grip pattern at top - always visible */}
                <div className="flex items-center justify-center gap-1 py-2 px-6">
                  <div className="w-1 h-1 rounded-full bg-gray-400/50" />
                  <div className="w-1 h-1 rounded-full bg-gray-400/50" />
                  <div className="w-10 h-1 rounded-full bg-gray-400/60" />
                  <div className="w-1 h-1 rounded-full bg-gray-400/50" />
                  <div className="w-1 h-1 rounded-full bg-gray-400/50" />
                </div>

                {/* Control buttons */}
                <div className="pb-6">
                  {callStatus === 'ACTIVE' || isConnecting ? (
                    <CallControls
                      isAudioEnabled={isLocalAudioEnabled}
                      isVideoEnabled={isLocalVideoEnabled}
                      isScreenSharing={isLocalScreenSharing}
                      isStartingScreenShare={isStartingScreenShare}
                      canToggleVideo={call.type === 'VIDEO'}
                      showScreenShare
                      isConnecting={isConnecting}
                      isReconnecting={isReconnecting}
                      onToggleAudio={onToggleAudio}
                      onToggleVideo={onToggleVideo}
                      onToggleScreenShare={onToggleScreenShare}
                      onEndCall={onEndCall}
                      onRequestVideoUpgrade={onRequestVideoUpgrade}
                      isMirrored={isMirrored}
                      onMirrorToggle={handleMirrorToggle}
                      className="shadow-2xl shadow-black/50"
                    />
                  ) : isEnded ? (
                    <button
                      onClick={onClose}
                      className="px-8 py-3 bg-gray-900/90 hover:bg-gray-800/90 text-white rounded-full font-medium transition-colors shadow-2xl shadow-black/50 backdrop-blur-sm"
                    >
                      {t('call.close', 'Close')}
                    </button>
                  ) : isWaiting && isOutgoing ? (
                    <button
                      onClick={onCancelCall}
                      className="px-8 py-3 bg-red-500 hover:bg-red-600 text-white rounded-full font-medium flex items-center gap-2 transition-colors shadow-2xl shadow-black/50"
                    >
                      <Phone className="w-5 h-5 transform rotate-135" />
                      {t('call.cancel', 'Cancel')}
                    </button>
                  ) : (
                    <CallControls
                      isAudioEnabled={isLocalAudioEnabled}
                      isVideoEnabled={isLocalVideoEnabled}
                      isScreenSharing={isLocalScreenSharing}
                      isStartingScreenShare={isStartingScreenShare}
                      canToggleVideo={call.type === 'VIDEO'}
                      showScreenShare
                      isConnecting={isConnecting}
                      isReconnecting={isReconnecting}
                      onToggleAudio={onToggleAudio}
                      onToggleVideo={onToggleVideo}
                      onToggleScreenShare={onToggleScreenShare}
                      onEndCall={onEndCall}
                      onRequestVideoUpgrade={onRequestVideoUpgrade}
                      isMirrored={isMirrored}
                      onMirrorToggle={handleMirrorToggle}
                      className="shadow-2xl shadow-black/50"
                    />
                  )}
                </div>
              </div>
            </div>
          </PortalContainerProvider>
        ) : (
          /* Normal controls (non-fullscreen) */
          <div className="p-4 bg-gray-800/80 backdrop-blur-sm border-t border-gray-700/50 flex justify-center">
            {callStatus === 'ACTIVE' || isConnecting ? (
              <CallControls
                isAudioEnabled={isLocalAudioEnabled}
                isVideoEnabled={isLocalVideoEnabled}
                isScreenSharing={isLocalScreenSharing}
                isStartingScreenShare={isStartingScreenShare}
                canToggleVideo={call.type === 'VIDEO'}
                showScreenShare
                isConnecting={isConnecting}
                isReconnecting={isReconnecting}
                onToggleAudio={onToggleAudio}
                onToggleVideo={onToggleVideo}
                onToggleScreenShare={onToggleScreenShare}
                onEndCall={onEndCall}
                onRequestVideoUpgrade={onRequestVideoUpgrade}
                isMirrored={isMirrored}
                onMirrorToggle={handleMirrorToggle}
              />
            ) : isEnded ? (
              <button
                onClick={onClose}
                className="px-8 py-3 bg-white/10 hover:bg-white/20 text-white rounded-full font-medium transition-colors"
              >
                {t('call.close', 'Close')}
              </button>
            ) : isWaiting && isOutgoing ? (
              <button
                onClick={onCancelCall}
                className="px-8 py-3 bg-red-500 hover:bg-red-600 text-white rounded-full font-medium flex items-center gap-2 transition-colors"
              >
                <Phone className="w-5 h-5 transform rotate-135" />
                {t('call.cancel', 'Cancel')}
              </button>
            ) : (
              <CallControls
                isAudioEnabled={isLocalAudioEnabled}
                isVideoEnabled={isLocalVideoEnabled}
                isScreenSharing={isLocalScreenSharing}
                isStartingScreenShare={isStartingScreenShare}
                canToggleVideo={call.type === 'VIDEO'}
                showScreenShare
                isConnecting={isConnecting}
                isReconnecting={isReconnecting}
                onToggleAudio={onToggleAudio}
                onToggleVideo={onToggleVideo}
                onToggleScreenShare={onToggleScreenShare}
                onEndCall={onEndCall}
                onRequestVideoUpgrade={onRequestVideoUpgrade}
                isMirrored={isMirrored}
                onMirrorToggle={handleMirrorToggle}
              />
            )}
          </div>
        )}
      </div>
    </Portal>
  );
}
