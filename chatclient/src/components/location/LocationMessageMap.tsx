import { useMemo } from 'react';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import { MAP_TILE_URL } from '../../utils/mapTiles';
import { AvatarMarker } from './AvatarMarker';

interface LocationMessageMapProps {
  position: [number, number];
  avatarUrl?: string;
  displayName: string;
  isLive: boolean;
  isActive: boolean;
}

// Component to recenter map when position changes
function MapUpdater({ center }: { center: [number, number] }) {
  const map = useMap();
  useMemo(() => {
    map.setView(center, map.getZoom());
  }, [center, map]);
  return null;
}

// Leaflet part of LocationMessage, split out so leaflet/react-leaflet load as a lazy chunk
export function LocationMessageMap({ position, avatarUrl, displayName, isLive, isActive }: LocationMessageMapProps) {
  return (
    <MapContainer
      center={position}
      zoom={15}
      scrollWheelZoom={false}
      dragging={false}
      doubleClickZoom={false}
      zoomControl={false}
      attributionControl={false}
      className="w-full h-full"
      style={{ width: '100%', height: '100%' }}
    >
      <TileLayer
        url={MAP_TILE_URL}
      />
      <AvatarMarker
        position={position}
        avatarUrl={avatarUrl}
        displayName={displayName}
        isLive={isLive}
        isActive={isActive}
        size={32}
      />
      <MapUpdater center={position} />
    </MapContainer>
  );
}
