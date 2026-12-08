import { useState } from 'react';
import type { UserStatus } from '../../types';
import { getApiBaseUrl } from '../../api/axiosConfig';

interface AvatarProps {
  src?: string;
  alt: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  status?: UserStatus;
  showStatus?: boolean;
  /** Alias for showStatus - show online status indicator */
  showOnlineStatus?: boolean;
  /** Whether user is online (used with showOnlineStatus) */
  isOnline?: boolean;
  /** Avatar position X (0-100), default 50 (center) */
  positionX?: number;
  /** Avatar position Y (0-100), default 50 (center) */
  positionY?: number;
  /** Avatar zoom level, default 1 */
  zoom?: number;
  /** Additional CSS classes */
  className?: string;
}

export function Avatar({
  src,
  alt,
  size = 'md',
  status,
  showStatus = false,
  showOnlineStatus = false,
  isOnline = false,
  positionX = 50,
  positionY = 50,
  zoom = 1,
  className,
}: AvatarProps) {
  // Remember which src failed, so a new src gets a fresh attempt without resetting state
  const [failedSrc, setFailedSrc] = useState<string | null | undefined>(undefined);
  const imageError = failedSrc !== undefined && failedSrc === src;

  // Combine showStatus and showOnlineStatus
  const shouldShowStatus = showStatus || showOnlineStatus;
  // Derive status from isOnline if showOnlineStatus is used
  const effectiveStatus = status || (showOnlineStatus ? (isOnline ? 'ONLINE' : 'OFFLINE') : undefined);
  const sizeClasses = {
    xs: 'w-5 h-5 text-[10px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-12 h-12 text-base',
    xl: 'w-24 h-24 text-2xl',
  };

  const statusColors = {
    ONLINE: 'bg-green-500',
    AWAY: 'bg-yellow-500',
    OFFLINE: 'bg-gray-400',
  };

  const getFullAvatarUrl = (url?: string) => {
    if (!url || !url.trim()) return undefined;
    if (url.startsWith('http://') || url.startsWith('https://')) {
      return url;
    }
    const baseUrl = getApiBaseUrl();
    return `${baseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  const avatarUrl = getFullAvatarUrl(src);

  // Apply position and zoom via transform
  const imageStyle = zoom !== 1 || positionX !== 50 || positionY !== 50
    ? {
        transformOrigin: `${positionX}% ${positionY}%`,
        transform: `scale(${zoom})`,
      }
    : undefined;

  return (
    <div className="relative inline-block">
      {avatarUrl && !imageError ? (
        <div className={`${sizeClasses[size]} rounded-full overflow-hidden ${className || ''}`}>
          <img
            src={avatarUrl}
            alt={alt}
            className="w-full h-full object-cover"
            style={imageStyle}
            onError={() => setFailedSrc(src)}
          />
        </div>
      ) : (
        <div
          className={`${sizeClasses[size]} rounded-full bg-brand-600 flex items-center justify-center text-white font-medium ${className || ''}`}
        >
          {(alt || '?').charAt(0).toUpperCase()}
        </div>
      )}
      {shouldShowStatus && effectiveStatus && (
        <span className={`absolute bottom-0 right-0 w-3 h-3 ${statusColors[effectiveStatus]} border-2 border-white rounded-full`} />
      )}
    </div>
  );
}
