import { type ReactNode } from 'react';
import { useLiveLocationTracker } from '../hooks/useLiveLocationTracker';
import { LiveLocationContext } from './liveLocationContextValue';

interface LiveLocationProviderProps {
  children: ReactNode;
}

export function LiveLocationProvider({ children }: LiveLocationProviderProps) {
  const {
    activeLocations,
    isTracking,
    startTracking,
    stopTracking,
    stopAllTracking,
    error,
  } = useLiveLocationTracker({ updateInterval: 5000 });

  return (
    <LiveLocationContext.Provider
      value={{
        activeLocations,
        isTracking,
        startTracking,
        stopTracking,
        stopAllTracking,
        error,
      }}
    >
      {children}
    </LiveLocationContext.Provider>
  );
}
