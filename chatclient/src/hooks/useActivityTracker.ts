import { useEffect, useRef, useCallback } from 'react';

const ACTIVITY_EVENTS = [
  'mousedown',
  'mousemove',
  'keydown',
  'scroll',
  'touchstart',
  'click',
  'focus',
] as const;

// Throttle time for activity updates (don't update more than once per second)
const THROTTLE_MS = 1000;

interface UseActivityTrackerOptions {
  onActivityChange?: (isActive: boolean) => void;
  idleThreshold?: number; // milliseconds before considered idle (default: 5 minutes)
}

interface UseActivityTrackerReturn {
  isActive: boolean;
  lastActivityTime: number;
  getIsActive: () => boolean;
}

export function useActivityTracker(
  options: UseActivityTrackerOptions = {}
): UseActivityTrackerReturn {
  const { onActivityChange, idleThreshold = 5 * 60 * 1000 } = options;

  const lastActivityTimeRef = useRef<number>(Date.now());
  const isActiveRef = useRef<boolean>(true);
  const lastUpdateRef = useRef<number>(0);

  const updateActivity = useCallback(() => {
    const now = Date.now();

    // Throttle updates
    if (now - lastUpdateRef.current < THROTTLE_MS) {
      return;
    }
    lastUpdateRef.current = now;

    const wasActive = isActiveRef.current;
    lastActivityTimeRef.current = now;
    isActiveRef.current = true;

    if (!wasActive && onActivityChange) {
      onActivityChange(true);
    }
  }, [onActivityChange]);

  const checkIdleStatus = useCallback(() => {
    const now = Date.now();
    const timeSinceActivity = now - lastActivityTimeRef.current;
    const shouldBeActive = timeSinceActivity < idleThreshold;

    if (isActiveRef.current !== shouldBeActive) {
      isActiveRef.current = shouldBeActive;
      if (onActivityChange) {
        onActivityChange(shouldBeActive);
      }
    }
  }, [idleThreshold, onActivityChange]);

  const getIsActive = useCallback(() => {
    const now = Date.now();
    const timeSinceActivity = now - lastActivityTimeRef.current;
    return timeSinceActivity < idleThreshold;
  }, [idleThreshold]);

  useEffect(() => {
    // Add event listeners for activity detection
    ACTIVITY_EVENTS.forEach((event) => {
      window.addEventListener(event, updateActivity, { passive: true });
    });

    // Check idle status periodically
    const intervalId = setInterval(checkIdleStatus, 30000); // Check every 30 seconds

    // Initial activity
    updateActivity();

    return () => {
      ACTIVITY_EVENTS.forEach((event) => {
        window.removeEventListener(event, updateActivity);
      });
      clearInterval(intervalId);
    };
  }, [updateActivity, checkIdleStatus]);

  return {
    isActive: isActiveRef.current,
    lastActivityTime: lastActivityTimeRef.current,
    getIsActive,
  };
}
