import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Play, Pause, Music } from 'lucide-react';
import axios from 'axios';
import { mediaApi } from '../../api/mediaApi';
import { useSettingsStore } from '../../store/settingsStore';
import { shouldAutoDownload } from '../../utils/autoDownloadUtils';

interface AudioMessageProps {
  mediaId: number;
  duration: number;
  mimeType?: string;
  isSent: boolean;
  onAudioStateChange?: (state: { analyserNode: AnalyserNode | null; isPlaying: boolean }) => void;
}

export const AudioMessage: React.FC<AudioMessageProps> = ({
  mediaId,
  duration,
  isSent,
  onAudioStateChange,
}) => {
  const { t } = useTranslation();
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(duration);
  const [isStartingPlayback, setIsStartingPlayback] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [manualLoadRequested, setManualLoadRequested] = useState(false);

  const autoDownloadMedia = useSettingsStore((state) => state.synced?.autoDownloadMedia ?? 'ALWAYS');
  const shouldLoad = shouldAutoDownload(autoDownloadMedia) || manualLoadRequested;
  const isLoading = (shouldLoad && !blobUrl && !error) || isStartingPlayback;

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserNodeRef = useRef<AnalyserNode | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);

  const formatTime = (seconds: number): string => {
    // Handle invalid values
    if (!seconds || !isFinite(seconds) || isNaN(seconds)) {
      return '0:00';
    }
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Fetch audio when shouldLoad is true
  useEffect(() => {
    if (!shouldLoad || !mediaId || blobUrl || error) return;

    let cancelled = false;
    axios
      .get(mediaApi.getMediaUrl(mediaId), { withCredentials: true, responseType: 'blob' })
      .then((response) => {
        if (!cancelled) setBlobUrl(URL.createObjectURL(response.data));
      })
      .catch((err) => {
        console.error('Failed to fetch audio:', err);
        if (!cancelled) setError('Failed to load audio');
      });

    return () => {
      cancelled = true;
    };
  }, [shouldLoad, mediaId, blobUrl, error]);

  // Setup audio element when blob URL is ready
  useEffect(() => {
    if (!blobUrl) return;

    const audio = new Audio(blobUrl);
    audio.crossOrigin = 'anonymous';
    audioRef.current = audio;

    audio.addEventListener('loadedmetadata', () => {
      if (audio.duration && isFinite(audio.duration) && !isNaN(audio.duration)) {
        setAudioDuration(audio.duration);
      } else if (duration > 0) {
        // Fallback to prop duration
        setAudioDuration(duration);
      }
    });

    audio.addEventListener('timeupdate', () => {
      setCurrentTime(audio.currentTime);
    });

    audio.addEventListener('ended', () => {
      setIsPlaying(false);
      setCurrentTime(0);
      audio.currentTime = 0;
    });

    // Setup Web Audio API for visualization
    const setupAudioContext = () => {
      if (audioContextRef.current) return; // Already setup

      try {
        const audioContext = new (window.AudioContext || (window as typeof window & { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
        audioContextRef.current = audioContext;

        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.8;
        analyserNodeRef.current = analyser;

        const source = audioContext.createMediaElementSource(audio);
        sourceNodeRef.current = source;

        source.connect(analyser);
        analyser.connect(audioContext.destination);

        // Notify parent about analyser node
        onAudioStateChange?.({ analyserNode: analyser, isPlaying: false });
      } catch (err) {
        console.error('Failed to setup audio context:', err);
      }
    };

    // Setup audio context on first user interaction (to comply with autoplay policy)
    audio.addEventListener('play', setupAudioContext, { once: true });

    return () => {
      audio.pause();
      audio.src = '';
      URL.revokeObjectURL(blobUrl);

      // Cleanup audio context
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close();
      }
      audioContextRef.current = null;
      analyserNodeRef.current = null;
      sourceNodeRef.current = null;
    };
  }, [blobUrl, duration, onAudioStateChange]);

  // Notify parent when playing state changes
  useEffect(() => {
    if (analyserNodeRef.current) {
      onAudioStateChange?.({ analyserNode: analyserNodeRef.current, isPlaying });
    }
  }, [isPlaying, onAudioStateChange]);

  const togglePlayback = async () => {
    if (!audioRef.current) return;

    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      setIsStartingPlayback(true);
      try {
        await audioRef.current.play();
        setIsPlaying(true);
      } catch (err) {
        console.error('Failed to play audio:', err);
        setError('Failed to play audio');
      }
      setIsStartingPlayback(false);
    }
  };

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!audioRef.current || !progressRef.current) return;

    const rect = progressRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const percentage = clickX / rect.width;
    const newTime = percentage * audioDuration;

    audioRef.current.currentTime = newTime;
    setCurrentTime(newTime);
  };

  const progress = audioDuration > 0 ? (currentTime / audioDuration) * 100 : 0;

  const handleManualLoad = () => {
    setManualLoadRequested(true);
  };

  if (error || !mediaId) {
    return (
      <div className="flex items-center gap-2 text-sm opacity-70">
        <span>{t('media.audioUnavailable')}</span>
      </div>
    );
  }

  // Show placeholder when auto-download is disabled and not manually requested
  if (!shouldLoad && !blobUrl) {
    return (
      <div
        className={`flex items-center gap-3 min-w-[200px] cursor-pointer transition-colors ${
          isSent ? 'hover:bg-brand-200/50' : 'hover:bg-gray-200/50'
        } rounded-lg p-2 -m-2`}
        onClick={handleManualLoad}
      >
        <div className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${
          isSent ? 'bg-brand-300' : 'bg-gray-300'
        }`}>
          <Music size={18} className={isSent ? 'text-brand-600' : 'text-gray-600'} />
        </div>
        <div className="flex-1 flex flex-col gap-1">
          <div className={`text-sm font-medium ${isSent ? 'text-brand-700' : 'text-gray-700'}`}>
            {t('media.audio')}
          </div>
          <div className={`text-xs ${isSent ? 'text-brand-600' : 'text-gray-500'}`}>
            {formatTime(duration)} · {t('media.tapToLoad')}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 min-w-[200px]">
      {/* Play/Pause button */}
      <button
        onClick={togglePlayback}
        disabled={isLoading}
        className={
          'flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center transition-colors ' +
          (isSent
            ? 'bg-brand-500 hover:bg-brand-600 text-white'
            : 'bg-gray-200 hover:bg-gray-300 text-gray-700')
        }
      >
        {isLoading ? (
          <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
        ) : isPlaying ? (
          <Pause size={18} />
        ) : (
          <Play size={18} className="ml-0.5" />
        )}
      </button>

      {/* Progress bar and time */}
      <div className="flex-1 flex flex-col gap-1">
        {/* Progress bar */}
        <div
          ref={progressRef}
          onClick={handleProgressClick}
          className={
            'h-1.5 rounded-full cursor-pointer ' +
            (isSent ? 'bg-brand-200' : 'bg-gray-300')
          }
        >
          <div
            className={
              'h-full rounded-full transition-all duration-100 ' +
              (isSent ? 'bg-brand-500' : 'bg-brand-500')
            }
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Time display */}
        <div
          className={
            'text-xs ' + (isSent ? 'text-gray-500' : 'text-gray-500')
          }
        >
          {formatTime(isPlaying ? currentTime : 0)} / {formatTime(audioDuration > 0 ? audioDuration : duration)}
        </div>
      </div>
    </div>
  );
};
