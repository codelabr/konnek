import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Mic, Square, Trash2, Send, Play, Pause } from 'lucide-react';
import { useSettingsStore } from '../../store/settingsStore';
import { Tooltip } from '../common/Tooltip';

type RecordingState = 'idle' | 'recording' | 'preview';

interface AudioRecorderProps {
  onSend: (audioBlob: Blob, duration: number) => void;
  onCancel: () => void;
}

export const AudioRecorder: React.FC<AudioRecorderProps> = ({ onSend, onCancel }) => {
  const { t } = useTranslation();
  const [state, setState] = useState<RecordingState>('idle');
  const [duration, setDuration] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackTime, setPlaybackTime] = useState(0);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [audioLevels, setAudioLevels] = useState<number[]>(new Array(20).fill(0));

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  // Mirrors audioUrl so the unmount cleanup revokes the latest object URL, not the initial null
  const audioUrlRef = useRef<string | null>(null);

  useEffect(() => {
    audioUrlRef.current = audioUrl;
  }, [audioUrl]);

  const maxAudioDurationMinutes = useSettingsStore((state) => state.synced.maxAudioDurationMinutes);
  const audioRecordingQuality = useSettingsStore((state) => state.synced.audioRecordingQuality);
  const maxDuration = maxAudioDurationMinutes * 60; // Convert to seconds

  // Cleanup on unmount: only touch refs here (no state updates on an unmounting component)
  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, []);

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const updateAudioLevels = useCallback(() => {
    const tick = () => {
      if (!analyserRef.current) return;

      const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
      analyserRef.current.getByteFrequencyData(dataArray);

      // Sample 20 frequency bands
      const bands = 20;
      const bandSize = Math.floor(dataArray.length / bands);
      const levels = [];

      for (let i = 0; i < bands; i++) {
        let sum = 0;
        for (let j = 0; j < bandSize; j++) {
          sum += dataArray[i * bandSize + j];
        }
        levels.push((sum / bandSize) / 255);
      }

      setAudioLevels(levels);
      animationRef.current = requestAnimationFrame(tick);
    };
    tick();
  }, []);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: audioRecordingQuality === 'HIGH' ? 48000 : 44100,
        },
      });

      streamRef.current = stream;

      // Setup audio analyser for visualization
      const audioContext = new AudioContext();
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      // Setup MediaRecorder
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';

      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        setAudioBlob(blob);
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);
        setState('preview');

        // Cleanup stream
        stream.getTracks().forEach((track) => track.stop());
        if (animationRef.current) {
          cancelAnimationFrame(animationRef.current);
        }
      };

      mediaRecorder.start(100); // Collect data every 100ms
      setState('recording');
      setDuration(0);
      setPermissionDenied(false);

      // Start timer
      timerRef.current = window.setInterval(() => {
        setDuration((prev) => {
          const newDuration = prev + 1;
          if (newDuration >= maxDuration) {
            stopRecording();
          }
          return newDuration;
        });
      }, 1000);

      // Start visualization
      updateAudioLevels();
    } catch (error) {
      console.error('Error accessing microphone:', error);
      setPermissionDenied(true);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
    }
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
    }
    setAudioLevels(new Array(20).fill(0));
  };

  const handleDelete = () => {
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
    }
    setAudioBlob(null);
    setAudioUrl(null);
    setDuration(0);
    setPlaybackTime(0);
    setIsPlaying(false);
    setState('idle');
    onCancel();
  };

  const handleSend = () => {
    if (audioBlob) {
      onSend(audioBlob, duration);
      handleDelete();
    }
  };

  const togglePlayback = () => {
    if (!audioRef.current || !audioUrl) return;

    if (isPlaying) {
      audioRef.current.pause();
    } else {
      audioRef.current.play();
    }
    setIsPlaying(!isPlaying);
  };

  const handleAudioEnded = () => {
    setIsPlaying(false);
    setPlaybackTime(0);
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
    }
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setPlaybackTime(audioRef.current.currentTime);
    }
  };

  const remainingTime = maxDuration - duration;
  const showWarning = state === 'recording' && remainingTime <= 60;

  // Idle state - show mic button
  if (state === 'idle') {
    if (permissionDenied) {
      return (
        <div className="text-sm text-red-500">
          {t('audioRecorder.microphoneDenied')}
        </div>
      );
    }

    return (
      <Tooltip text={t('audioRecorder.record')}>
        <button
          onClick={startRecording}
          className="p-2 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-700 transition-colors"
        >
          <Mic size={20} />
        </button>
      </Tooltip>
    );
  }

  // Recording state
  if (state === 'recording') {
    return (
      <div className="flex items-center gap-3 bg-gray-50 rounded-lg px-3 py-2 w-full">
        {/* Stop button */}
        <Tooltip text={t('audioRecorder.stop')}>
          <button
            onClick={stopRecording}
            className="p-2 rounded-full bg-red-500 hover:bg-red-600 text-white transition-colors"
          >
            <Square size={16} fill="currentColor" />
          </button>
        </Tooltip>

        {/* Recording indicator */}
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
          <span className={`text-sm font-medium ${showWarning ? 'text-orange-500' : 'text-gray-700'}`}>
            {formatTime(duration)} / {formatTime(maxDuration)}
          </span>
        </div>

        {/* Waveform visualization */}
        <div className="flex-1 flex items-center justify-center gap-0.5 h-8">
          {audioLevels.map((level, index) => (
            <div
              key={index}
              className="w-1 bg-brand-500 rounded-full transition-all duration-75"
              style={{ height: `${Math.max(4, level * 32)}px` }}
            />
          ))}
        </div>

        {/* Warning message */}
        {showWarning && (
          <span className="text-xs text-orange-500 whitespace-nowrap">
            {t('audioRecorder.remaining', { time: formatTime(remainingTime) })}
          </span>
        )}

        {/* Delete button */}
        <Tooltip text={t('audioRecorder.cancel')}>
          <button
            onClick={handleDelete}
            className="p-2 rounded hover:bg-gray-200 text-gray-500 hover:text-red-500 transition-colors"
          >
            <Trash2 size={18} />
          </button>
        </Tooltip>
      </div>
    );
  }

  // Preview state
  return (
    <div className="flex items-center gap-3 bg-gray-50 rounded-lg px-3 py-2 w-full">
      {/* Hidden audio element */}
      <audio
        ref={audioRef}
        src={audioUrl || undefined}
        onEnded={handleAudioEnded}
        onTimeUpdate={handleTimeUpdate}
      />

      {/* Play/Pause button */}
      <Tooltip text={isPlaying ? t('common.pause') : t('common.play')}>
        <button
          onClick={togglePlayback}
          className="p-2 rounded-full bg-brand-500 hover:bg-brand-600 text-white transition-colors"
        >
          {isPlaying ? <Pause size={16} /> : <Play size={16} />}
        </button>
      </Tooltip>

      {/* Progress bar */}
      <div className="flex-1 flex items-center gap-2">
        <div className="flex-1 h-1 bg-gray-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-brand-500 transition-all duration-100"
            style={{ width: `${duration > 0 ? (playbackTime / duration) * 100 : 0}%` }}
          />
        </div>
        <span className="text-sm text-gray-600 w-12 text-right">
          {formatTime(isPlaying ? playbackTime : duration)}
        </span>
      </div>

      {/* Delete button */}
      <Tooltip text={t('audioRecorder.delete')}>
        <button
          onClick={handleDelete}
          className="p-2 rounded hover:bg-gray-200 text-gray-500 hover:text-red-500 transition-colors"
        >
          <Trash2 size={18} />
        </button>
      </Tooltip>

      {/* Send button */}
      <Tooltip text={t('audioRecorder.send')}>
        <button
          onClick={handleSend}
          className="p-2 rounded-full bg-green-500 hover:bg-green-600 text-white transition-colors"
        >
          <Send size={16} />
        </button>
      </Tooltip>
    </div>
  );
};
