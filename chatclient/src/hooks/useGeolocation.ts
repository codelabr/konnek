import { useState, useCallback, useEffect, useRef } from 'react';

export interface GeolocationPosition {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
}

export interface GeolocationError {
  code: number;
  message: string;
}

interface UseGeolocationOptions {
  enableHighAccuracy?: boolean;
  timeout?: number;
  maximumAge?: number;
}

interface UseGeolocationReturn {
  position: GeolocationPosition | null;
  error: GeolocationError | null;
  isLoading: boolean;
  isWatching: boolean;
  getCurrentPosition: () => Promise<GeolocationPosition>;
  startWatching: (onUpdate?: (position: GeolocationPosition) => void) => void;
  stopWatching: () => void;
  clearError: () => void;
  isSupported: boolean;
}

const defaultOptions: UseGeolocationOptions = {
  enableHighAccuracy: false, // Set to false for faster response, true for GPS accuracy
  timeout: 30000, // Increased to 30 seconds
  maximumAge: 60000, // Allow cached position up to 1 minute old
};

export function useGeolocation(options: UseGeolocationOptions = {}): UseGeolocationReturn {
  const [position, setPosition] = useState<GeolocationPosition | null>(null);
  const [error, setError] = useState<GeolocationError | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isWatching, setIsWatching] = useState(false);

  const watchIdRef = useRef<number | null>(null);
  const onUpdateCallbackRef = useRef<((position: GeolocationPosition) => void) | null>(null);

  const isSupported = typeof navigator !== 'undefined' && 'geolocation' in navigator;

  const mergedOptions = { ...defaultOptions, ...options };

  const parsePosition = (geoPosition: globalThis.GeolocationPosition): GeolocationPosition => ({
    latitude: geoPosition.coords.latitude,
    longitude: geoPosition.coords.longitude,
    accuracy: geoPosition.coords.accuracy,
    timestamp: geoPosition.timestamp,
  });

  const parseError = (geoError: GeolocationPositionError): GeolocationError => ({
    code: geoError.code,
    message: geoError.message || getErrorMessage(geoError.code),
  });

  const getErrorMessage = (code: number): string => {
    switch (code) {
      case 1:
        return 'Permission denied. Please allow location access.';
      case 2:
        return 'Position unavailable. Please check your device settings.';
      case 3:
        return 'Request timeout. Please try again.';
      default:
        return 'An unknown error occurred.';
    }
  };

  const getCurrentPosition = useCallback((): Promise<GeolocationPosition> => {
    return new Promise((resolve, reject) => {
      if (!isSupported) {
        const error: GeolocationError = {
          code: 0,
          message: 'Geolocation is not supported by this browser.',
        };
        setError(error);
        reject(error);
        return;
      }

      setIsLoading(true);
      setError(null);

      navigator.geolocation.getCurrentPosition(
        (geoPosition) => {
          const pos = parsePosition(geoPosition);
          setPosition(pos);
          setIsLoading(false);
          resolve(pos);
        },
        (geoError) => {
          const err = parseError(geoError);
          setError(err);
          setIsLoading(false);
          reject(err);
        },
        mergedOptions
      );
    });
  }, [isSupported, mergedOptions]);

  const startWatching = useCallback((onUpdate?: (position: GeolocationPosition) => void) => {
    if (!isSupported) {
      setError({
        code: 0,
        message: 'Geolocation is not supported by this browser.',
      });
      return;
    }

    if (watchIdRef.current !== null) {
      return; // Already watching
    }

    onUpdateCallbackRef.current = onUpdate || null;
    setIsWatching(true);
    setError(null);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (geoPosition) => {
        const pos = parsePosition(geoPosition);
        setPosition(pos);
        if (onUpdateCallbackRef.current) {
          onUpdateCallbackRef.current(pos);
        }
      },
      (geoError) => {
        const err = parseError(geoError);
        setError(err);
      },
      mergedOptions
    );
  }, [isSupported, mergedOptions]);

  const stopWatching = useCallback(() => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
      onUpdateCallbackRef.current = null;
      setIsWatching(false);
    }
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  return {
    position,
    error,
    isLoading,
    isWatching,
    getCurrentPosition,
    startWatching,
    stopWatching,
    clearError,
    isSupported,
  };
}
