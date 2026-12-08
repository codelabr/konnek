import { useState, useEffect, useCallback, useRef } from 'react';
import { locationApi, type LocationData } from '../api/locationApi';
import { useGeolocation } from './useGeolocation';
import { useAuthStore } from '../store/authStore';
import { getHttpStatus } from '../utils/apiError';

interface UseLiveLocationTrackerOptions {
  updateInterval?: number; // milliseconds, default 5000 (5 seconds)
}

interface UseLiveLocationTrackerReturn {
  activeLocations: LocationData[];
  isTracking: boolean;
  startTracking: (locationId: number) => void;
  stopTracking: (locationId: number) => Promise<void>;
  stopAllTracking: () => Promise<void>;
  error: string | null;
}

export function useLiveLocationTracker(
  options: UseLiveLocationTrackerOptions = {}
): UseLiveLocationTrackerReturn {
  const { updateInterval = 5000 } = options;

  const [activeLocations, setActiveLocations] = useState<LocationData[]>([]);
  const [error, setError] = useState<string | null>(null);
  const intervalRefs = useRef<Map<number, number>>(new Map());
  const { position, startWatching, stopWatching, isWatching } = useGeolocation({
    enableHighAccuracy: true,
  });

  // Use a ref to always have access to the latest position
  // This fixes the stale closure issue with setInterval
  const positionRef = useRef(position);
  useEffect(() => {
    positionRef.current = position;
  }, [position]);

  // Get user from auth store - only load locations when user is available
  const user = useAuthStore((state) => state.user);

  // Start geolocation watching when we have active locations
  useEffect(() => {
    if (activeLocations.length > 0 && !isWatching) {
      startWatching();
    } else if (activeLocations.length === 0 && isWatching) {
      stopWatching();
    }
  }, [activeLocations.length, isWatching, startWatching, stopWatching]);

  const stopTrackingInternal = useCallback((locationId: number) => {
    const intervalId = intervalRefs.current.get(locationId);
    if (intervalId) {
      clearInterval(intervalId);
      intervalRefs.current.delete(locationId);
    }
  }, []);

  const updateLocation = useCallback(async (locationId: number) => {
    // Use ref to get the latest position (fixes stale closure issue with setInterval)
    const currentPosition = positionRef.current;
    if (!currentPosition) return;

    try {
      await locationApi.updateLiveLocation(locationId, {
        latitude: currentPosition.latitude,
        longitude: currentPosition.longitude,
        accuracy: currentPosition.accuracy,
      });
      setError(null);
    } catch (err) {
      console.error('Failed to update location:', err);

      // If location sharing has ended (expired/stopped), remove from active
      const status = getHttpStatus(err);
      if (status === 400 || status === 404) {
        setActiveLocations((prev) => prev.filter((loc) => loc.locationShareId !== locationId));
        stopTrackingInternal(locationId);
      } else {
        setError('Failed to update location');
      }
    }
  }, [stopTrackingInternal]);

  const startTrackingInternal = useCallback((locationId: number) => {
    // Don't start if already tracking
    if (intervalRefs.current.has(locationId)) return;

    // Set up interval for updates
    const intervalId = window.setInterval(() => {
      updateLocation(locationId);
    }, updateInterval);

    intervalRefs.current.set(locationId, intervalId);

    // Send initial update immediately
    updateLocation(locationId);
  }, [updateInterval, updateLocation]);

  // Load active locations only after user is loaded
  useEffect(() => {
    // Don't load until user is authenticated and loaded
    if (!user) return;

    const loadActiveLocations = async () => {
      try {
        const locations = await locationApi.getActiveLiveLocations();
        setActiveLocations(locations);

        // Start tracking for each active location
        for (const location of locations) {
          if (location.isLive && location.status === 'ACTIVE') {
            startTrackingInternal(location.locationShareId);
          }
        }
      } catch (err) {
        console.error('Failed to load active locations:', err);
      }
    };

    loadActiveLocations();

    // Cleanup on unmount
    return () => {
      intervalRefs.current.forEach((intervalId) => {
        clearInterval(intervalId);
      });
      intervalRefs.current.clear();
    };
  }, [user, startTrackingInternal]);

  const startTracking = useCallback((locationId: number) => {
    // Use ref to get the latest position
    const currentPosition = positionRef.current;

    // Add to active locations if not already there
    setActiveLocations((prev) => {
      const exists = prev.some((loc) => loc.locationShareId === locationId);
      if (exists) return prev;
      return [...prev, {
        id: locationId,
        locationShareId: locationId,
        latitude: currentPosition?.latitude || 0,
        longitude: currentPosition?.longitude || 0,
        isLive: true,
        status: 'ACTIVE' as const,
        startedAt: new Date().toISOString(),
      }];
    });

    startTrackingInternal(locationId);
  }, [startTrackingInternal]);

  const stopTracking = useCallback(async (locationId: number) => {
    try {
      await locationApi.stopLiveLocation(locationId);
      setActiveLocations((prev) => prev.filter((loc) => loc.locationShareId !== locationId));
      stopTrackingInternal(locationId);
      setError(null);
    } catch (err) {
      console.error('Failed to stop location sharing:', err);
      setError('Failed to stop location sharing');
    }
  }, [stopTrackingInternal]);

  const stopAllTracking = useCallback(async () => {
    const promises = activeLocations.map((loc) =>
      locationApi.stopLiveLocation(loc.locationShareId).catch((err) => {
        console.error(`Failed to stop location ${loc.locationShareId}:`, err);
      })
    );

    await Promise.all(promises);

    setActiveLocations([]);
    intervalRefs.current.forEach((intervalId) => {
      clearInterval(intervalId);
    });
    intervalRefs.current.clear();
  }, [activeLocations]);

  return {
    activeLocations,
    isTracking: activeLocations.length > 0,
    startTracking,
    stopTracking,
    stopAllTracking,
    error,
  };
}
