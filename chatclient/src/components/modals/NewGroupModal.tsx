import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, Camera, X, Users, Check, UserPlus } from 'lucide-react';
import { useUIStore } from '../../store/uiStore';
import { usePresenceStore } from '../../store/presenceStore';
import { useAuthStore } from '../../store/authStore';
import { friendApi } from '../../api/friendApi';
import { roomApi } from '../../api/roomApi';
import { useChatStore } from '../../store/chatStore';
import { Avatar } from '../common/Avatar';
import { DraggableDialog } from '../common/DraggableDialog';
import { AvatarPositionModal } from './AvatarPositionModal';
import type { User } from '../../types';
import type { Friend } from '../../types/friend';
import { toast } from 'react-hot-toast';
import { clsx } from 'clsx';
import { useSettingsStore } from '../../store/settingsStore';
import { maxRoomMembersOf } from '../../utils/serverSettings';
import { validateFileSize } from '../../utils/fileValidation';
import { getServerErrorMessage } from '../../utils/apiError';

const ITEMS_PER_PAGE = 10;
const MAX_ITEMS = 50;
const GROUP_NAME_MIN_LENGTH = 2;
const GROUP_NAME_MAX_LENGTH = 50;

export function NewGroupModal() {
  const { t } = useTranslation();
  const isOpen = useUIStore((state) => state.showNewGroupModal);
  const closeModal = useUIStore((state) => state.toggleNewGroupModal);
  const initialMembers = useUIStore((state) => state.createGroupInitialMembers);
  const addRoom = useChatStore((state) => state.addRoom);
  const setActiveRoom = useChatStore((state) => state.setActiveRoom);
  const userStatuses = usePresenceStore((state) => state.userStatuses);
  const currentUser = useAuthStore((state) => state.user);

  // Helper to get the actual friend (the other user, not the current user) from a friendship
  const getFriendUser = useCallback((friendship: Friend) => {
    return friendship.user.id === currentUser?.id ? friendship.friend : friendship.user;
  }, [currentUser?.id]);

  // Group info state
  const [groupName, setGroupName] = useState('');
  const [groupNameError, setGroupNameError] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const [avatarPositionX, setAvatarPositionX] = useState(50);
  const [avatarPositionY, setAvatarPositionY] = useState(50);
  const [avatarZoom, setAvatarZoom] = useState(1.0);
  const [showAvatarPositionModal, setShowAvatarPositionModal] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Selection state
  const [selectedUsers, setSelectedUsers] = useState<User[]>([]);
  const maxRoomMembers = useSettingsStore((state) => maxRoomMembersOf(state.clientSettings));
  // The creator is a member too
  const exceedsMemberLimit = selectedUsers.length + 1 > maxRoomMembers;
  const [isCreating, setIsCreating] = useState(false);

  // Friends list state
  const [friends, setFriends] = useState<Friend[]>([]);
  const [_friendsTotal, setFriendsTotal] = useState(0);
  const [friendsHasMore, setFriendsHasMore] = useState(false);
  const [friendsLoading, setFriendsLoading] = useState(false);

  // Track current query
  const currentQueryRef = useRef<string>('');

  // Helper to get real-time status
  const getStatus = (userId: number, fallbackStatus: 'ONLINE' | 'OFFLINE' | 'AWAY') => {
    return userStatuses.get(userId) || fallbackStatus;
  };

  // Validate group name
  const validateGroupName = useCallback((value: string): string | null => {
    const trimmed = value.trim();
    if (!trimmed) {
      return t('modal.newGroup.nameRequired');
    }
    if (trimmed.length < GROUP_NAME_MIN_LENGTH) {
      return t('modal.newGroup.nameMinLength', { min: GROUP_NAME_MIN_LENGTH });
    }
    if (trimmed.length > GROUP_NAME_MAX_LENGTH) {
      return t('modal.newGroup.nameMaxLength', { max: GROUP_NAME_MAX_LENGTH });
    }
    return null;
  }, [t]);

  // Load friends (initial load only, reset=true)
  const loadFriends = useCallback(async (query: string = '') => {
    setIsSearching(true);
    try {
      const response = await friendApi.searchFriends({
        query: query || undefined,
        offset: 0,
        limit: ITEMS_PER_PAGE,
      });

      setFriends(response.items);
      setFriendsTotal(response.total);
      setFriendsHasMore(response.hasMore && response.items.length < MAX_ITEMS);
      currentQueryRef.current = query;
    } catch {
      toast.error(t('modal.newGroup.loadFailed'));
    } finally {
      setIsSearching(false);
    }
  }, [t]);

  // Load more friends
  const loadMoreFriends = useCallback(async () => {
    if (friendsLoading || friends.length >= MAX_ITEMS) return;

    setFriendsLoading(true);
    try {
      const response = await friendApi.searchFriends({
        query: currentQueryRef.current || undefined,
        offset: friends.length,
        limit: ITEMS_PER_PAGE,
      });

      const newFriends = [...friends, ...response.items];
      setFriends(newFriends);
      setFriendsHasMore(response.hasMore && newFriends.length < MAX_ITEMS);
    } catch {
      toast.error(t('modal.newGroup.loadFailed'));
    } finally {
      setFriendsLoading(false);
    }
  }, [friends, friendsLoading, t]);

  // Handle search on Enter
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      loadFriends(searchQuery.trim());
    }
  };

  // Handle search input change
  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    // If cleared, reset to initial load
    if (!value.trim() && currentQueryRef.current) {
      loadFriends('');
    }
  };

  // Load initial data when modal opens
  useEffect(() => {
    if (isOpen) {
      setGroupName('');
      setGroupNameError(null);
      setAvatarFile(null);
      setAvatarPreviewUrl(null);
      setAvatarPositionX(50);
      setAvatarPositionY(50);
      setAvatarZoom(1.0);
      setSearchQuery('');
      setFriends([]);
      setFriendsTotal(0);
      setFriendsHasMore(false);
      currentQueryRef.current = '';
      // Pre-populate with initial members if provided (e.g., from DM room's "New Group" button)
      setSelectedUsers(initialMembers && initialMembers.length > 0 ? [...initialMembers] : []);
      loadFriends('');
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 100);
    }
  }, [isOpen, initialMembers, loadFriends]);

  // Handle avatar file selection
  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast.error(t('modal.newGroup.avatarMustBeImage'));
      return;
    }
    const sizeCheck = validateFileSize(file);
    if (!sizeCheck.valid) {
      toast.error(sizeCheck.error ?? t('modal.newGroup.avatarMustBeImage'));
      if (avatarInputRef.current) {
        avatarInputRef.current.value = '';
      }
      return;
    }

    setAvatarFile(file);
    const previewUrl = URL.createObjectURL(file);
    setAvatarPreviewUrl(previewUrl);
    setAvatarPositionX(50);
    setAvatarPositionY(50);
    setAvatarZoom(1.0);
    setShowAvatarPositionModal(true);

    // Reset input
    if (avatarInputRef.current) {
      avatarInputRef.current.value = '';
    }
  };

  // Handle avatar position save
  const handleSaveAvatarPosition = (posX: number, posY: number, zoom: number) => {
    setAvatarPositionX(posX);
    setAvatarPositionY(posY);
    setAvatarZoom(zoom);
    setShowAvatarPositionModal(false);
  };

  // Handle avatar position cancel
  const handleCancelAvatarPosition = () => {
    // If this was a new upload, clear the avatar
    if (avatarPreviewUrl) {
      URL.revokeObjectURL(avatarPreviewUrl);
    }
    setAvatarFile(null);
    setAvatarPreviewUrl(null);
    setShowAvatarPositionModal(false);
  };

  // Remove avatar
  const handleRemoveAvatar = () => {
    if (avatarPreviewUrl) {
      URL.revokeObjectURL(avatarPreviewUrl);
    }
    setAvatarFile(null);
    setAvatarPreviewUrl(null);
    setAvatarPositionX(50);
    setAvatarPositionY(50);
    setAvatarZoom(1.0);
  };

  // Toggle user selection
  const toggleUser = (friend: Friend) => {
    const user = getFriendUser(friend);
    setSelectedUsers(prev => {
      const isSelected = prev.some(u => u.id === user.id);
      if (isSelected) {
        return prev.filter(u => u.id !== user.id);
      } else {
        return [...prev, user];
      }
    });
  };

  // Remove user from selection
  const removeUser = (userId: number) => {
    setSelectedUsers(prev => prev.filter(u => u.id !== userId));
  };

  // Handle create group
  const handleCreateGroup = async () => {
    // Validate group name
    const nameError = validateGroupName(groupName);
    if (nameError) {
      setGroupNameError(nameError);
      return;
    }

    // Validate minimum members
    if (selectedUsers.length < 2) {
      toast.error(t('modal.newGroup.selectAtLeastTwo'));
      return;
    }
    if (exceedsMemberLimit) {
      toast.error(t('memberLimit.exceeded', { max: maxRoomMembers, count: selectedUsers.length + 1 }));
      return;
    }

    setIsCreating(true);
    try {
      const room = await roomApi.createGroupRoom({
        name: groupName.trim(),
        participantIds: selectedUsers.map(u => u.id),
        avatar: avatarFile,
        avatarPositionX: Math.round(avatarPositionX),
        avatarPositionY: Math.round(avatarPositionY),
        avatarZoom,
      });
      addRoom(room);
      setActiveRoom(room.id);
      closeModal();
      toast.success(t('modal.newGroup.groupCreated'));
    } catch (error) {
      toast.error(getServerErrorMessage(error) ?? t('modal.newGroup.groupCreateFailed'));
    } finally {
      setIsCreating(false);
    }
  };

  // Check if a friend is selected
  const isUserSelected = (userId: number) => {
    return selectedUsers.some(u => u.id === userId);
  };

  // Cleanup preview URL on unmount
  useEffect(() => {
    return () => {
      if (avatarPreviewUrl) {
        URL.revokeObjectURL(avatarPreviewUrl);
      }
    };
  }, [avatarPreviewUrl]);


  return (
    <>
      <DraggableDialog
        open={isOpen}
        onClose={closeModal}
        title={t('modal.newGroup.title')}
        width="w-[640px] max-w-[95vw]"
        noPadding
      >
        <div className="flex flex-col" style={{ maxHeight: 'calc(80vh - 60px)' }}>
          {/* Header: Avatar + Group Name */}
          <div className="px-4 py-4 border-b border-gray-100">
            <div className="flex items-start gap-4">
              {/* Avatar placeholder */}
              <div className="relative flex-shrink-0">
                <div
                  className={clsx(
                    'w-16 h-16 rounded-full overflow-hidden bg-gray-100 flex items-center justify-center cursor-pointer',
                    'border-2 border-dashed border-gray-300 hover:border-brand-400 transition-colors',
                    avatarPreviewUrl && 'border-solid border-transparent'
                  )}
                  onClick={() => avatarInputRef.current?.click()}
                >
                  {avatarPreviewUrl ? (
                    <img
                      src={avatarPreviewUrl}
                      alt=""
                      className="w-full h-full object-cover"
                      style={{
                        transformOrigin: `${avatarPositionX}% ${avatarPositionY}%`,
                        transform: `scale(${avatarZoom})`,
                      }}
                    />
                  ) : (
                    <Camera className="w-6 h-6 text-gray-400" />
                  )}
                </div>
                {avatarPreviewUrl && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveAvatar();
                    }}
                    className="absolute -top-1 -right-1 w-5 h-5 bg-gray-600 hover:bg-gray-700 text-white rounded-full flex items-center justify-center transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
              </div>

              {/* Group name input */}
              <div className="flex-1 min-w-0">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t('modal.newGroup.groupName')} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => {
                    setGroupName(e.target.value);
                    if (groupNameError) setGroupNameError(null);
                  }}
                  onBlur={() => {
                    if (groupName.trim()) {
                      const error = validateGroupName(groupName);
                      setGroupNameError(error);
                    }
                  }}
                  placeholder={t('modal.newGroup.groupNamePlaceholder')}
                  maxLength={GROUP_NAME_MAX_LENGTH}
                  className={clsx(
                    'w-full px-3 py-2 bg-gray-50 border rounded-lg focus:outline-none focus:ring-2 focus:bg-white text-sm transition-all',
                    groupNameError
                      ? 'border-red-300 focus:ring-red-500 focus:border-red-500'
                      : 'border-gray-200 focus:ring-brand-500 focus:border-transparent'
                  )}
                />
                <div className="flex justify-between mt-1">
                  {groupNameError ? (
                    <p className="text-xs text-red-500">{groupNameError}</p>
                  ) : (
                    <p className="text-xs text-gray-400">{t('modal.newGroup.nameHint')}</p>
                  )}
                  <p className="text-xs text-gray-400">{groupName.length}/{GROUP_NAME_MAX_LENGTH}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Body: Two columns */}
          <div className="flex-1 flex min-h-0 overflow-hidden">
            {/* Left column: Friend list (60%) */}
            <div className="w-[60%] flex flex-col min-h-0 border-r border-gray-100">
              {/* Search box */}
              <div className="px-3 py-2 border-b border-gray-50">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={t('modal.newGroup.searchPlaceholder')}
                    className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent focus:bg-white text-sm transition-all"
                  />
                </div>
              </div>

              {/* Friend list */}
              <div className="flex-1 overflow-y-auto px-2 py-1">
                {isSearching && friends.length === 0 ? (
                  <div className="flex justify-center py-8">
                    <div className="animate-spin rounded-full h-6 w-6 border-2 border-gray-300 border-t-brand-600"></div>
                  </div>
                ) : friends.length === 0 ? (
                  <div className="text-center py-8 text-gray-500 text-sm">
                    {t('modal.newGroup.noFriends')}
                  </div>
                ) : (
                  <div className="space-y-0.5">
                    {friends.map((friendship) => {
                      const user = getFriendUser(friendship);
                      const isSelected = isUserSelected(user.id);
                      const status = getStatus(user.id, user.status);

                      return (
                        <button
                          key={friendship.id}
                          onClick={() => toggleUser(friendship)}
                          className={clsx(
                            'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all',
                            isSelected
                              ? 'bg-brand-50 ring-1 ring-brand-200'
                              : 'hover:bg-gray-50'
                          )}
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
                          <div className="flex-1 text-left min-w-0">
                            <p className={clsx(
                              'font-medium truncate',
                              isSelected ? 'text-brand-900' : 'text-gray-900'
                            )}>
                              {user.displayName}
                            </p>
                            <p className="text-sm text-gray-500 truncate">@{user.username}</p>
                          </div>

                          {/* Selection indicator (right side) */}
                          <div
                            className={clsx(
                              'w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-colors',
                              isSelected
                                ? 'border-brand-600 bg-brand-600'
                                : 'border-gray-300'
                            )}
                          >
                            {isSelected && <Check className="w-3 h-3 text-white" />}
                          </div>
                        </button>
                      );
                    })}

                    {/* Load more button */}
                    {friendsHasMore && (
                      <div className="pt-2 pb-1">
                        <button
                          onClick={loadMoreFriends}
                          disabled={friendsLoading}
                          className="w-full py-2 text-sm text-brand-600 hover:text-brand-700 hover:bg-brand-50 rounded-lg transition-colors disabled:opacity-50"
                        >
                          {friendsLoading ? (
                            <span className="flex items-center justify-center gap-2">
                              <div className="animate-spin rounded-full h-4 w-4 border-2 border-brand-300 border-t-brand-600"></div>
                              {t('common.loading')}
                            </span>
                          ) : (
                            t('modal.newGroup.loadMore')
                          )}
                        </button>
                      </div>
                    )}

                    {/* Max reached message */}
                    {!friendsHasMore && friends.length >= MAX_ITEMS && (
                      <p className="text-xs text-gray-400 text-center py-2">
                        {t('modal.newGroup.useSearchForMore')}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right column: Selected users (40%) - always visible */}
            <div className="w-[40%] flex flex-col min-h-0 bg-gray-50/50">
              {/* Header */}
              <div className="px-3 py-2.5 border-b border-gray-100">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-gray-500" />
                  <span className="text-sm font-medium text-gray-700">{t('modal.newGroup.selected')}</span>
                  <span className={clsx(
                    'ml-auto px-2 py-0.5 text-xs font-semibold rounded-full',
                    selectedUsers.length > 0
                      ? 'bg-brand-100 text-brand-700'
                      : 'bg-gray-200 text-gray-500'
                  )}>
                    {selectedUsers.length}
                  </span>
                </div>
              </div>

              {/* Selected users list or empty state */}
              <div className="flex-1 overflow-y-auto p-2">
                {selectedUsers.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-4">
                    <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mb-3">
                      <UserPlus className="w-6 h-6 text-gray-400" />
                    </div>
                    <p className="text-sm text-gray-500">{t('modal.newGroup.selectFriendsHint')}</p>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedUsers.map((user) => (
                      <div
                        key={user.id}
                        className="flex items-center gap-1.5 pl-1 pr-2 py-1 bg-white rounded-full border border-gray-200 shadow-sm"
                      >
                        <Avatar
                          src={user.avatarUrl}
                          alt={user.displayName}
                          size="xs"
                        />
                        <span className="text-sm text-gray-700 max-w-[140px] truncate">
                          {user.displayName}
                        </span>
                        <button
                          onClick={() => removeUser(user.id)}
                          className="p-0.5 hover:bg-gray-100 rounded-full transition-colors"
                        >
                          <X className="w-3.5 h-3.5 text-gray-400 hover:text-gray-600" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-4 py-3 border-t border-gray-100 bg-gray-50/50 flex items-center justify-between gap-3">
            <p className={clsx('text-xs', exceedsMemberLimit ? 'text-red-600' : 'text-gray-500')}>
              {selectedUsers.length < 2
                ? t('modal.newGroup.selectAtLeastTwoHint')
                : exceedsMemberLimit
                  ? t('memberLimit.exceeded', { max: maxRoomMembers, count: selectedUsers.length + 1 })
                  : t('modal.newGroup.membersCount', { count: selectedUsers.length + 1 })}
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={closeModal}
                className="px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={handleCreateGroup}
                disabled={selectedUsers.length < 2 || !groupName.trim() || isCreating || exceedsMemberLimit}
                className="px-4 py-2 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {isCreating ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-2 border-white/30 border-t-white"></div>
                    {t('common.creating')}
                  </>
                ) : (
                  t('modal.newGroup.createGroup')
                )}
              </button>
            </div>
          </div>
        </div>
      </DraggableDialog>

      {/* Avatar Position Modal */}
      {avatarPreviewUrl && (
        <AvatarPositionModal
          isOpen={showAvatarPositionModal}
          imageUrl={avatarPreviewUrl}
          initialPositionX={avatarPositionX}
          initialPositionY={avatarPositionY}
          initialZoom={avatarZoom}
          onSave={handleSaveAvatarPosition}
          onCancel={handleCancelAvatarPosition}
        />
      )}
    </>
  );
}
