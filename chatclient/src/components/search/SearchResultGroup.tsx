import { useTranslation } from 'react-i18next';
import { ChevronRight, MessageCircle, Users, Hash, User } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import type {
  RoomSearchItem,
  ChannelSearchItem,
  FriendSearchItem,
  StrangerSearchItem,
} from '../../types';

type SearchItemType = RoomSearchItem | ChannelSearchItem | FriendSearchItem | StrangerSearchItem;

interface SearchResultGroupProps {
  title: string;
  type: 'room' | 'channel' | 'friend' | 'stranger';
  items: SearchItemType[];
  hasMore: boolean;
  total: number;
  onItemClick: (item: SearchItemType) => void;
  onSeeMore?: () => void;
  selectedIndex: number;
  indexOffset: number;
}

export function SearchResultGroup({
  title,
  type,
  items,
  hasMore,
  total,
  onItemClick,
  onSeeMore,
  selectedIndex,
  indexOffset,
}: SearchResultGroupProps) {
  const { t } = useTranslation();

  const getIcon = (item: SearchItemType) => {
    switch (type) {
      case 'room': {
        const roomItem = item as RoomSearchItem;
        switch (roomItem.type) {
          case 'DIRECT':
            return <MessageCircle className="w-4 h-4 text-brand-500" />;
          case 'GROUP':
            return <Users className="w-4 h-4 text-green-500" />;
          case 'CHANNEL':
            return <Hash className="w-4 h-4 text-purple-500" />;
        }
        break;
      }
      case 'channel':
        return <Hash className="w-4 h-4 text-purple-500" />;
      case 'friend':
      case 'stranger':
        return <User className="w-4 h-4 text-gray-400" />;
    }
    return null;
  };

  const getAvatar = (item: SearchItemType) => {
    switch (type) {
      case 'room': {
        const roomItem = item as RoomSearchItem;
        // For DIRECT rooms, use the other participant's avatar
        if (roomItem.type === 'DIRECT' && roomItem.otherParticipant) {
          return {
            src: roomItem.otherParticipant.avatarUrl,
            alt: roomItem.otherParticipant.displayName || roomItem.otherParticipant.username,
            positionX: roomItem.otherParticipant.avatarPositionX,
            positionY: roomItem.otherParticipant.avatarPositionY,
            zoom: roomItem.otherParticipant.avatarZoom,
          };
        }
        return {
          src: roomItem.avatarUrl,
          alt: roomItem.name,
          positionX: roomItem.avatarPositionX,
          positionY: roomItem.avatarPositionY,
          zoom: roomItem.avatarZoom,
        };
      }
      case 'channel': {
        const channelItem = item as ChannelSearchItem;
        return {
          src: channelItem.avatarUrl,
          alt: channelItem.name,
          positionX: channelItem.avatarPositionX,
          positionY: channelItem.avatarPositionY,
          zoom: channelItem.avatarZoom,
        };
      }
      case 'friend': {
        const friendItem = item as FriendSearchItem;
        return {
          src: friendItem.avatarUrl,
          alt: friendItem.displayName || friendItem.username,
          positionX: friendItem.avatarPositionX,
          positionY: friendItem.avatarPositionY,
          zoom: friendItem.avatarZoom,
        };
      }
      case 'stranger': {
        const strangerItem = item as StrangerSearchItem;
        return {
          src: strangerItem.avatarUrl,
          alt: strangerItem.displayName || strangerItem.username,
          positionX: strangerItem.avatarPositionX,
          positionY: strangerItem.avatarPositionY,
          zoom: strangerItem.avatarZoom,
        };
      }
    }
  };

  const getName = (item: SearchItemType) => {
    switch (type) {
      case 'room': {
        const roomItem = item as RoomSearchItem;
        // For DIRECT rooms, show the other participant's name
        if (roomItem.type === 'DIRECT' && roomItem.otherParticipant) {
          return roomItem.otherParticipant.displayName || roomItem.otherParticipant.username;
        }
        return roomItem.name;
      }
      case 'channel': {
        const channelItem = item as ChannelSearchItem;
        return channelItem.name;
      }
      case 'friend': {
        const friendItem = item as FriendSearchItem;
        return friendItem.displayName || friendItem.username;
      }
      case 'stranger': {
        const strangerItem = item as StrangerSearchItem;
        return strangerItem.displayName || strangerItem.username;
      }
    }
  };

  const getSubtitle = (item: SearchItemType) => {
    switch (type) {
      case 'room': {
        const roomItem = item as RoomSearchItem;
        if (roomItem.type === 'DIRECT' && roomItem.otherParticipant) {
          return `@${roomItem.otherParticipant.username}`;
        }
        return roomItem.type === 'GROUP' ? t('room.group') : t('room.channel');
      }
      case 'channel': {
        const channelItem = item as ChannelSearchItem;
        return t('search.memberCount', { count: channelItem.memberCount });
      }
      case 'friend': {
        const friendItem = item as FriendSearchItem;
        return friendItem.status === 'ONLINE' ? t('contacts.online') : t('contacts.offline');
      }
      case 'stranger': {
        const strangerItem = item as StrangerSearchItem;
        return `@${strangerItem.username}`;
      }
    }
    return '';
  };

  const getStatusIndicator = (item: SearchItemType) => {
    if (type === 'friend') {
      const friendItem = item as FriendSearchItem;
      return (
        <span
          className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white ${
            friendItem.status === 'ONLINE' ? 'bg-emerald-500' : 'bg-gray-300'
          }`}
        />
      );
    }
    return null;
  };

  return (
    <div className="border-b border-gray-100 last:border-b-0">
      {/* Header */}
      <div className="px-3 py-2 bg-gray-50 flex items-center justify-between">
        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
          {title} ({total})
        </span>
        {hasMore && onSeeMore && (
          <button
            onClick={onSeeMore}
            className="flex items-center gap-1 text-xs text-brand-600 hover:text-brand-700 font-medium"
          >
            {t('search.seeAll')}
            <ChevronRight className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Items */}
      <div>
        {items.map((item, index) => {
          const avatar = getAvatar(item);
          const isSelected = selectedIndex === indexOffset + index;

          return (
            <button
              key={`${type}-${item.id}`}
              onClick={() => onItemClick(item)}
              className={`w-full flex items-center gap-3 px-3 py-2 text-left transition-colors ${
                isSelected ? 'bg-brand-50' : 'hover:bg-gray-50'
              }`}
            >
              {/* Avatar */}
              <div className="relative flex-shrink-0">
                <Avatar
                  src={avatar.src}
                  alt={avatar.alt}
                  size="sm"
                  positionX={avatar.positionX}
                  positionY={avatar.positionY}
                  zoom={avatar.zoom}
                />
                {getStatusIndicator(item)}
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 truncate">{getName(item)}</p>
                <p className="text-xs text-gray-500 truncate">{getSubtitle(item)}</p>
              </div>

              {/* Icon indicator */}
              <div className="flex-shrink-0 opacity-50">{getIcon(item)}</div>
            </button>
          );
        })}
      </div>

      {/* See more (inline version for when onSeeMore is not provided) */}
      {hasMore && !onSeeMore && (
        <div className="px-3 py-2 text-center">
          <span className="text-xs text-gray-500">
            {t('search.andMore', { count: total - items.length })}
          </span>
        </div>
      )}
    </div>
  );
}
