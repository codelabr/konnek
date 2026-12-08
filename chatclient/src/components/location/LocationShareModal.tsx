import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { MapPin, Navigation, Loader2, AlertCircle, X, GripVertical, ArrowLeft } from 'lucide-react';
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet';
import { MAP_TILE_URL } from '../../utils/mapTiles';
import L from 'leaflet';
import { useGeolocation } from '../../hooks/useGeolocation';
import { useDraggable } from '../../hooks/useDraggable';
import { Tooltip } from '../common/Tooltip';

// Modern Google Maps-style pin marker
const createLocationPinIcon = () => {
  const svg = `
    <svg width="32" height="44" viewBox="0 0 32 44" fill="none" xmlns="http://www.w3.org/2000/svg">
      <!-- Shadow -->
      <ellipse cx="16" cy="42" rx="8" ry="2" fill="rgba(0,0,0,0.2)"/>
      <!-- Pin body -->
      <path d="M16 0C7.163 0 0 7.163 0 16c0 10 16 26 16 26s16-16 16-26c0-8.837-7.163-16-16-16z" fill="#1F52D6"/>
      <!-- Pin highlight -->
      <path d="M16 2C8.268 2 2 8.268 2 16c0 1.5.3 2.9.8 4.2C4.5 14.5 9.7 10 16 10s11.5 4.5 13.2 10.2c.5-1.3.8-2.7.8-4.2 0-7.732-6.268-14-14-14z" fill="#3468EC" opacity="0.5"/>
      <!-- Inner circle -->
      <circle cx="16" cy="16" r="6" fill="white"/>
      <!-- Center dot -->
      <circle cx="16" cy="16" r="3" fill="#1F52D6"/>
    </svg>
  `;

  return new L.DivIcon({
    html: svg,
    className: 'location-pin-marker',
    iconSize: [32, 44],
    iconAnchor: [16, 44],
    popupAnchor: [0, -44],
  });
};

const locationPinIcon = createLocationPinIcon();

export type LocationShareType = 'current' | 'live';
export type LiveDuration = 5 | 15 | 30 | 60 | 240; // minutes

interface LocationShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  onShare: (type: LocationShareType, latitude: number, longitude: number, duration?: LiveDuration) => void;
}

// Component to update map center
function MapCenterUpdater({ position }: { position: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(position, 15);
  }, [map, position]);
  return null;
}

type PanelState = 'loading' | 'select' | 'confirm' | 'error';

export function LocationShareModal({ isOpen, onClose, onShare }: LocationShareModalProps) {
  const { t } = useTranslation();
  const [panelState, setPanelState] = useState<PanelState>('loading');
  const [shareType, setShareType] = useState<LocationShareType | null>(null);
  const [selectedDuration, setSelectedDuration] = useState<LiveDuration>(15);
  const [isSharing, setIsSharing] = useState(false);

  // Inject marker styles
  useEffect(() => {
    const styleId = 'location-pin-marker-styles';
    if (!document.getElementById(styleId)) {
      const style = document.createElement('style');
      style.id = styleId;
      style.textContent = `
        .location-pin-marker {
          background: transparent !important;
          border: none !important;
        }
      `;
      document.head.appendChild(style);
    }
  }, []);

  const {
    position,
    error,
    isLoading,
    getCurrentPosition,
    clearError,
    isSupported,
  } = useGeolocation();

  // Draggable hook
  const {
    position: panelPosition,
    isDragging,
    handleMouseDown,
    handleTouchStart,
  } = useDraggable({
    initialPosition: { x: window.innerWidth - 336, y: window.innerHeight - 500 },
    storageKey: 'location-panel-position',
    padding: 16,
  });

  // Request location when modal opens
  useEffect(() => {
    if (isOpen) {
      if (!isSupported) {
        setPanelState('error');
        return;
      }

      // Reset state
      setShareType(null);
      setSelectedDuration(15);
      setIsSharing(false);
      setPanelState('loading');

      // Get position
      clearError();
      getCurrentPosition()
        .then(() => setPanelState('select'))
        .catch(() => setPanelState('error'));
    }
  }, [isOpen]);

  // Update state when position or error changes
  useEffect(() => {
    if (isOpen) {
      if (position && panelState === 'loading') {
        setPanelState('select');
      } else if (error && panelState !== 'error') {
        setPanelState('error');
      }
    }
  }, [position, error, isOpen, panelState]);

  // Handle type selection
  const handleSelectType = useCallback((type: LocationShareType) => {
    setShareType(type);
    setPanelState('confirm');
  }, []);

  // Go back to selection
  const handleBack = useCallback(() => {
    setShareType(null);
    setPanelState('select');
  }, []);

  // Retry getting location
  const handleRetry = useCallback(() => {
    clearError();
    setPanelState('loading');
    getCurrentPosition()
      .then(() => setPanelState('select'))
      .catch(() => setPanelState('error'));
  }, [clearError, getCurrentPosition]);

  const handleShare = useCallback(async () => {
    if (!position || !shareType) return;

    setIsSharing(true);
    try {
      if (shareType === 'current') {
        onShare('current', position.latitude, position.longitude);
      } else {
        onShare('live', position.latitude, position.longitude, selectedDuration);
      }
      onClose();
    } catch (err) {
      console.error('Failed to share location:', err);
    } finally {
      setIsSharing(false);
    }
  }, [position, shareType, selectedDuration, onShare, onClose]);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const durations: { value: LiveDuration; label: string }[] = [
    { value: 5, label: t('location.duration5min') },
    { value: 15, label: t('location.duration15min') },
    { value: 30, label: t('location.duration30min') },
    { value: 60, label: t('location.duration1hr') },
    { value: 240, label: t('location.duration4hr') },
  ];

  if (!isOpen) return null;

  const mapPosition: [number, number] = position
    ? [position.latitude, position.longitude]
    : [0, 0];

  // Render loading state
  const renderLoading = () => (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <Loader2 className="w-10 h-10 text-brand-500 animate-spin mb-3" />
      <p className="text-sm text-gray-600">{t('location.gettingLocation')}</p>
    </div>
  );

  // Render error state
  const renderError = () => (
    <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
      <AlertCircle className="w-12 h-12 text-amber-400 mb-3" />
      <h3 className="text-base font-medium text-gray-800 mb-2">
        {!isSupported ? t('location.unavailable') : t('location.permissionDenied')}
      </h3>
      <p className="text-sm text-gray-500 mb-4">
        {!isSupported ? t('location.unavailableDesc') : t('location.permissionDeniedDesc')}
      </p>
      {isSupported && (
        <button
          onClick={handleRetry}
          className="px-4 py-2 bg-brand-500 text-white text-sm font-medium rounded-lg hover:bg-brand-600 transition-colors"
        >
          {t('location.retry')}
        </button>
      )}
    </div>
  );

  // Render type selection
  const renderSelect = () => (
    <div className="p-3 space-y-2">
      {/* Current Location Option */}
      <button
        onClick={() => handleSelectType('current')}
        className="w-full flex items-center gap-3 p-3 rounded-lg border-2 border-gray-200 hover:border-brand-300 hover:bg-brand-50/50 transition-all text-left"
      >
        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-brand-100 flex items-center justify-center">
          <MapPin className="w-5 h-5 text-brand-600" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-medium text-gray-800 text-sm">
            {t('location.currentLocation')}
          </h3>
          <p className="text-xs text-gray-500 truncate">
            {t('location.shareCurrentLocation')}
          </p>
        </div>
      </button>

      {/* Live Location Option */}
      <button
        onClick={() => handleSelectType('live')}
        className="w-full flex items-center gap-3 p-3 rounded-lg border-2 border-gray-200 hover:border-red-300 hover:bg-red-50/50 transition-all text-left"
      >
        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
          <Navigation className="w-5 h-5 text-red-600" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-medium text-gray-800 text-sm">
            {t('location.liveLocation')}
          </h3>
          <p className="text-xs text-gray-500 truncate">
            {t('location.shareLiveLocation')}
          </p>
        </div>
      </button>
    </div>
  );

  // Render confirmation with map
  const renderConfirm = () => (
    <div className="flex flex-col">
      {/* Map preview */}
      <div className="relative w-full h-40">
        <MapContainer
          center={mapPosition}
          zoom={15}
          scrollWheelZoom={false}
          dragging={false}
          zoomControl={false}
          attributionControl={false}
          className="w-full h-full"
        >
          <TileLayer url={MAP_TILE_URL} />
          <Marker position={mapPosition} icon={locationPinIcon} />
          <MapCenterUpdater position={mapPosition} />
        </MapContainer>

        {/* Location type badge */}
        <div className="absolute top-2 left-2 z-[1000]">
          <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
            shareType === 'live'
              ? 'bg-red-500 text-white'
              : 'bg-brand-500 text-white'
          }`}>
            {shareType === 'live' ? (
              <>
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                <Navigation className="w-3 h-3" />
                <span>{t('location.liveLocation')}</span>
              </>
            ) : (
              <>
                <MapPin className="w-3 h-3" />
                <span>{t('location.currentLocation')}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Options */}
      <div className="p-3 space-y-3">
        {/* Duration selector for live location */}
        {shareType === 'live' && (
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-2">
              {t('location.selectDuration')}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {durations.map((d) => (
                <button
                  key={d.value}
                  onClick={() => setSelectedDuration(d.value)}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                    selectedDuration === d.value
                      ? 'bg-red-500 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Coordinates */}
        {position && (
          <p className="text-xs text-gray-400 text-center">
            {position.latitude.toFixed(6)}, {position.longitude.toFixed(6)}
          </p>
        )}

        {/* Action buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleBack}
            disabled={isSharing}
            className="flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('common.back')}</span>
          </button>
          <button
            onClick={handleShare}
            disabled={isSharing}
            className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-white rounded-lg transition-colors ${
              shareType === 'live'
                ? 'bg-red-500 hover:bg-red-600'
                : 'bg-brand-500 hover:bg-brand-600'
            } ${isSharing ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            {isSharing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : shareType === 'live' ? (
              <Navigation className="w-4 h-4" />
            ) : (
              <MapPin className="w-4 h-4" />
            )}
            <span>{t('location.share')}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      data-draggable
      className={`fixed z-50 bg-white rounded-lg shadow-2xl border border-gray-200 overflow-hidden ${
        isDragging ? 'cursor-grabbing' : ''
      }`}
      style={{
        width: 320,
        left: panelPosition.x,
        top: panelPosition.y,
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-3 py-2 bg-gray-50 border-b border-gray-200 cursor-grab"
        onMouseDown={handleMouseDown}
        onTouchStart={handleTouchStart}
      >
        <div className="flex items-center gap-2">
          <GripVertical className="w-4 h-4 text-gray-400" />
          <span className="text-sm font-medium text-gray-700">
            {t('location.title')}
          </span>
        </div>

        <Tooltip text={t('common.close')} position="bottom" align="end">
          <button
            onClick={onClose}
            className="p-1.5 rounded hover:bg-gray-200 text-gray-500 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </Tooltip>
      </div>

      {/* Content */}
      <div className="flex flex-col">
        {(panelState === 'loading' || isLoading) && renderLoading()}
        {panelState === 'error' && renderError()}
        {panelState === 'select' && position && renderSelect()}
        {panelState === 'confirm' && position && renderConfirm()}
      </div>
    </div>
  );
}
