import { useEffect, useCallback, useMemo, useState, useRef, useLayoutEffect } from 'react';
import { clsx } from 'clsx';
import {
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  PhoneForwarded,
  Video,
  MoreVertical,
  MessageSquare,
  UserPlus,
  UserMinus,
  UserCheck,
  Trash2,
  User,
  ArrowUpRight,
  ArrowDownLeft,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatDistanceToNow, format, isToday, isYesterday, startOfDay } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { useCallStore } from '../../store/callStore';
import { useAuthStore } from '../../store/authStore';
import { useChatStore } from '../../store/chatStore';
import { friendApi } from '../../api/friendApi';
import { callApi } from '../../api/callApi';
import { sipApi } from '../../api/sipApi';
import { sipService } from '../../services/sipService';
import { useSipStore } from '../../store/sipStore';
import { Avatar } from '../common/Avatar';
import { FriendRequestDialog } from '../modals/FriendRequestDialog';
import type { UnifiedCall } from '../../types/call';
import type { Friend } from '../../types/friend';

// Skeleton loader component for call items
function CallItemSkeleton() {
  return (
    <div className="flex items-center gap-3 mx-2 px-2 py-3 animate-pulse">
      {/* Avatar skeleton */}
      <div className="relative">
        <div className="w-10 h-10 rounded-full bg-gray-200" />
        <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-gray-200" />
      </div>
      {/* Info skeleton */}
      <div className="flex-1 min-w-0 space-y-2">
        <div className="h-4 bg-gray-200 rounded w-32" />
        <div className="h-3 bg-gray-200 rounded w-24" />
      </div>
      {/* Time skeleton */}
      <div className="h-3 bg-gray-200 rounded w-12" />
    </div>
  );
}

// Unified Call Log Item - handles both APP and SIP calls
interface UnifiedCallLogItemProps {
  call: UnifiedCall;
  currentUserId: number;
  onCallBack?: (roomId: number, type: 'AUDIO' | 'VIDEO') => void;
  onDeleted?: (callId: number, callSource: 'APP' | 'SIP') => void;
}

function UnifiedCallLogItem({ call, currentUserId, onCallBack, onDeleted }: UnifiedCallLogItemProps) {
  const { t, i18n } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [friendship, setFriendship] = useState<Friend | null | undefined>(undefined);
  const [loadingFriendship, setLoadingFriendship] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [showFriendRequestDialog, setShowFriendRequestDialog] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const setActiveRoom = useChatStore((state) => state.setActiveRoom);

  const isOutgoing = call.direction === 'OUTBOUND';
  const isSipCall = call.callSource === 'SIP';
  const otherParty = call.otherParty;

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };

    if (menuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [menuOpen]);

  // Opening the menu fetches the friendship status once (only for APP calls with user ID)
  const toggleMenu = () => {
    const opening = !menuOpen;
    setMenuOpen(opening);
    if (opening && !isSipCall && otherParty.userId && friendship === undefined && !loadingFriendship) {
      setLoadingFriendship(true);
      friendApi.getFriendship(otherParty.userId)
        .then((result) => {
          setFriendship(result);
        })
        .catch(() => {
          setFriendship(null);
        })
        .finally(() => {
          setLoadingFriendship(false);
        });
    }
  };

  // Determine call status icon and color
  // For SIP calls, use arrow icons instead of phone icons to avoid redundancy
  const getStatusInfo = (): { icon: React.ReactNode; color: string; label: string } => {
    const status = call.status.toUpperCase();
    const isMissed = status === 'MISSED' || (status === 'DECLINED' && !isOutgoing) || status === 'NO_ANSWER';
    const isFailed = status === 'FAILED' || status === 'ERROR';
    const isCancelled = status === 'CANCELLED';
    const isBusy = status === 'BUSY';

    if (isMissed) {
      return {
        icon: isSipCall ? <X className="w-4 h-4" /> : <PhoneMissed className="w-4 h-4" />,
        color: 'text-red-500',
        label: t('call.missed', 'Missed'),
      };
    }

    if (isCancelled) {
      return {
        icon: isSipCall
          ? (isOutgoing ? <ArrowUpRight className="w-4 h-4" /> : <X className="w-4 h-4" />)
          : (isOutgoing ? <PhoneOutgoing className="w-4 h-4" /> : <PhoneMissed className="w-4 h-4" />),
        color: 'text-orange-500',
        label: t('call.cancelled', 'Cancelled'),
      };
    }

    if (isFailed) {
      return {
        icon: isSipCall ? <X className="w-4 h-4" /> : <Phone className="w-4 h-4" />,
        color: 'text-red-500',
        label: t('call.failed', 'Failed'),
      };
    }

    if (isBusy) {
      return {
        icon: isSipCall ? <X className="w-4 h-4" /> : <Phone className="w-4 h-4" />,
        color: 'text-orange-500',
        label: t('call.busy', 'Busy'),
      };
    }

    if (isOutgoing) {
      return {
        icon: isSipCall ? <ArrowUpRight className="w-4 h-4" /> : <PhoneOutgoing className="w-4 h-4" />,
        color: 'text-green-500',
        label: t('call.outgoing', 'Outgoing'),
      };
    }

    return {
      icon: isSipCall ? <ArrowDownLeft className="w-4 h-4" /> : <PhoneIncoming className="w-4 h-4" />,
      color: 'text-blue-500',
      label: t('call.incoming', 'Incoming'),
    };
  };

  const statusInfo = getStatusInfo();

  // Format duration
  const formatDuration = (seconds?: number): string => {
    if (!seconds) return '';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins === 0) return `${secs}s`;
    return `${mins}m ${secs}s`;
  };

  // Format time with locale support
  const formatTime = (dateString: string): string => {
    const date = new Date(dateString);
    const now = new Date();
    const isTodayDate = date.toDateString() === now.toDateString();
    const dateLocale = i18n.language === 'vi' ? vi : enUS;

    if (isTodayDate) {
      return format(date, 'HH:mm');
    }

    return formatDistanceToNow(date, { addSuffix: true, locale: dateLocale });
  };

  // Get the call type icon
  const getCallTypeIcon = () => {
    if (isSipCall || call.callType === 'PHONE') {
      return <PhoneForwarded className="w-3 h-3" />;
    }
    if (call.callType === 'VIDEO') {
      return <Video className="w-3 h-3" />;
    }
    return <Phone className="w-3 h-3" />;
  };

  // Handle call action
  const handleCall = () => {
    setMenuOpen(false);
    if (onCallBack && call.roomId) {
      const callType = call.callType === 'VIDEO' ? 'VIDEO' : 'AUDIO';
      onCallBack(call.roomId, callType);
    }
  };

  // Handle send message action
  const handleSendMessage = async () => {
    setMenuOpen(false);
    if (call.roomId) {
      setActiveRoom(call.roomId);
    }
  };

  // Handle opening friend request dialog
  const handleOpenFriendRequestDialog = useCallback(() => {
    setMenuOpen(false);
    setShowFriendRequestDialog(true);
  }, []);

  // Handle add friend action
  const handleAddFriend = useCallback(async (message: string) => {
    if (!otherParty.userId) return;
    try {
      const result = await friendApi.sendFriendRequest({ targetUserId: otherParty.userId, message });
      setFriendship(result);
    } catch (error) {
      console.error('Failed to send friend request:', error);
      throw error;
    }
  }, [otherParty.userId]);

  // Handle cancel friend request action
  const handleCancelFriendRequest = async () => {
    setMenuOpen(false);
    if (!friendship) return;
    try {
      await friendApi.withdrawFriendRequest(friendship.id);
      setFriendship(null);
    } catch (error) {
      console.error('Failed to cancel friend request:', error);
    }
  };

  // Handle accept friend request action
  const handleAcceptFriendRequest = async () => {
    setMenuOpen(false);
    if (!friendship) return;
    try {
      const result = await friendApi.acceptFriendRequest(friendship.id);
      setFriendship(result);
    } catch (error) {
      console.error('Failed to accept friend request:', error);
    }
  };

  // Handle delete log action
  const handleDelete = async () => {
    setMenuOpen(false);
    try {
      if (call.callSource === 'APP') {
        await callApi.deleteCallLog(call.id);
      } else if (call.callSource === 'SIP') {
        await sipApi.deleteCallLog(call.id);
      }
      onDeleted?.(call.id, call.callSource);
    } catch (error) {
      console.error('Failed to delete call log:', error);
    }
  };

  // Handle SIP call again
  const handleSipCallAgain = async () => {
    setMenuOpen(false);
    if (!isSipCall || !otherParty.phoneNumber) return;

    const sipConnectionStatus = useSipStore.getState().connectionStatus;
    if (sipConnectionStatus !== 'connected') {
      console.warn('SIP not connected, cannot make call');
      return;
    }

    await sipService.makeCall(
      otherParty.phoneNumber,
      otherParty.displayName || otherParty.phoneNumber
    );
  };

  // Determine which friend action to show
  const getFriendAction = () => {
    if (isSipCall || !otherParty.userId) return null;
    if (loadingFriendship || friendship === undefined) {
      return null; // Still loading
    }

    if (!friendship) {
      // No friendship record - show "Add friend"
      return {
        label: t('call.addFriend', 'Add friend'),
        icon: <UserPlus className="w-4 h-4" />,
        onClick: handleOpenFriendRequestDialog,
      };
    }

    if (friendship.status === 'ACCEPTED') {
      // Already friends - don't show any option
      return null;
    }

    if (friendship.status === 'PENDING') {
      if (friendship.requestedBy === currentUserId) {
        // Current user sent the request - show "Cancel friend request"
        return {
          label: t('call.cancelFriendRequest', 'Cancel friend request'),
          icon: <UserMinus className="w-4 h-4" />,
          onClick: handleCancelFriendRequest,
        };
      } else {
        // Other user sent the request - show "Accept friend request"
        return {
          label: t('call.acceptFriendRequest', 'Accept friend request'),
          icon: <UserCheck className="w-4 h-4" />,
          onClick: handleAcceptFriendRequest,
        };
      }
    }

    return null;
  };

  const friendAction = getFriendAction();

  // Get display name
  const displayName = otherParty.displayName || otherParty.username || otherParty.phoneNumber || t('call.unknownCaller', 'Unknown');

  return (
    <div
      className="flex items-center gap-3 mx-2 px-2 py-3 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer group relative"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        if (!menuOpen) setIsHovered(false);
      }}
    >
      {/* Avatar */}
      <div className="relative">
        {otherParty.avatarUrl ? (
          <Avatar
            src={otherParty.avatarUrl}
            alt={displayName}
            size="md"
          />
        ) : isSipCall ? (
          // Neutral placeholder for SIP calls (phone contacts/strangers)
          <div className="w-10 h-10 rounded-full flex items-center justify-center bg-gray-200">
            <User className="w-5 h-5 text-gray-500" />
          </div>
        ) : (
          // Initial letter for APP calls
          <div className="w-10 h-10 rounded-full flex items-center justify-center bg-gray-200">
            <span className="font-medium text-sm text-gray-600">
              {displayName.charAt(0).toUpperCase()}
            </span>
          </div>
        )}
        {/* Call type badge */}
        <div
          className={clsx(
            'absolute -bottom-1 -right-1 p-1 rounded-full bg-white',
            statusInfo.color
          )}
        >
          {getCallTypeIcon()}
        </div>
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-medium text-gray-900 truncate">
            {displayName}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-sm">
          <span className={statusInfo.color}>{statusInfo.icon}</span>
          <span className="text-gray-500">
            {statusInfo.label}
            {call.durationSeconds != null && call.durationSeconds > 0 && (
              <> · {formatDuration(call.durationSeconds)}</>
            )}
          </span>
        </div>
      </div>

      {/* Time and menu button */}
      <div className="flex items-center gap-2">
        <span className="text-gray-400 text-xs">{formatTime(call.createdAt)}</span>

        {/* Menu button */}
        <div className="relative" ref={menuRef}>
          <button
            onClick={(e) => {
              e.stopPropagation();
              toggleMenu();
            }}
            className={clsx(
              'p-1.5 rounded-full hover:bg-gray-200 transition-all',
              isHovered || menuOpen ? 'opacity-100' : 'opacity-0'
            )}
          >
            <MoreVertical className="w-4 h-4 text-gray-500" />
          </button>

          {/* Dropdown menu */}
          {menuOpen && (
            <div className="absolute right-0 top-full mt-1 w-52 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-50">
              {/* Call - only show for APP calls with a room */}
              {!isSipCall && call.roomId && (
                <button
                  onClick={handleCall}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
                >
                  {call.callType === 'VIDEO' ? (
                    <Video className="w-4 h-4 text-gray-500" />
                  ) : (
                    <Phone className="w-4 h-4 text-gray-500" />
                  )}
                  <span>{call.callType === 'VIDEO' ? t('call.videoCall', 'Video call') : t('call.audioCall', 'Audio call')}</span>
                </button>
              )}

              {/* Call again - only show for SIP calls */}
              {isSipCall && otherParty.phoneNumber && (
                <button
                  onClick={handleSipCallAgain}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
                >
                  <Phone className="w-4 h-4 text-gray-500" />
                  <span>{t('call.callAgain', 'Call again')}</span>
                </button>
              )}

              {/* Send message - only show if there's a room */}
              {call.roomId && (
                <button
                  onClick={handleSendMessage}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
                >
                  <MessageSquare className="w-4 h-4 text-gray-500" />
                  <span>{t('call.sendMessage', 'Send message')}</span>
                </button>
              )}

              {/* Separator */}
              {friendAction && <div className="my-1 border-t border-gray-200" />}

              {/* Friend action */}
              {friendAction && (
                <button
                  onClick={friendAction.onClick}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
                >
                  <span className="text-gray-500">{friendAction.icon}</span>
                  <span>{friendAction.label}</span>
                </button>
              )}

              {/* Separator before delete */}
              <div className="my-1 border-t border-gray-200" />

              {/* Delete - for both APP and SIP calls */}
              <button
                onClick={handleDelete}
                className="w-full flex items-center gap-3 px-3 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t('call.deleteLog', 'Delete log')}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Friend Request Dialog */}
      {!isSipCall && otherParty.userId && (
        <FriendRequestDialog
          isOpen={showFriendRequestDialog}
          displayName={displayName}
          onClose={() => setShowFriendRequestDialog(false)}
          onSend={handleAddFriend}
        />
      )}
    </div>
  );
}

// Date separator component
interface DateSeparatorProps {
  date: Date;
  locale: 'vi' | 'en';
}

function DateSeparator({ date, locale }: DateSeparatorProps) {
  const { t } = useTranslation();
  const dateLocale = locale === 'vi' ? vi : enUS;

  const getDateLabel = (): string => {
    if (isToday(date)) {
      return t('dateSeparator.today', 'Today');
    }
    if (isYesterday(date)) {
      return t('dateSeparator.yesterday', 'Yesterday');
    }
    // Show full date for older dates
    return format(date, 'EEEE, d MMMM yyyy', { locale: dateLocale });
  };

  return (
    <div className="sticky top-0 z-10 flex items-center justify-center py-2 mx-2 bg-white/95 backdrop-blur-sm">
      <span className="text-xs font-medium text-gray-500 px-3 py-1 bg-gray-100 rounded-full">
        {getDateLabel()}
      </span>
    </div>
  );
}

interface CallLogProps {
  onCallBack?: (roomId: number, type: 'AUDIO' | 'VIDEO') => void;
  className?: string;
}

export function CallLog({ onCallBack, className }: CallLogProps) {
  const { t, i18n } = useTranslation();
  const { user } = useAuthStore();
  const {
    unifiedCallHistory,
    unifiedCallHistoryLoading,
    unifiedCallHistoryLoadingAbove,
    unifiedCallHistoryLoadingBelow,
    unifiedCallHistoryHasMoreAbove,
    unifiedCallHistoryHasMoreBelow,
    loadUnifiedCallHistory,
    loadUnifiedCallHistoryAbove,
    loadUnifiedCallHistoryBelow,
    clearUnifiedRemovedCounts,
    unifiedRemovedFromTop,
    unifiedRemovedFromBottom: _unifiedRemovedFromBottom,
  } = useCallStore();

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const prevScrollHeightRef = useRef<number>(0);
  const prevScrollTopRef = useRef<number>(0);
  const isAdjustingScrollRef = useRef<boolean>(false);
  const [isHovered, setIsHovered] = useState(false);

  // Load unified call history on mount
  useEffect(() => {
    loadUnifiedCallHistory(true);
  }, [loadUnifiedCallHistory]);

  // Adjust scroll position when items are removed from top (to maintain visual position)
  useLayoutEffect(() => {
    if (unifiedRemovedFromTop > 0 && scrollContainerRef.current && !isAdjustingScrollRef.current) {
      isAdjustingScrollRef.current = true;
      const container = scrollContainerRef.current;
      const scrollHeightDiff = prevScrollHeightRef.current - container.scrollHeight;

      // Adjust scroll to compensate for removed items
      if (scrollHeightDiff > 0) {
        container.scrollTop = Math.max(0, container.scrollTop - scrollHeightDiff);
      }

      clearUnifiedRemovedCounts();
      isAdjustingScrollRef.current = false;
    }
  }, [unifiedRemovedFromTop, clearUnifiedRemovedCounts]);

  // Adjust scroll position when items are added above (maintain position)
  useLayoutEffect(() => {
    if (unifiedCallHistoryLoadingAbove === false && scrollContainerRef.current && !isAdjustingScrollRef.current) {
      const container = scrollContainerRef.current;
      const scrollHeightDiff = container.scrollHeight - prevScrollHeightRef.current;

      // If items were added above, adjust scroll to maintain position
      if (scrollHeightDiff > 0 && prevScrollTopRef.current > 0) {
        isAdjustingScrollRef.current = true;
        container.scrollTop = prevScrollTopRef.current + scrollHeightDiff;
        isAdjustingScrollRef.current = false;
      }
    }
  }, [unifiedCallHistoryLoadingAbove]);

  // Group calls by date using Map to ensure unique date groups
  const groupedCalls = useMemo(() => {
    const groupMap = new Map<string, { date: Date; calls: UnifiedCall[] }>();

    unifiedCallHistory.forEach((call) => {
      const callDate = startOfDay(new Date(call.createdAt));
      const dateKey = callDate.getTime().toString(); // Use timestamp as key for uniqueness

      if (!groupMap.has(dateKey)) {
        groupMap.set(dateKey, { date: callDate, calls: [] });
      }
      groupMap.get(dateKey)!.calls.push(call);
    });

    // Convert to array and sort by date (unified history is always desc)
    return Array.from(groupMap.values()).sort((a, b) => {
      return b.date.getTime() - a.date.getTime();
    });
  }, [unifiedCallHistory]);

  // Handle scroll for bidirectional loading
  const handleScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      if (isAdjustingScrollRef.current) return;

      const container = e.currentTarget;
      const { scrollTop, scrollHeight, clientHeight } = container;

      // Store current scroll position for adjustment
      prevScrollHeightRef.current = scrollHeight;
      prevScrollTopRef.current = scrollTop;

      // Load more above when near top (within 100px)
      if (scrollTop < 100 && unifiedCallHistoryHasMoreAbove && !unifiedCallHistoryLoadingAbove) {
        loadUnifiedCallHistoryAbove();
      }

      // Load more below when near bottom (within 200px)
      if (scrollHeight - scrollTop - clientHeight < 200 && unifiedCallHistoryHasMoreBelow && !unifiedCallHistoryLoadingBelow) {
        loadUnifiedCallHistoryBelow();
      }
    },
    [unifiedCallHistoryHasMoreAbove, unifiedCallHistoryHasMoreBelow, unifiedCallHistoryLoadingAbove, unifiedCallHistoryLoadingBelow, loadUnifiedCallHistoryAbove, loadUnifiedCallHistoryBelow]
  );

  // Handle call log deletion
  const handleDeleted = useCallback((_callId: number, _callSource: 'APP' | 'SIP') => {
    // Reload unified call history to reflect the deletion
    loadUnifiedCallHistory(true);
  }, [loadUnifiedCallHistory]);

  if (!user) return null;

  const locale = i18n.language === 'vi' ? 'vi' : 'en';
  const isInitialLoading = unifiedCallHistoryLoading && unifiedCallHistory.length === 0;

  return (
    <div
      ref={scrollContainerRef}
      className={clsx(
        'flex flex-col h-full scrollbar-hover-container',
        isHovered && 'is-hovering',
        className
      )}
      onScroll={handleScroll}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {isInitialLoading ? (
        // Initial loading skeleton
        <div className="flex flex-col">
          {[...Array(5)].map((_, i) => (
            <CallItemSkeleton key={i} />
          ))}
        </div>
      ) : unifiedCallHistory.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-full text-gray-400">
          <Phone className="w-12 h-12 mb-3 opacity-50" />
          <p>{t('call.noHistory', 'No call history')}</p>
        </div>
      ) : (
        <>
          {/* Loading indicator above */}
          {unifiedCallHistoryLoadingAbove && (
            <div className="flex flex-col py-2">
              <CallItemSkeleton />
              <CallItemSkeleton />
            </div>
          )}

          {/* Has more above indicator */}
          {unifiedCallHistoryHasMoreAbove && !unifiedCallHistoryLoadingAbove && (
            <div className="flex items-center justify-center py-2">
              <button
                onClick={loadUnifiedCallHistoryAbove}
                className="text-sm text-brand-600 hover:text-brand-800 transition-colors"
              >
                {t('call.loadNewer', 'Load newer calls')}
              </button>
            </div>
          )}

          {/* Call history items */}
          {groupedCalls.map((group) => (
            <div key={group.date.toISOString()}>
              <DateSeparator date={group.date} locale={locale} />
              {group.calls.map((call) => (
                <UnifiedCallLogItem
                  key={`${call.callSource}-${call.id}`}
                  call={call}
                  currentUserId={user.id}
                  onCallBack={onCallBack}
                  onDeleted={handleDeleted}
                />
              ))}
            </div>
          ))}

          {/* Loading indicator below */}
          {unifiedCallHistoryLoadingBelow && (
            <div className="flex flex-col py-2">
              <CallItemSkeleton />
              <CallItemSkeleton />
            </div>
          )}

          {/* Has more below indicator */}
          {unifiedCallHistoryHasMoreBelow && !unifiedCallHistoryLoadingBelow && (
            <div className="flex items-center justify-center py-4">
              <button
                onClick={loadUnifiedCallHistoryBelow}
                className="text-sm text-brand-600 hover:text-brand-800 transition-colors"
              >
                {t('call.loadOlder', 'Load older calls')}
              </button>
            </div>
          )}

          {/* End of history indicator */}
          {!unifiedCallHistoryHasMoreBelow && unifiedCallHistory.length > 0 && (
            <div className="flex items-center justify-center py-4 text-gray-400 text-sm">
              {t('call.endOfHistory', 'End of call history')}
            </div>
          )}
        </>
      )}
    </div>
  );
}
