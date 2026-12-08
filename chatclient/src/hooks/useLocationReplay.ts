import { useState, useCallback, useEffect, useRef } from 'react';

interface LocationPoint {
  latitude: number;
  longitude: number;
  recordedAt: string;
}

interface UseLocationReplayOptions {
  points: LocationPoint[];
  autoPlay?: boolean;
}

interface UseLocationReplayReturn {
  currentIndex: number;
  currentPoint: LocationPoint | null;
  isPlaying: boolean;
  playbackSpeed: number;
  play: () => void;
  pause: () => void;
  togglePlayPause: () => void;
  setIndex: (index: number) => void;
  setSpeed: (speed: number) => void;
  reset: () => void;
  isAtStart: boolean;
  isAtEnd: boolean;
}

export function useLocationReplay({
  points,
  autoPlay = false,
}: UseLocationReplayOptions): UseLocationReplayReturn {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(autoPlay);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const intervalRef = useRef<number | null>(null);

  // Calculate interval between points based on actual timestamps
  const getIntervalBetweenPoints = useCallback(
    (fromIndex: number, toIndex: number): number => {
      if (fromIndex >= points.length - 1 || toIndex >= points.length) {
        return 1000;
      }

      const fromTime = new Date(points[fromIndex].recordedAt).getTime();
      const toTime = new Date(points[toIndex].recordedAt).getTime();
      const diff = Math.abs(toTime - fromTime);

      // Scale by playback speed, minimum 50ms, maximum 2000ms
      const scaledInterval = diff / playbackSpeed;
      return Math.min(Math.max(scaledInterval, 50), 2000);
    },
    [points, playbackSpeed]
  );

  // Clear existing interval
  const clearPlaybackInterval = useCallback(() => {
    if (intervalRef.current) {
      clearTimeout(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  // Schedule next point
  const scheduleNextPoint = useCallback(() => {
    if (!isPlaying) return;

    const interval = getIntervalBetweenPoints(currentIndex, currentIndex + 1);

    intervalRef.current = window.setTimeout(() => {
      setCurrentIndex((prev) => {
        if (prev >= points.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, interval);
  }, [isPlaying, currentIndex, points.length, getIntervalBetweenPoints]);

  // Effect to handle playback
  useEffect(() => {
    if (isPlaying && currentIndex < points.length - 1) {
      scheduleNextPoint();
    }

    return clearPlaybackInterval;
  }, [isPlaying, currentIndex, scheduleNextPoint, clearPlaybackInterval, points.length]);

  const play = useCallback(() => {
    if (currentIndex >= points.length - 1) {
      setCurrentIndex(0);
    }
    setIsPlaying(true);
  }, [currentIndex, points.length]);

  const pause = useCallback(() => {
    setIsPlaying(false);
    clearPlaybackInterval();
  }, [clearPlaybackInterval]);

  const togglePlayPause = useCallback(() => {
    if (isPlaying) {
      pause();
    } else {
      play();
    }
  }, [isPlaying, play, pause]);

  const setIndex = useCallback((index: number) => {
    const clampedIndex = Math.max(0, Math.min(index, points.length - 1));
    setCurrentIndex(clampedIndex);
    // Don't stop playing when manually seeking
  }, [points.length]);

  const setSpeed = useCallback((speed: number) => {
    setPlaybackSpeed(speed);
  }, []);

  const reset = useCallback(() => {
    setCurrentIndex(0);
    setIsPlaying(false);
    clearPlaybackInterval();
  }, [clearPlaybackInterval]);

  const currentPoint = points[currentIndex] || null;
  const isAtStart = currentIndex === 0;
  const isAtEnd = currentIndex >= points.length - 1;

  return {
    currentIndex,
    currentPoint,
    isPlaying,
    playbackSpeed,
    play,
    pause,
    togglePlayPause,
    setIndex,
    setSpeed,
    reset,
    isAtStart,
    isAtEnd,
  };
}
