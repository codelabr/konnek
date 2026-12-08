import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, Check } from 'lucide-react';
import { useUIStore } from '../../store/uiStore';
import { usePresenceStore } from '../../store/presenceStore';
import { userApi } from '../../api/userApi';
import { roomApi } from '../../api/roomApi';
import { useChatStore } from '../../store/chatStore';
import { Avatar } from '../common/Avatar';
import { DraggableDialog } from '../common/DraggableDialog';
import { CollapsibleSection } from '../common/CollapsibleSection';
import type { User } from '../../types';
import { toast } from 'react-hot-toast';

const ITEMS_PER_PAGE = 10;
const MAX_ITEMS_PER_GROUP = 50;

export function NewChatModal() {
  const { t } = useTranslation();
  const isOpen = useUIStore((state) => state.showNewChatModal);
  const closeModal = useUIStore((state) => state.toggleNewChatModal);
  const addRoom = useChatStore((state) => state.addRoom);
  const setActiveRoom = useChatStore((state) => state.setActiveRoom);
  const userStatuses = usePresenceStore((state) => state.userStatuses);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Selection state
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [isStartingChat, setIsStartingChat] = useState(false);

  // Data state
  const [friends, setFriends] = useState<User[]>([]);
  const [friendsTotal, setFriendsTotal] = useState(0);
  const [friendsHasMore, setFriendsHasMore] = useState(false);
  const [friendsLoading, setFriendsLoading] = useState(false);

  const [others, setOthers] = useState<User[]>([]);
  const [othersTotal, setOthersTotal] = useState(0);
  const [othersHasMore, setOthersHasMore] = useState(false);
  const [othersLoading, setOthersLoading] = useState(false);

  // Track current query to reset when search changes
  const currentQueryRef = useRef<string>('');

  // Helper to get real-time status
  const getStatus = (userId: number, fallbackStatus: 'ONLINE' | 'OFFLINE' | 'AWAY') => {
    return userStatuses.get(userId) || fallbackStatus;
  };

  // Load initial data
  const loadInitialData = useCallback(async (query: string = '') => {
    setIsSearching(true);
    setSelectedUser(null); // Clear selection on new search
    try {
      const response = await userApi.searchForChat({
        query: query || undefined,
        friendsOffset: 0,
        friendsLimit: ITEMS_PER_PAGE,
        othersOffset: 0,
        othersLimit: ITEMS_PER_PAGE,
      });

      setFriends(response.friends.items);
      setFriendsTotal(response.friends.total);
      setFriendsHasMore(response.friends.hasMore && response.friends.items.length < MAX_ITEMS_PER_GROUP);

      setOthers(response.others.items);
      setOthersTotal(response.others.total);
      setOthersHasMore(response.others.hasMore && response.others.items.length < MAX_ITEMS_PER_GROUP);

      currentQueryRef.current = query;
    } catch {
      toast.error(t('modal.newChat.searchFailed'));
    } finally {
      setIsSearching(false);
    }
  }, [t]);

  // Load more friends
  const loadMoreFriends = useCallback(async () => {
    if (friendsLoading || friends.length >= MAX_ITEMS_PER_GROUP) return;

    setFriendsLoading(true);
    try {
      const response = await userApi.searchForChat({
        query: currentQueryRef.current || undefined,
        friendsOffset: friends.length,
        friendsLimit: ITEMS_PER_PAGE,
        othersOffset: others.length,
        othersLimit: 0,
      });

      const newFriends = [...friends, ...response.friends.items];
      setFriends(newFriends);
      setFriendsHasMore(response.friends.hasMore && newFriends.length < MAX_ITEMS_PER_GROUP);
    } catch {
      toast.error(t('modal.newChat.searchFailed'));
    } finally {
      setFriendsLoading(false);
    }
  }, [friends, others.length, friendsLoading, t]);

  // Load more others
  const loadMoreOthers = useCallback(async () => {
    if (othersLoading || others.length >= MAX_ITEMS_PER_GROUP) return;

    setOthersLoading(true);
    try {
      const response = await userApi.searchForChat({
        query: currentQueryRef.current || undefined,
        friendsOffset: friends.length,
        friendsLimit: 0,
        othersOffset: others.length,
        othersLimit: ITEMS_PER_PAGE,
      });

      const newOthers = [...others, ...response.others.items];
      setOthers(newOthers);
      setOthersHasMore(response.others.hasMore && newOthers.length < MAX_ITEMS_PER_GROUP);
    } catch {
      toast.error(t('modal.newChat.searchFailed'));
    } finally {
      setOthersLoading(false);
    }
  }, [friends.length, others, othersLoading, t]);

  // Handle search on Enter
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      loadInitialData(searchQuery.trim());
    }
  };

  // Handle search input change
  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    // If cleared, reset to initial load
    if (!value.trim() && currentQueryRef.current) {
      loadInitialData('');
    }
  };

  // Load initial data when modal opens
  useEffect(() => {
    if (isOpen) {
      setSearchQuery('');
      setSelectedUser(null);
      loadInitialData('');
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 100);
    }
  }, [isOpen, loadInitialData]);

  // Handle starting chat
  const handleStartChat = async () => {
    if (!selectedUser) return;

    setIsStartingChat(true);
    try {
      const room = await roomApi.createDirectRoom(selectedUser.id);
      addRoom(room);
      setActiveRoom(room.id);
      closeModal();
      toast.success(t('modal.newChat.chatStarted'));
    } catch {
      toast.error(t('modal.newChat.chatStartFailed'));
    } finally {
      setIsStartingChat(false);
    }
  };

  // Handle user selection
  const handleSelectUser = (user: User) => {
    setSelectedUser(prev => prev?.id === user.id ? null : user);
  };

  // Render user item
  const renderUserItem = (user: User) => {
    const isSelected = selectedUser?.id === user.id;
    const status = getStatus(user.id, user.status);

    return (
      <button
        key={user.id}
        onClick={() => handleSelectUser(user)}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all ${
          isSelected
            ? 'bg-brand-50 ring-1 ring-brand-200'
            : 'hover:bg-gray-50'
        }`}
      >
        {/* Selection indicator */}
        <div
          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
            isSelected
              ? 'border-brand-600 bg-brand-600'
              : 'border-gray-300'
          }`}
        >
          {isSelected && <Check className="w-3 h-3 text-white" />}
        </div>

        {/* Avatar */}
        <Avatar
          src={user.avatarUrl}
          alt={user.displayName}
          size="md"
          status={status}
          showStatus
        />

        {/* User info */}
        <div className="flex-1 text-left min-w-0">
          <p className={`font-medium truncate ${isSelected ? 'text-brand-900' : 'text-gray-900'}`}>
            {user.displayName}
          </p>
          <p className="text-sm text-gray-500 truncate">@{user.username}</p>
        </div>
      </button>
    );
  };

  return (
    <DraggableDialog
      open={isOpen}
      onClose={closeModal}
      title={t('modal.newChat.title')}
      width="max-w-md"
      noPadding
    >
      <div className="flex flex-col" style={{ maxHeight: 'calc(80vh - 60px)' }}>
        {/* Search Box */}
        <div className="px-4 py-3 border-b border-gray-100">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t('modal.newChat.searchPlaceholder')}
              className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent focus:bg-white text-sm transition-all"
            />
          </div>
          {isSearching && (
            <p className="text-xs text-gray-400 mt-2 text-center">{t('common.searching')}</p>
          )}
        </div>

        {/* User List */}
        <div className="flex-1 overflow-y-auto px-3 py-2">
          {/* Friends Section */}
          <CollapsibleSection
            title={t('modal.newChat.friends')}
            count={friends.length}
            total={friendsTotal}
            defaultExpanded={true}
            hasMore={friendsHasMore}
            onLoadMore={loadMoreFriends}
            isLoading={friendsLoading}
            loadMoreText={t('modal.newChat.loadMore')}
            maxReachedText={t('modal.newChat.useSearchForMore')}
            emptyText={t('modal.newChat.noFriends')}
            isEmpty={friends.length === 0 && !isSearching}
            variant="subtle"
          >
            <div className="space-y-0.5">
              {friends.map(renderUserItem)}
            </div>
          </CollapsibleSection>

          {/* Others Section */}
          <CollapsibleSection
            title={t('modal.newChat.others')}
            count={others.length}
            total={othersTotal}
            defaultExpanded={false}
            hasMore={othersHasMore}
            onLoadMore={loadMoreOthers}
            isLoading={othersLoading}
            loadMoreText={t('modal.newChat.loadMore')}
            maxReachedText={t('modal.newChat.useSearchForMore')}
            emptyText={t('modal.newChat.noOthers')}
            isEmpty={others.length === 0 && !isSearching}
            variant="subtle"
          >
            <div className="space-y-0.5">
              {others.map(renderUserItem)}
            </div>
          </CollapsibleSection>

          {/* Initial loading state */}
          {isSearching && friends.length === 0 && others.length === 0 && (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-6 w-6 border-2 border-gray-300 border-t-brand-600"></div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-gray-100 bg-gray-50/50 flex items-center justify-end gap-3">
          <button
            onClick={closeModal}
            className="px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={handleStartChat}
            disabled={!selectedUser || isStartingChat}
            className="px-4 py-2 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isStartingChat ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-2 border-white/30 border-t-white"></div>
                {t('common.creating')}
              </>
            ) : (
              t('modal.newChat.startChat')
            )}
          </button>
        </div>
      </div>
    </DraggableDialog>
  );
}
