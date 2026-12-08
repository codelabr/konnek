import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Play, Pause, Volume2, VolumeX, Maximize, Video } from 'lucide-react';
import axios from 'axios';
import { mediaApi } from '../../api/mediaApi';
import { useSettingsStore } from '../../store/settingsStore';
import { shouldAutoDownload } from '../../utils/autoDownloadUtils';

interface VideoMessageProps {
  mediaId: number;
  filename: string;
  isSent: boolean;
}

export const VideoMessage: React.FC<VideoMessageProps> = ({
  mediaId,
  filename,
  isSent,
}) => {
  const { t } = useTranslation();
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [manualLoadRequested, setManualLoadRequested] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);

  const autoDownloadMedia = useSettingsStore((state) => state.synced?.autoDownloadMedia ?? 'ALWAYS');
  const shouldLoad = shouldAutoDownload(autoDownloadMedia) || manualLoadRequested;
  const isLoading = shouldLoad && !videoUrl && !error;

  useEffect(() => {
    if (!shouldLoad || !mediaId || videoUrl || error) return;

    let cancelled = false;
    axios
      .get(mediaApi.getMediaUrl(mediaId), { withCredentials: true, responseType: 'blob' })
      .then((response) => {
        if (!cancelled) setVideoUrl(URL.createObjectURL(response.data));
      })
      .catch((err) => {
        console.error('Failed to fetch video:', err);
        if (!cancelled) setError(true);
      });

    return () => {
      cancelled = true;
    };
  }, [shouldLoad, mediaId, videoUrl, error]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (videoUrl) {
        URL.revokeObjectURL(videoUrl);
      }
    };
  }, [videoUrl]);

  const handleManualLoad = () => {
    setManualLoadRequested(true);
  };

  const formatTime = (seconds: number): string => {
    if (!seconds || !isFinite(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const togglePlay = () => {
    if (!videoRef.current) return;

    if (isPlaying) {
      videoRef.current.pause();
    } else {
      videoRef.current.play();
    }
    setIsPlaying(!isPlaying);
  };

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    setProgress((videoRef.current.currentTime / videoRef.current.duration) * 100);
  };

  const handleLoadedMetadata = () => {
    if (!videoRef.current) return;
    setDuration(videoRef.current.duration);
  };

  const handleEnded = () => {
    setIsPlaying(false);
    setProgress(0);
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
    }
  };

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!videoRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const percentage = (e.clientX - rect.left) / rect.width;
    videoRef.current.currentTime = percentage * videoRef.current.duration;
  };

  const handleFullscreen = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!videoRef.current) return;
    if (videoRef.current.requestFullscreen) {
      videoRef.current.requestFullscreen();
    }
  };

  if (error) {
    return (
      <div className="w-full min-w-48 h-48 bg-gray-800 flex items-center justify-center">
        <span className="text-gray-400 text-sm">{t('media.videoUnavailable')}</span>
      </div>
    );
  }

  // Show placeholder when auto-download is disabled and not manually requested
  if (!shouldLoad && !videoUrl) {
    return (
      <div
        className={`w-full min-w-48 h-48 flex flex-col items-center justify-center gap-3 cursor-pointer transition-colors ${
          isSent ? 'bg-brand-200 hover:bg-brand-300' : 'bg-gray-200 hover:bg-gray-300'
        }`}
        onClick={handleManualLoad}
      >
        <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
          isSent ? 'bg-brand-300' : 'bg-gray-300'
        }`}>
          <Video className={`w-6 h-6 ${isSent ? 'text-brand-600' : 'text-gray-600'}`} />
        </div>
        <div className="text-center px-4">
          <p className={`text-sm font-medium ${isSent ? 'text-brand-700' : 'text-gray-700'}`}>
            {filename}
          </p>
          <p className={`text-xs mt-1 ${isSent ? 'text-brand-600' : 'text-gray-500'}`}>
            {t('media.tapToLoad')}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative group w-full min-w-48 bg-gray-900">
      {isLoading || !videoUrl ? (
        <div className="w-full h-48 flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <>
          <video
            ref={videoRef}
            src={videoUrl}
            className="w-full max-h-72 object-contain"
            muted={isMuted}
            playsInline
            onTimeUpdate={handleTimeUpdate}
            onLoadedMetadata={handleLoadedMetadata}
            onEnded={handleEnded}
            onClick={togglePlay}
          />

          {/* Play button overlay (when paused) */}
          {!isPlaying && (
            <div
              className="absolute inset-0 flex items-center justify-center cursor-pointer"
              onClick={togglePlay}
            >
              <div className="w-14 h-14 rounded-full bg-black/60 flex items-center justify-center">
                <Play size={28} className="text-white ml-1" />
              </div>
            </div>
          )}

          {/* Controls */}
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-2 opacity-0 group-hover:opacity-100 transition-opacity">
            {/* Progress bar */}
            <div
              className="h-1 bg-white/30 rounded-full mb-2 cursor-pointer"
              onClick={handleProgressClick}
            >
              <div
                className="h-full bg-white rounded-full"
                style={{ width: `${progress}%` }}
              />
            </div>

            {/* Controls row */}
            <div className="flex items-center gap-2">
              <button onClick={togglePlay} className="text-white">
                {isPlaying ? <Pause size={18} /> : <Play size={18} />}
              </button>

              <button onClick={toggleMute} className="text-white">
                {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </button>

              <span className="text-white text-xs flex-1">
                {formatTime(duration ? (progress / 100) * duration : 0)} / {formatTime(duration)}
              </span>

              <button onClick={handleFullscreen} className="text-white">
                <Maximize size={18} />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
