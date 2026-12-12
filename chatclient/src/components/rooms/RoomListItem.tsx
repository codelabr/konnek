import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pin, Tag, BellOff, PhoneMissed } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { StackedGroupAvatar } from '../common/StackedGroupAvatar';
import { RoomContextMenu } from './RoomContextMenu';
import type { Room } from '../../types';
import { formatDistanceToNow } from 'date-fns';
import { getDateFnsLocale } from '../../i18n';
import { mentionsToPlainText } from '../../utils/mentions';
import { usePresenceStore } from '../../store/presenceStore';
import { useCallStore } from '../../store/callStore';
import { useDisplayName } from '../../hooks/useDisplayName';
import { formatRoomPreview } from '../../utils/messagePreview';

interface Props {
  room: Room;
  isActive: boolean;
  onClick: () => void;
  currentUserId?: number;
}

export function RoomListItem({ room, isActive, onClick, currentUserId }: Props) {
  const { t, i18n } = useTranslation();
  const [isHovered, setIsHovered] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const userStatuses = usePresenceStore((state) => state.userStatuses);
  const missedCallsPerRoom = useCallStore((state) => state.missedCallsPerRoom);
  const clearMissedCalls = useCallStore((state) => state.clearMissedCalls);
  const missedCallCount = missedCallsPerRoom[room.id] || 0;
  const baseClasses = "mx-2 px-2 py-3 flex items-center gap-3 rounded-lg hover:bg-gray-100 transition-colors";
  const activeClass = isActive ? "bg-brand-50" : "";
  const isUnread = room.unreadCount !== undefined && room.unreadCount > 0;
  const isManuallyUnread = room.isManuallyUnread ?? false;
  const isPinned = room.isPinned ?? false;
  const isMuted = room.isMuted ?? false;
  const hasUnreadIndicator = isUnread || isManuallyUnread;
  const isDirectRoom = room.type === 'DIRECT';

  // For DIRECT rooms, find the other participant
  const otherParticipant = useMemo(() => {
    if (!isDirectRoom || !currentUserId) return null;
    return room.participants.find((p) => p.id !== currentUserId) || null;
  }, [isDirectRoom, currentUserId, room.participants]);

  // Determine display values based on room type
  const displayAvatar = isDirectRoom && otherParticipant
    ? otherParticipant.avatarUrl
    : room.avatarUrl;

  // Use nickname if set, otherwise fallback to original displayName
  const otherParticipantDisplayName = useDisplayName(
    otherParticipant?.id,
    otherParticipant?.displayName || ''
  );

  const displayName = isDirectRoom && otherParticipant
    ? otherParticipantDisplayName
    : room.name;

  // Get online status for DIRECT rooms (real-time from presenceStore)
  const statusDotColor = useMemo(() => {
    if (!isDirectRoom || !otherParticipant) return null;
    // Use real-time status from presenceStore, fallback to participant data
    const status = userStatuses.get(otherParticipant.id) || otherParticipant.status;
    switch (status) {
      case 'ONLINE': return 'bg-green-500';
      case 'AWAY': return 'bg-yellow-500';
      default: return 'bg-gray-400';
    }
  }, [isDirectRoom, otherParticipant, userStatuses]);

  const getLocale = () => {
    return getDateFnsLocale(i18n.language);
  };

  const formatTimestamp = (timestamp: string) => {
    try {
      return formatDistanceToNow(new Date(timestamp), { addSuffix: false, locale: getLocale() });
    } catch {
      return '';
    }
  };

  // Format the message preview with icon and text
  const messagePreview = useMemo(() => {
    if (!room.lastMessage) return null;
    return formatRoomPreview(room.lastMessage, isDirectRoom, t);
  }, [room.lastMessage, isDirectRoom, t]);

  return (
    <div
      className={`relative group ${baseClasses} ${activeClass}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        if (!menuOpen) setIsHovered(false);
      }}
    >
      {/* Main clickable area */}
      <button
        onClick={() => {
          // Clear missed calls when room is selected
          if (missedCallCount > 0) {
            clearMissedCalls(room.id);
          }
          onClick();
        }}
        className="flex-1 flex items-center gap-3 min-w-0"
      >
        {/* Avatar - stacked for GROUP/CHANNEL, single for DIRECT */}
        {isDirectRoom ? (
          <div className="relative flex-shrink-0">
            <Avatar
              src={displayAvatar}
              alt={displayName}
              size="md"
              positionX={otherParticipant?.avatarPositionX}
              positionY={otherParticipant?.avatarPositionY}
              zoom={otherParticipant?.avatarZoom}
            />
            {statusDotColor && (
              <div
                className={`absolute bottom-0 right-0 w-3 h-3 rounded-full ring-2 ring-white ${statusDotColor}`}
              />
            )}
          </div>
        ) : (
          <StackedGroupAvatar room={room} currentUserId={currentUserId} />
        )}

        <div className="flex-1 min-w-0 text-left">
          <div className="flex items-center gap-1">
            {isPinned && (
              <Pin className="w-3 h-3 text-brand-500 flex-shrink-0" />
            )}
            {room.classification && (
              <span title={room.classification.name}>
                <Tag
                  className="w-3.5 h-3.5 flex-shrink-0"
                  style={{
                    fill: room.classification.color,
                    color: room.classification.color,
                  }}
                />
              </span>
            )}
            <h3 className={`text-[15px] truncate ${hasUnreadIndicator ? 'font-bold text-gray-900' : 'font-semibold text-gray-900'}`}>
              {displayName}
            </h3>
          </div>
          {messagePreview?.text ? (
            <div className="flex items-center gap-2 min-w-0">
              <div className={`flex items-center gap-1 flex-1 min-w-0 text-xs ${hasUnreadIndicator ? 'text-gray-900 font-medium' : 'text-gray-500 font-normal'}`}>
                {messagePreview.icon}
                <span className="truncate">
                  {mentionsToPlainText(messagePreview.text)}
                </span>
              </div>
              {!(isHovered || menuOpen) && (
                <span className="text-xs text-gray-400 flex-shrink-0">
                  {formatTimestamp(room.lastMessage!.timestamp)}
                </span>
              )}
            </div>
          ) : (
            <p className="text-xs text-gray-400 italic">
              {t('chat.startConversation')}
            </p>
          )}
        </div>
      </button>

      {/* Right side: unread badge, missed call badge, muted icon, or context menu */}
      <div className="flex items-center gap-2 flex-shrink-0">
        {/* Missed call badge - show when there are missed calls, hide on hover */}
        {missedCallCount > 0 && !(isHovered || menuOpen) && (
          <div
            className="flex items-center gap-1 bg-red-100 text-red-600 text-xs font-medium rounded-full px-2 py-0.5"
            title={t('call.missedCalls', { count: missedCallCount })}
          >
            <PhoneMissed className="w-3 h-3" />
            {missedCallCount > 1 && <span>{missedCallCount}</span>}
          </div>
        )}

        {/* Unread badge - always show if unread, hide on hover if menu showing */}
        {hasUnreadIndicator && !(isHovered || menuOpen) && (
          <div className="bg-brand-500 text-white text-xs font-semibold rounded-full w-5 h-5 flex items-center justify-center">
            {isUnread && room.unreadCount! > 0
              ? (room.unreadCount! > 9 ? '9+' : room.unreadCount)
              : '1'}
          </div>
        )}

        {/* Muted icon - show when muted, hide on hover */}
        {isMuted && !(isHovered || menuOpen) && (
          <BellOff className="w-3.5 h-3.5 text-gray-400" />
        )}

        {/* Context menu - show on hover */}
        {(isHovered || menuOpen) && (
          <RoomContextMenu
            room={room}
            onClose={() => {
              setMenuOpen(false);
              setIsHovered(false);
            }}
          />
        )}
      </div>
    </div>
  );
}
