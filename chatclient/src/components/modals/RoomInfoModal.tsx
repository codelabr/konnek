import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { getIntlLocale } from '../../i18n';
import { Hash, Users, Calendar, Loader2 } from 'lucide-react';
import { useUIStore } from '../../store/uiStore';
import { useChatStore } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';
import { roomApi } from '../../api/roomApi';
import { Avatar } from '../common/Avatar';
import { DraggableDialog } from '../common/DraggableDialog';
import { useDisplayName } from '../../hooks/useDisplayName';
import type { Room, User } from '../../types';

const MEMBERS_PER_PAGE = 20;

// Sub-component to use useDisplayName hook for each member
interface MemberItemProps {
  member: User;
  isCurrentUser: boolean;
  onClick: (e: React.MouseEvent) => void;
}

function MemberItem({ member, isCurrentUser, onClick }: MemberItemProps) {
  const { t } = useTranslation();
  const displayName = useDisplayName(member.id, member.displayName || member.username || '');

  return (
    <button
      onClick={(e) => onClick(e)}
      className={`w-full flex items-center gap-3 p-2 rounded-lg transition-colors text-left ${
        isCurrentUser ? 'cursor-default' : 'hover:bg-gray-50 cursor-pointer'
      }`}
    >
      <Avatar
        src={member.avatarUrl}
        alt={displayName}
        size="sm"
        positionX={member.avatarPositionX}
        positionY={member.avatarPositionY}
        zoom={member.avatarZoom}
      />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-900 truncate">
          {displayName}
          {isCurrentUser && <span className="text-gray-500 font-normal"> ({t('common.you')})</span>}
        </p>
        {member.displayName && member.username && (
          <p className="text-xs text-gray-500 truncate">@{member.username}</p>
        )}
      </div>
    </button>
  );
}

export function RoomInfoModal() {
  const { t, i18n } = useTranslation();
  const roomId = useUIStore((state) => state.roomInfoModalRoomId);
  const closeModal = useUIStore((state) => state.closeRoomInfoModal);
  const rooms = useChatStore((state) => state.rooms);
  const setViewProfileUserId = useUIStore((state) => state.setViewProfileUserId);
  const currentUser = useAuthStore((state) => state.user);

  const [room, setRoom] = useState<Room | null>(null);
  const [members, setMembers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMembers, setIsLoadingMembers] = useState(false);
  const [membersTotal, setMembersTotal] = useState(0);
  const [hasMoreMembers, setHasMoreMembers] = useState(false);
  const [membersOffset, setMembersOffset] = useState(0);

  const isOpen = roomId !== null;

  // Load room data when modal opens
  useEffect(() => {
    if (roomId) {
      // First try to get room from local state
      const localRoom = rooms.find((r) => r.id === roomId);
      if (localRoom) {
        setRoom(localRoom);
        setMembers(localRoom.participants || []);
        setMembersTotal(localRoom.participants?.length || 0);
        setHasMoreMembers(false);
      } else {
        // Fetch from API
        loadRoomData(roomId);
      }
      // Always load members with pagination
      loadMembers(roomId, 0, true);
    }
  }, [roomId, rooms]);

  // Reset state when modal closes
  useEffect(() => {
    if (!isOpen) {
      setRoom(null);
      setMembers([]);
      setMembersTotal(0);
      setHasMoreMembers(false);
      setMembersOffset(0);
    }
  }, [isOpen]);

  const loadRoomData = async (id: number) => {
    setIsLoading(true);
    try {
      const roomData = await roomApi.getRoomById(id);
      setRoom(roomData);
    } catch (error) {
      console.error('Failed to load room:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadMembers = async (id: number, offset: number, reset: boolean = false) => {
    setIsLoadingMembers(true);
    try {
      const response = await roomApi.getRoomMembers(id, {
        limit: MEMBERS_PER_PAGE,
        offset,
      });
      if (reset) {
        setMembers(response.members || []);
      } else {
        setMembers((prev) => [...prev, ...(response.members || [])]);
      }
      setMembersTotal(response.total);
      setHasMoreMembers(response.hasMore);
      setMembersOffset(offset + (response.members?.length || 0));
    } catch (error) {
      console.error('Failed to load members:', error);
    } finally {
      setIsLoadingMembers(false);
    }
  };

  const handleLoadMoreMembers = useCallback(() => {
    if (roomId && !isLoadingMembers && hasMoreMembers) {
      loadMembers(roomId, membersOffset);
    }
  }, [roomId, isLoadingMembers, hasMoreMembers, membersOffset]);

  const handleMemberClick = (userId: number, e: React.MouseEvent) => {
    // Don't open profile for current user
    if (currentUser?.id === userId) return;
    setViewProfileUserId(userId, e);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString(getIntlLocale(i18n.language), {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  const isChannel = room?.type === 'CHANNEL';
  const isGroup = room?.type === 'GROUP';

  return (
    <DraggableDialog
      open={isOpen}
      onClose={closeModal}
      title={isChannel ? t('modal.roomInfo.channelInfo') : t('modal.roomInfo.groupInfo')}
      width="max-w-md"
      noPadding
    >
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
        </div>
      ) : room ? (
        <div className="flex flex-col">
          {/* Header with avatar and name */}
          <div className="px-6 py-4 border-b border-gray-100">
            <div className="flex items-center gap-4">
              <Avatar
                src={room.avatarUrl}
                alt={room.name}
                size="lg"
                positionX={room.avatarPositionX}
                positionY={room.avatarPositionY}
                zoom={room.avatarZoom}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  {isChannel && <Hash className="w-5 h-5 text-purple-600 flex-shrink-0" />}
                  {isGroup && <Users className="w-5 h-5 text-green-600 flex-shrink-0" />}
                  <h3 className="text-lg font-semibold text-gray-900 truncate">{room.name}</h3>
                </div>
                {room.description && (
                  <p className="text-sm text-gray-500 mt-1 line-clamp-2">{room.description}</p>
                )}
              </div>
            </div>
          </div>

          {/* Info section */}
          <div className="px-6 py-4 border-b border-gray-100 space-y-3">
            <div className="flex items-center gap-3 text-sm">
              <Users className="w-4 h-4 text-gray-400" />
              <span className="text-gray-600">
                {t('modal.roomInfo.memberCount', { count: membersTotal })}
              </span>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <Calendar className="w-4 h-4 text-gray-400" />
              <span className="text-gray-600">
                {t('modal.roomInfo.createdOn', { date: formatDate(room.createdAt) })}
              </span>
            </div>
          </div>

          {/* Members section */}
          <div className="px-6 py-4">
            <h4 className="text-sm font-medium text-gray-900 mb-3">
              {t('modal.roomInfo.members')}
            </h4>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {members.map((member) => {
                const isCurrentUser = currentUser?.id === member.id;
                return (
                  <MemberItem
                    key={member.id}
                    member={member}
                    isCurrentUser={isCurrentUser}
                    onClick={(e) => handleMemberClick(member.id, e)}
                  />
                );
              })}

              {/* Load more */}
              {hasMoreMembers && (
                <div className="pt-2 text-center">
                  <button
                    onClick={handleLoadMoreMembers}
                    disabled={isLoadingMembers}
                    className="text-sm text-brand-600 hover:text-brand-700 hover:underline disabled:opacity-50 transition-colors"
                  >
                    {isLoadingMembers ? t('common.loading') : t('modal.roomInfo.loadMoreMembers')}
                  </button>
                </div>
              )}

              {/* Loading indicator */}
              {isLoadingMembers && members.length === 0 && (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center py-12 text-gray-500">
          {t('modal.roomInfo.notFound')}
        </div>
      )}
    </DraggableDialog>
  );
}
