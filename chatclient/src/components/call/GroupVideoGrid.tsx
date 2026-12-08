import { useMemo, useRef, useEffect } from 'react';
import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import { VideoTile } from './VideoGrid';
import { ParticipantPanel } from './ParticipantPanel';
import { useAuthStore } from '../../store/authStore';
import type { LocalVideoTrack, RemoteTrack } from 'livekit-client';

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

interface GroupVideoGridProps {
  localVideoTrack?: LocalVideoTrack | null;
  localScreenTrack?: LocalVideoTrack | null;
  isLocalMuted?: boolean;
  isLocalCameraOff?: boolean;
  isLocalSpeaking?: boolean;
  isLocalScreenSharing?: boolean;
  remoteParticipants: Map<string, ParticipantState>;
  isFullscreen?: boolean;
  isMirrored?: boolean;
  // Participant panel
  isParticipantsPanelOpen?: boolean;
  onCloseParticipantsPanel?: () => void;
  // Mute functionality
  canMuteParticipants?: boolean;
  onMuteParticipant?: (userId: number) => void;
  // Reactions
  raisedHands?: string[];
  className?: string;
}

export function GroupVideoGrid({
  localVideoTrack,
  localScreenTrack,
  isLocalMuted = false,
  isLocalCameraOff = true,
  isLocalSpeaking = false,
  isLocalScreenSharing = false,
  remoteParticipants,
  isFullscreen = false,
  isParticipantsPanelOpen = false,
  onCloseParticipantsPanel,
  canMuteParticipants = false,
  onMuteParticipant,
  raisedHands,
  className,
}: GroupVideoGridProps) {
  const currentUser = useAuthStore((state) => state.user);
  const localName = currentUser?.displayName || currentUser?.username || 'You';
  const localAvatarUrl = currentUser?.avatarUrl;

  // Convert remote participants to array
  const remoteParticipantList = useMemo(() => {
    return Array.from(remoteParticipants.entries()).map(([id, state]) => ({
      ...state,
      identity: id,
    }));
  }, [remoteParticipants]);

  // Total participants including self
  const totalParticipants = remoteParticipantList.length + 1;

  // Check if anyone is screen sharing
  const screenSharer = remoteParticipantList.find((p) => p.isScreenSharing);
  const isAnyoneScreenSharing = isLocalScreenSharing || !!screenSharer;
  const screenSharerName = screenSharer?.name || screenSharer?.identity || 'Unknown';

  // Determine grid layout based on participant count
  const getGridClass = () => {
    if (isAnyoneScreenSharing) {
      return 'grid-cols-1'; // Screen share mode - handled separately
    }
    if (totalParticipants === 1) return 'grid-cols-1';
    if (totalParticipants === 2) return 'grid-cols-2';
    if (totalParticipants <= 4) return 'grid-cols-2 grid-rows-2';
    if (totalParticipants <= 6) return 'grid-cols-3 grid-rows-2';
    if (totalParticipants <= 9) return 'grid-cols-3 grid-rows-3';
    return 'grid-cols-4 auto-rows-fr'; // 10+ participants
  };

  // Screen sharing mode
  if (isAnyoneScreenSharing) {
    const screenTrack = isLocalScreenSharing ? localScreenTrack : screenSharer?.screenTrack;
    const sharerName = isLocalScreenSharing ? localName : screenSharerName;

    return (
      <div className={clsx('relative w-full h-full flex', className)}>
        {/* Main screen share view */}
        <div className="flex-1 relative bg-gray-900 min-w-0 min-h-0 overflow-hidden">
          {screenTrack && (
            <ScreenShareTile
              screenTrack={screenTrack as LocalVideoTrack}
              sharerName={sharerName}
              isLocal={isLocalScreenSharing}
            />
          )}
        </div>

        {/* Collapsible participant panel */}
        <div
          className={clsx(
            'transition-all duration-300 ease-in-out overflow-hidden',
            isParticipantsPanelOpen ? 'w-60' : 'w-0'
          )}
        >
          <ParticipantPanel
            isOpen={isParticipantsPanelOpen}
            onClose={onCloseParticipantsPanel || (() => {})}
            localName={localName}
            localAvatarUrl={localAvatarUrl}
            isLocalMuted={isLocalMuted}
            isLocalCameraOff={isLocalCameraOff}
            isLocalSpeaking={isLocalSpeaking}
            remoteParticipants={remoteParticipants}
            canMute={canMuteParticipants}
            onMuteParticipant={onMuteParticipant}
          />
        </div>
      </div>
    );
  }

  // Normal grid mode
  return (
    <div className={clsx('relative w-full h-full flex', className)}>
      {/* Video grid */}
      <div className="flex-1 p-2">
        <div className={clsx('grid gap-2 w-full h-full', getGridClass())}>
          {/* Local video */}
          <VideoTile
            videoTrack={localVideoTrack}
            name={localName}
            avatarUrl={localAvatarUrl}
            isMuted={isLocalMuted}
            isCameraOff={isLocalCameraOff}
            isSpeaking={isLocalSpeaking}
            handPosition={raisedHands ? raisedHands.indexOf(currentUser?.id?.toString() ?? '') + 1 : 0}
            isLocal
            isFullscreen={isFullscreen && totalParticipants === 1}
          />

          {/* Remote participants */}
          {remoteParticipantList.map((participant) => (
            <VideoTile
              key={participant.identity}
              videoTrack={participant.videoTrack as unknown as LocalVideoTrack}
              name={participant.name || participant.identity}
              avatarUrl={participant.avatarUrl}
              isMuted={participant.isMuted}
              isCameraOff={participant.isCameraOff}
              isSpeaking={participant.isSpeaking}
              handPosition={raisedHands ? raisedHands.indexOf(participant.identity) + 1 : 0}
            />
          ))}
        </div>
      </div>

      {/* Collapsible participant panel */}
      <div
        className={clsx(
          'transition-all duration-300 ease-in-out overflow-hidden',
          isParticipantsPanelOpen ? 'w-60' : 'w-0'
        )}
      >
        <ParticipantPanel
          isOpen={isParticipantsPanelOpen}
          onClose={onCloseParticipantsPanel || (() => {})}
          localName={localName}
          localAvatarUrl={localAvatarUrl}
          isLocalMuted={isLocalMuted}
          isLocalCameraOff={isLocalCameraOff}
          isLocalSpeaking={isLocalSpeaking}
          remoteParticipants={remoteParticipants}
          canMute={canMuteParticipants}
          onMuteParticipant={onMuteParticipant}
        />
      </div>
    </div>
  );
}

// Screen share tile component
interface ScreenShareTileProps {
  screenTrack: LocalVideoTrack;
  sharerName: string;
  isLocal: boolean;
}

function ScreenShareTile({ screenTrack, sharerName, isLocal }: ScreenShareTileProps) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);

  // Attach screen track to video element
  useEffect(() => {
    const videoElement = videoRef.current;
    if (!videoElement || !screenTrack) return;

    // Attach track to video element
    screenTrack.attach(videoElement);

    return () => {
      // Cleanup: detach only from this specific element
      screenTrack.detach(videoElement);
    };
  }, [screenTrack]);

  const displayName = isLocal ? `${sharerName} (${t('common.you', 'You')})` : sharerName;

  return (
    <div className="relative w-full h-full bg-gray-900">
      {/* Use absolute positioning to decouple video size from container */}
      <div className="absolute inset-0 flex items-center justify-center">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isLocal}
          className="w-full h-full object-contain"
        />
      </div>
      <div className="absolute bottom-4 left-4 px-3 py-1.5 bg-black/60 rounded-lg text-white text-sm z-10">
        {t('call.sharingScreen', '{{name}} is sharing screen', { name: displayName })}
      </div>
    </div>
  );
}
