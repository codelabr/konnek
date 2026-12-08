import { useState, useCallback, useRef } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  Monitor,
  MonitorOff,
  Volume2,
  VolumeX,
  ChevronUp,
  Loader2,
  Users,
  Smile,
  Hand,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import { Tooltip } from '../common/Tooltip';
import { Avatar } from '../common/Avatar';
import { MicrophoneDropdown } from './MicrophoneDropdown';
import { SpeakerDropdown } from './SpeakerDropdown';
import { CameraDropdown } from './CameraDropdown';
import { useMediaDevices } from '../../hooks/useMediaDevices';

interface CallControlsProps {
  isAudioEnabled: boolean;
  isVideoEnabled: boolean;
  isScreenSharing: boolean;
  isStartingScreenShare?: boolean;
  canToggleVideo?: boolean;
  showEndCall?: boolean;
  showScreenShare?: boolean;
  showParticipants?: boolean;
  isConnecting?: boolean;
  isReconnecting?: boolean;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onToggleScreenShare: () => void;
  onEndCall: () => void;
  onRequestVideoUpgrade?: () => void;
  onSwitchAudioInput?: (deviceId: string) => void;
  onSwitchAudioOutput?: (deviceId: string) => void;
  onSwitchVideoInput?: (deviceId: string) => void;
  isMirrored?: boolean;
  onMirrorToggle?: (mirrored: boolean) => void;
  // Participants panel
  participantCount?: number;
  isParticipantsPanelOpen?: boolean;
  onToggleParticipantsPanel?: () => void;
  // Reactions + hand raise
  onReactPress?: () => void;
  isHandRaised?: boolean;
  onToggleHand?: () => void;
  className?: string;
}

// Split button component for Teams-style controls
interface SplitButtonProps {
  icon: React.ReactNode;
  iconOff?: React.ReactNode;
  isEnabled: boolean;
  disabled?: boolean;
  tooltip: string;
  dropdownTooltip: string;
  onMainClick: () => void;
  onDropdownClick: () => void;
  showRedBackground?: boolean;
  dropdownButtonRef?: React.RefObject<HTMLButtonElement | null>;
}

function SplitButton({
  icon,
  iconOff,
  isEnabled,
  disabled = false,
  tooltip,
  dropdownTooltip,
  onMainClick,
  onDropdownClick,
  showRedBackground = false,
  dropdownButtonRef,
}: SplitButtonProps) {
  const showRed = showRedBackground && !isEnabled;
  const [isHovered, setIsHovered] = useState(false);

  return (
    <div
      className="relative flex items-center"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Combined pill-shaped container */}
      <div
        className={clsx(
          'flex items-center rounded-full transition-colors',
          showRed ? 'bg-red-500/20' : 'bg-white/10',
          isHovered && 'bg-white/15',
          disabled && 'opacity-50 cursor-not-allowed'
        )}
      >
        {/* Main button */}
        <Tooltip text={tooltip}>
          <button
            onClick={onMainClick}
            disabled={disabled}
            className={clsx(
              'flex items-center justify-center w-10 h-10 rounded-l-full transition-colors',
              showRed
                ? 'text-red-400 hover:text-red-300'
                : 'text-white',
              disabled && 'cursor-not-allowed'
            )}
          >
            {isEnabled ? icon : (iconOff || icon)}
          </button>
        </Tooltip>

        {/* Divider - hidden on hover */}
        <div
          className={clsx(
            'w-px h-5 transition-opacity duration-150',
            showRed ? 'bg-red-500/40' : 'bg-white/20',
            isHovered && 'opacity-0'
          )}
        />

        {/* Dropdown button */}
        <Tooltip text={dropdownTooltip}>
          <button
            ref={dropdownButtonRef}
            onClick={onDropdownClick}
            disabled={disabled}
            className={clsx(
              'flex items-center justify-center w-6 h-10 rounded-r-full transition-colors',
              showRed
                ? 'text-red-400 hover:text-red-300'
                : 'text-white/70 hover:text-white',
              disabled && 'cursor-not-allowed'
            )}
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}

// Circular button for simple actions
interface CircularButtonProps {
  icon: React.ReactNode;
  tooltip: string;
  onClick: () => void;
  disabled?: boolean;
  variant?: 'default' | 'danger' | 'active';
  size?: 'sm' | 'md';
}

function CircularButton({
  icon,
  tooltip,
  onClick,
  disabled = false,
  variant = 'default',
  size = 'md',
}: CircularButtonProps) {
  const sizeClasses = size === 'sm' ? 'w-9 h-9' : 'w-11 h-11';

  return (
    <Tooltip text={tooltip}>
      <button
        onClick={onClick}
        disabled={disabled}
        className={clsx(
          'flex items-center justify-center rounded-full transition-all',
          sizeClasses,
          variant === 'danger' && 'bg-red-500 hover:bg-red-600 text-white',
          variant === 'active' && 'bg-blue-500 hover:bg-blue-600 text-white',
          variant === 'default' && 'bg-white/10 hover:bg-white/20 text-white',
          disabled && 'opacity-50 cursor-not-allowed'
        )}
      >
        {icon}
      </button>
    </Tooltip>
  );
}

export function CallControls({
  isAudioEnabled,
  isVideoEnabled,
  isScreenSharing,
  isStartingScreenShare = false,
  canToggleVideo = true,
  showEndCall = true,
  showScreenShare = true,
  showParticipants = false,
  isConnecting = false,
  isReconnecting = false,
  onToggleAudio,
  onToggleVideo,
  onToggleScreenShare,
  onEndCall,
  onRequestVideoUpgrade,
  onSwitchAudioInput,
  onSwitchAudioOutput,
  onSwitchVideoInput,
  isMirrored = true,
  onMirrorToggle,
  participantCount = 0,
  isParticipantsPanelOpen = false,
  onToggleParticipantsPanel,
  onReactPress,
  isHandRaised = false,
  onToggleHand,
  className,
}: CallControlsProps) {
  const { t } = useTranslation();
  const disabled = isConnecting || isReconnecting;

  // Dropdown states
  const [micDropdownOpen, setMicDropdownOpen] = useState(false);
  const [speakerDropdownOpen, setSpeakerDropdownOpen] = useState(false);
  const [cameraDropdownOpen, setCameraDropdownOpen] = useState(false);

  // Refs for dropdown trigger buttons (for precise positioning)
  const micButtonRef = useRef<HTMLButtonElement>(null);
  const speakerButtonRef = useRef<HTMLButtonElement>(null);
  const cameraButtonRef = useRef<HTMLButtonElement>(null);

  // Media devices hook
  const {
    audioInputDevices,
    audioOutputDevices,
    videoInputDevices,
    selectedAudioInput,
    selectedAudioOutput,
    selectedVideoInput,
    setSelectedAudioInput,
    setSelectedAudioOutput,
    setSelectedVideoInput,
    audioInputLevel,
    startAudioInputMonitoring,
    stopAudioInputMonitoring,
    speakerVolume,
    setSpeakerVolume,
    isOutputMuted,
    setOutputMuted,
    testSpeaker,
    isTestingAudio,
  } = useMediaDevices();

  // Handle device selection
  const handleSelectAudioInput = useCallback((deviceId: string) => {
    setSelectedAudioInput(deviceId);
    onSwitchAudioInput?.(deviceId);
  }, [setSelectedAudioInput, onSwitchAudioInput]);

  const handleSelectAudioOutput = useCallback((deviceId: string) => {
    setSelectedAudioOutput(deviceId);
    onSwitchAudioOutput?.(deviceId);
  }, [setSelectedAudioOutput, onSwitchAudioOutput]);

  const handleSelectVideoInput = useCallback((deviceId: string) => {
    setSelectedVideoInput(deviceId);
    onSwitchVideoInput?.(deviceId);
  }, [setSelectedVideoInput, onSwitchVideoInput]);

  // Close other dropdowns when one opens
  const openMicDropdown = useCallback(() => {
    setMicDropdownOpen(true);
    setSpeakerDropdownOpen(false);
    setCameraDropdownOpen(false);
  }, []);

  const openSpeakerDropdown = useCallback(() => {
    setMicDropdownOpen(false);
    setSpeakerDropdownOpen(true);
    setCameraDropdownOpen(false);
  }, []);

  const openCameraDropdown = useCallback(() => {
    setMicDropdownOpen(false);
    setSpeakerDropdownOpen(false);
    setCameraDropdownOpen(true);
  }, []);

  return (
    <div
      className={clsx(
        'inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl',
        'bg-gray-900/80 backdrop-blur-sm',
        className
      )}
    >
      {/* Microphone split button */}
      <div className="relative">
        <SplitButton
          icon={<Mic className="w-5 h-5" />}
          iconOff={<MicOff className="w-5 h-5" />}
          isEnabled={isAudioEnabled}
          disabled={disabled}
          tooltip={isAudioEnabled ? t('call.mute', 'Mute') : t('call.unmute', 'Unmute')}
          dropdownTooltip={t('call.devices.selectMicrophone', 'Select microphone')}
          onMainClick={onToggleAudio}
          onDropdownClick={openMicDropdown}
          showRedBackground
          dropdownButtonRef={micButtonRef}
        />
        <MicrophoneDropdown
          isOpen={micDropdownOpen}
          onClose={() => setMicDropdownOpen(false)}
          devices={audioInputDevices}
          selectedDeviceId={selectedAudioInput}
          onSelectDevice={handleSelectAudioInput}
          audioLevel={audioInputLevel}
          startMonitoring={startAudioInputMonitoring}
          stopMonitoring={stopAudioInputMonitoring}
          triggerRef={micButtonRef}
        />
      </div>

      {/* Speaker split button */}
      <div className="relative">
        <SplitButton
          icon={<Volume2 className="w-5 h-5" />}
          iconOff={<VolumeX className="w-5 h-5" />}
          isEnabled={!isOutputMuted}
          disabled={disabled}
          tooltip={isOutputMuted ? t('call.devices.unmuteSpeaker', 'Unmute speaker') : t('call.devices.muteSpeaker', 'Mute speaker')}
          dropdownTooltip={t('call.devices.selectSpeaker', 'Select speaker')}
          onMainClick={() => setOutputMuted(!isOutputMuted)}
          onDropdownClick={openSpeakerDropdown}
          showRedBackground
          dropdownButtonRef={speakerButtonRef}
        />
        <SpeakerDropdown
          isOpen={speakerDropdownOpen}
          onClose={() => setSpeakerDropdownOpen(false)}
          devices={audioOutputDevices}
          selectedDeviceId={selectedAudioOutput}
          onSelectDevice={handleSelectAudioOutput}
          volume={speakerVolume}
          onVolumeChange={setSpeakerVolume}
          isMuted={isOutputMuted}
          onMuteToggle={setOutputMuted}
          onTestSpeaker={testSpeaker}
          isTestingAudio={isTestingAudio}
          triggerRef={speakerButtonRef}
        />
      </div>

      {/* Camera split button */}
      <div className="relative">
        <SplitButton
          icon={<Video className="w-5 h-5" />}
          iconOff={<VideoOff className="w-5 h-5" />}
          isEnabled={isVideoEnabled}
          disabled={disabled}
          tooltip={
            isVideoEnabled
              ? t('call.stopVideo', 'Stop video')
              : canToggleVideo
              ? t('call.startVideo', 'Start video')
              : onRequestVideoUpgrade
              ? t('call.requestVideo', 'Request video')
              : t('call.startVideo', 'Start video')
          }
          dropdownTooltip={t('call.devices.selectCamera', 'Select camera')}
          onMainClick={
            // If video is already ON, always allow toggling it OFF
            // If video is OFF, check if we can toggle directly or need to request upgrade
            isVideoEnabled
              ? onToggleVideo
              : canToggleVideo
              ? onToggleVideo
              : (onRequestVideoUpgrade || onToggleVideo)
          }
          onDropdownClick={openCameraDropdown}
          dropdownButtonRef={cameraButtonRef}
        />
        <CameraDropdown
          isOpen={cameraDropdownOpen}
          onClose={() => setCameraDropdownOpen(false)}
          devices={videoInputDevices}
          selectedDeviceId={selectedVideoInput}
          onSelectDevice={handleSelectVideoInput}
          isMirrored={isMirrored}
          onMirrorToggle={onMirrorToggle ?? (() => {})}
          triggerRef={cameraButtonRef}
        />
      </div>

      {/* Separator */}
      {showScreenShare && <div className="w-px h-6 bg-white/20 mx-1" />}

      {/* Screen share (circular) */}
      {showScreenShare && (
        <CircularButton
          icon={
            isStartingScreenShare
              ? <Loader2 className="w-5 h-5 animate-spin" />
              : isScreenSharing
              ? <MonitorOff className="w-5 h-5" />
              : <Monitor className="w-5 h-5" />
          }
          tooltip={
            isStartingScreenShare
              ? t('call.startingScreenShare', 'Starting screen share...')
              : isScreenSharing
              ? t('call.stopShare', 'Stop sharing')
              : t('call.shareScreen', 'Share screen')
          }
          onClick={onToggleScreenShare}
          disabled={disabled || isStartingScreenShare}
          variant={isScreenSharing ? 'active' : 'default'}
        />
      )}

      {/* Participants toggle (circular with badge) */}
      {showParticipants && onToggleParticipantsPanel && (
        <div className="relative">
          <CircularButton
            icon={<Users className="w-5 h-5" />}
            tooltip={
              isParticipantsPanelOpen
                ? t('call.hideParticipants', 'Hide participants')
                : t('call.showParticipants', 'Show participants')
            }
            onClick={onToggleParticipantsPanel}
            disabled={disabled}
            variant={isParticipantsPanelOpen ? 'active' : 'default'}
          />
          {/* Participant count badge */}
          {participantCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-brand-500 text-white text-xs font-medium">
              {participantCount > 99 ? '99+' : participantCount}
            </span>
          )}
        </div>
      )}

      {/* Reactions (circular) */}
      {onReactPress && (
        <CircularButton
          icon={<Smile className="w-5 h-5" />}
          tooltip={t('call.sendReaction', 'Send reaction')}
          onClick={onReactPress}
          disabled={disabled}
        />
      )}

      {/* Raise / Lower hand (circular) */}
      {onToggleHand && (
        <CircularButton
          icon={<Hand className="w-5 h-5" />}
          tooltip={isHandRaised ? t('call.lowerHand', 'Lower hand') : t('call.raiseHand', 'Raise hand')}
          onClick={onToggleHand}
          disabled={disabled}
          variant={isHandRaised ? 'active' : 'default'}
        />
      )}

      {/* Separator before end call */}
      {showEndCall && <div className="w-px h-6 bg-white/20 mx-1" />}

      {/* End call (circular, red) */}
      {showEndCall && (
        <CircularButton
          icon={<PhoneOff className="w-5 h-5" />}
          tooltip={t('call.endCall', 'End call')}
          onClick={onEndCall}
          variant="danger"
        />
      )}
    </div>
  );
}

// Compact controls for minimized view
interface CallControlsCompactProps {
  isAudioEnabled: boolean;
  onToggleAudio: () => void;
  onEndCall: () => void;
  callerName: string;
  callDuration: string;
  avatarUrl?: string;
  onExpand: () => void;
  className?: string;
}

export function CallControlsCompact({
  isAudioEnabled,
  onToggleAudio,
  onEndCall,
  callerName,
  callDuration,
  avatarUrl,
  onExpand,
  className,
}: CallControlsCompactProps) {
  const { t } = useTranslation();

  // Handle button clicks without triggering expand
  const handleButtonClick = (e: React.MouseEvent, action: () => void) => {
    e.stopPropagation();
    action();
  };

  return (
    <div
      className={clsx(
        'flex items-center gap-3 px-3 py-2 rounded-full',
        'bg-gray-900/95 backdrop-blur-sm shadow-xl border border-gray-700/50',
        'cursor-pointer hover:bg-gray-800/95 transition-colors',
        className
      )}
      onClick={onExpand}
    >
      {/* Avatar */}
      <Avatar
        src={avatarUrl}
        alt={callerName}
        size="sm"
      />

      {/* Info - clicking here also expands */}
      <div className="flex-1 min-w-0">
        <p className="text-white text-sm font-medium truncate">{callerName}</p>
        <p className="text-gray-400 text-xs">{callDuration}</p>
      </div>

      {/* Quick controls - only buttons stop propagation */}
      <div className="flex items-center gap-1">
        <Tooltip text={isAudioEnabled ? t('call.mute', 'Mute') : t('call.unmute', 'Unmute')}>
          <button
            onClick={(e) => handleButtonClick(e, onToggleAudio)}
            className={clsx(
              'p-2 rounded-full transition-colors',
              isAudioEnabled
                ? 'bg-white/10 hover:bg-white/20 text-white'
                : 'bg-red-500/20 hover:bg-red-500/30 text-red-400'
            )}
          >
            {isAudioEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          </button>
        </Tooltip>

        <Tooltip text={t('call.endCall', 'End call')}>
          <button
            onClick={(e) => handleButtonClick(e, onEndCall)}
            className="p-2 rounded-full bg-red-500 hover:bg-red-600 text-white transition-colors"
          >
            <PhoneOff className="w-4 h-4" />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
