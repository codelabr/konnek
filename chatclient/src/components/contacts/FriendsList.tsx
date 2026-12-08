import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, ChevronDown, MoreVertical, MessageSquare, User, UserMinus, UserPlus, Users, AlertTriangle } from 'lucide-react';
import { useFriendStore } from '../../store/friendStore';
import { useChatStore } from '../../store/chatStore';
import { useUIStore } from '../../store/uiStore';
import { useAuthStore } from '../../store/authStore';
import { Avatar } from '../common/Avatar';
import { DraggableDialog } from '../common/DraggableDialog';
import { roomApi } from '../../api/roomApi';
import { friendApi } from '../../api/friendApi';
import type { Friend } from '../../types/friend';
import type { User as UserType } from '../../types';

type SortOption = 'name' | 'online' | 'recent';

export function FriendsList() {
  const { t } = useTranslation();
  const currentUser = useAuthStore((state) => state.user);
  const friends = useFriendStore((state) => state.friends);
  const removeFriend = useFriendStore((state) => state.removeFriend);
  const rooms = useChatStore((state) => state.rooms);
  const setActiveRoom = useChatStore((state) => state.setActiveRoom);
  const setActiveNavTab = useUIStore((state) => state.setActiveNavTab);
  const setViewProfileUserId = useUIStore((state) => state.setViewProfileUserId);
  const openModalWithOrigin = useUIStore((state) => state.openModalWithOrigin);
  const addRoom = useChatStore((state) => state.addRoom);
  const friendsInitialQuery = useUIStore((state) => state.friendsInitialQuery);
  const clearFriendsInitialQuery = useUIStore((state) => state.clearFriendsInitialQuery);
  const contactsView = useUIStore((state) => state.contactsView);

  // Helper to get the "other" user from a friendship (the one who isn't the current user)
  const getOtherUser = useCallback((friendship: Friend): UserType => {
    if (friendship.user.id === currentUser?.id) {
      return friendship.friend;
    }
    return friendship.user;
  }, [currentUser?.id]);

  // Seeded from a "See more" query already waiting in the store when the list mounts
  const [searchQuery, setSearchQuery] = useState(
    () => (contactsView === 'friends' ? friendsInitialQuery : null) ?? ''
  );
  const [sortBy, setSortBy] = useState<SortOption>('name');
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<Friend | null>(null);

  const sortMenuRef = useRef<HTMLDivElement>(null);
  const menuRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(event.target as Node)) {
        setShowSortMenu(false);
      }
      if (openMenuId !== null) {
        const menuRef = menuRefs.current.get(openMenuId);
        if (menuRef && !menuRef.contains(event.target as Node)) {
          setOpenMenuId(null);
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openMenuId]);

  // Apply the initial query from universal search "See more" (adjusting state during render),
  // then consume it from the store
  const pendingInitialQuery = contactsView === 'friends' ? friendsInitialQuery : null;
  const [prevPendingInitialQuery, setPrevPendingInitialQuery] = useState(pendingInitialQuery);
  if (prevPendingInitialQuery !== pendingInitialQuery) {
    setPrevPendingInitialQuery(pendingInitialQuery);
    if (pendingInitialQuery) {
      setSearchQuery(pendingInitialQuery);
    }
  }

  useEffect(() => {
    if (pendingInitialQuery) {
      clearFriendsInitialQuery();
    }
  }, [pendingInitialQuery, clearFriendsInitialQuery]);

  const filteredAndSortedFriends = useMemo(() => {
    let result = [...friends];

    // Filter by search query
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter((f) => {
        const otherUser = getOtherUser(f);
        return otherUser.displayName?.toLowerCase().includes(query) ||
          otherUser.username?.toLowerCase().includes(query);
      });
    }

    // Sort
    switch (sortBy) {
      case 'name':
        result.sort((a, b) => {
          const aUser = getOtherUser(a);
          const bUser = getOtherUser(b);
          return (aUser.displayName || aUser.username || '').localeCompare(
            bUser.displayName || bUser.username || ''
          );
        });
        break;
      case 'online':
        result.sort((a, b) => {
          const aUser = getOtherUser(a);
          const bUser = getOtherUser(b);
          const aOnline = aUser.status === 'ONLINE';
          const bOnline = bUser.status === 'ONLINE';
          if (aOnline === bOnline) {
            return (aUser.displayName || '').localeCompare(bUser.displayName || '');
          }
          return aOnline ? -1 : 1;
        });
        break;
      case 'recent':
        // Friends carry no activity timestamp, so 'recent' sorts by display name
        result.sort((a, b) => {
          const aUser = getOtherUser(a);
          const bUser = getOtherUser(b);
          return (aUser.displayName || '').localeCompare(bUser.displayName || '');
        });
        break;
    }

    return result;
  }, [friends, searchQuery, sortBy, getOtherUser]);

  // Group friends by first letter
  const groupedFriends = useMemo(() => {
    if (sortBy !== 'name') return null;

    const groups: Record<string, Friend[]> = {};
    filteredAndSortedFriends.forEach((friendship) => {
      const otherUser = getOtherUser(friendship);
      const name = otherUser.displayName || otherUser.username || '';
      const firstLetter = name.charAt(0).toUpperCase() || '#';
      if (!groups[firstLetter]) {
        groups[firstLetter] = [];
      }
      groups[firstLetter].push(friendship);
    });

    return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredAndSortedFriends, sortBy, getOtherUser]);

  const handleStartChat = async (friendship: Friend) => {
    setOpenMenuId(null);
    const otherUser = getOtherUser(friendship);
    const friendUserId = otherUser.id;

    // Check if a direct room already exists with this user
    const existingRoom = rooms.find(
      (room) =>
        room.type === 'DIRECT' &&
        room.participants?.some((p) => p.id === friendUserId)
    );

    if (existingRoom) {
      setActiveRoom(existingRoom.id);
      setActiveNavTab('chat');
    } else {
      // Create a new direct room
      try {
        const newRoom = await roomApi.createDirectRoom(friendUserId);
        addRoom(newRoom);
        setActiveRoom(newRoom.id);
        setActiveNavTab('chat');
      } catch (error) {
        console.error('Failed to create direct room:', error);
      }
    }
  };

  const handleRemoveFriend = async () => {
    if (!confirmRemove) return;

    try {
      await friendApi.removeFriend(confirmRemove.id);
      removeFriend(confirmRemove.id);
      setConfirmRemove(null);
    } catch (error) {
      console.error('Failed to remove friend:', error);
    }
  };

  const handleViewProfile = (friendship: Friend, e: React.MouseEvent) => {
    setOpenMenuId(null);
    const otherUser = getOtherUser(friendship);
    setViewProfileUserId(otherUser.id, e);
  };

  const sortOptions: { value: SortOption; label: string }[] = [
    { value: 'name', label: t('contacts.sortByName') },
    { value: 'online', label: t('contacts.sortByOnline') },
    { value: 'recent', label: t('contacts.sortByRecent') },
  ];

  const renderFriendItem = (friendship: Friend) => {
    const otherUser = getOtherUser(friendship);
    return (
      <div
        key={friendship.id}
        className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors group"
      >
        <div className="relative">
          <Avatar
            src={otherUser.avatarUrl}
            alt={otherUser.displayName || otherUser.username || ''}
            size="md"
            positionX={otherUser.avatarPositionX}
            positionY={otherUser.avatarPositionY}
            zoom={otherUser.avatarZoom}
          />
          <span
            className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${
              otherUser.status === 'ONLINE' ? 'bg-emerald-500' : 'bg-gray-300'
            }`}
          />
        </div>

        <div className="flex-1 min-w-0">
          <p className="font-medium text-gray-800 truncate">
            {otherUser.displayName || otherUser.username}
          </p>
          <p className="text-sm text-gray-500">
            {otherUser.status === 'ONLINE' ? t('contacts.online') : t('contacts.offline')}
          </p>
        </div>

        <div
          className="relative"
          ref={(el) => {
            if (el) menuRefs.current.set(friendship.id, el);
          }}
        >
          <button
            onClick={() => setOpenMenuId(openMenuId === friendship.id ? null : friendship.id)}
            className="p-2 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 opacity-0 group-hover:opacity-100 transition-all"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {openMenuId === friendship.id && (
            <div className="absolute right-0 top-full mt-1 w-48 bg-white rounded-lg shadow-xl border border-gray-200 py-1 z-50">
              <button
                onClick={(e) => handleViewProfile(friendship, e)}
                className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                <User className="w-4 h-4" />
                {t('contacts.viewProfile')}
              </button>
              <button
                onClick={() => handleStartChat(friendship)}
                className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                <MessageSquare className="w-4 h-4" />
                {t('contacts.startChat')}
              </button>
              <div className="border-t border-gray-100 my-1" />
              <button
                onClick={() => {
                  setOpenMenuId(null);
                  setConfirmRemove(friendship);
                }}
                className="w-full flex items-center gap-3 px-4 py-2 text-sm text-red-600 hover:bg-red-50"
              >
                <UserMinus className="w-4 h-4" />
                {t('contacts.removeFriend')}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  const handleAddFriend = (e: React.MouseEvent) => {
    openModalWithOrigin('addFriend', e);
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header with Search and Sort on same row */}
      <div className="px-4 py-4 border-b border-gray-200">
        <div className="flex items-center gap-3">
          {/* Search */}
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('contacts.searchFriends')}
              className="w-full pl-9 pr-4 py-2 bg-gray-100 border border-transparent rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white text-sm"
            />
          </div>

          {/* Sort dropdown */}
          <div className="relative" ref={sortMenuRef}>
            <button
              onClick={() => setShowSortMenu(!showSortMenu)}
              className="flex items-center gap-1 px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition-colors border border-gray-200"
            >
              {sortOptions.find((o) => o.value === sortBy)?.label}
              <ChevronDown className="w-4 h-4" />
            </button>

            {showSortMenu && (
              <div className="absolute right-0 top-full mt-1 w-40 bg-white rounded-lg shadow-xl border border-gray-200 py-1 z-50">
                {sortOptions.map((option) => (
                  <button
                    key={option.value}
                    onClick={() => {
                      setSortBy(option.value);
                      setShowSortMenu(false);
                    }}
                    className={`w-full px-4 py-2 text-sm text-left hover:bg-gray-50 ${
                      sortBy === option.value ? 'text-gray-900 font-medium' : 'text-gray-600'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Friends List */}
      <div className="flex-1 overflow-y-auto">
        {filteredAndSortedFriends.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-6">
            {/* Empty state illustration */}
            <div className="w-24 h-24 mb-4 rounded-full bg-brand-50 flex items-center justify-center">
              <Users className="w-12 h-12 text-brand-300" />
            </div>
            <h3 className="text-lg font-medium text-gray-800 mb-2">
              {searchQuery ? t('common.noResults') : t('contacts.noFriends')}
            </h3>
            <p className="text-sm text-gray-500 mb-4 max-w-xs">
              {searchQuery
                ? t('contacts.noFriendsMatchSearch')
                : t('contacts.noFriendsDescription')}
            </p>
            {!searchQuery && (
              <button
                onClick={handleAddFriend}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-lg transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                {t('contacts.addFriend')}
              </button>
            )}
          </div>
        ) : sortBy === 'name' && groupedFriends ? (
          // Grouped by letter
          groupedFriends.map(([letter, friendsInGroup]) => (
            <div key={letter}>
              <div className="px-4 py-2 bg-gray-50 text-sm font-semibold text-gray-600 sticky top-0">
                {letter}
              </div>
              {friendsInGroup.map(renderFriendItem)}
            </div>
          ))
        ) : (
          // Flat list
          filteredAndSortedFriends.map(renderFriendItem)
        )}
      </div>

      {/* Remove Friend Confirmation Dialog */}
      {confirmRemove && (
        <DraggableDialog
          open={true}
          onClose={() => setConfirmRemove(null)}
          title={t('contacts.removeFriend')}
          width="max-w-sm"
          footer={
            <div className="flex items-center justify-between w-full">
              <button
                onClick={handleRemoveFriend}
                className="text-sm font-medium text-red-600 hover:text-red-700 transition-colors"
              >
                {t('contacts.removeFriend')}
              </button>
              <button
                onClick={() => setConfirmRemove(null)}
                className="px-5 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
              >
                {t('common.cancel')}
              </button>
            </div>
          }
        >
          <div className="flex flex-col items-center text-center">
            {/* Friend Avatar */}
            <div className="mb-3">
              <Avatar
                src={getOtherUser(confirmRemove).avatarUrl}
                alt={getOtherUser(confirmRemove).displayName || ''}
                size="lg"
                positionX={getOtherUser(confirmRemove).avatarPositionX}
                positionY={getOtherUser(confirmRemove).avatarPositionY}
                zoom={getOtherUser(confirmRemove).avatarZoom}
              />
            </div>

            {/* Friend Name */}
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              {getOtherUser(confirmRemove).displayName || getOtherUser(confirmRemove).username}
            </h3>

            {/* Warning Message */}
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0" />
              <span>{t('contacts.confirmRemoveFriendMessage')}</span>
            </div>
          </div>
        </DraggableDialog>
      )}
    </div>
  );
}
