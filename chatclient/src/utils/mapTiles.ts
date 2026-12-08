// Map tile source for every Leaflet map (share dialog, location detail, message bubble, quote thumbnail).
// Default: same-origin /tiles/, which nginx proxies to the OpenStreetMap tile server and caches
// (docker/web/nginx.conf; the Vite dev server proxies it too). Same-origin keeps maps working on networks
// whose DNS blocks openstreetmap.org, and the cache keeps OSM traffic low. To use another tile server, set
// VITE_MAP_TILE_URL (absolute https URL; it must also be allowed by the CSP img-src) and
// VITE_MAP_TILE_ATTRIBUTION.
export const MAP_TILE_URL: string = import.meta.env.VITE_MAP_TILE_URL || '/tiles/{z}/{x}/{y}.png';

export const MAP_TILE_ATTRIBUTION: string =
  import.meta.env.VITE_MAP_TILE_ATTRIBUTION ||
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
