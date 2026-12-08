import { createContext, useContext } from 'react';
import type { LocationData } from '../api/locationApi';

export interface LiveLocationContextType {
  activeLocations: LocationData[];
  isTracking: boolean;
  startTracking: (locationId: number) => void;
  stopTracking: (locationId: number) => Promise<void>;
  stopAllTracking: () => Promise<void>;
  error: string | null;
}

export const LiveLocationContext = createContext<LiveLocationContextType | undefined>(undefined);

export function useLiveLocation(): LiveLocationContextType {
  const context = useContext(LiveLocationContext);
  if (context === undefined) {
    throw new Error('useLiveLocation must be used within a LiveLocationProvider');
  }
  return context;
}
