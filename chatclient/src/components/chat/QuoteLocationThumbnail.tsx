import { MapContainer, TileLayer, Marker } from 'react-leaflet';
import { MAP_TILE_URL } from '../../utils/mapTiles';
import L from 'leaflet';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

// Custom small marker for quote thumbnail
const smallMarkerIcon = new L.Icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [15, 24],
  iconAnchor: [7, 24],
  shadowSize: [24, 24],
  shadowAnchor: [7, 24],
});

// Location thumbnail using Leaflet mini map
export function QuoteLocationThumbnail({ latitude, longitude }: { latitude: number; longitude: number }) {
  return (
    <div className="w-12 h-12 rounded overflow-hidden flex-shrink-0 relative z-0">
      <MapContainer
        center={[latitude, longitude]}
        zoom={14}
        zoomControl={false}
        attributionControl={false}
        dragging={false}
        touchZoom={false}
        scrollWheelZoom={false}
        doubleClickZoom={false}
        boxZoom={false}
        keyboard={false}
        style={{ width: '100%', height: '100%', zIndex: 0 }}
      >
        <TileLayer url={MAP_TILE_URL} />
        <Marker position={[latitude, longitude]} icon={smallMarkerIcon} />
      </MapContainer>
    </div>
  );
}
