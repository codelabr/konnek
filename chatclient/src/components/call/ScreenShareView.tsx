import { useRef, useEffect } from 'react';
import { clsx } from 'clsx';
import { Monitor, MonitorOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { LocalVideoTrack } from 'livekit-client';
import { VideoTile } from './VideoGrid';

interface ScreenShareViewProps {
  screenTrack?: LocalVideoTrack | null;
  sharerName: string;
  isLocal?: boolean;
  localVideoTrack?: LocalVideoTrack | null;
  localName?: string;
  localAvatarUrl?: string;
  isLocalMuted?: boolean;
  isLocalCameraOff?: boolean;
  remoteVideoTrack?: LocalVideoTrack | null;
  remoteName?: string;
  remoteAvatarUrl?: string;
  isRemoteMuted?: boolean;
  isRemoteCameraOff?: boolean;
  className?: string;
}

export function ScreenShareView({
  screenTrack,
  sharerName,
  isLocal = false,
  localVideoTrack,
  localName,
  localAvatarUrl,
  isLocalMuted = false,
  isLocalCameraOff = true,
  remoteVideoTrack,
  remoteName,
  remoteAvatarUrl,
  isRemoteMuted = false,
  isRemoteCameraOff = true,
  className,
}: ScreenShareViewProps) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);

  // Attach screen share track to video element
  useEffect(() => {
    const videoElement = videoRef.current;
    if (!videoElement || !screenTrack) return;

    // Detach from any previous elements first to ensure clean state
    screenTrack.detach();
    screenTrack.attach(videoElement);

    return () => {
      // Use the captured videoElement reference for cleanup
      if (videoElement) {
        screenTrack.detach(videoElement);
      }
    };
  }, [screenTrack]);

  if (!screenTrack) {
    return (
      <div className={clsx('w-full h-full flex items-center justify-center bg-gray-800', className)}>
        <div className="text-center text-gray-400">
          <MonitorOff className="w-16 h-16 mx-auto mb-4" />
          <p>{t('call.screenShareEnded', 'Screen share ended')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={clsx('relative w-full h-full bg-gray-900', className)}>
      {/* Screen share video - main view */}
      <div className="absolute inset-0 flex items-center justify-center">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          className="w-full h-full object-contain"
        />
      </div>

      {/* Screen share indicator */}
      <div className="absolute top-4 left-4 flex items-center gap-2 px-3 py-1.5 bg-blue-500 rounded-full text-white text-sm">
        <Monitor className="w-4 h-4" />
        <span>
          {isLocal
            ? t('call.youAreSharingScreen', 'You are sharing your screen')
            : t('call.userIsSharingScreen', '{{name}} is sharing their screen', { name: sharerName })}
        </span>
      </div>

      {/* Video tiles in corner */}
      <div className="absolute bottom-4 right-4 flex flex-col gap-2 z-10">
        {/* Remote video tile (if not the one sharing) */}
        {remoteName && !isLocal && (
          <VideoTile
            key="remote-video-screenshare-pip"
            videoTrack={remoteVideoTrack}
            name={remoteName}
            avatarUrl={remoteAvatarUrl}
            isMuted={isRemoteMuted}
            isCameraOff={isRemoteCameraOff}
            isMini
          />
        )}

        {/* Local video tile */}
        {localName && (
          <VideoTile
            key="local-video-screenshare-pip"
            videoTrack={localVideoTrack}
            name={localName}
            avatarUrl={localAvatarUrl}
            isMuted={isLocalMuted}
            isCameraOff={isLocalCameraOff}
            isLocal
            isMini
          />
        )}
      </div>
    </div>
  );
}
