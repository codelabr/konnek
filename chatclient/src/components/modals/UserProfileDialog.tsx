import { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { getIntlLocale } from '../../i18n';
import { X, Phone, MessageCircle, UserPlus, Pencil, Check, Loader2, Tag, UserX, UserCheck } from 'lucide-react';
import { useUIStore } from '../../store/uiStore';
import { useAuthStore } from '../../store/authStore';
import { useChatStore } from '../../store/chatStore';
import { useCallStore } from '../../store/callStore';
import { useNicknameStore } from '../../store/nicknameStore';
import { userApi } from '../../api/userApi';
import { friendApi } from '../../api/friendApi';
import { roomApi } from '../../api/roomApi';
import { getApiBaseUrl } from '../../api/axiosConfig';
import { Tooltip } from '../common/Tooltip';
import { SharedMediaSection } from './SharedMediaSection';
import { FriendRequestDialog } from './FriendRequestDialog';
import { toast } from 'react-hot-toast';
import { getCallStartErrorMessage } from '../../utils/callErrors';
import { clsx } from 'clsx';
import type { User, Gender, Room } from '../../types';
import type { Friend } from '../../types/friend';

// Helper to convert relative API URLs to full URLs
const getFullUrl = (url?: string) => {
  if (!url) return undefined;
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  const baseUrl = getApiBaseUrl();
  return `${baseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
};

export function UserProfileDialog() {
  const { t, i18n } = useTranslation();
  const viewProfileUserId = useUIStore((state) => state.viewProfileUserId);
  const setViewProfileUserId = useUIStore((state) => state.setViewProfileUserId);
  const setActiveNavTab = useUIStore((state) => state.setActiveNavTab);
  const currentUser = useAuthStore((state) => state.user);
  const rooms = useChatStore((state) => state.rooms);
  const setActiveRoom = useChatStore((state) => state.setActiveRoom);
  const addRoom = useChatStore((state) => state.addRoom);

  // User data
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(false);

  // Friendship data
  const [friendship, setFriendship] = useState<Friend | null>(null);
  const [isFriend, setIsFriend] = useState(false);
  const [nickname, setNickname] = useState<string | null>(null);

  // Nickname editing
  const [isEditingNickname, setIsEditingNickname] = useState(false);
  const [nicknameInput, setNicknameInput] = useState('');
  const [savingNickname, setSavingNickname] = useState(false);

  // Actions
  const [sendingFriendRequest, setSendingFriendRequest] = useState(false);
  const [confirmingCancelRequest, setConfirmingCancelRequest] = useState(false);
  const [processingFriendAction, setProcessingFriendAction] = useState(false);
  const [showFriendRequestDialog, setShowFriendRequestDialog] = useState(false);
  const confirmTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // DM room between current user and this user
  const [dmRoom, setDmRoom] = useState<Room | null>(null);

  const isOpen = viewProfileUserId !== null;

  const closeModal = useCallback(() => {
    setViewProfileUserId(null);
    setIsEditingNickname(false);
    setConfirmingCancelRequest(false);
    if (confirmTimeoutRef.current) {
      clearTimeout(confirmTimeoutRef.current);
    }
  }, [setViewProfileUserId]);

  // Clear confirm timeout on unmount
  useEffect(() => {
    return () => {
      if (confirmTimeoutRef.current) {
        clearTimeout(confirmTimeoutRef.current);
      }
    };
  }, []);

  // Load user data and friendship when modal opens
  useEffect(() => {
    if (!viewProfileUserId || !currentUser) {
      setUser(null);
      setFriendship(null);
      setIsFriend(false);
      setNickname(null);
      setDmRoom(null);
      return;
    }

    const loadUserData = async () => {
      setLoading(true);
      try {
        // Load user profile
        const userData = await userApi.getUserById(viewProfileUserId);
        setUser(userData);

        // Load friendship status
        try {
          const friendshipData = await friendApi.getFriendship(viewProfileUserId);
          setFriendship(friendshipData);
          setIsFriend(friendshipData?.status === 'ACCEPTED');
          setNickname(friendshipData?.nickname || null);
        } catch {
          setFriendship(null);
          setIsFriend(false);
          setNickname(null);
        }

        // Find existing DM room
        const existingDm = rooms.find(
          (room) =>
            room.type === 'DIRECT' &&
            room.participants?.some((p) => p.id === viewProfileUserId)
        );
        setDmRoom(existingDm || null);
      } catch (error) {
        console.error('Failed to load user profile:', error);
        toast.error(t('common.error'));
        closeModal();
      } finally {
        setLoading(false);
      }
    };

    loadUserData();
  }, [viewProfileUserId, currentUser, rooms, t]);

  // Handle nickname save
  const handleSaveNickname = async () => {
    if (!user) return;

    setSavingNickname(true);
    try {
      const updatedFriendship = await friendApi.updateNickname(
        user.id,
        nicknameInput.trim() || null
      );
      setFriendship(updatedFriendship);
      setNickname(updatedFriendship.nickname || null);
      // Also update the global nickname store for immediate UI updates
      useNicknameStore.getState().setNickname(user.id, updatedFriendship.nickname || null);
      setIsEditingNickname(false);
      toast.success(t('userProfile.nicknameSaved'));
    } catch (error) {
      console.error('Failed to save nickname:', error);
      toast.error(t('common.error'));
    } finally {
      setSavingNickname(false);
    }
  };

  // Start editing nickname
  const handleStartEditNickname = () => {
    setNicknameInput(nickname || '');
    setIsEditingNickname(true);
  };

  // Cancel nickname editing
  const handleCancelNickname = () => {
    setIsEditingNickname(false);
    setNicknameInput('');
  };

  // Handle send message
  const handleSendMessage = async () => {
    if (!user) return;

    try {
      // If DM room exists, navigate to it
      if (dmRoom) {
        setActiveRoom(dmRoom.id);
        setActiveNavTab('chat');
        closeModal();
        return;
      }

      // Create new DM room
      const newRoom = await roomApi.createDirectRoom(user.id);
      addRoom(newRoom);
      setActiveRoom(newRoom.id);
      setActiveNavTab('chat');
      closeModal();
    } catch (error) {
      console.error('Failed to open message:', error);
      toast.error(t('common.error'));
    }
  };

  // Handle audio call
  const handleAudioCall = async () => {
    if (!user) return;

    const { activeCall, isInitiating } = useCallStore.getState();
    if (activeCall || isInitiating) {
      toast.error(t('call.alreadyInCall', 'You are already in a call'));
      return;
    }

    try {
      let roomId: number;

      if (dmRoom) {
        roomId = dmRoom.id;
      } else {
        // Create DM room if it doesn't exist
        const newRoom = await roomApi.createDirectRoom(user.id);
        addRoom(newRoom);
        roomId = newRoom.id;
      }

      closeModal();
      await useCallStore.getState().initiateCall(roomId, 'AUDIO');
    } catch (error) {
      console.error('Failed to start audio call:', error);
      toast.error(getCallStartErrorMessage(error, t));
    }
  };

  // Handle add friend - opens the dialog
  const handleAddFriend = useCallback(() => {
    setShowFriendRequestDialog(true);
  }, []);

  // Actually send the friend request with message
  const handleSendFriendRequest = useCallback(async (message: string) => {
    if (!user) return;

    setSendingFriendRequest(true);
    try {
      const newFriendship = await friendApi.sendFriendRequest({ targetUserId: user.id, message });
      setFriendship(newFriendship);
      toast.success(t('userProfile.friendRequestSent'));
    } catch (error) {
      console.error('Failed to send friend request:', error);
      toast.error(t('common.error'));
      throw error;
    } finally {
      setSendingFriendRequest(false);
    }
  }, [user, t]);

  // Handle cancel friend request (inline confirmation)
  const handleCancelRequestClick = () => {
    if (confirmingCancelRequest) {
      // Second click - proceed with cancellation
      handleCancelRequest();
    } else {
      // First click - start confirmation
      setConfirmingCancelRequest(true);
      if (confirmTimeoutRef.current) {
        clearTimeout(confirmTimeoutRef.current);
      }
      confirmTimeoutRef.current = setTimeout(() => {
        setConfirmingCancelRequest(false);
      }, 3000);
    }
  };

  const handleCancelRequest = async () => {
    if (!friendship) return;

    setProcessingFriendAction(true);
    try {
      await friendApi.withdrawFriendRequest(friendship.id);
      setFriendship(null);
      setConfirmingCancelRequest(false);
      toast.success(t('userProfile.friendRequestCancelled'));
    } catch (error) {
      console.error('Failed to cancel friend request:', error);
      toast.error(t('common.error'));
    } finally {
      setProcessingFriendAction(false);
    }
  };

  // Handle accept friend request
  const handleAcceptRequest = async () => {
    if (!friendship) return;

    setProcessingFriendAction(true);
    try {
      const updatedFriendship = await friendApi.acceptFriendRequest(friendship.id);
      setFriendship(updatedFriendship);
      setIsFriend(true);
      toast.success(t('userProfile.friendRequestAccepted'));
    } catch (error) {
      console.error('Failed to accept friend request:', error);
      toast.error(t('common.error'));
    } finally {
      setProcessingFriendAction(false);
    }
  };

  // Handle decline friend request
  const handleDeclineRequest = async () => {
    if (!friendship) return;

    setProcessingFriendAction(true);
    try {
      await friendApi.rejectFriendRequest(friendship.id);
      setFriendship(null);
      toast.success(t('userProfile.friendRequestDeclined'));
    } catch (error) {
      console.error('Failed to decline friend request:', error);
      toast.error(t('common.error'));
    } finally {
      setProcessingFriendAction(false);
    }
  };

  // Format date for display
  const formatDate = (dateStr: string | undefined) => {
    if (!dateStr) return null;
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString(getIntlLocale(i18n.language), {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  // Get gender display text
  const getGenderText = (g: Gender | '' | undefined) => {
    if (!g) return null;
    switch (g) {
      case 'MALE':
        return t('userProfile.genderMale');
      case 'FEMALE':
        return t('userProfile.genderFemale');
      case 'OTHER':
        return t('userProfile.genderOther');
      default:
        return null;
    }
  };

  // Get display name (nickname or real name)
  const getDisplayName = () => {
    if (nickname) return nickname;
    return user?.displayName || '';
  };

  // Determine pending request status
  const isPendingRequest = friendship?.status === 'PENDING';
  const isPendingSent = isPendingRequest && currentUser?.id === friendship?.requestedBy;
  const isPendingReceived = isPendingRequest && currentUser?.id !== friendship?.requestedBy;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-neutral-900/40 backdrop-blur-sm"
        onClick={closeModal}
      />

      {/* Dialog */}
      <div
        className="relative bg-white rounded-lg shadow-elevation-64 w-[450px] max-w-[95vw] max-h-[90vh] overflow-hidden flex flex-col border border-neutral-300"
      >
        {/* Close button */}
        <button
          onClick={closeModal}
          className="absolute top-3 right-3 z-20 p-1.5 text-white/80 hover:text-white hover:bg-black/20 rounded-full transition-colors"
          aria-label={t('common.close')}
        >
          <X className="w-5 h-5" />
        </button>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-brand-600" />
          </div>
        ) : user ? (
          <>
            {/* Fixed header section */}
            <div className="flex-shrink-0">
              {/* Cover Photo Section */}
              <div className="relative">
                <div
                  className="w-full bg-gradient-to-br from-brand-700 via-brand-500 to-teal-400 relative overflow-hidden"
                  style={{ aspectRatio: '4/1' }}
                >
                  {user.coverPhotoUrl && (
                    <img
                      src={getFullUrl(user.coverPhotoUrl)}
                      alt=""
                      className="w-full h-full object-cover"
                      style={{ objectPosition: `center ${user.coverPositionY ?? 50}%` }}
                    />
                  )}
                </div>
              </div>

              {/* User info header - Avatar and name side by side */}
              <div className="px-6 pb-4">
                <div className="flex items-start gap-4">
                  {/* Avatar overlapping cover */}
                  <div className="-mt-6 flex-shrink-0 relative z-10">
                    <div className="w-20 h-20 rounded-full border-4 border-white shadow-lg overflow-hidden bg-gray-200">
                      {user.avatarUrl ? (
                        <img
                          src={getFullUrl(user.avatarUrl)}
                          alt={user.displayName}
                          className="w-full h-full object-cover"
                          style={{
                            transformOrigin: `${user.avatarPositionX ?? 50}% ${user.avatarPositionY ?? 50}%`,
                            transform: `scale(${user.avatarZoom ?? 1})`,
                          }}
                        />
                      ) : (
                        <div className="w-full h-full bg-brand-600 flex items-center justify-center text-white text-2xl font-medium">
                          {user.displayName.charAt(0).toUpperCase()}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Name and username */}
                  <div className="flex-1 min-w-0 pt-2">
                    {/* Display name with nickname indicator and edit button */}
                    <div className="flex items-center gap-2 min-h-[36px] transition-all duration-200 ease-out">
                      {isEditingNickname ? (
                        <div className="relative max-w-[200px] animate-fade-in">
                          <input
                            type="text"
                            value={nicknameInput}
                            onChange={(e) => setNicknameInput(e.target.value)}
                            placeholder={user.displayName}
                            className="w-full pl-3 pr-16 py-1 text-left text-lg font-semibold border border-gray-300 rounded-full focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent bg-white h-[36px]"
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !savingNickname) handleSaveNickname();
                              if (e.key === 'Escape') handleCancelNickname();
                            }}
                          />
                          <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                            <button
                              onClick={handleSaveNickname}
                              disabled={savingNickname}
                              className="p-1.5 text-green-600 hover:bg-green-50 rounded-full transition-colors disabled:opacity-50"
                            >
                              {savingNickname ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Check className="w-4 h-4" />
                              )}
                            </button>
                            <button
                              onClick={handleCancelNickname}
                              disabled={savingNickname}
                              className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors disabled:opacity-50"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 h-[36px] animate-fade-in">
                          <h2 className="text-lg font-semibold text-gray-900 truncate leading-[36px]">
                            {getDisplayName()}
                          </h2>
                          {nickname && (
                            <Tooltip text={t('userProfile.nicknameIndicator')} position="bottom">
                              <Tag className="w-4 h-4 text-brand-500 flex-shrink-0" />
                            </Tooltip>
                          )}
                          {isFriend && (
                            <Tooltip text={t('userProfile.editNickname')} position="bottom">
                              <button
                                onClick={handleStartEditNickname}
                                className="p-1 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors flex-shrink-0"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </Tooltip>
                          )}
                        </div>
                      )}
                    </div>
                    <p className="text-sm text-gray-500">@{user.username}</p>
                  </div>
                </div>

                {/* Pending request received banner */}
                {isPendingReceived && friendship && (
                  <div className="mt-3 px-3 py-2 bg-brand-50 border border-brand-200 rounded-lg">
                    <p className="text-sm text-brand-700">
                      {t('userProfile.friendRequestReceived', {
                        name: user.displayName,
                        date: formatDate(friendship.createdAt),
                      })}
                    </p>
                  </div>
                )}

                {/* Action buttons - on their own line, aligned right */}
                <div className={clsx(
                  'flex items-center justify-end gap-1 mt-3 transition-opacity duration-200',
                  isEditingNickname && 'opacity-40 pointer-events-none'
                )}>
                  <Tooltip text={t('userProfile.audioCall')} position="bottom">
                    <button
                      onClick={handleAudioCall}
                      disabled={isEditingNickname}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-gray-600 hover:text-gray-800 border border-transparent hover:border-gray-300 rounded-lg transition-colors disabled:cursor-default"
                    >
                      <Phone className="w-4 h-4" />
                      {t('userProfile.call')}
                    </button>
                  </Tooltip>
                  <Tooltip text={t('userProfile.sendMessage')} position="bottom">
                    <button
                      onClick={handleSendMessage}
                      disabled={isEditingNickname}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-brand-600 hover:text-brand-700 border border-transparent hover:border-brand-300 rounded-lg transition-colors disabled:cursor-default"
                    >
                      <MessageCircle className="w-4 h-4" />
                      {t('userProfile.message')}
                    </button>
                  </Tooltip>

                  {/* Add Friend - only when not friends and no pending request */}
                  {!isFriend && !isPendingRequest && (
                    <button
                      onClick={handleAddFriend}
                      disabled={sendingFriendRequest || isEditingNickname}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-brand-600 hover:text-brand-700 border border-transparent hover:border-brand-300 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-default"
                    >
                      {sendingFriendRequest ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <UserPlus className="w-4 h-4" />
                      )}
                      {t('userProfile.addFriend')}
                    </button>
                  )}

                  {/* Cancel Request - when current user sent the request */}
                  {isPendingSent && (
                    <button
                      onClick={handleCancelRequestClick}
                      disabled={processingFriendAction || isEditingNickname}
                      className={clsx(
                        'flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-default',
                        confirmingCancelRequest
                          ? 'bg-red-600 text-white hover:bg-red-700'
                          : 'text-gray-600 border border-gray-300 hover:bg-gray-100'
                      )}
                    >
                      {processingFriendAction ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <UserX className="w-4 h-4" />
                      )}
                      {confirmingCancelRequest
                        ? t('common.confirm')
                        : t('userProfile.cancelRequest')}
                    </button>
                  )}

                  {/* Accept/Decline - when current user received the request */}
                  {isPendingReceived && (
                    <>
                      <button
                        onClick={handleAcceptRequest}
                        disabled={processingFriendAction || isEditingNickname}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-green-600 hover:text-green-700 border border-green-300 hover:bg-green-50 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-default"
                      >
                        {processingFriendAction ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <UserCheck className="w-4 h-4" />
                        )}
                        {t('userProfile.acceptRequest')}
                      </button>
                      <button
                        onClick={handleDeclineRequest}
                        disabled={processingFriendAction || isEditingNickname}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-gray-600 border border-gray-300 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-default"
                      >
                        <UserX className="w-4 h-4" />
                        {t('userProfile.declineRequest')}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Scrollable content */}
            <div className="flex-1 overflow-y-auto min-h-0">
              {/* Divider */}
              <div className="mx-6 border-t border-gray-200" />

              {/* Personal Information Section */}
              <div className="px-6 py-4">
                <h3 className="text-sm font-medium text-gray-500 mb-4">
                  {t('userProfile.personalInfo')}
                </h3>

                <div className="space-y-3">
                  <ProfileFieldView
                    label={t('userProfile.dateOfBirth')}
                    value={formatDate(user.dateOfBirth)}
                  />
                  <ProfileFieldView
                    label={t('userProfile.gender')}
                    value={getGenderText(user.gender)}
                  />
                  <ProfileFieldView
                    label={t('userProfile.phone')}
                    value={user.phone}
                  />
                  <ProfileFieldView
                    label={t('userProfile.email')}
                    value={user.email}
                  />
                </div>
              </div>

              {/* Shared Media Section - show if DM room exists (even if not friends) */}
              {dmRoom && (
                <>
                  <div className="mx-6 border-t border-gray-200" />
                  <div className="px-6 py-4">
                    <h3 className="text-sm font-medium text-gray-500 mb-4">
                      {t('userProfile.sharedMedia')}
                    </h3>
                    <SharedMediaSection roomId={dmRoom.id} />
                  </div>
                </>
              )}
            </div>
          </>
        ) : null}
      </div>

      {/* Friend Request Dialog */}
      {user && (
        <FriendRequestDialog
          isOpen={showFriendRequestDialog}
          displayName={user.displayName}
          onClose={() => setShowFriendRequestDialog(false)}
          onSend={handleSendFriendRequest}
        />
      )}
    </div>
  );
}

// Profile field component for view mode - two column layout
interface ProfileFieldViewProps {
  label: string;
  value: string | null | undefined;
  placeholder?: string;
}

function ProfileFieldView({ label, value, placeholder = '—' }: ProfileFieldViewProps) {
  const hasValue = value !== null && value !== undefined && value !== '';

  return (
    <div className="flex items-baseline">
      <span className="w-28 flex-shrink-0 text-sm text-gray-500">{label}</span>
      <span
        className={clsx(
          'text-sm flex-1',
          hasValue ? 'font-semibold text-gray-900' : 'text-gray-400 italic'
        )}
      >
        {hasValue ? value : placeholder}
      </span>
    </div>
  );
}
