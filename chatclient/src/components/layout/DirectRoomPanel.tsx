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
  Users,
  Plus,
  Loader2,
  UserPlus,
  UserX,
  UserCheck,
  Tag,
  MessageSquareX,
} from 'lucide-react';
import { format } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { Avatar } from '../common/Avatar';
import { RoomSharedMedia } from './RoomSharedMedia';
import { Tooltip } from '../common/Tooltip';
import { FriendRequestDialog } from '../modals/FriendRequestDialog';
import { useChatStore } from '../../store/chatStore';
import { useUIStore } from '../../store/uiStore';
import { useAuthStore } from '../../store/authStore';
import { usePresenceStore } from '../../store/presenceStore';
import { useNicknameStore } from '../../store/nicknameStore';
import { useFriendStore } from '../../store/friendStore';
import { useDisplayName } from '../../hooks/useDisplayName';
import { friendApi } from '../../api/friendApi';
import { roomSettingsApi } from '../../api/roomSettingsApi';
import type { Room } from '../../types';
import type { RoomSettings } from '../../types/classification';

interface DirectRoomPanelProps {
  room: Room;
  onClose: () => void;
}

export function DirectRoomPanel({ room, onClose }: DirectRoomPanelProps) {
  const { t, i18n } = useTranslation();
  const currentUser = useAuthStore((state) => state.user);
  const userStatuses = usePresenceStore((state) => state.userStatuses);
  const setNickname = useNicknameStore((state) => state.setNickname);
  const updateRoom = useChatStore((state) => state.updateRoom);
  const setShowCreateGroupModal = useUIStore((state) => state.setShowCreateGroupModal);
  const setCreateGroupInitialMembers = useUIStore((state) => state.setCreateGroupInitialMembers);
  const setViewProfileUserId = useUIStore((state) => state.setViewProfileUserId);

  // Get the other participant
  const otherParticipant = room.participants.find((p) => p.id !== currentUser?.id);
  const displayName = useDisplayName(otherParticipant?.id || 0, otherParticipant?.displayName || '');
  const status = otherParticipant
    ? userStatuses.get(otherParticipant.id) || otherParticipant.status
    : 'OFFLINE';

  // Get friendship status from store (real-time updated via WebSocket)
  // Subscribe to the actual data arrays to trigger re-renders when they change
  const friends = useFriendStore((state) => state.friends);
  const pendingRequests = useFriendStore((state) => state.pendingRequests);
  const sentRequests = useFriendStore((state) => state.sentRequests);
  const blockedUsers = useFriendStore((state) => state.blockedUsers);

  const friendshipInfo = useMemo(() => {
    if (!otherParticipant?.id || !currentUser?.id) {
      return { status: 'NONE' as const, friendship: undefined };
    }

    const userId = otherParticipant.id;

    // Check if blocked
    const blocked = blockedUsers.find(
      (b) => b.friend.id === userId || b.user.id === userId
    );
    if (blocked) {
      return { status: 'BLOCKED' as const, friendship: blocked };
    }

    // Check if friends
    const friend = friends.find(
      (f) => f.friend.id === userId || f.user.id === userId
    );
    if (friend) {
      return { status: 'ACCEPTED' as const, friendship: friend };
    }

    // Check if pending (received)
    const pendingReceived = pendingRequests.find((r) => r.user.id === userId);
    if (pendingReceived) {
      return { status: 'PENDING_RECEIVED' as const, friendship: pendingReceived };
    }

    // Check if pending (sent)
    const pendingSent = sentRequests.find((r) => r.friend.id === userId);
    if (pendingSent) {
      return { status: 'PENDING_SENT' as const, friendship: pendingSent };
    }

    return { status: 'NONE' as const, friendship: undefined };
  }, [otherParticipant?.id, currentUser?.id, friends, pendingRequests, sentRequests, blockedUsers]);

  // Also keep local state for initial load from API (in case store is not yet populated)
  const [localFriendship, setLocalFriendship] = useState<{
    status: 'NONE' | 'ACCEPTED' | 'PENDING_SENT' | 'PENDING_RECEIVED';
    friendshipId?: number;
    createdAt?: string;
  } | null>(null);
  const [isFriendActionLoading, setIsFriendActionLoading] = useState(false);
  const [showFriendRequestDialog, setShowFriendRequestDialog] = useState(false);

  // Use store data if available, otherwise fall back to local state
  const friendship = useMemo(() => {
    if (friendshipInfo.status !== 'NONE' || friendshipInfo.friendship) {
      return {
        status: friendshipInfo.status,
        friendshipId: friendshipInfo.friendship?.id,
        createdAt: friendshipInfo.friendship?.createdAt,
      };
    }
    return localFriendship || { status: 'NONE' as const };
  }, [friendshipInfo, localFriendship]);

  // Derived state for convenience
  const isFriend = friendship.status === 'ACCEPTED';

  // Format friend request date
  const formattedRequestDate = useMemo(() => {
    if (!friendship.createdAt) return '';
    try {
      const locale = i18n.language === 'vi' ? vi : enUS;
      // Vietnamese format: dd/MM/yyyy, English format: MMM d, yyyy
      const dateFormat = i18n.language === 'vi' ? 'dd/MM/yyyy' : 'MMM d, yyyy';
      return format(new Date(friendship.createdAt), dateFormat, { locale });
    } catch {
      return '';
    }
  }, [friendship.createdAt, i18n.language]);

  // Nickname editing state
  const [isEditingNickname, setIsEditingNickname] = useState(false);
  const [nicknameInput, setNicknameInput] = useState('');
  const [isSavingNickname, setIsSavingNickname] = useState(false);

  // Room settings state
  const [roomSettings, setRoomSettings] = useState<RoomSettings | null>(null);
  const [isLoadingSettings, setIsLoadingSettings] = useState(true);
  const [isMuting, setIsMuting] = useState(false);
  const [isPinning, setIsPinning] = useState(false);

  // Delete confirmation with countdown
  const [deleteCountdown, setDeleteCountdown] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const deleteTimerRef = useRef<NodeJS.Timeout | null>(null);
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null);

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

  // Check friendship status from API (fallback if store is not populated)
  useEffect(() => {
    if (!otherParticipant || !currentUser) return;
    // Skip API call if store already has the data
    if (friendshipInfo.status !== 'NONE') return;

    const checkFriendship = async () => {
      try {
        const friendshipData = await friendApi.getFriendship(otherParticipant.id);
        if (!friendshipData) {
          setLocalFriendship({ status: 'NONE' });
          return;
        }

        if (friendshipData.status === 'ACCEPTED') {
          setLocalFriendship({
            status: 'ACCEPTED',
            friendshipId: friendshipData.id,
            createdAt: friendshipData.createdAt,
          });
        } else if (friendshipData.status === 'PENDING') {
          // Check who sent the request
          if (friendshipData.requestedBy === currentUser.id) {
            setLocalFriendship({
              status: 'PENDING_SENT',
              friendshipId: friendshipData.id,
              createdAt: friendshipData.createdAt,
            });
          } else {
            setLocalFriendship({
              status: 'PENDING_RECEIVED',
              friendshipId: friendshipData.id,
              createdAt: friendshipData.createdAt,
            });
          }
        } else {
          setLocalFriendship({ status: 'NONE' });
        }
      } catch {
        // Not friends or error checking
        setLocalFriendship({ status: 'NONE' });
      }
    };
    checkFriendship();
  }, [otherParticipant?.id, currentUser?.id, friendshipInfo.status]);

  // Handlers
  const handleStartEditNickname = () => {
    setNicknameInput(displayName);
    setIsEditingNickname(true);
  };

  const handleSaveNickname = async () => {
    if (!otherParticipant) return;
    setIsSavingNickname(true);
    try {
      const trimmedNickname = nicknameInput.trim();
      // Empty string means clear nickname
      const nicknameToSave = trimmedNickname || null;
      await friendApi.updateNickname(otherParticipant.id, nicknameToSave);
      setNickname(otherParticipant.id, nicknameToSave);
      setIsEditingNickname(false);
    } catch (error) {
      console.error('Failed to save nickname:', error);
    } finally {
      setIsSavingNickname(false);
    }
  };

  const handleCancelEditNickname = () => {
    setIsEditingNickname(false);
    setNicknameInput('');
  };

  const handleToggleMute = async () => {
    setIsMuting(true);
    try {
      const newSettings = roomSettings?.isMuted
        ? await roomSettingsApi.unmuteRoom(room.id)
        : await roomSettingsApi.muteRoom(room.id);
      setRoomSettings(newSettings);
      // Update chatStore so the room list shows the muted icon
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

  const handleCreateGroup = () => {
    if (otherParticipant) {
      setCreateGroupInitialMembers([otherParticipant]);
      setShowCreateGroupModal(true);
      onClose();
    }
  };

  const handleOpenFriendRequestDialog = useCallback(() => {
    setShowFriendRequestDialog(true);
  }, []);

  const handleSendFriendRequest = useCallback(async (message: string) => {
    if (!otherParticipant) return;
    setIsFriendActionLoading(true);
    try {
      const result = await friendApi.sendFriendRequest({ targetUserId: otherParticipant.id, message });
      // Update local state for immediate feedback (WebSocket will also update the store)
      setLocalFriendship({
        status: 'PENDING_SENT',
        friendshipId: result.id,
        createdAt: result.createdAt,
      });
    } catch (error) {
      console.error('Failed to send friend request:', error);
      throw error;
    } finally {
      setIsFriendActionLoading(false);
    }
  }, [otherParticipant]);

  const handleCancelFriendRequest = async () => {
    if (!friendship.friendshipId) return;
    setIsFriendActionLoading(true);
    try {
      await friendApi.withdrawFriendRequest(friendship.friendshipId);
      // Update local state for immediate feedback (WebSocket will also update the store)
      setLocalFriendship({ status: 'NONE' });
    } catch (error) {
      console.error('Failed to cancel friend request:', error);
    } finally {
      setIsFriendActionLoading(false);
    }
  };

  const handleAcceptFriendRequest = async () => {
    if (!friendship.friendshipId) return;
    setIsFriendActionLoading(true);
    try {
      await friendApi.acceptFriendRequest(friendship.friendshipId);
      // Update local state for immediate feedback (WebSocket will also update the store)
      setLocalFriendship({
        status: 'ACCEPTED',
        friendshipId: friendship.friendshipId,
        createdAt: friendship.createdAt,
      });
    } catch (error) {
      console.error('Failed to accept friend request:', error);
    } finally {
      setIsFriendActionLoading(false);
    }
  };

  // Start delete countdown
  const handleDeleteClick = useCallback(() => {
    if (deleteCountdown !== null) {
      // User clicked during countdown - confirm delete
      handleConfirmDelete();
      return;
    }

    // Start countdown
    setDeleteCountdown(5);

    // Set up interval to update countdown every second
    countdownIntervalRef.current = setInterval(() => {
      setDeleteCountdown((prev) => {
        if (prev === null || prev <= 1) {
          return prev;
        }
        return prev - 1;
      });
    }, 1000);

    // Set up timer to reset after 5 seconds
    deleteTimerRef.current = setTimeout(() => {
      resetDeleteState();
    }, 5000);
  }, [deleteCountdown]);

  // Confirm and execute delete
  const handleConfirmDelete = async () => {
    resetDeleteState();
    setIsDeleting(true);
    try {
      await roomSettingsApi.deleteRoom(room.id);
      onClose();
    } catch (error) {
      console.error('Failed to delete room:', error);
      setIsDeleting(false);
    }
  };

  // Reset delete state
  const resetDeleteState = useCallback(() => {
    setDeleteCountdown(null);
    if (deleteTimerRef.current) {
      clearTimeout(deleteTimerRef.current);
      deleteTimerRef.current = null;
    }
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
  }, []);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (deleteTimerRef.current) {
        clearTimeout(deleteTimerRef.current);
      }
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
      }
    };
  }, []);

  if (!otherParticipant) return null;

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
        {/* User Info */}
        <div className="px-4 py-6 flex flex-col items-center text-center border-b border-gray-100">
          <button
            onClick={(e) => setViewProfileUserId(otherParticipant.id, e)}
            className="relative cursor-pointer group w-24 h-24"
          >
            <Avatar
              src={otherParticipant.avatarUrl}
              alt={displayName}
              size="xl"
            />
            {/* Status indicator - larger size for xl avatar */}
            <span
              className={`absolute bottom-1 right-1 w-5 h-5 rounded-full border-[3px] border-white ${
                status === 'ONLINE'
                  ? 'bg-green-500'
                  : status === 'AWAY'
                  ? 'bg-yellow-500'
                  : 'bg-gray-400'
              }`}
            />
            {/* Hover overlay */}
            <div className="absolute inset-0 rounded-full bg-black/0 group-hover:bg-black/10 transition-colors" />
          </button>

          {/* Editable Nickname */}
          <div className="mt-4 w-full flex justify-center">
            {isEditingNickname ? (
              <div className="relative w-full max-w-[200px]">
                <input
                  type="text"
                  value={nicknameInput}
                  onChange={(e) => setNicknameInput(e.target.value)}
                  placeholder={otherParticipant.displayName}
                  className="w-full pl-3 pr-16 py-2 text-center text-base font-semibold border border-gray-300 rounded-full focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent bg-white"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveNickname();
                    if (e.key === 'Escape') handleCancelEditNickname();
                  }}
                />
                <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                  <button
                    onClick={handleSaveNickname}
                    disabled={isSavingNickname}
                    className="p-1.5 text-green-600 hover:bg-green-50 rounded-full transition-colors disabled:opacity-50"
                  >
                    {isSavingNickname ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Check className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    onClick={handleCancelEditNickname}
                    className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2">
                <h4 className="text-lg font-semibold text-gray-800">{displayName}</h4>
                {displayName !== otherParticipant.displayName && (
                  <Tooltip text={t('directRoomPanel.nicknameIndicator')} position="bottom">
                    <Tag className="w-4 h-4 text-brand-500 flex-shrink-0" />
                  </Tooltip>
                )}
                {isFriend && (
                  <Tooltip text={t('directRoomPanel.editNickname')} position="bottom">
                    <button
                      onClick={handleStartEditNickname}
                      className="p-1 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </Tooltip>
                )}
              </div>
            )}
          </div>

          <p className="text-sm text-gray-500 mt-1">@{otherParticipant.username}</p>

          {/* Friend request note */}
          {friendship.status === 'PENDING_SENT' && formattedRequestDate && (
            <div className="mt-3 px-3 py-2 bg-gray-50 rounded-lg border border-gray-100 inline-flex items-center gap-2">
              <UserPlus className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
              <span className="text-xs text-gray-500">
                {t('directRoomPanel.friendRequestSentNote', { date: formattedRequestDate })}
              </span>
            </div>
          )}
          {friendship.status === 'PENDING_RECEIVED' && (
            <div className="mt-3 px-3 py-2 bg-brand-50 rounded-lg border border-brand-100 inline-flex items-center gap-2">
              <UserCheck className="w-3.5 h-3.5 text-brand-500 flex-shrink-0" />
              <span className="text-xs text-brand-600">
                {t('directRoomPanel.friendRequestReceivedNote', { name: otherParticipant.displayName })}
              </span>
            </div>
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

          {/* Third Button - based on friendship status */}
          {friendship.status === 'ACCEPTED' && (
            <button
              onClick={handleCreateGroup}
              className="flex flex-col items-center gap-1.5 p-2 rounded-lg hover:bg-gray-50 transition-colors"
            >
              <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center relative">
                <Users className="w-5 h-5 text-gray-600" />
                <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-brand-500 flex items-center justify-center ring-2 ring-white">
                  <Plus className="w-2.5 h-2.5 text-white" strokeWidth={3} />
                </div>
              </div>
              <span className="text-xs text-gray-600">{t('directRoomPanel.newGroup')}</span>
            </button>
          )}

          {friendship.status === 'NONE' && (
            <button
              onClick={handleOpenFriendRequestDialog}
              disabled={isFriendActionLoading}
              className="flex flex-col items-center gap-1.5 p-2 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
            >
              <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center">
                {isFriendActionLoading ? (
                  <Loader2 className="w-5 h-5 text-gray-600 animate-spin" />
                ) : (
                  <UserPlus className="w-5 h-5 text-gray-600" />
                )}
              </div>
              <span className="text-xs text-gray-600">{t('directRoomPanel.addFriend')}</span>
            </button>
          )}

          {friendship.status === 'PENDING_SENT' && (
            <button
              onClick={handleCancelFriendRequest}
              disabled={isFriendActionLoading}
              className="flex flex-col items-center gap-1.5 p-2 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
            >
              <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center">
                {isFriendActionLoading ? (
                  <Loader2 className="w-5 h-5 text-gray-600 animate-spin" />
                ) : (
                  <UserX className="w-5 h-5 text-gray-600" />
                )}
              </div>
              <span className="text-xs text-gray-600">{t('directRoomPanel.cancelRequest')}</span>
            </button>
          )}

          {friendship.status === 'PENDING_RECEIVED' && (
            <button
              onClick={handleAcceptFriendRequest}
              disabled={isFriendActionLoading}
              className="flex flex-col items-center gap-1.5 p-2 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
            >
              <div className="w-10 h-10 rounded-full bg-brand-100 flex items-center justify-center">
                {isFriendActionLoading ? (
                  <Loader2 className="w-5 h-5 text-brand-600 animate-spin" />
                ) : (
                  <UserCheck className="w-5 h-5 text-brand-600" />
                )}
              </div>
              <span className="text-xs text-brand-600 font-medium">{t('directRoomPanel.acceptRequest')}</span>
            </button>
          )}
        </div>

        <RoomSharedMedia roomId={room.id} />

        {/* Delete Conversation History */}
        <div className="px-4 py-4 border-t border-gray-100">
          <button
            onClick={handleDeleteClick}
            disabled={isDeleting}
            className={`w-full flex items-center justify-start gap-2 px-4 py-2.5 rounded-lg transition-colors relative overflow-hidden ${
              deleteCountdown !== null
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'text-red-600 hover:bg-red-50'
            } disabled:opacity-50`}
          >
            {isDeleting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <MessageSquareX className="w-4 h-4" />
                <span className="text-sm font-medium">
                  {deleteCountdown !== null
                    ? t('directRoomPanel.deleteHistoryConfirm', { seconds: deleteCountdown })
                    : t('directRoomPanel.deleteConversationHistory')}
                </span>
              </>
            )}
            {/* Countdown progress bar at bottom */}
            {deleteCountdown !== null && (
              <div
                className="absolute bottom-0 left-0 h-0.5 bg-white/50 transition-all duration-1000 ease-linear"
                style={{ width: `${(deleteCountdown / 5) * 100}%` }}
              />
            )}
          </button>
        </div>
      </div>

      {/* Friend Request Dialog */}
      {otherParticipant && (
        <FriendRequestDialog
          isOpen={showFriendRequestDialog}
          displayName={otherParticipant.displayName}
          onClose={() => setShowFriendRequestDialog(false)}
          onSend={handleSendFriendRequest}
        />
      )}
    </div>
  );
}
