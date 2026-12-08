import { useMemo, useEffect, useRef } from 'react';
import { Marker } from 'react-leaflet';
import L from 'leaflet';

interface AvatarMarkerProps {
  position: [number, number];
  avatarUrl?: string;
  displayName: string;
  isLive?: boolean;
  isActive?: boolean;
  size?: number;
}

export function AvatarMarker({
  position,
  avatarUrl,
  displayName,
  isLive = false,
  isActive = false,
  size = 40,
}: AvatarMarkerProps) {
  const markerRef = useRef<L.Marker>(null);

  // Generate initials from display name
  const initials = useMemo(() => {
    const parts = displayName.trim().split(' ');
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return displayName.slice(0, 2).toUpperCase();
  }, [displayName]);

  // Create custom icon
  const icon = useMemo(() => {
    const borderColor = isLive ? (isActive ? '#ef4444' : '#9ca3af') : '#1f52d6';
    const pulseClass = isLive && isActive ? 'avatar-marker-pulse' : '';

    // Create SVG placeholder if no avatar
    const avatarContent = avatarUrl
      ? `<img src="${avatarUrl}" alt="${displayName}" class="avatar-marker-img" />`
      : `<div class="avatar-marker-initials">${initials}</div>`;

    // Arrow dimensions
    const arrowHeight = Math.round(size * 0.32);
    const arrowHalfWidth = Math.round(size * 0.16);
    const borderWidth = 3;
    const circleVisualSize = size + borderWidth * 2;
    const pinHeight = circleVisualSize + arrowHeight;

    // Generous padding so box-shadow and pulse animation aren't clipped
    const pad = 16;
    const iconW = circleVisualSize + pad * 2;
    const iconH = pinHeight + pad;

    const html = `
      <div class="avatar-marker-pin" style="--border-color: ${borderColor}; --size: ${size}px;">
        <div class="avatar-marker-container ${pulseClass}">
          <div class="avatar-marker-circle">
            ${avatarContent}
          </div>
          ${isLive && isActive ? '<div class="avatar-marker-live-dot"></div>' : ''}
        </div>
        <div class="avatar-marker-arrow" style="
          border-left: ${arrowHalfWidth}px solid transparent;
          border-right: ${arrowHalfWidth}px solid transparent;
          border-top: ${arrowHeight}px solid ${borderColor};
          margin-top: -1px;
        "></div>
      </div>
    `;

    return L.divIcon({
      html,
      className: 'avatar-marker-wrapper',
      iconSize: [iconW, iconH],
      iconAnchor: [iconW / 2, iconH],
      popupAnchor: [0, -iconH],
    });
  }, [avatarUrl, displayName, initials, isLive, isActive, size]);

  // Add CSS styles dynamically (always update to avoid stale cache)
  useEffect(() => {
    const styleId = 'avatar-marker-styles';
    let style = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement('style');
      style.id = styleId;
      document.head.appendChild(style);
    }

    style.textContent = `
      .avatar-marker-wrapper {
        background: none !important;
        border: none !important;
        overflow: visible !important;
        display: flex !important;
        align-items: flex-end !important;
        justify-content: center !important;
      }

      .avatar-marker-pin {
        display: flex;
        flex-direction: column;
        align-items: center;
      }

      .avatar-marker-container {
        width: var(--size);
        height: var(--size);
        border-radius: 50%;
        border: 3px solid var(--border-color);
        background: white;
        box-shadow: 0 2px 8px rgba(0,0,0,0.3);
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .avatar-marker-circle {
        width: 100%;
        height: 100%;
        border-radius: 50%;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .avatar-marker-arrow {
        width: 0;
        height: 0;
      }

      .avatar-marker-img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }

      .avatar-marker-initials {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        color: white;
        font-weight: 600;
        font-size: calc(var(--size) * 0.4);
      }

      .avatar-marker-live-dot {
        position: absolute;
        bottom: 0;
        right: 0;
        width: 10px;
        height: 10px;
        background: #ef4444;
        border: 2px solid white;
        border-radius: 50%;
        animation: avatar-marker-dot-pulse 2s ease-in-out infinite;
      }

      .avatar-marker-pulse {
        animation: avatar-marker-ring-pulse 2s ease-in-out infinite;
      }

      @keyframes avatar-marker-ring-pulse {
        0%, 100% {
          box-shadow: 0 2px 8px rgba(0,0,0,0.3), 0 0 0 0 rgba(239, 68, 68, 0.4);
        }
        50% {
          box-shadow: 0 2px 8px rgba(0,0,0,0.3), 0 0 0 8px rgba(239, 68, 68, 0);
        }
      }

      @keyframes avatar-marker-dot-pulse {
        0%, 100% {
          transform: scale(1);
        }
        50% {
          transform: scale(1.2);
        }
      }
    `;
  }, []);

  return <Marker ref={markerRef} position={position} icon={icon} />;
}
