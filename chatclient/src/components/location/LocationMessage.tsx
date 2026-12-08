import { useState, useMemo, useEffect, lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { MapPin, Navigation, Clock, CheckCheck } from 'lucide-react';
import type { User } from '../../types';

export interface LocationData {
  latitude: number;
  longitude: number;
  type: 'CURRENT' | 'LIVE';
  status?: 'ACTIVE' | 'ENDED';
  locationShareId?: number;
  startedAt?: string;
  endedAt?: string;
  durationMinutes?: number;
  updatedAt?: string;
}

interface LocationMessageProps {
  location: LocationData;
  sender: User;
  timestamp: string;
  isSent: boolean;
  readByOthers?: boolean;
  hideTimestamp?: boolean;
  onOpenFullMap?: () => void;
}

// Leaflet (~370 KB) is loaded on demand: the map thumbnail and the full map modal are lazy chunks
const LocationMessageMap = lazy(() =>
  import('./LocationMessageMap').then((m) => ({ default: m.LocationMessageMap })),
);
const LocationMapModal = lazy(() =>
  import('./LocationMapModal').then((m) => ({ default: m.LocationMapModal })),
);

export function LocationMessage({
  location,
  sender,
  timestamp,
  isSent,
  readByOthers,
  hideTimestamp = false,
}: LocationMessageProps) {
  const { t } = useTranslation();
  const [isModalOpen, setIsModalOpen] = useState(false);

  const position: [number, number] = [location.latitude, location.longitude];
  const isLive = location.type === 'LIVE';
  const isActive = isLive && location.status === 'ACTIVE';

  // Current time, refreshed by the interval below; drives the relative-time labels
  const [now, setNow] = useState(() => Date.now());

  // Calculate remaining time for active live location
  const remainingTime = useMemo(() => {
    if (!isActive || !location.startedAt || !location.durationMinutes) return null;

    const startTime = new Date(location.startedAt).getTime();
    const endTime = startTime + location.durationMinutes * 60 * 1000;
    const remaining = Math.max(0, endTime - now);

    if (remaining === 0) return null;

    const minutes = Math.floor(remaining / 60000);
    const seconds = Math.floor((remaining % 60000) / 1000);

    if (minutes >= 60) {
      const hours = Math.floor(minutes / 60);
      const mins = minutes % 60;
      return `${hours}:${mins.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }, [isActive, location.startedAt, location.durationMinutes, now]);

  // Parse the updatedAt timestamp once
  const updatedTimestamp = useMemo(() => {
    if (!location.updatedAt) return null;

    let updated: number;
    if (typeof location.updatedAt === 'string') {
      updated = new Date(location.updatedAt).getTime();
    } else if (typeof location.updatedAt === 'number') {
      // If epoch seconds (before year 10000), multiply by 1000
      updated = location.updatedAt < 4000000000000
        ? location.updatedAt * 1000
        : location.updatedAt;
    } else {
      return null;
    }

    if (isNaN(updated) || updated <= 0) return null;
    return updated;
  }, [location.updatedAt]);

  // Smart interval: update frequently for recent times, less for older
  useEffect(() => {
    if (!updatedTimestamp) return;

    const getInterval = () => {
      const diffMs = Date.now() - updatedTimestamp;
      const diffMinutes = diffMs / 60000;

      if (diffMinutes < 60) {
        // Less than 1 hour: update every 30 seconds
        return 30 * 1000;
      } else if (diffMinutes < 24 * 60) {
        // Less than 24 hours: update every 5 minutes
        return 5 * 60 * 1000;
      } else {
        // More than 24 hours: update every 30 minutes
        return 30 * 60 * 1000;
      }
    };

    const interval = setInterval(() => {
      setNow(Date.now());
    }, getInterval());

    return () => clearInterval(interval);
  }, [updatedTimestamp, now]); // Re-setup interval on each tick so the frequency adapts

  // Format "updated X ago" text
  const updatedAgo = useMemo(() => {
    if (!updatedTimestamp) return null;

    const diffSeconds = Math.floor((now - updatedTimestamp) / 1000);

    // Handle negative differences (likely a parsing issue)
    if (diffSeconds < 0) return null;

    // Less than 1 minute
    if (diffSeconds < 60) return t('location.updatedSecondsAgo', { count: diffSeconds });

    const diffMinutes = Math.floor(diffSeconds / 60);
    // Less than 1 hour
    if (diffMinutes < 60) return t('location.updatedMinutesAgo', { count: diffMinutes });

    const diffHours = Math.floor(diffMinutes / 60);
    // Less than 24 hours
    if (diffHours < 24) return t('location.updatedHoursAgo', { count: diffHours });

    const diffDays = Math.floor(diffHours / 24);
    // Less than 7 days
    if (diffDays < 7) return t('location.updatedDaysAgo', { count: diffDays });

    const diffWeeks = Math.floor(diffDays / 7);
    // Less than ~30 days (use weeks)
    if (diffDays < 30) return t('location.updatedWeeksAgo', { count: diffWeeks });

    const diffMonths = Math.floor(diffDays / 30);
    // Less than 12 months
    if (diffMonths < 12) return t('location.updatedMonthsAgo', { count: diffMonths });

    const diffYears = Math.floor(diffDays / 365);
    return t('location.updatedYearsAgo', { count: diffYears });
  }, [updatedTimestamp, now, t]);

  return (
    <>
      <div
        className="cursor-pointer group"
        onClick={() => setIsModalOpen(true)}
      >
        {/* Map thumbnail - 300x200px */}
        {/* isolate creates a new stacking context to contain Leaflet's high z-index */}
        <div className="relative w-[300px] h-[200px] rounded-lg overflow-hidden isolate">
          {/* Fallback has the same fixed 300x200 box, so loading the chunk causes no layout shift */}
          <Suspense fallback={<div className="w-full h-full bg-gray-200 dark:bg-gray-700" />}>
            <LocationMessageMap
              position={position}
              avatarUrl={sender.avatarUrl}
              displayName={sender.displayName}
              isLive={isLive}
              isActive={isActive}
            />
          </Suspense>

          {/* Overlay gradient for better text visibility */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent pointer-events-none" />

          {/* Status bar at bottom */}
          <div className="absolute bottom-0 left-0 right-0 p-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              {isLive ? (
                <>
                  <div className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium ${
                    isActive
                      ? 'bg-red-500 text-white'
                      : 'bg-gray-600 text-white'
                  }`}>
                    {isActive && (
                      <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                    )}
                    <Navigation className="w-3 h-3" />
                    <span>{isActive ? t('location.live') : t('location.ended')}</span>
                  </div>
                  {isActive && remainingTime && (
                    <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-black/50 text-white text-xs">
                      <Clock className="w-3 h-3" />
                      <span>{remainingTime}</span>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-brand-500 text-white text-xs font-medium">
                  <MapPin className="w-3 h-3" />
                  <span>{t('location.currentLocation')}</span>
                </div>
              )}
            </div>
          </div>

          {/* Click to expand hint */}
          <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
            <div className="px-2 py-1 rounded bg-black/50 text-white text-xs">
              {t('location.clickToExpand')}
            </div>
          </div>
        </div>

        {/* Updated time and timestamp */}
        {!hideTimestamp && (
          <div className={`flex items-center justify-between mt-3 px-2 pb-3 text-xs ${
            isSent ? 'text-gray-500' : 'text-gray-400'
          }`}>
            {updatedAgo && (
              <span className="opacity-70">{updatedAgo}</span>
            )}
            <div className={`flex items-center gap-1 ${!updatedAgo ? 'ml-auto' : ''}`}>
              <span className="opacity-70">{timestamp}</span>
              {isSent && (
                <CheckCheck className={`w-4 h-4 text-brand-400 ${readByOthers ? '' : 'opacity-60'}`} />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Full map modal */}
      {isModalOpen && (
        <Suspense fallback={null}>
          <LocationMapModal
            location={location}
            sender={sender}
            onClose={() => setIsModalOpen(false)}
          />
        </Suspense>
      )}
    </>
  );
}
