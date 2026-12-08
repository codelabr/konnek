import { useRef, useEffect } from 'react';
import { clsx } from 'clsx';
import { MicOff, VideoOff, User } from 'lucide-react';
import type { LocalVideoTrack, LocalAudioTrack } from 'livekit-client';

// Animated sound wave bars component
function SpeakingIndicator({ className }: { className?: string }) {
  return (
    <div className={clsx('flex items-end gap-[2px] h-3', className)}>
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="w-[3px] bg-green-400 rounded-full animate-soundwave"
          style={{
            animationDelay: `${i * 0.15}s`,
            height: '40%',
          }}
        />
      ))}
    </div>
  );
}

interface VideoTileProps {
  videoTrack?: LocalVideoTrack | null;
  audioTrack?: LocalAudioTrack | null;
  name: string;
  avatarUrl?: string;
  isMuted?: boolean;
  isCameraOff?: boolean;
  isSpeaking?: boolean;
  handPosition?: number; // 0 = not raised, 1+ = position in queue
  isLocal?: boolean;
  isMini?: boolean;
  isFullscreen?: boolean;
  className?: string;
}

export function VideoTile({
  videoTrack,
  name,
  avatarUrl,
  isMuted = false,
  isCameraOff = true,
  isSpeaking = false,
  handPosition = 0,
  isLocal = false,
  isMini = false,
  isFullscreen = false,
  className,
}: VideoTileProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  // Attach video track to video element
  useEffect(() => {
    const videoElement = videoRef.current;
    if (!videoElement) return;

    if (videoTrack && !isCameraOff) {
      // Detach from any previous elements first to ensure clean state
      videoTrack.detach();
      videoTrack.attach(videoElement);
    } else if (videoElement.srcObject) {
      videoElement.srcObject = null;
    }

    return () => {
      // Use the captured videoElement reference for cleanup
      if (videoTrack && videoElement) {
        videoTrack.detach(videoElement);
      }
    };
  }, [videoTrack, isCameraOff]);

  return (
    <div
      className={clsx(
        'relative overflow-hidden bg-gray-800',
        // Only apply rounded corners for mini tiles, or non-fullscreen main tiles
        (isMini || !isFullscreen) && 'rounded-lg',
        isMini ? 'w-32 h-24' : 'w-full h-full',
        className
      )}
    >
      {/* Video element */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isLocal}
        className={clsx(
          'absolute inset-0 w-full h-full object-cover',
          isCameraOff && 'hidden',
          isLocal && 'transform scale-x-[-1]' // Mirror local video
        )}
      />

      {/* Avatar placeholder when camera is off */}
      {isCameraOff && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-700">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={name}
              className={clsx(
                'rounded-full object-cover',
                isMini ? 'w-12 h-12' : 'w-24 h-24'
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
              'rounded-full bg-gray-600 items-center justify-center',
              isMini ? 'w-12 h-12' : 'w-24 h-24'
            )}
            style={{ display: avatarUrl ? 'none' : 'flex' }}
          >
            <User className={clsx(isMini ? 'w-6 h-6' : 'w-12 h-12', 'text-gray-400')} />
          </div>
        </div>
      )}

      {/* Name label */}
      <div
        className={clsx(
          'absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent',
          isMini ? 'p-1' : 'p-2'
        )}
      >
        <div className="flex items-center gap-1.5">
          {isSpeaking && <SpeakingIndicator className={isMini ? 'h-2.5' : 'h-3'} />}
          <span className={clsx('text-white truncate', isMini ? 'text-xs' : 'text-sm')}>
            {name}
            {isLocal && ' (You)'}
          </span>
          {isMuted && <MicOff className={clsx('text-red-400 flex-shrink-0', isMini ? 'w-3 h-3' : 'w-4 h-4')} />}
        </div>
      </div>

      {/* Hand raised badge with queue position */}
      {handPosition > 0 && (
        <div className="absolute top-2 left-2 flex items-center justify-center
                        w-8 h-8 rounded-lg bg-brand-100 border border-brand-300
                        shadow-lg shadow-brand-500/20
                        animate-[pulse_1.6s_ease-in-out_infinite]">
          <span className="text-base leading-none">✋</span>
          <span className="absolute -bottom-1 -right-1 min-w-[16px] h-[16px] px-0.5
                           flex items-center justify-center rounded-full
                           bg-brand-600 text-white text-[10px] font-extrabold">
            {handPosition}
          </span>
        </div>
      )}

      {/* Camera off indicator in corner */}
      {isCameraOff && !isMini && (
        <div className="absolute top-2 right-2 p-1 rounded bg-black/50">
          <VideoOff className="w-4 h-4 text-white" />
        </div>
      )}
    </div>
  );
}

interface VideoGridProps {
  localVideoTrack?: LocalVideoTrack | null;
  localName: string;
  localAvatarUrl?: string;
  isLocalMuted?: boolean;
  isLocalCameraOff?: boolean;
  isLocalSpeaking?: boolean;
  remoteVideoTrack?: LocalVideoTrack | null;
  remoteName?: string;
  remoteAvatarUrl?: string;
  isRemoteMuted?: boolean;
  isRemoteCameraOff?: boolean;
  isRemoteSpeaking?: boolean;
  isScreenSharing?: boolean;
  isFullscreen?: boolean;
  className?: string;
}

export function VideoGrid({
  localVideoTrack,
  localName,
  localAvatarUrl,
  isLocalMuted = false,
  isLocalCameraOff = true,
  isLocalSpeaking = false,
  remoteVideoTrack,
  remoteName,
  remoteAvatarUrl,
  isRemoteMuted = false,
  isRemoteCameraOff = true,
  isRemoteSpeaking = false,
  isScreenSharing = false,
  isFullscreen = false,
  className,
}: VideoGridProps) {
  // When screen sharing, show screen share as main view with video tiles as small overlays
  if (isScreenSharing) {
    return (
      <div className={clsx('relative w-full h-full', className)}>
        {/* Main remote video (when not sharing screen) or screen share */}
        <div className="absolute inset-0">
          {remoteName && (
            <VideoTile
              key="remote-video-screenshare"
              videoTrack={remoteVideoTrack}
              name={remoteName}
              avatarUrl={remoteAvatarUrl}
              isMuted={isRemoteMuted}
              isCameraOff={isRemoteCameraOff}
              isSpeaking={isRemoteSpeaking}
              isFullscreen={isFullscreen}
            />
          )}
        </div>

        {/* Local video as mini overlay in corner */}
        <div className="absolute bottom-4 right-4 z-10">
          <VideoTile
            key="local-video-screenshare"
            videoTrack={localVideoTrack}
            name={localName}
            avatarUrl={localAvatarUrl}
            isMuted={isLocalMuted}
            isCameraOff={isLocalCameraOff}
            isSpeaking={isLocalSpeaking}
            isLocal
            isMini
          />
        </div>
      </div>
    );
  }

  // For 1-on-1 calls: remote video full screen, local video in corner
  if (remoteName) {
    return (
      <div className={clsx('relative w-full h-full', className)}>
        {/* Main remote video */}
        <div className="absolute inset-0">
          <VideoTile
            key="remote-video-main"
            videoTrack={remoteVideoTrack}
            name={remoteName}
            avatarUrl={remoteAvatarUrl}
            isMuted={isRemoteMuted}
            isCameraOff={isRemoteCameraOff}
            isSpeaking={isRemoteSpeaking}
            isFullscreen={isFullscreen}
          />
        </div>

        {/* Local video as mini overlay in corner */}
        <div className="absolute bottom-4 right-4 z-10">
          <VideoTile
            key="local-video-pip"
            videoTrack={localVideoTrack}
            name={localName}
            avatarUrl={localAvatarUrl}
            isMuted={isLocalMuted}
            isCameraOff={isLocalCameraOff}
            isSpeaking={isLocalSpeaking}
            isLocal
            isMini
          />
        </div>
      </div>
    );
  }

  // Just local video (waiting for remote participant)
  return (
    <div className={clsx('w-full h-full', className)}>
      <VideoTile
        key="local-video-solo"
        videoTrack={localVideoTrack}
        name={localName}
        avatarUrl={localAvatarUrl}
        isMuted={isLocalMuted}
        isCameraOff={isLocalCameraOff}
        isSpeaking={isLocalSpeaking}
        isLocal
        isFullscreen={isFullscreen}
      />
    </div>
  );
}
