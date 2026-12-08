import { useState, useEffect, useCallback, useMemo } from 'react';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import { MAP_TILE_URL, MAP_TILE_ATTRIBUTION } from '../../utils/mapTiles';
import { useTranslation } from 'react-i18next';
import { X, Navigation, MapPin, Clock, ExternalLink, History } from 'lucide-react';
import type { User } from '../../types';
import type { LocationData } from './LocationMessage';
import { Avatar } from '../common/Avatar';
import { DraggableDialog } from '../common/DraggableDialog';
import { LocationPath } from './LocationPath';
import { LocationReplayControls } from './LocationReplayControls';
import { AvatarMarker } from './AvatarMarker';
import { useLocationReplay } from '../../hooks/useLocationReplay';
import { locationApi, type LocationPoint } from '../../api/locationApi';

interface LocationMapModalProps {
  location: LocationData;
  sender: User;
  onClose: () => void;
}

// Component to fit bounds when modal opens
function MapFitter({ position }: { position: [number, number] }) {
  const map = useMap();

  useEffect(() => {
    map.setView(position, 16);
  }, [map, position]);

  return null;
}

export function LocationMapModal({
  location,
  sender,
  onClose,
}: LocationMapModalProps) {
  const { t } = useTranslation();
  const [points, setPoints] = useState<LocationPoint[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [showReplay, setShowReplay] = useState(false);

  const isLive = location.type === 'LIVE';
  const isActive = isLive && location.status === 'ACTIVE';
  const hasHistory = isLive && location.locationShareId;

  // Load location history for live locations
  useEffect(() => {
    const loadHistory = async () => {
      if (!hasHistory || !location.locationShareId) return;

      setIsLoadingHistory(true);
      try {
        const data = await locationApi.getLocation(location.locationShareId);
        if (data.points && data.points.length > 0) {
          setPoints(data.points);
        }
      } catch (error) {
        console.error('Failed to load location history:', error);
      } finally {
        setIsLoadingHistory(false);
      }
    };

    loadHistory();
  }, [hasHistory, location.locationShareId]);

  // Replay hook
  const {
    currentIndex,
    currentPoint,
    isPlaying,
    playbackSpeed,
    togglePlayPause,
    setIndex,
    setSpeed,
  } = useLocationReplay({ points });

  // Current position to display on map
  const displayPosition: [number, number] = useMemo(() => {
    if (showReplay && currentPoint) {
      return [currentPoint.latitude, currentPoint.longitude];
    }
    return [location.latitude, location.longitude];
  }, [showReplay, currentPoint, location.latitude, location.longitude]);

  // Open in external map app
  const handleOpenExternal = useCallback(() => {
    const url = `https://www.openstreetmap.org/?mlat=${location.latitude}&mlon=${location.longitude}#map=17/${location.latitude}/${location.longitude}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }, [location.latitude, location.longitude]);

  // Custom header content
  const headerContent = (
    <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 bg-gray-50">
      <div className="flex items-center gap-3">
        <Avatar
          src={sender.avatarUrl}
          alt={sender.displayName}
          size="sm"
        />
        <div>
          <h3 className="text-sm font-medium text-gray-900 select-none">
            {t('location.sharedBy', { name: sender.displayName })}
          </h3>
          <div className="flex items-center gap-2 mt-0.5">
            {isLive ? (
              <div className={`flex items-center gap-1 text-xs ${
                isActive ? 'text-red-600' : 'text-gray-500'
              }`}>
                {isActive && (
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                )}
                <Navigation className="w-3 h-3" />
                <span>{isActive ? t('location.liveLocation') : t('location.liveLocationEnded')}</span>
              </div>
            ) : (
              <div className="flex items-center gap-1 text-xs text-brand-600">
                <MapPin className="w-3 h-3" />
                <span>{t('location.currentLocation')}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {/* History/Replay button for live locations */}
        {hasHistory && points.length > 1 && (
          <button
            onClick={() => setShowReplay(!showReplay)}
            className={`p-2 rounded-lg transition-colors ${
              showReplay
                ? 'bg-brand-100 text-brand-600'
                : 'hover:bg-gray-200 text-gray-600'
            }`}
            title={t('location.replay.viewHistory')}
          >
            <History className="w-5 h-5" />
          </button>
        )}
        <button
          onClick={handleOpenExternal}
          className="p-2 rounded-lg hover:bg-gray-200 text-gray-600 transition-colors"
          title={t('location.openInMaps')}
        >
          <ExternalLink className="w-5 h-5" />
        </button>
        <button
          onClick={onClose}
          className="p-2 rounded-lg hover:bg-gray-200 text-gray-600 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
    </div>
  );

  // Footer content
  const footerContent = (
    <div className="flex items-center justify-between w-full text-sm text-gray-600">
      <span>
        {displayPosition[0].toFixed(6)}, {displayPosition[1].toFixed(6)}
      </span>
      {showReplay && currentPoint ? (
        <span className="text-gray-400">
          {new Date(currentPoint.recordedAt).toLocaleTimeString()}
        </span>
      ) : location.updatedAt ? (
        <span className="text-gray-400">
          {t('location.lastUpdated', {
            time: new Date(location.updatedAt).toLocaleTimeString(),
          })}
        </span>
      ) : null}
    </div>
  );

  return (
    <DraggableDialog
      open={true}
      onClose={onClose}
      renderHeader={headerContent}
      footer={footerContent}
      width="max-w-3xl"
      minWidth="min-w-[500px]"
      height="max-h-[90vh]"
      noPadding
      zIndex="z-[2000]"
      className="overflow-hidden"
    >
      {/* Map - isolate contains Leaflet's high z-index */}
      <div className="relative isolate" style={{ minHeight: '400px', height: '100%' }}>
        <MapContainer
          center={displayPosition}
          zoom={16}
          scrollWheelZoom={true}
          className="w-full h-full"
          style={{ width: '100%', height: '100%', minHeight: '400px' }}
        >
          <TileLayer
            url={MAP_TILE_URL}
            attribution={MAP_TILE_ATTRIBUTION}
          />
          {/* Path visualization for live locations */}
          {showReplay && points.length > 1 && (
            <LocationPath
              points={points}
              showPoints={true}
              currentPointIndex={currentIndex}
            />
          )}
          <AvatarMarker
            position={displayPosition}
            avatarUrl={sender.avatarUrl}
            displayName={sender.displayName}
            isLive={isLive}
            isActive={isActive}
          />
          <MapFitter position={displayPosition} />
        </MapContainer>

        {/* Live status overlay */}
        {isLive && isActive && location.durationMinutes && location.startedAt && (
          <div className="absolute top-4 left-4 z-[1000]">
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white shadow-lg border border-gray-200">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span className="text-sm font-medium text-gray-900">
                {t('location.live')}
              </span>
              <div className="flex items-center gap-1 text-sm text-gray-600">
                <Clock className="w-4 h-4" />
                <LiveCountdown
                  startedAt={location.startedAt}
                  durationMinutes={location.durationMinutes}
                />
              </div>
            </div>
          </div>
        )}

        {/* Replay controls overlay */}
        {showReplay && points.length > 1 && (
          <div className="absolute bottom-4 left-4 right-4 z-[1000]">
            <LocationReplayControls
              points={points}
              currentIndex={currentIndex}
              onIndexChange={setIndex}
              isPlaying={isPlaying}
              onPlayPause={togglePlayPause}
              playbackSpeed={playbackSpeed}
              onSpeedChange={setSpeed}
            />
          </div>
        )}

        {/* Loading history indicator */}
        {isLoadingHistory && (
          <div className="absolute top-4 right-4 z-[1000]">
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white shadow-lg border border-gray-200">
              <div className="w-4 h-4 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" />
              <span className="text-sm text-gray-600">{t('location.replay.loadingHistory')}</span>
            </div>
          </div>
        )}
      </div>
    </DraggableDialog>
  );
}

// Live countdown component
function LiveCountdown({
  startedAt,
  durationMinutes,
}: {
  startedAt: string;
  durationMinutes: number;
}) {
  const [now, setNow] = useState(() => Date.now());

  // Update every second
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const startTime = new Date(startedAt).getTime();
  const endTime = startTime + durationMinutes * 60 * 1000;
  const remaining = Math.max(0, endTime - now);

  const minutes = Math.floor(remaining / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);

  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return <span>{hours}:{mins.toString().padStart(2, '0')}:{seconds.toString().padStart(2, '0')}</span>;
  }

  return <span>{minutes}:{seconds.toString().padStart(2, '0')}</span>;
}
