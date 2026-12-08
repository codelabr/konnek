import { useRef, useCallback, useEffect } from 'react';
import type { CallStatus } from '../types/call';
import { soundUrl } from '../utils/soundUrl';

type SoundType = 'ringtone' | 'outgoing' | 'busy' | 'ended' | 'connected';

interface UseCallSoundsOptions {
  enabled?: boolean;
  volume?: number;
}

interface UseCallSoundsReturn {
  playRingtone: () => void;
  playOutgoingTone: () => void;
  playBusyTone: (options?: { loop?: boolean; durationMs?: number; onEnd?: () => void }) => void;
  playEndedTone: () => void;
  playConnectedTone: () => void;
  stopAllSounds: () => void;
  handleCallStatusChange: (status: CallStatus | null, isOutgoing: boolean, onBusyEnd?: () => void) => void;
}

const SOUND_URLS: Record<SoundType, string> = {
  ringtone: soundUrl('ringtone.mp3'),
  outgoing: soundUrl('outgoing.mp3'),
  busy: soundUrl('busy.mp3'),
  ended: soundUrl('ended.wav'),
  connected: soundUrl('connected.wav'),
};

export function useCallSounds(options: UseCallSoundsOptions = {}): UseCallSoundsReturn {
  const { enabled = true, volume = 0.7 } = options;

  const audioRefs = useRef<Map<SoundType, HTMLAudioElement>>(new Map());
  const currentlyPlaying = useRef<SoundType | null>(null);

  // Initialize audio elements
  const getAudio = useCallback((type: SoundType): HTMLAudioElement => {
    let audio = audioRefs.current.get(type);
    if (!audio) {
      audio = new Audio(SOUND_URLS[type]);
      audio.volume = volume;

      // Ringtone and outgoing should loop
      if (type === 'ringtone' || type === 'outgoing') {
        audio.loop = true;
      }

      audioRefs.current.set(type, audio);
    }
    return audio;
  }, [volume]);

  // Play a sound
  const playSound = useCallback((type: SoundType) => {
    if (!enabled) return;

    // Stop any currently playing sound
    if (currentlyPlaying.current) {
      const currentAudio = audioRefs.current.get(currentlyPlaying.current);
      if (currentAudio) {
        currentAudio.pause();
        currentAudio.currentTime = 0;
      }
    }

    const audio = getAudio(type);
    audio.currentTime = 0;

    audio.play().catch((err) => {
      // Browser may block autoplay, which is expected
      console.debug('Sound playback blocked:', err);
    });

    currentlyPlaying.current = type;
  }, [enabled, getAudio]);

  // Track busy tone timeout
  const busyToneTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Stop all sounds
  const stopAllSounds = useCallback(() => {
    // Clear busy tone timeout
    if (busyToneTimeoutRef.current) {
      clearTimeout(busyToneTimeoutRef.current);
      busyToneTimeoutRef.current = null;
    }
    audioRefs.current.forEach((audio) => {
      audio.pause();
      audio.currentTime = 0;
      audio.loop = false;
    });
    currentlyPlaying.current = null;
  }, []);

  // Individual sound methods
  const playRingtone = useCallback(() => playSound('ringtone'), [playSound]);
  const playOutgoingTone = useCallback(() => playSound('outgoing'), [playSound]);
  const playEndedTone = useCallback(() => playSound('ended'), [playSound]);
  const playConnectedTone = useCallback(() => playSound('connected'), [playSound]);

  // Play busy tone with options for looping and duration
  const playBusyTone = useCallback((options?: { loop?: boolean; durationMs?: number; onEnd?: () => void }) => {
    if (!enabled) return;

    // Clear any existing busy tone timeout
    if (busyToneTimeoutRef.current) {
      clearTimeout(busyToneTimeoutRef.current);
      busyToneTimeoutRef.current = null;
    }

    // Stop any currently playing sound
    if (currentlyPlaying.current) {
      const currentAudio = audioRefs.current.get(currentlyPlaying.current);
      if (currentAudio) {
        currentAudio.pause();
        currentAudio.currentTime = 0;
      }
    }

    const audio = getAudio('busy');
    audio.currentTime = 0;
    audio.loop = options?.loop ?? false;

    // Handle end callback for non-looping
    const handleEnded = () => {
      audio.removeEventListener('ended', handleEnded);
      currentlyPlaying.current = null;
      options?.onEnd?.();
    };

    if (!options?.loop) {
      audio.addEventListener('ended', handleEnded);
    }

    audio.play().catch(() => {
      // Browser may block autoplay
    });

    currentlyPlaying.current = 'busy';

    // If looping with duration, stop after duration
    if (options?.loop && options?.durationMs) {
      busyToneTimeoutRef.current = setTimeout(() => {
        audio.pause();
        audio.currentTime = 0;
        audio.loop = false;
        currentlyPlaying.current = null;
        options?.onEnd?.();
      }, options.durationMs);
    }
  }, [enabled, getAudio]);

  // Handle call status changes
  const handleCallStatusChange = useCallback((status: CallStatus | null, isOutgoing: boolean, onBusyEnd?: () => void) => {
    switch (status) {
      case 'RINGING':
        if (isOutgoing) {
          playOutgoingTone();
        } else {
          playRingtone();
        }
        break;

      case 'CONNECTING':
      case 'ACTIVE':
        stopAllSounds();
        if (status === 'ACTIVE') {
          playConnectedTone();
        }
        break;

      case 'BUSY':
      case 'DECLINED':
        // Play busy tone looping for 3 seconds, then trigger callback
        stopAllSounds();
        playBusyTone({ loop: true, durationMs: 3000, onEnd: onBusyEnd });
        break;

      case 'MISSED':
      case 'FAILED':
        // Play busy tone once, then trigger callback
        stopAllSounds();
        playBusyTone({ loop: false, onEnd: onBusyEnd });
        break;

      case 'ENDED':
        stopAllSounds();
        playEndedTone();
        break;

      case null:
        stopAllSounds();
        break;

      default:
        break;
    }
  }, [playRingtone, playOutgoingTone, playBusyTone, playEndedTone, playConnectedTone, stopAllSounds]);

  // Update volume when it changes
  useEffect(() => {
    audioRefs.current.forEach((audio) => {
      audio.volume = volume;
    });
  }, [volume]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      // Clear busy tone timeout
      if (busyToneTimeoutRef.current) {
        clearTimeout(busyToneTimeoutRef.current);
      }
      audioRefs.current.forEach((audio) => {
        audio.pause();
        audio.src = '';
      });
      audioRefs.current.clear();
    };
  }, []);

  return {
    playRingtone,
    playOutgoingTone,
    playBusyTone,
    playEndedTone,
    playConnectedTone,
    stopAllSounds,
    handleCallStatusChange,
  };
}
