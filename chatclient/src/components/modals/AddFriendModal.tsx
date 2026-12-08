import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, UserPlus, Clock, Loader2 } from 'lucide-react';
import { useUIStore } from '../../store/uiStore';
import { usePresenceStore } from '../../store/presenceStore';
import { useFriendStore } from '../../store/friendStore';
import { userApi, type StrangerUser } from '../../api/userApi';
import { friendApi } from '../../api/friendApi';
import { Avatar } from '../common/Avatar';
import { DraggableDialog } from '../common/DraggableDialog';
import { FriendRequestDialog } from './FriendRequestDialog';
import { toast } from 'react-hot-toast';
import { getServerErrorMessage } from '../../utils/apiError';

const ITEMS_PER_PAGE = 10;

export function AddFriendModal() {
  const { t } = useTranslation();
  const isOpen = useUIStore((state) => state.showAddFriendModal);
  const closeModal = useUIStore((state) => state.setShowAddFriendModal);
  const initialQuery = useUIStore((state) => state.addFriendInitialQuery);
  const clearInitialQuery = useUIStore((state) => state.clearAddFriendInitialQuery);
  const userStatuses = usePresenceStore((state) => state.userStatuses);
  const addSentRequest = useFriendStore((state) => state.addSentRequest);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Data state
  const [users, setUsers] = useState<StrangerUser[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // Track users currently being sent a request
  const [sendingRequests, setSendingRequests] = useState<Set<number>>(new Set());

  // Track the query that was actually searched (for showing results count)
  const [searchedQuery, setSearchedQuery] = useState<string>('');

  // Friend request dialog state
  const [friendRequestDialogOpen, setFriendRequestDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<StrangerUser | null>(null);

  // Helper to get real-time status
  const getStatus = (userId: number, fallbackStatus: 'ONLINE' | 'OFFLINE' | 'AWAY') => {
    return userStatuses.get(userId) || fallbackStatus;
  };

  // Load initial data
  const loadInitialData = useCallback(async (query: string = '') => {
    setIsSearching(true);
    try {
      const response = await userApi.searchStrangers({
        query: query || undefined,
        offset: 0,
        limit: ITEMS_PER_PAGE,
      });

      setUsers(response.items);
      setTotal(response.total);
      setHasMore(response.hasMore);
      setSearchedQuery(query);
    } catch {
      toast.error(t('modal.addFriend.searchFailed'));
    } finally {
      setIsSearching(false);
    }
  }, [t]);

  // Load more users
  const loadMore = useCallback(async () => {
    if (isLoadingMore || !hasMore) return;

    setIsLoadingMore(true);
    try {
      const response = await userApi.searchStrangers({
        query: searchedQuery || undefined,
        offset: users.length,
        limit: ITEMS_PER_PAGE,
      });

      setUsers((prev) => [...prev, ...response.items]);
      setHasMore(response.hasMore);
    } catch {
      toast.error(t('modal.addFriend.searchFailed'));
    } finally {
      setIsLoadingMore(false);
    }
  }, [users.length, isLoadingMore, hasMore, searchedQuery, t]);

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
    if (!value.trim() && searchedQuery) {
      loadInitialData('');
    }
  };

  // Load initial data when modal opens
  useEffect(() => {
    if (isOpen) {
      const query = initialQuery || '';
      setSearchQuery(query);
      setSearchedQuery('');
      setUsers([]);
      setSendingRequests(new Set());
      loadInitialData(query);
      // Clear the initial query after using it
      if (initialQuery) {
        clearInitialQuery();
      }
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 100);
    }
  }, [isOpen, loadInitialData, initialQuery, clearInitialQuery]);

  // Open friend request dialog
  const handleOpenFriendRequestDialog = useCallback((user: StrangerUser) => {
    setSelectedUser(user);
    setFriendRequestDialogOpen(true);
  }, []);

  // Handle sending friend request with message
  const handleSendRequest = useCallback(async (message: string) => {
    if (!selectedUser || sendingRequests.has(selectedUser.id)) return;

    setSendingRequests((prev) => new Set(prev).add(selectedUser.id));
    try {
      const friendship = await friendApi.sendFriendRequest({ targetUserId: selectedUser.id, message });

      // Update local state to show pending status
      setUsers((prev) =>
        prev.map((u) =>
          u.id === selectedUser.id
            ? { ...u, requestStatus: 'PENDING_SENT' as const, pendingRequestId: friendship.id }
            : u
        )
      );

      // Update friend store (WebSocket will also update, but this is immediate)
      addSentRequest(friendship);

      toast.success(t('modal.addFriend.requestSent', { name: selectedUser.displayName }));
    } catch (error) {
      const message = getServerErrorMessage(error) || t('modal.addFriend.requestFailed');
      toast.error(message);
      throw error;
    } finally {
      setSendingRequests((prev) => {
        const next = new Set(prev);
        if (selectedUser) next.delete(selectedUser.id);
        return next;
      });
    }
  }, [selectedUser, sendingRequests, addSentRequest, t]);

  // Render user item
  const renderUserItem = (user: StrangerUser) => {
    const status = getStatus(user.id, user.status);
    const isSending = sendingRequests.has(user.id);
    const isPendingSent = user.requestStatus === 'PENDING_SENT';
    const isPendingReceived = user.requestStatus === 'PENDING_RECEIVED';

    return (
      <div
        key={user.id}
        className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-gray-50 transition-colors"
      >
        {/* Avatar */}
        <Avatar
          src={user.avatarUrl}
          alt={user.displayName}
          size="md"
          status={status}
          showStatus
        />

        {/* User info */}
        <div className="flex-1 min-w-0">
          <p className="font-medium text-gray-900 truncate">{user.displayName}</p>
          <p className="text-sm text-gray-500 truncate">@{user.username}</p>
        </div>

        {/* Action button / Status indicator */}
        {isPendingSent ? (
          <div className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-amber-600 border border-amber-200 bg-amber-50/50 rounded-full">
            <Clock className="w-3.5 h-3.5" />
            <span className="font-medium">{t('modal.addFriend.pending')}</span>
          </div>
        ) : isPendingReceived ? (
          <span className="text-xs text-gray-500 italic">
            {t('modal.addFriend.requestReceived')}
          </span>
        ) : (
          <button
            onClick={() => handleOpenFriendRequestDialog(user)}
            disabled={isSending}
            className="group flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-medium text-brand-600 bg-transparent border border-brand-300 rounded-full hover:bg-brand-600 hover:text-white hover:border-brand-600 hover:shadow-md hover:shadow-brand-200 active:scale-95 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-brand-600 disabled:hover:border-brand-300 disabled:hover:shadow-none disabled:active:scale-100"
          >
            {isSending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <UserPlus className="w-3.5 h-3.5 transition-transform duration-200 group-hover:scale-110" />
            )}
            <span>{isSending ? t('common.sending') : t('modal.addFriend.addFriend')}</span>
          </button>
        )}
      </div>
    );
  };

  return (
    <DraggableDialog
      open={isOpen}
      onClose={() => closeModal(false)}
      title={t('modal.addFriend.title')}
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
              placeholder={t('modal.addFriend.searchPlaceholder')}
              className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent focus:bg-white text-sm transition-all"
            />
          </div>
          {!isSearching && searchedQuery && searchQuery.trim() === searchedQuery && (
            <p className="text-xs text-gray-400 mt-2">
              {t('modal.addFriend.resultsCount', { count: total })}
            </p>
          )}
        </div>

        {/* User List */}
        <div className="flex-1 overflow-y-auto px-3 py-2 min-h-[200px]">
          {isSearching ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-6 w-6 border-2 border-gray-300 border-t-brand-600"></div>
            </div>
          ) : users.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="w-16 h-16 mb-4 rounded-full bg-gray-100 flex items-center justify-center">
                <Search className="w-8 h-8 text-gray-300" />
              </div>
              <p className="text-sm text-gray-500">
                {searchQuery
                  ? t('modal.addFriend.noResults')
                  : t('modal.addFriend.searchToFind')}
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-0.5">
                {users.map(renderUserItem)}
              </div>

              {/* Load more button */}
              {hasMore && (
                <div className="flex justify-center py-3">
                  <button
                    onClick={loadMore}
                    disabled={isLoadingMore}
                    className="text-sm text-brand-600 hover:text-brand-700 font-medium disabled:opacity-50"
                  >
                    {isLoadingMore ? t('common.loading') : t('modal.addFriend.loadMore')}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-gray-100 bg-gray-50/50 flex items-center justify-end">
          <button
            onClick={() => closeModal(false)}
            className="px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
          >
            {t('common.close')}
          </button>
        </div>
      </div>

      {/* Friend Request Dialog */}
      {selectedUser && (
        <FriendRequestDialog
          isOpen={friendRequestDialogOpen}
          displayName={selectedUser.displayName}
          onClose={() => setFriendRequestDialogOpen(false)}
          onSend={handleSendRequest}
        />
      )}
    </DraggableDialog>
  );
}
