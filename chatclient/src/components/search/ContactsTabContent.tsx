import { useTranslation } from 'react-i18next';
import { MessageCircle, Users, Hash, UserPlus, Loader2 } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { useSearchStore } from '../../store/searchStore';
import { useChatStore } from '../../store/chatStore';
import { useUIStore } from '../../store/uiStore';
import { roomApi } from '../../api/roomApi';
import type {
  RoomSearchItem,
  ChannelSearchItem,
  FriendSearchItem,
  StrangerSearchItem,
} from '../../types';

export function ContactsTabContent() {
  const { t } = useTranslation();
  const results = useSearchStore((state) => state.results);
  const isLoading = useSearchStore((state) => state.isLoading);

  const rooms = useChatStore((state) => state.rooms);
  const setActiveRoom = useChatStore((state) => state.setActiveRoom);
  const addRoom = useChatStore((state) => state.addRoom);
  const setActiveNavTab = useUIStore((state) => state.setActiveNavTab);
  const setViewProfileUserId = useUIStore((state) => state.setViewProfileUserId);
  const openModalWithOrigin = useUIStore((state) => state.openModalWithOrigin);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-6 h-6 text-brand-500 animate-spin" />
      </div>
    );
  }

  if (!results) {
    return null;
  }

  const roomItems = results.rooms?.items || [];
  const channelItems = results.publicChannels?.items || [];

  // Get user IDs from DIRECT rooms to filter out duplicates
  const directRoomUserIds = new Set(
    roomItems
      .filter((room) => room.type === 'DIRECT' && room.otherParticipant)
      .map((room) => room.otherParticipant!.id)
  );

  // Filter out friends who already appear in DIRECT rooms
  const friendItems = (results.friends?.items || []).filter(
    (friend) => !directRoomUserIds.has(friend.friendUserId)
  );

  // Filter out strangers who already appear in DIRECT rooms (edge case)
  const strangerItems = (results.strangers?.items || []).filter(
    (stranger) => !directRoomUserIds.has(stranger.id)
  );

  const hasRooms = roomItems.length > 0;
  const hasFriends = friendItems.length > 0;
  const hasChannels = channelItems.length > 0;
  const hasStrangers = strangerItems.length > 0;
  const hasAnyResults = hasRooms || hasFriends || hasChannels || hasStrangers;

  if (!hasAnyResults) {
    return (
      <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
        <p className="text-sm text-gray-500">{t('search.noContactsFound')}</p>
      </div>
    );
  }

  const handleRoomClick = (room: RoomSearchItem) => {
    // Keep search open so user can continue browsing results
    setActiveRoom(room.id);
    setActiveNavTab('chat');
  };

  const handleFriendClick = async (friend: FriendSearchItem) => {
    // Keep search open so user can continue browsing results
    const existingRoom = rooms.find(
      (room) =>
        room.type === 'DIRECT' &&
        room.participants?.some((p) => p.id === friend.friendUserId)
    );
    if (existingRoom) {
      setActiveRoom(existingRoom.id);
    } else {
      try {
        const newRoom = await roomApi.createDirectRoom(friend.friendUserId);
        addRoom(newRoom);
        setActiveRoom(newRoom.id);
      } catch (error) {
        console.error('Failed to create direct room:', error);
      }
    }
    setActiveNavTab('chat');
  };

  const handleChannelClick = (channel: ChannelSearchItem) => {
    // Keep search open so user can continue browsing results
    openModalWithOrigin('findChannels', { target: document.body } as unknown as React.MouseEvent);
    sessionStorage.setItem('highlightChannelId', channel.id.toString());
  };

  const handleStrangerClick = (stranger: StrangerSearchItem) => {
    // Keep search open so user can continue browsing results
    setViewProfileUserId(stranger.id, { clientX: 0, clientY: 0 } as React.MouseEvent);
  };

  const getRoomIcon = (type: string) => {
    switch (type) {
      case 'DIRECT':
        return <MessageCircle className="w-4 h-4 text-brand-500" />;
      case 'GROUP':
        return <Users className="w-4 h-4 text-green-500" />;
      case 'CHANNEL':
        return <Hash className="w-4 h-4 text-purple-500" />;
      default:
        return <MessageCircle className="w-4 h-4 text-gray-400" />;
    }
  };

  return (
    <div className="flex-1 overflow-y-auto">
      {/* Rooms Section */}
      {hasRooms && (
        <div className="border-b border-gray-100">
          <div className="flex items-center gap-2 px-4 py-2 bg-gray-50 text-sm font-medium text-gray-700">
            <MessageCircle className="w-4 h-4" />
            {t('search.conversations')}
            <span className="text-xs text-gray-400">({results.rooms?.total || 0})</span>
          </div>
          <div className="divide-y divide-gray-50">
            {roomItems.map((room) => (
              <button
                key={room.id}
                onClick={() => handleRoomClick(room)}
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 transition-colors text-left"
              >
                {room.type === 'DIRECT' && room.otherParticipant ? (
                  <Avatar
                    src={room.otherParticipant.avatarUrl}
                    alt={room.otherParticipant.displayName || ''}
                    size="sm"
                    positionX={room.otherParticipant.avatarPositionX}
                    positionY={room.otherParticipant.avatarPositionY}
                    zoom={room.otherParticipant.avatarZoom}
                    showOnlineStatus
                    isOnline={room.otherParticipant.status === 'ONLINE'}
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
                    {getRoomIcon(room.type)}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">
                    {room.type === 'DIRECT' && room.otherParticipant
                      ? room.otherParticipant.displayName || room.otherParticipant.username
                      : room.name}
                  </p>
                  <p className="text-xs text-gray-500 truncate">
                    {room.type === 'DIRECT' && room.otherParticipant
                      ? `@${room.otherParticipant.username}`
                      : t(`room.${room.type.toLowerCase()}`)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Friends Section */}
      {hasFriends && (
        <div className="border-b border-gray-100">
          <div className="flex items-center gap-2 px-4 py-2 bg-gray-50 text-sm font-medium text-gray-700">
            <Users className="w-4 h-4" />
            {t('search.friends')}
            <span className="text-xs text-gray-400">({friendItems.length})</span>
          </div>
          <div className="divide-y divide-gray-50">
            {friendItems.map((friend) => (
              <button
                key={friend.id}
                onClick={() => handleFriendClick(friend)}
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 transition-colors text-left"
              >
                <Avatar
                  src={friend.avatarUrl}
                  alt={friend.displayName || friend.username}
                  size="sm"
                  positionX={friend.avatarPositionX}
                  positionY={friend.avatarPositionY}
                  zoom={friend.avatarZoom}
                  showOnlineStatus
                  isOnline={friend.status === 'ONLINE'}
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">
                    {friend.displayName || friend.username}
                  </p>
                  <p className="text-xs text-gray-500 truncate">@{friend.username}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Public Channels Section */}
      {hasChannels && (
        <div className="border-b border-gray-100">
          <div className="flex items-center gap-2 px-4 py-2 bg-gray-50 text-sm font-medium text-gray-700">
            <Hash className="w-4 h-4" />
            {t('search.publicChannels')}
            <span className="text-xs text-gray-400">({results.publicChannels?.total || 0})</span>
          </div>
          <div className="divide-y divide-gray-50">
            {channelItems.map((channel) => (
              <button
                key={channel.id}
                onClick={() => handleChannelClick(channel)}
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 transition-colors text-left"
              >
                <Avatar
                  src={channel.avatarUrl}
                  alt={channel.name}
                  size="sm"
                  positionX={channel.avatarPositionX}
                  positionY={channel.avatarPositionY}
                  zoom={channel.avatarZoom}
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">{channel.name}</p>
                  <p className="text-xs text-gray-500 truncate">
                    {channel.memberCount} {t('search.members')}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Strangers Section */}
      {hasStrangers && (
        <div>
          <div className="flex items-center gap-2 px-4 py-2 bg-gray-50 text-sm font-medium text-gray-700">
            <UserPlus className="w-4 h-4" />
            {t('search.people')}
            <span className="text-xs text-gray-400">({strangerItems.length})</span>
          </div>
          <div className="divide-y divide-gray-50">
            {strangerItems.map((stranger) => (
              <button
                key={stranger.id}
                onClick={() => handleStrangerClick(stranger)}
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 transition-colors text-left"
              >
                <Avatar
                  src={stranger.avatarUrl}
                  alt={stranger.displayName || stranger.username}
                  size="sm"
                  positionX={stranger.avatarPositionX}
                  positionY={stranger.avatarPositionY}
                  zoom={stranger.avatarZoom}
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">
                    {stranger.displayName || stranger.username}
                  </p>
                  <p className="text-xs text-gray-500 truncate">@{stranger.username}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
