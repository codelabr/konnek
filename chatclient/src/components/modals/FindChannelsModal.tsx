import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Hash,
  Info,
  ChevronDown,
  Loader2,
  Users,
  Plus,
  ArrowLeft,
  Camera,
  X,
} from 'lucide-react';
import { useUIStore } from '../../store/uiStore';
import { useChatStore } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';
import { roomApi } from '../../api/roomApi';
import { Avatar } from '../common/Avatar';
import { DraggableDialog } from '../common/DraggableDialog';
import { Tooltip } from '../common/Tooltip';
import { AvatarPositionModal } from './AvatarPositionModal';
import type { Room } from '../../types';
import { toast } from 'react-hot-toast';
import { clsx } from 'clsx';
import { validateFileSize } from '../../utils/fileValidation';
import { getServerErrorMessage } from '../../utils/apiError';

type SortBy = 'members' | 'name';
type DialogMode = 'find' | 'create';

const CHANNELS_PER_PAGE = 10;
const SEARCH_DEBOUNCE_MS = 300;

export function FindChannelsModal() {
  const { t } = useTranslation();
  const isOpen = useUIStore((state) => state.showFindChannelsModal);
  const closeModal = useUIStore((state) => state.toggleFindChannelsModal);
  const openRoomInfoModal = useUIStore((state) => state.openRoomInfoModal);
  const addRoom = useChatStore((state) => state.addRoom);
  const removeRoom = useChatStore((state) => state.removeRoom);
  const setActiveRoom = useChatStore((state) => state.setActiveRoom);
  const rooms = useChatStore((state) => state.rooms);

  // Mode state
  const [mode, setMode] = useState<DialogMode>('find');
  const [isTransitioning, setIsTransitioning] = useState(false);

  // Find mode state
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortBy>('members');
  const [showSortDropdown, setShowSortDropdown] = useState(false);
  const [channels, setChannels] = useState<Room[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [confirmingLeaveId, setConfirmingLeaveId] = useState<number | null>(null);
  const confirmTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sortDropdownRef = useRef<HTMLDivElement>(null);
  const currentSearchRef = useRef('');

  // Create mode state
  const [channelName, setChannelName] = useState('');
  const [channelDescription, setChannelDescription] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarPositionX, setAvatarPositionX] = useState(50);
  const [avatarPositionY, setAvatarPositionY] = useState(50);
  const [avatarZoom, setAvatarZoom] = useState(1.0);
  const [showAvatarPositionModal, setShowAvatarPositionModal] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [nameSuggestions, setNameSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isCheckingName, setIsCheckingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [isShaking, setIsShaking] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const suggestionsDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);

  const sortOptions: { value: SortBy; label: string }[] = [
    { value: 'members', label: t('modal.findChannels.sortByMembers') },
    { value: 'name', label: t('modal.findChannels.sortByName') },
  ];

  // Load channels on open
  useEffect(() => {
    if (isOpen && mode === 'find') {
      loadChannels('', sortBy, 0, true);
    }
  }, [isOpen, mode]);

  // Reset state when modal closes
  useEffect(() => {
    if (!isOpen) {
      // Reset find mode state
      setSearchQuery('');
      setSortBy('members');
      setChannels([]);
      setTotal(0);
      setHasMore(false);
      setOffset(0);
      setConfirmingLeaveId(null);
      currentSearchRef.current = '';

      // Reset create mode state
      setChannelName('');
      setChannelDescription('');
      setAvatarFile(null);
      setAvatarPreview(null);
      setAvatarPositionX(50);
      setAvatarPositionY(50);
      setAvatarZoom(1.0);
      setNameSuggestions([]);
      setShowSuggestions(false);
      setNameError(null);

      // Reset mode
      setMode('find');
      setIsTransitioning(false);
    }
  }, [isOpen]);

  // Close sort dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (sortDropdownRef.current && !sortDropdownRef.current.contains(event.target as Node)) {
        setShowSortDropdown(false);
      }
      if (suggestionsRef.current && !suggestionsRef.current.contains(event.target as Node) &&
          nameInputRef.current && !nameInputRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    };

    if (showSortDropdown || showSuggestions) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showSortDropdown, showSuggestions]);

  // Clear confirm timeout on unmount
  useEffect(() => {
    return () => {
      if (confirmTimeoutRef.current) {
        clearTimeout(confirmTimeoutRef.current);
      }
      if (suggestionsDebounceRef.current) {
        clearTimeout(suggestionsDebounceRef.current);
      }
    };
  }, []);

  // Mode transition
  const switchToCreateMode = useCallback(() => {
    setIsTransitioning(true);
    setTimeout(() => {
      setMode('create');
      setTimeout(() => setIsTransitioning(false), 50);
    }, 150);
  }, []);

  const switchToFindMode = useCallback(() => {
    setIsTransitioning(true);
    // Reset create form
    setChannelName('');
    setChannelDescription('');
    setAvatarFile(null);
    setAvatarPreview(null);
    setAvatarPositionX(50);
    setAvatarPositionY(50);
    setAvatarZoom(1.0);
    setNameSuggestions([]);
    setShowSuggestions(false);
    setNameError(null);

    setTimeout(() => {
      setMode('find');
      // Reload channels
      loadChannels('', sortBy, 0, true);
      setTimeout(() => setIsTransitioning(false), 50);
    }, 150);
  }, [sortBy]);

  const loadChannels = async (
    search: string,
    sort: SortBy,
    offsetVal: number,
    reset: boolean = false
  ) => {
    if (reset) {
      setIsLoading(true);
    } else {
      setIsLoadingMore(true);
    }
    currentSearchRef.current = search;

    try {
      const response = await roomApi.searchPublicChannels({
        search: search || undefined,
        sortBy: sort,
        sortOrder: sort === 'members' ? 'desc' : 'asc',
        limit: CHANNELS_PER_PAGE,
        offset: offsetVal,
      });

      // Handle response - ensure channels is always an array
      const channelsList = response.channels || [];
      const totalCount = response.total || 0;
      const hasMoreItems = response.hasMore || false;

      if (reset) {
        setChannels(channelsList);
      } else {
        setChannels((prev) => [...prev, ...channelsList]);
      }
      setTotal(totalCount);
      setHasMore(hasMoreItems);
      setOffset(offsetVal + channelsList.length);
    } catch (error) {
      console.error('Failed to load channels:', error);
      toast.error(t('modal.findChannels.loadFailed'));
    } finally {
      setIsLoading(false);
      setIsLoadingMore(false);
    }
  };

  const handleSearch = () => {
    loadChannels(searchQuery, sortBy, 0, true);
  };

  const handleSortChange = (newSort: SortBy) => {
    setSortBy(newSort);
    setShowSortDropdown(false);
    loadChannels(currentSearchRef.current, newSort, 0, true);
  };

  const handleLoadMore = useCallback(() => {
    if (!isLoadingMore && hasMore) {
      loadChannels(currentSearchRef.current, sortBy, offset);
    }
  }, [isLoadingMore, hasMore, sortBy, offset]);

  const handleJoinChannel = async (channel: Room) => {
    try {
      await roomApi.joinRoom(channel.id);
      addRoom(channel);
      // Add ourselves to the channel's participants so the list reflects the joined status
      const currentUser = useAuthStore.getState().user;
      if (currentUser) {
        setChannels((prev) =>
          prev.map((c) => (c.id === channel.id ? { ...c, participants: [...(c.participants || []), currentUser] } : c))
        );
      }
      toast.success(t('modal.findChannels.joined'));
    } catch (error) {
      console.error('Failed to join channel:', error);
      toast.error(getServerErrorMessage(error) ?? t('modal.findChannels.joinFailed'));
    }
  };

  const handleLeaveClick = (channelId: number) => {
    if (confirmingLeaveId === channelId) {
      // Already confirming, proceed with leave
      handleLeaveChannel(channelId);
    } else {
      // Start confirmation
      setConfirmingLeaveId(channelId);
      // Reset after 3 seconds
      if (confirmTimeoutRef.current) {
        clearTimeout(confirmTimeoutRef.current);
      }
      confirmTimeoutRef.current = setTimeout(() => {
        setConfirmingLeaveId(null);
      }, 3000);
    }
  };

  const handleLeaveChannel = async (channelId: number) => {
    try {
      await roomApi.leaveRoom(channelId);
      removeRoom(channelId);
      // Update channel in list to reflect left status
      setChannels((prev) =>
        prev.map((c) => (c.id === channelId ? { ...c, participants: (c.participants || []).slice(0, -1) } : c))
      );
      setConfirmingLeaveId(null);
      toast.success(t('modal.findChannels.left'));
    } catch (error) {
      console.error('Failed to leave channel:', error);
      toast.error(t('modal.findChannels.leaveFailed'));
    }
  };

  const handleInfoClick = (channelId: number) => {
    openRoomInfoModal(channelId);
  };

  const handleViewChannel = (channelId: number) => {
    setActiveRoom(channelId);
    closeModal();
  };

  const isAlreadyMember = (channelId: number) => {
    return rooms.some((r) => r.id === channelId);
  };

  const getMemberCount = (channel: Room) => {
    return channel.participants?.length || 0;
  };

  // Create mode handlers
  const handleNameChange = useCallback((value: string) => {
    setChannelName(value);
    setNameError(null);

    // Clear existing debounce
    if (suggestionsDebounceRef.current) {
      clearTimeout(suggestionsDebounceRef.current);
    }

    if (value.trim().length < 2) {
      setNameSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    // Debounce suggestions fetch
    suggestionsDebounceRef.current = setTimeout(async () => {
      setIsCheckingName(true);
      try {
        const result = await roomApi.getChannelNameSuggestions(value.trim());
        setNameSuggestions(result.names);
        setShowSuggestions(result.names.length > 0);

        // Check for exact match
        if (result.exactMatch) {
          setNameError(t('modal.findChannels.nameExists'));
        }
      } catch (error) {
        console.error('Failed to fetch suggestions:', error);
      } finally {
        setIsCheckingName(false);
      }
    }, SEARCH_DEBOUNCE_MS);
  }, [t]);

  const handleAvatarChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // Same effective per-file limit the server applies to channel avatars
    const sizeCheck = validateFileSize(file);
    if (!sizeCheck.valid) {
      if (sizeCheck.error) toast.error(sizeCheck.error);
      e.target.value = '';
      return;
    }

    setAvatarFile(file);

    // Create preview URL
    const previewUrl = URL.createObjectURL(file);
    setAvatarPreview(previewUrl);

    // Reset position and zoom for new image
    setAvatarPositionX(50);
    setAvatarPositionY(50);
    setAvatarZoom(1.0);

    // Show position modal
    setShowAvatarPositionModal(true);

    // Clear input
    if (avatarInputRef.current) {
      avatarInputRef.current.value = '';
    }
  }, []);

  const handleAvatarPositionSave = useCallback((posX: number, posY: number, zoom: number) => {
    setAvatarPositionX(posX);
    setAvatarPositionY(posY);
    setAvatarZoom(zoom);
    setShowAvatarPositionModal(false);
  }, []);

  const handleAvatarPositionCancel = useCallback(() => {
    // If canceling on first upload, clear the avatar
    if (avatarPreview) {
      URL.revokeObjectURL(avatarPreview);
    }
    setAvatarFile(null);
    setAvatarPreview(null);
    setAvatarPositionX(50);
    setAvatarPositionY(50);
    setAvatarZoom(1.0);
    setShowAvatarPositionModal(false);
  }, [avatarPreview]);

  const handleRemoveAvatar = useCallback(() => {
    if (avatarPreview) {
      URL.revokeObjectURL(avatarPreview);
    }
    setAvatarFile(null);
    setAvatarPreview(null);
    setAvatarPositionX(50);
    setAvatarPositionY(50);
    setAvatarZoom(1.0);
  }, [avatarPreview]);

  const handleEditAvatarPosition = useCallback(() => {
    if (avatarPreview) {
      setShowAvatarPositionModal(true);
    }
  }, [avatarPreview]);

  const handleCreateChannel = useCallback(async () => {
    const trimmedName = channelName.trim();

    if (!trimmedName) {
      setNameError(t('modal.findChannels.nameRequired'));
      nameInputRef.current?.focus();
      return;
    }

    if (trimmedName.length < 2) {
      setNameError(t('modal.findChannels.nameTooShort'));
      nameInputRef.current?.focus();
      return;
    }

    // Final check for existing name
    setIsCreating(true);
    try {
      const checkResult = await roomApi.getChannelNameSuggestions(trimmedName);
      if (checkResult.exactMatch) {
        setNameError(t('modal.findChannels.nameExists'));
        setIsShaking(true);
        setTimeout(() => setIsShaking(false), 500);
        nameInputRef.current?.focus();
        setIsCreating(false);
        return;
      }

      // Create the channel
      await roomApi.createPublicChannel({
        name: trimmedName,
        description: channelDescription.trim() || undefined,
        avatar: avatarFile,
        avatarPositionX,
        avatarPositionY,
        avatarZoom,
      });

      toast.success(t('modal.findChannels.channelCreated'));
      switchToFindMode();
    } catch (error) {
      console.error('Failed to create channel:', error);
      toast.error(getServerErrorMessage(error) ?? t('modal.findChannels.createFailed'));
    } finally {
      setIsCreating(false);
    }
  }, [channelName, channelDescription, avatarFile, avatarPositionX, avatarPositionY, avatarZoom, t, switchToFindMode]);

  // Render find mode header
  const renderFindHeader = () => (
    <div
      className={clsx(
        'flex items-center justify-between px-6 py-4 border-b border-neutral-200 flex-shrink-0 cursor-grab',
      )}
    >
      <h2 className="text-lg font-semibold text-neutral-900 select-none">
        {t('modal.findChannels.title')}
      </h2>
      <button
        onClick={closeModal}
        className="p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded transition-all duration-150"
        aria-label={t('common.closeDialog', 'Close dialog')}
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );

  // Render create mode header
  const renderCreateHeader = () => (
    <div
      className={clsx(
        'flex items-center justify-between px-6 py-4 border-b border-neutral-200 flex-shrink-0 cursor-grab',
      )}
    >
      <div className="flex items-center gap-3">
        <button
          onClick={switchToFindMode}
          className="p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded transition-all duration-150"
          aria-label={t('common.back', 'Back')}
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <h2 className="text-lg font-semibold text-neutral-900 select-none">
          {t('modal.findChannels.createChannel')}
        </h2>
      </div>
      <button
        onClick={closeModal}
        className="p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded transition-all duration-150"
        aria-label={t('common.closeDialog', 'Close dialog')}
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );

  // Render find mode content
  const renderFindContent = () => (
    <div className="flex flex-col h-full">
      {/* Search and Sort - single row */}
      <div className="px-6 py-3 border-b border-gray-100 flex-shrink-0">
        <div className="flex items-center gap-3">
          {/* Search input */}
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            placeholder={t('modal.findChannels.searchPlaceholder')}
            className="flex-1 px-3 py-2 bg-gray-100 border border-transparent rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white text-sm"
          />

          {/* Sort dropdown */}
          <div className="relative flex-shrink-0" ref={sortDropdownRef}>
            <button
              onClick={() => setShowSortDropdown(!showSortDropdown)}
              className="flex items-center gap-1 px-3 py-2 text-sm text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors whitespace-nowrap"
            >
              {t('modal.findChannels.sortedBy', { field: sortOptions.find((o) => o.value === sortBy)?.label })}
              <ChevronDown className="w-4 h-4" />
            </button>

            {showSortDropdown && (
              <div className="absolute right-0 top-full mt-1 w-40 bg-white rounded-lg shadow-xl border border-gray-200 py-1 z-50">
                {sortOptions.map((option) => (
                  <button
                    key={option.value}
                    onClick={() => handleSortChange(option.value)}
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

          {/* Create channel button - subtle */}
          <Tooltip text={t('modal.findChannels.createChannel')} position="bottom">
            <button
              onClick={switchToCreateMode}
              className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors flex-shrink-0"
            >
              <Plus className="w-5 h-5" />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Channels list */}
      <div className="flex-1 overflow-y-auto min-h-0">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
          </div>
        ) : channels.length === 0 ? (
          <div className="flex items-center justify-center py-12 text-gray-500">
            {t('modal.findChannels.noChannels')}
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {channels.map((channel, index) => {
              const isMember = isAlreadyMember(channel.id);
              const isConfirming = confirmingLeaveId === channel.id;
              const memberCount = getMemberCount(channel);
              const isFirstRow = index === 0;

              return (
                <div
                  key={channel.id}
                  className="flex items-center gap-3 px-6 py-3 hover:bg-gray-50 transition-colors"
                >
                  {/* Avatar */}
                  <Avatar
                    src={channel.avatarUrl}
                    alt={channel.name}
                    size="md"
                    positionX={channel.avatarPositionX}
                    positionY={channel.avatarPositionY}
                    zoom={channel.avatarZoom}
                  />

                  {/* Channel info */}
                  <div className="flex-1 min-w-0 overflow-hidden">
                    <button
                      onClick={() => isMember && handleViewChannel(channel.id)}
                      className={`flex items-center gap-1.5 max-w-full ${isMember ? 'hover:underline cursor-pointer' : ''}`}
                      disabled={!isMember}
                    >
                      <Hash className="w-4 h-4 text-purple-600 flex-shrink-0" />
                      <span className="font-medium text-gray-900 truncate block">{channel.name}</span>
                    </button>
                    {channel.description && (
                      <p className="text-sm text-gray-500 truncate mt-0.5">{channel.description}</p>
                    )}
                  </div>

                  {/* Member count */}
                  <div className="flex items-center gap-1 text-sm text-gray-500 flex-shrink-0">
                    <Users className="w-4 h-4" />
                    <span>{memberCount.toLocaleString()}</span>
                  </div>

                  {/* Info button */}
                  <Tooltip text={t('modal.findChannels.viewInfo')} position={isFirstRow ? 'bottom' : 'top'}>
                    <button
                      onClick={() => handleInfoClick(channel.id)}
                      className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors flex-shrink-0"
                    >
                      <Info className="w-4 h-4" />
                    </button>
                  </Tooltip>

                  {/* Join/Leave button */}
                  {isMember ? (
                    <button
                      onClick={() => handleLeaveClick(channel.id)}
                      className={`px-3 py-1.5 text-sm font-medium rounded-lg transition-colors flex-shrink-0 whitespace-nowrap ${
                        isConfirming
                          ? 'bg-red-600 text-white hover:bg-red-700'
                          : 'text-gray-600 border border-gray-300 hover:bg-gray-100'
                      }`}
                    >
                      {isConfirming ? t('modal.findChannels.confirm') : t('common.leave')}
                    </button>
                  ) : (
                    <button
                      onClick={() => handleJoinChannel(channel)}
                      className="px-3 py-1.5 text-sm font-medium bg-brand-600 text-white rounded-lg hover:bg-brand-700 transition-colors flex-shrink-0"
                    >
                      {t('common.join')}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Load more */}
        {!isLoading && channels.length > 0 && (
          <div className="py-4 text-center border-t border-gray-100">
            {hasMore ? (
              <button
                onClick={handleLoadMore}
                disabled={isLoadingMore}
                className="text-sm text-gray-500 hover:text-gray-700 hover:underline transition-colors disabled:opacity-50"
              >
                {isLoadingMore ? (
                  <span className="flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {t('common.loading')}
                  </span>
                ) : (
                  t('modal.findChannels.loadMore', { showing: channels.length, total })
                )}
              </button>
            ) : (
              <span className="text-sm text-gray-400">
                {t('modal.findChannels.noMore')}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );

  // Render create mode content
  const renderCreateContent = () => (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto px-6 py-4">
        {/* Avatar section */}
        <div className="flex flex-col items-center mb-6">
          <div className="relative group">
            <div className="w-24 h-24 rounded-full overflow-hidden bg-gray-100 border-2 border-gray-200">
              {avatarPreview ? (
                <img
                  src={avatarPreview}
                  alt=""
                  className="w-full h-full object-cover"
                  style={{
                    transformOrigin: `${avatarPositionX}% ${avatarPositionY}%`,
                    transform: `scale(${avatarZoom})`,
                  }}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <Hash className="w-10 h-10 text-gray-300" />
                </div>
              )}
            </div>

            {/* Avatar action buttons */}
            <div className="absolute inset-0 rounded-full flex items-center justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity bg-black/30">
              <Tooltip text={avatarPreview ? t('modal.findChannels.changeAvatar') : t('modal.findChannels.addAvatar')} position="bottom">
                <button
                  onClick={() => avatarInputRef.current?.click()}
                  className="p-1.5 bg-black/60 hover:bg-black/80 text-white rounded-full transition-colors"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </Tooltip>

              {avatarPreview && (
                <>
                  <Tooltip text={t('modal.findChannels.repositionAvatar')} position="bottom">
                    <button
                      onClick={handleEditAvatarPosition}
                      className="p-1.5 bg-black/60 hover:bg-black/80 text-white rounded-full transition-colors"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
                      </svg>
                    </button>
                  </Tooltip>
                  <Tooltip text={t('modal.findChannels.removeAvatar')} position="bottom">
                    <button
                      onClick={handleRemoveAvatar}
                      className="p-1.5 bg-black/60 hover:bg-black/80 text-white rounded-full transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </Tooltip>
                </>
              )}
            </div>

            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarChange}
              className="hidden"
            />
          </div>
          <p className="text-xs text-gray-500 mt-2">{t('modal.findChannels.avatarHint')}</p>
        </div>

        {/* Channel name */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {t('modal.findChannels.channelName')} <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <input
              ref={nameInputRef}
              type="text"
              value={channelName}
              onChange={(e) => handleNameChange(e.target.value)}
              onFocus={() => nameSuggestions.length > 0 && setShowSuggestions(true)}
              placeholder={t('modal.findChannels.channelNamePlaceholder')}
              maxLength={50}
              className={clsx(
                'w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 transition-colors',
                nameError
                  ? 'border-red-300 focus:ring-red-500 focus:border-red-500'
                  : 'border-gray-300 focus:ring-brand-500 focus:border-brand-500'
              )}
            />
            {isCheckingName && (
              <div className="absolute right-3 top-1/2 -translate-y-1/2">
                <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
              </div>
            )}

            {/* Suggestions dropdown */}
            {showSuggestions && nameSuggestions.length > 0 && (
              <div
                ref={suggestionsRef}
                className="absolute left-0 right-0 top-full mt-1 bg-white rounded-lg shadow-xl border border-gray-200 py-1 z-50 max-h-40 overflow-y-auto"
              >
                <p className="px-3 py-1 text-xs text-gray-500">{t('modal.findChannels.similarChannels')}</p>
                {nameSuggestions.map((name, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    <Hash className="w-4 h-4 text-purple-600" />
                    <span>{name}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          {nameError && (
            <p className="text-xs text-red-500 mt-1">{nameError}</p>
          )}
          <p className="text-xs text-gray-400 mt-1">{channelName.length}/50</p>
        </div>

        {/* Description */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {t('modal.findChannels.channelDescription')}
          </label>
          <textarea
            value={channelDescription}
            onChange={(e) => setChannelDescription(e.target.value)}
            placeholder={t('modal.findChannels.channelDescriptionPlaceholder')}
            maxLength={200}
            rows={3}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 resize-none"
          />
          <p className="text-xs text-gray-400 mt-1">{channelDescription.length}/200</p>
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-200 bg-gray-50">
        <button
          onClick={switchToFindMode}
          disabled={isCreating}
          className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
        >
          {t('common.cancel')}
        </button>
        <button
          onClick={handleCreateChannel}
          disabled={isCreating || !channelName.trim()}
          className="px-4 py-2 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
        >
          {isCreating && <Loader2 className="w-4 h-4 animate-spin" />}
          {t('modal.findChannels.create')}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <DraggableDialog
        open={isOpen}
        onClose={closeModal}
        renderHeader={mode === 'find' ? renderFindHeader() : renderCreateHeader()}
        width={mode === 'find' ? 'max-w-3xl' : 'max-w-md'}
        minWidth={mode === 'find' ? 'min-w-2xl' : 'min-w-[400px]'}
        height={mode === 'find' ? 'h-[70vh] min-h-[400px]' : 'h-auto min-h-[400px] max-h-[80vh]'}
        noPadding
        className={clsx(
          'transition-all duration-300 ease-in-out',
          isShaking && 'animate-shake',
          isTransitioning && 'opacity-90'
        )}
      >
        <div
          className={clsx(
            'h-full transition-opacity duration-150',
            isTransitioning ? 'opacity-0' : 'opacity-100'
          )}
        >
          {mode === 'find' ? renderFindContent() : renderCreateContent()}
        </div>
      </DraggableDialog>

      {/* Avatar Position Modal */}
      {avatarPreview && (
        <AvatarPositionModal
          isOpen={showAvatarPositionModal}
          imageUrl={avatarPreview}
          initialPositionX={avatarPositionX}
          initialPositionY={avatarPositionY}
          initialZoom={avatarZoom}
          onSave={handleAvatarPositionSave}
          onCancel={handleAvatarPositionCancel}
        />
      )}
    </>
  );
}
