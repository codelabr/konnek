import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  X,
  Pencil,
  Check,
  BellOff,
  Bell,
  Pin,
  PinOff,
  UserPlus,
  ChevronDown,
  ChevronRight,
  Loader2,
  LogOut,
  Users,
  MoreVertical,
  Eye,
  UserMinus,
  Camera,
  Shield,
  ShieldCheck,
  MessageSquareX,
  Trash2,
  Crown,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { validateFileSize } from '../../utils/fileValidation';
import { getServerErrorMessage } from '../../utils/apiError';
import { Avatar } from '../common/Avatar';
import { RoomSharedMedia } from './RoomSharedMedia';
import { RoomSummaryToggle } from '../summary/RoomSummaryToggle';
import { GroupAvatar } from '../common/GroupAvatar';
import { Tooltip } from '../common/Tooltip';
import { AddMembersModal } from '../modals/AddMembersModal';
import { DeleteRoomModal } from '../modals/DeleteRoomModal';
import { useChatStore } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';
import { usePresenceStore } from '../../store/presenceStore';
import { useUIStore } from '../../store/uiStore';
import { useDisplayName } from '../../hooks/useDisplayName';
import { roomApi } from '../../api/roomApi';
import { roomSettingsApi } from '../../api/roomSettingsApi';
import type { Room, User } from '../../types';
import type { RoomSettings } from '../../types/classification';

interface GroupRoomPanelProps {
  room: Room;
  onClose: () => void;
}

// Sub-component for displaying a member with their display name
interface MemberItemProps {
  member: User;
  isCurrentUser: boolean;
  isCreator: boolean;
  canRemove: boolean;
  onViewProfile: (e: React.MouseEvent) => void;
  onRemove: () => void;
  status: 'ONLINE' | 'OFFLINE' | 'AWAY';
  roomType: 'GROUP' | 'CHANNEL';
}

function MemberItem({
  member,
  isCurrentUser,
  isCreator,
  canRemove,
  onViewProfile,
  onRemove,
  status,
  roomType,
}: MemberItemProps) {
  const { t } = useTranslation();
  const displayName = useDisplayName(member.id, member.displayName);
  const [showMenu, setShowMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowMenu(false);
      }
    };
    if (showMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showMenu]);

  // Get role badge for CHANNEL members
  const getRoleBadge = () => {
    if (roomType !== 'CHANNEL') return null;
    if (member.roles?.includes('KONNEK_ADMIN')) {
      return (
        <Tooltip text={t('groupRoomPanel.admin')}>
          <ShieldCheck className="w-4 h-4 text-brand-600" />
        </Tooltip>
      );
    }
    if (member.roles?.includes('KONNEK_MODERATOR')) {
      return (
        <Tooltip text={t('groupRoomPanel.moderator')}>
          <Shield className="w-4 h-4 text-emerald-600" />
        </Tooltip>
      );
    }
    return null;
  };

  return (
    <div className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 group relative">
      <Avatar
        src={member.avatarUrl}
        alt={displayName}
        size="sm"
        status={status}
        showStatus
        positionX={member.avatarPositionX}
        positionY={member.avatarPositionY}
        zoom={member.avatarZoom}
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="text-sm font-medium text-gray-900 truncate">
            {displayName}
            {isCurrentUser && (
              <span className="text-gray-500 font-normal"> ({t('common.you')})</span>
            )}
          </p>
          {isCreator && (
            <Tooltip text={t('groupRoomPanel.creator')}>
              <Crown className="w-4 h-4 text-amber-500" />
            </Tooltip>
          )}
          {getRoleBadge()}
        </div>
        <p className="text-xs text-gray-500 truncate">@{member.username}</p>
      </div>

      {/* Action menu button */}
      {!isCurrentUser && (
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setShowMenu(!showMenu)}
            className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {/* Dropdown menu */}
          {showMenu && (
            <div className="absolute right-0 top-full mt-1 w-40 bg-white border border-gray-200 rounded-lg shadow-lg z-10 py-1">
              <button
                onClick={(e) => {
                  setShowMenu(false);
                  onViewProfile(e);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                <Eye className="w-4 h-4" />
                {t('groupRoomPanel.viewProfile')}
              </button>
              {canRemove && (
                <button
                  onClick={() => {
                    setShowMenu(false);
                    onRemove();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                >
                  <UserMinus className="w-4 h-4" />
                  {t('groupRoomPanel.removeMember')}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function GroupRoomPanel({ room, onClose }: GroupRoomPanelProps) {
  const { t } = useTranslation();
  const currentUser = useAuthStore((state) => state.user);
  const hasRole = useAuthStore((state) => state.hasRole);
  const userStatuses = usePresenceStore((state) => state.userStatuses);
  const updateRoom = useChatStore((state) => state.updateRoom);
  const removeRoom = useChatStore((state) => state.removeRoom);
  const setActiveRoom = useChatStore((state) => state.setActiveRoom);
  const setMessages = useChatStore((state) => state.setMessages);
  const setViewProfileUserId = useUIStore((state) => state.setViewProfileUserId);

  // Permission checks
  const isCreator = currentUser?.id === room.createdBy?.id;
  const isAdmin = hasRole('KONNEK_ADMIN');
  const isModerator = hasRole('KONNEK_MODERATOR');
  const isAdminOrMod = isAdmin || isModerator;

  // For GROUP: only creator can edit name/avatar and delete
  // For CHANNEL: admin/mod can edit name/avatar, only admin can delete
  const canEditRoom = room.type === 'GROUP' ? isCreator : isAdminOrMod;
  const canDeleteRoom = room.type === 'GROUP' ? isCreator : isAdmin;
  const canRemoveMembers = room.type === 'GROUP' ? isCreator : isAdminOrMod;
  const canLeaveRoom = room.type === 'GROUP' ? !isCreator : true;

  // State for editing room name
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(room.name);
  const [isSavingName, setIsSavingName] = useState(false);

  // State for avatar upload
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Room settings state
  const [roomSettings, setRoomSettings] = useState<RoomSettings | null>(null);
  const [isLoadingSettings, setIsLoadingSettings] = useState(true);
  const [isMuting, setIsMuting] = useState(false);
  const [isPinning, setIsPinning] = useState(false);

  // Modal state
  const [showAddMembersModal, setShowAddMembersModal] = useState(false);
  const [showDeleteRoomModal, setShowDeleteRoomModal] = useState(false);

  // Members section state
  const [membersExpanded, setMembersExpanded] = useState(false);
  const [membersPage, setMembersPage] = useState(0);
  const [membersHasMore, setMembersHasMore] = useState(false);
  const [loadingMoreMembers, setLoadingMoreMembers] = useState(false);
  const [removingMemberId, setRemovingMemberId] = useState<number | null>(null);
  const membersPerPage = 10;

  // Delete history confirmation with countdown
  const [deleteHistoryCountdown, setDeleteHistoryCountdown] = useState<number | null>(null);
  const [isDeletingHistory, setIsDeletingHistory] = useState(false);
  const deleteHistoryTimerRef = useRef<NodeJS.Timeout | null>(null);
  const deleteHistoryCountdownRef = useRef<NodeJS.Timeout | null>(null);

  // Leave room confirmation with countdown
  const [leaveCountdown, setLeaveCountdown] = useState<number | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);
  const leaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const leaveCountdownRef = useRef<NodeJS.Timeout | null>(null);

  // Get sorted members (current user first, then by name)
  const sortedMembers = useMemo(() => {
    const members = [...room.participants];
    members.sort((a, b) => {
      if (a.id === currentUser?.id) return -1;
      if (b.id === currentUser?.id) return 1;
      return a.displayName.localeCompare(b.displayName);
    });
    return members;
  }, [room.participants, currentUser?.id]);

  // Paginated members
  const visibleMembers = useMemo(() => {
    const endIndex = (membersPage + 1) * membersPerPage;
    return sortedMembers.slice(0, endIndex);
  }, [sortedMembers, membersPage]);

  // Check if there are more members to show
  useEffect(() => {
    setMembersHasMore(visibleMembers.length < sortedMembers.length);
  }, [visibleMembers.length, sortedMembers.length]);

  // Helper to get real-time status
  const getStatus = (userId: number, fallbackStatus: 'ONLINE' | 'OFFLINE' | 'AWAY') => {
    return userStatuses.get(userId) || fallbackStatus;
  };

  // Load room settings
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const settings = await roomSettingsApi.getRoomSettings(room.id);
        setRoomSettings(settings);
      } catch (error) {
        console.error('Failed to load room settings:', error);
      } finally {
        setIsLoadingSettings(false);
      }
    };
    loadSettings();
  }, [room.id]);

  // Handlers
  const handleStartEditName = () => {
    setNameInput(room.name);
    setIsEditingName(true);
  };

  const handleSaveName = async () => {
    const trimmedName = nameInput.trim();
    if (!trimmedName || trimmedName === room.name) {
      setIsEditingName(false);
      return;
    }

    setIsSavingName(true);
    try {
      const updatedRoom = await roomApi.updateRoom(room.id, { name: trimmedName });
      // Only update the name field, preserve other room data like lastMessage
      updateRoom(room.id, { name: updatedRoom.name });
      setIsEditingName(false);
      toast.success(t('groupRoomPanel.nameUpdated'));
    } catch (error) {
      console.error('Failed to update room name:', error);
      toast.error(t('groupRoomPanel.nameUpdateFailed'));
    } finally {
      setIsSavingName(false);
    }
  };

  const handleCancelEditName = () => {
    setIsEditingName(false);
    setNameInput(room.name);
  };

  const handleAvatarClick = () => {
    if (canEditRoom && avatarInputRef.current) {
      avatarInputRef.current.click();
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast.error(t('groupRoomPanel.invalidImageType'));
      return;
    }

    // Same effective per-file limit the server applies to room avatars
    const sizeCheck = validateFileSize(file);
    if (!sizeCheck.valid) {
      toast.error(sizeCheck.error ?? t('groupRoomPanel.imageTooLarge'));
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const updatedRoom = await roomApi.uploadRoomAvatar(room.id, file);
      // Only update the avatarUrl field, preserve other room data like lastMessage
      updateRoom(room.id, { avatarUrl: updatedRoom.avatarUrl });
      toast.success(t('groupRoomPanel.avatarUpdated'));
    } catch (error) {
      console.error('Failed to upload avatar:', error);
      toast.error(getServerErrorMessage(error) ?? t('groupRoomPanel.avatarUpdateFailed'));
    } finally {
      setIsUploadingAvatar(false);
      if (avatarInputRef.current) {
        avatarInputRef.current.value = '';
      }
    }
  };

  const handleToggleMute = async () => {
    setIsMuting(true);
    try {
      const newSettings = roomSettings?.isMuted
        ? await roomSettingsApi.unmuteRoom(room.id)
        : await roomSettingsApi.muteRoom(room.id);
      setRoomSettings(newSettings);
      updateRoom(room.id, {
        isMuted: newSettings.isMuted,
        mutedAt: newSettings.mutedAt,
      });
    } catch (error) {
      console.error('Failed to toggle mute:', error);
    } finally {
      setIsMuting(false);
    }
  };

  const handleTogglePin = async () => {
    setIsPinning(true);
    try {
      const newSettings = roomSettings?.isPinned
        ? await roomSettingsApi.unpinRoom(room.id)
        : await roomSettingsApi.pinRoom(room.id);
      setRoomSettings(newSettings);
    } catch (error) {
      console.error('Failed to toggle pin:', error);
    } finally {
      setIsPinning(false);
    }
  };

  const handleRemoveMember = async (memberId: number) => {
    setRemovingMemberId(memberId);
    try {
      const updatedRoom = await roomApi.removeMember(room.id, memberId);
      // Only update participants, preserve other room data like lastMessage
      updateRoom(room.id, { participants: updatedRoom.participants });
      toast.success(t('groupRoomPanel.memberRemoved'));
    } catch (error) {
      console.error('Failed to remove member:', error);
      toast.error(t('groupRoomPanel.removeMemberFailed'));
    } finally {
      setRemovingMemberId(null);
    }
  };

  const handleLoadMoreMembers = () => {
    setLoadingMoreMembers(true);
    setTimeout(() => {
      setMembersPage((prev) => prev + 1);
      setLoadingMoreMembers(false);
    }, 300);
  };

  // Delete history countdown
  const handleDeleteHistoryClick = useCallback(() => {
    if (deleteHistoryCountdown !== null) {
      handleConfirmDeleteHistory();
      return;
    }

    setDeleteHistoryCountdown(5);

    deleteHistoryCountdownRef.current = setInterval(() => {
      setDeleteHistoryCountdown((prev) => {
        if (prev === null || prev <= 1) return prev;
        return prev - 1;
      });
    }, 1000);

    deleteHistoryTimerRef.current = setTimeout(() => {
      resetDeleteHistoryState();
    }, 5000);
  }, [deleteHistoryCountdown]);

  const handleConfirmDeleteHistory = async () => {
    resetDeleteHistoryState();
    setIsDeletingHistory(true);
    try {
      await roomSettingsApi.clearHistory(room.id);
      // Clear messages in UI without removing room
      setMessages(room.id, []);
      toast.success(t('groupRoomPanel.historyDeleted'));
    } catch (error) {
      console.error('Failed to delete history:', error);
      toast.error(t('groupRoomPanel.deleteHistoryFailed'));
    } finally {
      setIsDeletingHistory(false);
    }
  };

  const resetDeleteHistoryState = useCallback(() => {
    setDeleteHistoryCountdown(null);
    if (deleteHistoryTimerRef.current) {
      clearTimeout(deleteHistoryTimerRef.current);
      deleteHistoryTimerRef.current = null;
    }
    if (deleteHistoryCountdownRef.current) {
      clearInterval(deleteHistoryCountdownRef.current);
      deleteHistoryCountdownRef.current = null;
    }
  }, []);

  // Leave room countdown
  const handleLeaveClick = useCallback(() => {
    if (leaveCountdown !== null) {
      handleConfirmLeave();
      return;
    }

    setLeaveCountdown(5);

    leaveCountdownRef.current = setInterval(() => {
      setLeaveCountdown((prev) => {
        if (prev === null || prev <= 1) return prev;
        return prev - 1;
      });
    }, 1000);

    leaveTimerRef.current = setTimeout(() => {
      resetLeaveState();
    }, 5000);
  }, [leaveCountdown]);

  const handleConfirmLeave = async () => {
    resetLeaveState();
    setIsLeaving(true);
    try {
      await roomApi.leaveRoom(room.id);
      removeRoom(room.id);
      setActiveRoom(null);
      onClose();
      toast.success(t('groupRoomPanel.leftRoom'));
    } catch (error) {
      console.error('Failed to leave room:', error);
      toast.error(t('groupRoomPanel.leaveFailed'));
      setIsLeaving(false);
    }
  };

  const resetLeaveState = useCallback(() => {
    setLeaveCountdown(null);
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    if (leaveCountdownRef.current) {
      clearInterval(leaveCountdownRef.current);
      leaveCountdownRef.current = null;
    }
  }, []);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (deleteHistoryTimerRef.current) clearTimeout(deleteHistoryTimerRef.current);
      if (deleteHistoryCountdownRef.current) clearInterval(deleteHistoryCountdownRef.current);
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
      if (leaveCountdownRef.current) clearInterval(leaveCountdownRef.current);
    };
  }, []);

  const roomTypeLabel = room.type === 'GROUP' ? t('groupRoomPanel.group') : t('groupRoomPanel.channel');

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="h-16 px-4 border-b border-gray-200 flex items-center justify-between flex-shrink-0">
        <h3 className="font-semibold text-gray-800">{t('common.details')}</h3>
        <button
          onClick={onClose}
          className="p-1 hover:bg-gray-100 rounded-md transition-colors"
        >
          <X className="w-5 h-5 text-gray-600" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {/* Room Info */}
        <div className="px-4 py-6 flex flex-col items-center text-center border-b border-gray-100">
          {/* Room Avatar */}
          <div className="relative">
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarChange}
              className="hidden"
            />
            <button
              onClick={handleAvatarClick}
              disabled={!canEditRoom || isUploadingAvatar}
              className={`relative group w-24 h-24 ${canEditRoom ? 'cursor-pointer' : 'cursor-default'}`}
            >
              {room.avatarUrl ? (
                <Avatar
                  src={room.avatarUrl}
                  alt={room.name}
                  size="xl"
                  positionX={room.avatarPositionX}
                  positionY={room.avatarPositionY}
                  zoom={room.avatarZoom}
                />
              ) : (
                <GroupAvatar
                  participants={room.participants}
                  size="xl"
                />
              )}
              {/* Edit overlay */}
              {canEditRoom && (
                <div className="absolute inset-0 rounded-full bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center">
                  {isUploadingAvatar ? (
                    <Loader2 className="w-6 h-6 text-white animate-spin" />
                  ) : (
                    <Camera className="w-6 h-6 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}
                </div>
              )}
            </button>
          </div>

          {/* Room Name */}
          <div className="mt-4 w-full flex justify-center">
            {isEditingName ? (
              <div className="w-full max-w-[220px]">
                <div className="relative">
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder={room.name}
                    maxLength={50}
                    className="w-full pl-3 pr-16 py-2 text-center text-base font-semibold border border-gray-300 rounded-full focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent bg-white"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveName();
                      if (e.key === 'Escape') handleCancelEditName();
                    }}
                  />
                  <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                    <button
                      onClick={handleSaveName}
                      disabled={isSavingName}
                      className="p-1.5 text-green-600 hover:bg-green-50 rounded-full transition-colors disabled:opacity-50"
                    >
                      {isSavingName ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Check className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      onClick={handleCancelEditName}
                      className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {/* Character limit progress bar */}
                <div className="mt-1.5 px-3">
                  <div className="h-1 bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${
                        nameInput.length / 50 >= 0.8
                          ? 'bg-red-500'
                          : nameInput.length / 50 >= 0.6
                            ? 'bg-amber-400'
                            : 'bg-brand-500'
                      }`}
                      style={{ width: `${Math.min((nameInput.length / 50) * 100, 100)}%` }}
                    />
                  </div>
                  <p className={`text-xs text-right mt-0.5 transition-colors duration-200 ${
                    nameInput.length / 50 >= 0.8
                      ? 'text-red-500'
                      : nameInput.length / 50 >= 0.6
                        ? 'text-amber-500'
                        : 'text-gray-400'
                  }`}>
                    {nameInput.length}/50
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2">
                <h4 className="text-lg font-semibold text-gray-800">{room.name}</h4>
                {canEditRoom && (
                  <Tooltip text={t('groupRoomPanel.editName')} position="bottom">
                    <button
                      onClick={handleStartEditName}
                      className="p-1 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </Tooltip>
                )}
              </div>
            )}
          </div>

          {/* Room type badge */}
          <span className="mt-2 text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded-full">
            {roomTypeLabel}
          </span>

          {/* Description */}
          {room.description && (
            <p className="mt-2 text-sm text-gray-500">{room.description}</p>
          )}
        </div>

        {/* Action Buttons */}
        <div className="px-4 py-4 flex justify-center gap-6 border-b border-gray-100">
          {/* Mute Button */}
          <button
            onClick={handleToggleMute}
            disabled={isLoadingSettings || isMuting}
            className="flex flex-col items-center gap-1.5 p-2 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
          >
            <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center">
              {isMuting ? (
                <Loader2 className="w-5 h-5 text-gray-600 animate-spin" />
              ) : roomSettings?.isMuted ? (
                <BellOff className="w-5 h-5 text-gray-600" />
              ) : (
                <Bell className="w-5 h-5 text-gray-600" />
              )}
            </div>
            <span className="text-xs text-gray-600">
              {roomSettings?.isMuted ? t('directRoomPanel.unmute') : t('directRoomPanel.mute')}
            </span>
          </button>

          {/* Pin Button */}
          <button
            onClick={handleTogglePin}
            disabled={isLoadingSettings || isPinning}
            className="flex flex-col items-center gap-1.5 p-2 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
          >
            <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center">
              {isPinning ? (
                <Loader2 className="w-5 h-5 text-gray-600 animate-spin" />
              ) : roomSettings?.isPinned ? (
                <PinOff className="w-5 h-5 text-gray-600" />
              ) : (
                <Pin className="w-5 h-5 text-gray-600" />
              )}
            </div>
            <span className="text-xs text-gray-600">
              {roomSettings?.isPinned ? t('directRoomPanel.unpin') : t('directRoomPanel.pin')}
            </span>
          </button>

          {/* Add Members Button - Only for private GROUP rooms, not for public CHANNELs */}
          {room.type === 'GROUP' && (
            <button
              onClick={() => setShowAddMembersModal(true)}
              className="flex flex-col items-center gap-1.5 p-2 rounded-lg hover:bg-gray-50 transition-colors"
            >
              <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center">
                <UserPlus className="w-5 h-5 text-gray-600" />
              </div>
              <span className="text-xs text-gray-600">{t('groupRoomPanel.addMembers')}</span>
            </button>
          )}
        </div>

        {/* Members Section */}
        <div className="px-4 py-4 border-b border-gray-100">
          <button
            onClick={() => setMembersExpanded(!membersExpanded)}
            className="flex items-center gap-2 w-full text-left py-2 hover:bg-gray-50 rounded-lg transition-colors"
          >
            {membersExpanded ? (
              <ChevronDown className="w-4 h-4 text-gray-500" />
            ) : (
              <ChevronRight className="w-4 h-4 text-gray-500" />
            )}
            <Users className="w-4 h-4 text-gray-500" />
            <span className="text-sm font-medium text-gray-700">
              {t('room.participants')}
            </span>
            <span className="text-xs text-gray-400">({room.participants.length})</span>
          </button>

          {membersExpanded && (
            <div className="mt-2 space-y-1">
              {visibleMembers.map((member) => (
                <div key={member.id} className="relative">
                  {removingMemberId === member.id && (
                    <div className="absolute inset-0 bg-white/80 flex items-center justify-center z-10 rounded-lg">
                      <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
                    </div>
                  )}
                  <MemberItem
                    member={member}
                    isCurrentUser={member.id === currentUser?.id}
                    isCreator={member.id === room.createdBy?.id}
                    canRemove={canRemoveMembers && member.id !== currentUser?.id && member.id !== room.createdBy?.id}
                    onViewProfile={(e) => setViewProfileUserId(member.id, e)}
                    onRemove={() => handleRemoveMember(member.id)}
                    status={getStatus(member.id, member.status)}
                    roomType={room.type as 'GROUP' | 'CHANNEL'}
                  />
                </div>
              ))}
              {membersHasMore && (
                <button
                  onClick={handleLoadMoreMembers}
                  disabled={loadingMoreMembers}
                  className="w-full mt-2 py-2 text-sm text-brand-600 hover:bg-brand-50 rounded-lg transition-colors disabled:opacity-50"
                >
                  {loadingMoreMembers ? (
                    <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                  ) : (
                    t('directRoomPanel.loadMore')
                  )}
                </button>
              )}
            </div>
          )}
        </div>

        <RoomSharedMedia roomId={room.id} />

        <RoomSummaryToggle room={room} />

        {/* Bottom Actions */}
        <div className="px-4 py-4 border-t border-gray-100 space-y-2">
          {/* Delete Conversation History */}
          <button
            onClick={handleDeleteHistoryClick}
            disabled={isDeletingHistory}
            className={`w-full flex items-center justify-start gap-2 px-4 py-2.5 rounded-lg transition-colors relative overflow-hidden ${
              deleteHistoryCountdown !== null
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'text-red-600 hover:bg-red-50'
            } disabled:opacity-50`}
          >
            {isDeletingHistory ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <MessageSquareX className="w-4 h-4" />
                <span className="text-sm font-medium">
                  {deleteHistoryCountdown !== null
                    ? t('groupRoomPanel.deleteHistoryConfirm', { seconds: deleteHistoryCountdown })
                    : t('groupRoomPanel.deleteConversationHistory')}
                </span>
              </>
            )}
            {deleteHistoryCountdown !== null && (
              <div
                className="absolute bottom-0 left-0 h-0.5 bg-white/50 transition-all duration-1000 ease-linear"
                style={{ width: `${(deleteHistoryCountdown / 5) * 100}%` }}
              />
            )}
          </button>

          {/* Leave Room */}
          {canLeaveRoom && (
            <button
              onClick={handleLeaveClick}
              disabled={isLeaving}
              className={`w-full flex items-center justify-start gap-2 px-4 py-2.5 rounded-lg transition-colors relative overflow-hidden ${
                leaveCountdown !== null
                  ? 'bg-orange-600 text-white hover:bg-orange-700'
                  : 'text-orange-600 hover:bg-orange-50'
              } disabled:opacity-50`}
            >
              {isLeaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <LogOut className="w-4 h-4" />
                  <span className="text-sm font-medium">
                    {leaveCountdown !== null
                      ? t('groupRoomPanel.leaveConfirmCountdown', { seconds: leaveCountdown })
                      : t('groupRoomPanel.leaveRoom')}
                  </span>
                </>
              )}
              {leaveCountdown !== null && (
                <div
                  className="absolute bottom-0 left-0 h-0.5 bg-white/50 transition-all duration-1000 ease-linear"
                  style={{ width: `${(leaveCountdown / 5) * 100}%` }}
                />
              )}
            </button>
          )}

          {/* Delete Room */}
          {canDeleteRoom && (
            <>
              <div className="border-t border-gray-100 my-2 -mx-4" />
              <button
                onClick={() => setShowDeleteRoomModal(true)}
                className="w-full flex items-center justify-start gap-2 px-4 py-2.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span className="text-sm font-medium">{t('groupRoomPanel.permanentlyDeleteRoom')}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Modals */}
      <AddMembersModal
        isOpen={showAddMembersModal}
        onClose={() => setShowAddMembersModal(false)}
        room={room}
      />

      <DeleteRoomModal
        isOpen={showDeleteRoomModal}
        onClose={() => setShowDeleteRoomModal(false)}
        room={room}
      />
    </div>
  );
}
