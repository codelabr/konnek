import { useMemo } from 'react';
import { getApiBaseUrl } from '../../api/axiosConfig';
import type { Room } from '../../types';

interface StackedGroupAvatarProps {
  room: Room;
  currentUserId?: number;
}

// Individual avatar item component
function AvatarItem({
  src,
  alt,
  zIndex,
  offset,
  isPlaceholder = false,
  positionX = 50,
  positionY = 50,
  zoom = 1,
}: {
  src?: string;
  alt: string;
  zIndex: number;
  offset: number;
  isPlaceholder?: boolean;
  positionX?: number;
  positionY?: number;
  zoom?: number;
}) {
  const getFullAvatarUrl = (url?: string) => {
    if (!url) return undefined;
    if (url.startsWith('http://') || url.startsWith('https://')) {
      return url;
    }
    const baseUrl = getApiBaseUrl();
    return `${baseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  const avatarUrl = getFullAvatarUrl(src);
  const size = 32; // px - matches 'sm' size

  if (isPlaceholder) {
    return (
      <div
        className="absolute rounded-full bg-white border border-dashed border-gray-300"
        style={{
          width: size,
          height: size,
          left: offset,
          zIndex,
        }}
      />
    );
  }

  // Apply position and zoom via transform
  const imageStyle = zoom !== 1 || positionX !== 50 || positionY !== 50
    ? {
        transformOrigin: `${positionX}% ${positionY}%`,
        transform: `scale(${zoom})`,
      }
    : undefined;

  return (
    <div
      className="absolute rounded-full border-2 border-white overflow-hidden"
      style={{
        width: size,
        height: size,
        left: offset,
        zIndex,
      }}
    >
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={alt}
          className="w-full h-full object-cover"
          style={imageStyle}
          onError={(e) => {
            (e.target as HTMLImageElement).style.display = 'none';
            const fallback = (e.target as HTMLImageElement).nextElementSibling as HTMLElement;
            if (fallback) fallback.style.display = 'flex';
          }}
        />
      ) : null}
      <div
        className="w-full h-full rounded-full bg-brand-600 flex items-center justify-center text-white text-xs font-medium"
        style={{ display: avatarUrl ? 'none' : 'flex' }}
      >
        {alt.charAt(0).toUpperCase()}
      </div>
    </div>
  );
}

export function StackedGroupAvatar({ room, currentUserId }: StackedGroupAvatarProps) {
  const avatarSize = 32; // px
  const avatarOffset = 8; // px - 25% of size, creating 75% overlap
  const totalWidth = avatarSize + avatarOffset * 2; // 32 + 8 + 8 = 48px

  // Determine which avatars to show
  const avatars = useMemo(() => {
    const participants = room.participants || [];
    const hasRoomAvatar = !!room.avatarUrl;

    // Get other participants (excluding current user)
    const otherParticipants = participants.filter(p => p.id !== currentUserId);

    // Get current user from participants
    const currentUser = participants.find(p => p.id === currentUserId);

    const result: Array<{
      src?: string;
      alt: string;
      isPlaceholder?: boolean;
      positionX?: number;
      positionY?: number;
      zoom?: number;
    }> = [];

    if (hasRoomAvatar) {
      // Room has avatar: room avatar first, then other users
      result.push({
        src: room.avatarUrl,
        alt: room.name || 'Room',
        positionX: room.avatarPositionX,
        positionY: room.avatarPositionY,
        zoom: room.avatarZoom,
      });

      // Add up to 2 participants
      for (let i = 0; i < 2; i++) {
        if (otherParticipants[i]) {
          result.push({
            src: otherParticipants[i].avatarUrl,
            alt: otherParticipants[i].displayName || 'User',
            positionX: otherParticipants[i].avatarPositionX,
            positionY: otherParticipants[i].avatarPositionY,
            zoom: otherParticipants[i].avatarZoom,
          });
        } else if (currentUser && i === 0 && otherParticipants.length === 0) {
          // If no other participants, show current user
          result.push({
            src: currentUser.avatarUrl,
            alt: currentUser.displayName || 'User',
            positionX: currentUser.avatarPositionX,
            positionY: currentUser.avatarPositionY,
            zoom: currentUser.avatarZoom,
          });
        } else {
          // Placeholder
          result.push({ alt: '', isPlaceholder: true });
        }
      }
    } else {
      // No room avatar: current user first, then others
      if (currentUser) {
        result.push({
          src: currentUser.avatarUrl,
          alt: currentUser.displayName || 'User',
          positionX: currentUser.avatarPositionX,
          positionY: currentUser.avatarPositionY,
          zoom: currentUser.avatarZoom,
        });
      } else if (participants[0]) {
        // Fallback to first participant if current user not found
        result.push({
          src: participants[0].avatarUrl,
          alt: participants[0].displayName || 'User',
          positionX: participants[0].avatarPositionX,
          positionY: participants[0].avatarPositionY,
          zoom: participants[0].avatarZoom,
        });
      } else {
        result.push({ alt: room.name || 'Room' });
      }

      // Add other participants
      for (let i = 0; i < 2; i++) {
        if (otherParticipants[i]) {
          result.push({
            src: otherParticipants[i].avatarUrl,
            alt: otherParticipants[i].displayName || 'User',
            positionX: otherParticipants[i].avatarPositionX,
            positionY: otherParticipants[i].avatarPositionY,
            zoom: otherParticipants[i].avatarZoom,
          });
        } else {
          // Placeholder
          result.push({ alt: '', isPlaceholder: true });
        }
      }
    }

    return result;
  }, [room, currentUserId]);

  return (
    <div
      className="relative flex-shrink-0"
      style={{ width: totalWidth, height: avatarSize }}
    >
      {avatars.map((avatar, index) => (
        <AvatarItem
          key={index}
          src={avatar.src}
          alt={avatar.alt}
          zIndex={30 - index * 10} // 30, 20, 10
          offset={index * avatarOffset} // 0, 8, 16
          isPlaceholder={avatar.isPlaceholder}
          positionX={avatar.positionX}
          positionY={avatar.positionY}
          zoom={avatar.zoom}
        />
      ))}
    </div>
  );
}
