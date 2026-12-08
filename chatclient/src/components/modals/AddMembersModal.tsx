import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, Loader2, UserPlus } from 'lucide-react';
import { usePresenceStore } from '../../store/presenceStore';
import { useAuthStore } from '../../store/authStore';
import { roomApi } from '../../api/roomApi';
import { friendApi } from '../../api/friendApi';
import { useChatStore } from '../../store/chatStore';
import { Avatar } from '../common/Avatar';
import { DraggableDialog } from '../common/DraggableDialog';
import type { Room } from '../../types';
import type { Friend } from '../../types/friend';
import { toast } from 'react-hot-toast';
import { useSettingsStore } from '../../store/settingsStore';
import { maxRoomMembersOf } from '../../utils/serverSettings';
import { getServerErrorMessage } from '../../utils/apiError';

const FRIENDS_PER_PAGE = 10;
const MAX_FRIENDS_DISPLAY = 50;
const SEARCH_DEBOUNCE_MS = 300;

interface AddMembersModalProps {
  isOpen: boolean;
  onClose: () => void;
  room: Room;
}

export function AddMembersModal({ isOpen, onClose, room }: AddMembersModalProps) {
  const { t } = useTranslation();
  const updateRoom = useChatStore((state) => state.updateRoom);
  const userStatuses = usePresenceStore((state) => state.userStatuses);
  const currentUser = useAuthStore((state) => state.user);

  // Local state for friends list (not using global store)
  const [displayedFriends, setDisplayedFriends] = useState<Friend[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<number[]>([]);
  const maxRoomMembers = useSettingsStore((state) => maxRoomMembersOf(state.clientSettings));
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [_totalCount, setTotalCount] = useState(0);

  // Refs for debounce
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const currentQueryRef = useRef('');

  // Helper to get the actual friend (the other user, not the current user) from a friendship
  const getFriendUser = useCallback((friendship: Friend) => {
    return friendship.user.id === currentUser?.id ? friendship.friend : friendship.user;
  }, [currentUser?.id]);

  // Get IDs of current room participants
  const existingMemberIds = useMemo(() => {
    return new Set(room.participants.map((p) => p.id));
  }, [room.participants]);

  // Filter out friends who are already in the room
  const eligibleFriends = useMemo(() => {
    return displayedFriends.filter((f) => {
      const friendUser = getFriendUser(f);
      return !existingMemberIds.has(friendUser.id);
    });
  }, [displayedFriends, existingMemberIds, getFriendUser]);

  // Check if we've reached the display cap
  const hasReachedCap = displayedFriends.length >= MAX_FRIENDS_DISPLAY;

  // Helper to get real-time status
  const getStatus = (userId: number, fallbackStatus: 'ONLINE' | 'OFFLINE' | 'AWAY') => {
    return userStatuses.get(userId) || fallbackStatus;
  };

  // Fetch friends from API with pagination
  const fetchFriends = useCallback(async (query: string, offset: number, append: boolean = false) => {
    if (offset === 0) {
      setIsLoading(true);
    } else {
      setIsLoadingMore(true);
    }

    try {
      const response = await friendApi.searchFriends({
        query: query.trim() || undefined,
        offset,
        limit: FRIENDS_PER_PAGE,
      });

      // Only update if the query hasn't changed while we were fetching
      if (currentQueryRef.current === query) {
        if (append) {
          setDisplayedFriends((prev) => [...prev, ...response.items]);
        } else {
          setDisplayedFriends(response.items);
        }
        setHasMore(response.hasMore);
        setTotalCount(response.total);
      }
    } catch (error) {
      console.error('Failed to fetch friends:', error);
      toast.error(t('common.loadFailed'));
    } finally {
      setIsLoading(false);
      setIsLoadingMore(false);
    }
  }, [t]);

  // Handle search with debounce
  const handleSearchChange = useCallback((value: string) => {
    setSearchQuery(value);
    currentQueryRef.current = value;

    // Clear existing timer
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    // Set new debounce timer
    debounceTimerRef.current = setTimeout(() => {
      fetchFriends(value, 0, false);
    }, SEARCH_DEBOUNCE_MS);
  }, [fetchFriends]);

  // Handle Enter key for immediate search
  const handleSearchKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      // Clear debounce timer and search immediately
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      fetchFriends(searchQuery, 0, false);
    }
  }, [fetchFriends, searchQuery]);

  // Handle load more
  const handleLoadMore = useCallback(() => {
    if (!isLoadingMore && hasMore && !hasReachedCap) {
      fetchFriends(searchQuery, displayedFriends.length, true);
    }
  }, [isLoadingMore, hasMore, hasReachedCap, fetchFriends, searchQuery, displayedFriends.length]);

  // Initial fetch when modal opens, reset state when it closes
  useEffect(() => {
    if (isOpen) {
      currentQueryRef.current = '';
      fetchFriends('', 0, false);
    } else {
      // Reset all state when modal closes
      setDisplayedFriends([]);
      setSelectedUsers([]);
      setSearchQuery('');
      setIsLoading(true);
      setHasMore(false);
      setTotalCount(0);
      currentQueryRef.current = '';

      // Clear any pending debounce
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    }
  }, [isOpen, fetchFriends]);

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const toggleUser = (userId: number) => {
    setSelectedUsers((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  // Only users who are not members yet count towards the server's member limit
  const newMemberCount = selectedUsers.filter((id) => !existingMemberIds.has(id)).length;
  const resultingMemberCount = existingMemberIds.size + newMemberCount;
  const exceedsMemberLimit = resultingMemberCount > maxRoomMembers;

  const handleAddMembers = async () => {
    if (selectedUsers.length === 0 || exceedsMemberLimit) return;

    setIsAdding(true);
    try {
      const updatedRoom = await roomApi.addMembers(room.id, selectedUsers);
      // Only update participants, preserve other room data like lastMessage
      updateRoom(room.id, { participants: updatedRoom.participants });
      onClose();
      toast.success(t('groupRoomPanel.membersAdded', { count: selectedUsers.length }));
    } catch (error) {
      console.error('Failed to add members:', error);
      toast.error(getServerErrorMessage(error) ?? t('groupRoomPanel.addMembersFailed'));
    } finally {
      setIsAdding(false);
    }
  };

  const hasNoEligibleFriends = eligibleFriends.length === 0 && !isLoading;
  // Show "Load More" when there are more friends to fetch, regardless of filtering
  const showLoadMore = hasMore && !hasReachedCap && !isLoading;
  const showCapMessage = hasReachedCap && hasMore;

  return (
    <DraggableDialog
      open={isOpen}
      onClose={onClose}
      title={t('groupRoomPanel.addMembers')}
      width="max-w-md"
      footer={
        !isLoading && (
          <div className="flex gap-2 w-full">
            <button
              onClick={onClose}
              className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
            >
              {t('groupRoomPanel.cancel')}
            </button>
            <button
              onClick={handleAddMembers}
              disabled={selectedUsers.length === 0 || isAdding || exceedsMemberLimit}
              className="flex-1 px-4 py-2 text-sm font-medium bg-brand-600 text-white rounded-lg hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
            >
              {isAdding ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              {isAdding
                ? t('common.sending')
                : t('groupRoomPanel.addSelectedMembers', { count: selectedUsers.length })}
            </button>
          </div>
        )
      }
    >
      <div className="space-y-4">
        {/* Search - always visible unless initial loading */}
        {!isLoading && (
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder={t('groupRoomPanel.searchFriends')}
              className="w-full pl-9 pr-3 py-2 bg-gray-100 border border-transparent rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white text-sm"
            />
          </div>
        )}

        {isLoading ? (
          <div className="py-8 text-center">
            <Loader2 className="w-8 h-8 text-brand-500 mx-auto mb-3 animate-spin" />
            <p className="text-gray-500">{t('common.loading')}</p>
          </div>
        ) : hasNoEligibleFriends ? (
          <div className="py-8 text-center">
            <UserPlus className="w-12 h-12 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500">{t('groupRoomPanel.noFriendsToAdd')}</p>
          </div>
        ) : (
          <>
            {/* Selected count */}
            {selectedUsers.length > 0 && (
              <div className="text-sm text-gray-600">
                {t('modal.newGroup.selectedCount', { count: selectedUsers.length })}
              </div>
            )}
            {exceedsMemberLimit && (
              <div className="text-sm text-red-600" role="alert">
                {t('memberLimit.exceeded', { max: maxRoomMembers, count: resultingMemberCount })}
              </div>
            )}

            {/* User list with scrollbar */}
            <div className="space-y-1 max-h-80 overflow-y-auto">
              {eligibleFriends.map((friendship) => {
                const friendUser = getFriendUser(friendship);
                return (
                  <button
                    key={friendUser.id}
                    onClick={() => toggleUser(friendUser.id)}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-lg transition-colors ${
                      selectedUsers.includes(friendUser.id)
                        ? 'bg-brand-50 border border-brand-200'
                        : 'hover:bg-gray-50 border border-transparent'
                    }`}
                  >
                    <Avatar
                      src={friendUser.avatarUrl}
                      alt={friendUser.displayName}
                      size="sm"
                      status={getStatus(friendUser.id, friendUser.status)}
                      showStatus
                    />
                    <div className="flex-1 text-left min-w-0">
                      <p className="font-medium text-gray-900 truncate">
                        {friendUser.displayName}
                      </p>
                      <p className="text-xs text-gray-500 truncate">@{friendUser.username}</p>
                    </div>
                    {selectedUsers.includes(friendUser.id) && (
                      <div className="w-5 h-5 bg-brand-600 rounded-full flex items-center justify-center flex-shrink-0">
                        <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                          <path
                            fillRule="evenodd"
                            d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </div>
                    )}
                  </button>
                );
              })}

              {/* Load More button */}
              {showLoadMore && (
                <button
                  onClick={handleLoadMore}
                  disabled={isLoadingMore}
                  className="w-full py-2 text-sm text-brand-600 hover:bg-brand-50 rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isLoadingMore ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    t('groupRoomPanel.loadMore')
                  )}
                </button>
              )}

              {/* Cap message */}
              {showCapMessage && (
                <p className="text-xs text-gray-500 text-center py-2">
                  {t('groupRoomPanel.maxFriendsReached')}
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </DraggableDialog>
  );
}
