import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigation, X, ChevronUp, ChevronDown, Square } from 'lucide-react';
import type { LocationData } from '../../api/locationApi';

interface LiveLocationIndicatorProps {
  activeLocations: LocationData[];
  onStop: (locationId: number) => void;
  onStopAll: () => void;
}

export function LiveLocationIndicator({
  activeLocations,
  onStop,
  onStopAll,
}: LiveLocationIndicatorProps) {
  const { t } = useTranslation();
  const [isExpanded, setIsExpanded] = useState(false);
  const [elapsedTimes, setElapsedTimes] = useState<Record<number, string>>({});

  // Update elapsed times every second
  useEffect(() => {
    const updateElapsed = () => {
      const now = new Date().getTime();
      const newTimes: Record<number, string> = {};

      for (const location of activeLocations) {
        if (location.startedAt) {
          const start = new Date(location.startedAt).getTime();
          const elapsed = Math.floor((now - start) / 1000);
          const minutes = Math.floor(elapsed / 60);
          const seconds = elapsed % 60;
          newTimes[location.locationShareId] = `${minutes}:${seconds.toString().padStart(2, '0')}`;
        }
      }

      setElapsedTimes(newTimes);
    };

    updateElapsed();
    const interval = setInterval(updateElapsed, 1000);

    return () => clearInterval(interval);
  }, [activeLocations]);

  if (activeLocations.length === 0) {
    return null;
  }

  const getRemainingTime = (location: LocationData): string | null => {
    if (!location.expiresAt) return null;

    const now = new Date().getTime();
    const expires = new Date(location.expiresAt).getTime();
    const remaining = Math.max(0, Math.floor((expires - now) / 1000));

    if (remaining === 0) return t('location.expired');

    const minutes = Math.floor(remaining / 60);
    const seconds = remaining % 60;

    if (minutes > 0) {
      return t('location.remainingMinutes', { count: minutes });
    }
    return t('location.remainingSeconds', { count: seconds });
  };

  return (
    <div className="fixed bottom-20 right-4 z-[1000]">
      {/* Main indicator button */}
      <div
        className={`bg-red-500 text-white rounded-full shadow-lg cursor-pointer transition-all duration-300 ${
          isExpanded ? 'rounded-b-none' : ''
        }`}
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center gap-2 px-4 py-2">
          <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
          <Navigation className="w-4 h-4" />
          <span className="text-sm font-medium">
            {activeLocations.length === 1
              ? t('location.sharingLive')
              : t('location.sharingMultiple', { count: activeLocations.length })}
          </span>
          {isExpanded ? (
            <ChevronDown className="w-4 h-4" />
          ) : (
            <ChevronUp className="w-4 h-4" />
          )}
        </div>
      </div>

      {/* Expanded panel */}
      {isExpanded && (
        <div className="bg-white border border-gray-200 border-t-0 rounded-b-xl shadow-lg overflow-hidden">
          <div className="max-h-64 overflow-y-auto">
            {activeLocations.map((location) => (
              <div
                key={location.locationShareId}
                className="flex items-center justify-between px-4 py-3 border-b border-gray-100 last:border-b-0"
              >
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                    <span className="text-sm font-medium text-gray-800">
                      {t('location.liveLocation')}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-xs text-gray-500">
                      {elapsedTimes[location.locationShareId] || '0:00'}
                    </span>
                    {location.durationMinutes && (
                      <span className="text-xs text-gray-400">
                        {getRemainingTime(location)}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onStop(location.locationShareId);
                  }}
                  className="p-2 rounded-lg bg-red-50 text-red-500 hover:bg-red-100 transition-colors"
                  title={t('location.stopSharing')}
                >
                  <Square className="w-4 h-4 fill-current" />
                </button>
              </div>
            ))}
          </div>

          {/* Stop all button */}
          {activeLocations.length > 1 && (
            <div className="px-4 py-2 border-t border-gray-200 bg-gray-50">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onStopAll();
                }}
                className="w-full flex items-center justify-center gap-2 py-2 text-sm font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
                {t('location.stopAll')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
