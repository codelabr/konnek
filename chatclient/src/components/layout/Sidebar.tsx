import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageCircle, Users, Hash, PhoneOutgoing } from 'lucide-react';
import { SidebarSearch, SearchExpandedContent } from '../search';
import { CloseButton } from '../common/CloseButton';
import { NewButtonDropdown } from '../common/NewButtonDropdown';
import { Tooltip } from '../common/Tooltip';
import { VirtualRoomList, type RoomListGroup } from '../rooms/VirtualRoomList';
import { ClassificationFilter } from '../rooms/ClassificationFilter';
import { SidebarTabs } from '../rooms/SidebarTabs';
import { EmptySidebar } from './EmptySidebar';
import { CallLog } from '../call/CallLog';
import { CallSortControl } from '../call/CallSortControl';
import { useRooms } from '../../hooks/useRooms';
import { useChatStore } from '../../store/chatStore';
import { useUIStore } from '../../store/uiStore';
import { useAuthStore } from '../../store/authStore';
import { useClassificationStore } from '../../store/classificationStore';
import { useSearchStore } from '../../store/searchStore';
import { useCallStore } from '../../store/callStore';
import { useToastStore } from '../../store/toastStore';
import { getCallStartErrorMessage } from '../../utils/callErrors';
import { useSipStore } from '../../store/sipStore';
import { useCallPermissions } from '../../hooks/useCallPermissions';
import type { Room, RoomType } from '../../types';
import type { CallType } from '../../types/call';

const MIN_WIDTH_CHATS = 320;
const MIN_WIDTH_CALLS = 380;
const MAX_WIDTH = 500;
const DEFAULT_WIDTH = 320;
const MOBILE_SIDEBAR_WIDTH = 320;
const MIN_SEARCH_WIDTH = 320; // Minimum width needed for search tabs
const ROOM_LIST_PADDING_TOP_PX = 8; // pt-2 on the room list scroll container

interface SidebarProps {
  isMobileView: boolean;
}

export function Sidebar({ isMobileView }: SidebarProps) {
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState('');
  const [isNewButtonVisible, setNewButtonVisible] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = localStorage.getItem('sidebarWidth');
    return saved ? parseInt(saved, 10) : DEFAULT_WIDTH;
  });
  const [isResizing, setIsResizing] = useState(false);
  const [isRoomListHovered, setIsRoomListHovered] = useState(false);
  // Scroll container of the room list, kept in state (callback ref) for the virtualizer
  const [roomListScrollEl, setRoomListScrollEl] = useState<HTMLDivElement | null>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const sidebarLeftRef = useRef<number>(0);
  const [preSearchWidth, setPreSearchWidth] = useState<number | null>(null); // Width before search expansion

  const { rooms, isLoading } = useRooms();
  const setActiveRoom = useChatStore((state) => state.setActiveRoom);
  const activeRoomId = useChatStore((state) => state.activeRoomId);
  const collapsedGroups = useChatStore((state) => state.collapsedGroups);
  const toggleGroupCollapsed = useChatStore((state) => state.toggleGroupCollapsed);

  const isMobileMenuOpen = useUIStore((state) => state.isMobileMenuOpen);
  const setMobileMenuOpen = useUIStore((state) => state.setMobileMenuOpen);
  const currentUser = useAuthStore((state) => state.user);
  const selectedClassificationFilter = useClassificationStore((state) => state.selectedFilter);
  const readFilter = useClassificationStore((state) => state.readFilter);

  const isSearchExpanded = useSearchStore((state) => state.isExpanded);
  const closeSearch = useSearchStore((state) => state.closeSearch);
  const sidebarView = useClassificationStore((state) => state.sidebarView);
  const missedCallsPerRoom = useCallStore((state) => state.missedCallsPerRoom);
  const initiateCall = useCallStore((state) => state.initiateCall);
  const activeCall = useCallStore((state) => state.activeCall);
  const { canMakeAudioCall, canMakeVideoCall, requestAudioPermission, requestAllPermissions } = useCallPermissions();

  // SIP state
  const hasSipAccess = useSipStore((state) => state.hasSipAccess);
  const openSipCallDialog = useSipStore((state) => state.openSipCallDialog);
  const sipConnectionStatus = useSipStore((state) => state.connectionStatus);

  // Calculate total missed calls count
  const missedCallCount = useMemo(() => {
    return Object.values(missedCallsPerRoom).reduce((sum, count) => sum + count, 0);
  }, [missedCallsPerRoom]);

  // Dynamic minimum width based on current view and SIP access
  // When user has SIP access, use wider minimum to accommodate phone features
  const minWidth = sidebarView === 'calls' || hasSipAccess ? MIN_WIDTH_CALLS : MIN_WIDTH_CHATS;

  // Width adjustments react to mode transitions only (adjusting state during render), so manual
  // resizing afterwards is never overridden.

  // Expand sidebar when switching to calls tab or when SIP access is enabled
  const needsCallsWidth = !isMobileView && (sidebarView === 'calls' || hasSipAccess);
  const [prevNeedsCallsWidth, setPrevNeedsCallsWidth] = useState(false);
  if (prevNeedsCallsWidth !== needsCallsWidth) {
    setPrevNeedsCallsWidth(needsCallsWidth);
    if (needsCallsWidth && sidebarWidth < MIN_WIDTH_CALLS) {
      setSidebarWidth(MIN_WIDTH_CALLS);
    }
  }

  // Widen the sidebar while search is open, then restore the previous width (not on mobile)
  const isSearchWidthActive = !isMobileView && isSearchExpanded;
  const [prevSearchWidthActive, setPrevSearchWidthActive] = useState(false);
  if (prevSearchWidthActive !== isSearchWidthActive) {
    setPrevSearchWidthActive(isSearchWidthActive);
    if (isSearchWidthActive) {
      // Store current width before expanding (only if we haven't stored it yet)
      if (preSearchWidth === null) {
        setPreSearchWidth(sidebarWidth);
      }
      if (sidebarWidth < MIN_SEARCH_WIDTH) {
        setSidebarWidth(MIN_SEARCH_WIDTH);
      }
    } else if (preSearchWidth !== null) {
      setSidebarWidth(preSearchWidth);
      setPreSearchWidth(null);
    }
  }

  // Helper to check if a room has unread indicator
  const hasUnread = (room: Room) => {
    return (room.unreadCount !== undefined && room.unreadCount > 0) || room.isManuallyUnread;
  };

  // Calculate total unread count for the tab badge
  const unreadCount = useMemo(() => {
    return rooms.filter(hasUnread).length;
  }, [rooms]);

  const filteredRooms = useMemo(() => {
    return rooms.filter((room) => {
      // Filter by search query
      const matchesSearch = room.name.toLowerCase().includes(searchQuery.toLowerCase());

      // Filter by classification
      const matchesClassification = selectedClassificationFilter === null ||
        room.classification?.id === selectedClassificationFilter;

      // Filter by read status
      const matchesReadFilter = readFilter === 'all' || hasUnread(room);

      return matchesSearch && matchesClassification && matchesReadFilter;
    });
  }, [rooms, searchQuery, selectedClassificationFilter, readFilter]);

  const groupedRooms = useMemo(() => {
    const groups: Record<RoomType, Room[]> = {
      DIRECT: [],
      GROUP: [],
      CHANNEL: [],
    };

    filteredRooms.forEach((room) => {
      groups[room.type].push(room);
    });

    // Sort rooms: pinned first (by pinnedAt), then unpinned (by last message timestamp)
    const sortWithPinnedFirst = (a: Room, b: Room) => {
      const aIsPinned = a.isPinned ?? false;
      const bIsPinned = b.isPinned ?? false;

      // If both are pinned, sort by pinnedAt (most recently pinned first)
      if (aIsPinned && bIsPinned) {
        const pinnedAtA = a.pinnedAt ? new Date(a.pinnedAt).getTime() : 0;
        const pinnedAtB = b.pinnedAt ? new Date(b.pinnedAt).getTime() : 0;
        return pinnedAtB - pinnedAtA;
      }

      // Pinned rooms come first
      if (aIsPinned && !bIsPinned) return -1;
      if (!aIsPinned && bIsPinned) return 1;

      // Both unpinned: sort by last message timestamp
      const timeA = a.lastMessage?.timestamp || a.createdAt;
      const timeB = b.lastMessage?.timestamp || b.createdAt;
      return new Date(timeB).getTime() - new Date(timeA).getTime();
    };

    groups.DIRECT.sort(sortWithPinnedFirst);
    groups.GROUP.sort(sortWithPinnedFirst);
    groups.CHANNEL.sort(sortWithPinnedFirst);

    return groups;
  }, [filteredRooms]);

  const roomListGroups = useMemo((): RoomListGroup[] => [
    {
      type: 'DIRECT',
      label: t('room.direct'),
      icon: <MessageCircle className="w-4 h-4 text-brand-600" />,
      rooms: groupedRooms.DIRECT,
      isCollapsed: collapsedGroups.DIRECT,
      onToggle: () => toggleGroupCollapsed('DIRECT'),
    },
    {
      type: 'GROUP',
      label: t('room.group'),
      icon: <Users className="w-4 h-4 text-green-600" />,
      rooms: groupedRooms.GROUP,
      isCollapsed: collapsedGroups.GROUP,
      onToggle: () => toggleGroupCollapsed('GROUP'),
    },
    {
      type: 'CHANNEL',
      label: t('room.channel'),
      icon: <Hash className="w-4 h-4 text-purple-600" />,
      rooms: groupedRooms.CHANNEL,
      isCollapsed: collapsedGroups.CHANNEL,
      onToggle: () => toggleGroupCollapsed('CHANNEL'),
    },
  ], [t, groupedRooms, collapsedGroups, toggleGroupCollapsed]);

  // Handle call back from call log
  const handleCallBack = useCallback(async (roomId: number, type: CallType) => {
    // Don't initiate if there's already an active call
    if (activeCall) {
      return;
    }

    // Check and request permissions based on call type
    if (type === 'VIDEO') {
      if (!canMakeVideoCall) {
        const granted = await requestAllPermissions();
        if (!granted.audio || !granted.video) {
          return;
        }
      }
    } else {
      if (!canMakeAudioCall) {
        const granted = await requestAudioPermission();
        if (!granted) {
          return;
        }
      }
    }

    // Initiate the call
    try {
      await initiateCall(roomId, type);
    } catch (err) {
      useToastStore.getState().addToast({ message: getCallStartErrorMessage(err, t), type: 'error' });
    }
  }, [activeCall, canMakeAudioCall, canMakeVideoCall, requestAudioPermission, requestAllPermissions, initiateCall, t]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (!isMobileView && sidebarRef.current) {
      e.preventDefault();
      // Capture the sidebar's left position at the start of resize
      const rect = sidebarRef.current.getBoundingClientRect();
      sidebarLeftRef.current = rect.left;
      setIsResizing(true);
    }
  }, [isMobileView]);

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isResizing) return;

      // Calculate width relative to sidebar's left edge
      const newWidth = e.clientX - sidebarLeftRef.current;
      if (newWidth >= minWidth && newWidth <= MAX_WIDTH) {
        setSidebarWidth(newWidth);
      }
    },
    [isResizing, minWidth]
  );

  const handleMouseUp = useCallback(() => {
    if (isResizing) {
      setIsResizing(false);
      localStorage.setItem('sidebarWidth', sidebarWidth.toString());
    }
  }, [isResizing, sidebarWidth]);

  useEffect(() => {
    if (isResizing) {
      document.body.style.userSelect = 'none';
      document.body.style.cursor = 'col-resize';
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    } else {
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    }

    return () => {
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing, handleMouseMove, handleMouseUp]);

  const handleBackdropClick = () => {
    setMobileMenuOpen(false);
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileView && isMobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 transition-opacity duration-300"
          onClick={handleBackdropClick}
        />
      )}

      {/* Sidebar */}
      <div
        ref={sidebarRef}
        className={`bg-white border-r border-gray-200 flex flex-col h-full relative flex-shrink-0 ${
          isMobileView
            ? `fixed top-0 left-0 z-50 overflow-hidden transition-transform duration-300 ease-out ${
                isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
              }`
            : isResizing
              ? 'z-50'
              : 'transition-[width] duration-200 ease-out z-50'
        }`}
        style={{ width: isMobileView ? MOBILE_SIDEBAR_WIDTH : sidebarWidth }}
      >
      {/* Header - when search is expanded, this becomes the main content area */}
      <div className={`flex flex-col ${isSearchExpanded ? 'flex-1 min-h-0 overflow-hidden' : 'flex-shrink-0 border-b border-gray-200'}`}>
        {/* Search input row */}
        <div className="flex items-center gap-2 flex-shrink-0 px-4 pt-2">
          {isMobileView && (
            <CloseButton
              onClick={() => setMobileMenuOpen(false)}
              tooltip={t('common.close')}
              size="sm"
              className="mr-2"
            />
          )}
          <SidebarSearch
            placeholder={t('common.searchChats')}
            onLocalSearch={setSearchQuery}
            isNewButtonVisible={isNewButtonVisible}
            setNewButtonVisible={setNewButtonVisible}
          />
          {/* Dialpad button for SIP calling - only show when user has SIP access */}
          {hasSipAccess && !isSearchExpanded && (
            <Tooltip text={t('sip.dialPhone')}>
              <button
                onClick={openSipCallDialog}
                className={`flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-lg transition-colors ${
                  sipConnectionStatus === 'connected'
                    ? 'text-green-600 hover:bg-green-50 active:bg-green-100'
                    : sipConnectionStatus === 'connecting'
                      ? 'text-amber-500 hover:bg-amber-50 active:bg-amber-100'
                      : sipConnectionStatus === 'failed'
                        ? 'text-red-500 hover:bg-red-50 active:bg-red-100'
                        : 'text-gray-400 hover:bg-gray-100'
                }`}
              >
                <PhoneOutgoing className="w-5 h-5" />
              </button>
            </Tooltip>
          )}

          {/* New/Close button with smooth icon rotation */}
          <div
            className={`transition-all duration-200 ease-out flex-shrink-0 flex items-center justify-center ${
              isNewButtonVisible || isSearchExpanded ? 'w-10 opacity-100' : 'w-0 opacity-0 pointer-events-none'
            }`}
          >
            <NewButtonDropdown
              isSearchMode={isSearchExpanded}
              onCloseSearch={() => {
                closeSearch();
                setNewButtonVisible(true);
                setSearchQuery('');
              }}
            />
          </div>
        </div>

        {/* Expanded search content - fills remaining space */}
        {isSearchExpanded && (
          <div
            className="flex-1 min-h-0 overflow-hidden mt-2 flex flex-col"
            onMouseEnter={() => setIsRoomListHovered(true)}
            onMouseLeave={() => setIsRoomListHovered(false)}
          >
            <SearchExpandedContent />
          </div>
        )}

        {/* Tabs and classification filter row - hide when search is expanded */}
        {!isSearchExpanded && (
          <div className="flex items-end justify-between px-4 mt-2">
            <SidebarTabs unreadCount={unreadCount} missedCallCount={missedCallCount} />
            {/* Show classification filter for chats, sort control for calls */}
            <div className="mb-1">
              {sidebarView === 'chats' ? (
                <ClassificationFilter />
              ) : (
                <CallSortControl />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Room List or Call Log - hide when search is expanded */}
      {!isSearchExpanded && (
        <div
          ref={setRoomListScrollEl}
          className={`flex-1 pt-2 min-h-0 ${sidebarView === 'calls' ? 'overflow-hidden' : `scrollbar-hover-container ${isRoomListHovered ? 'is-hovering' : ''}`}`}
          onMouseEnter={() => setIsRoomListHovered(true)}
          onMouseLeave={() => setIsRoomListHovered(false)}
        >
          {sidebarView === 'calls' ? (
            <CallLog className="h-full bg-white" onCallBack={handleCallBack} />
          ) : isLoading ? (
            <div className="flex items-center justify-center h-32">
              <div className="text-sm text-gray-400">{t('common.loading')}</div>
            </div>
          ) : rooms.length === 0 ? (
            <EmptySidebar />
          ) : (
            <VirtualRoomList
              groups={roomListGroups}
              activeRoomId={activeRoomId}
              onRoomClick={setActiveRoom}
              currentUserId={currentUser?.id}
              scrollElement={roomListScrollEl}
              scrollMargin={ROOM_LIST_PADDING_TOP_PX}
            />
          )}
        </div>
      )}

      {/* Resize Handle - Only in desktop mode */}
      {!isMobileView && (
        <div
          className="absolute top-0 -right-2 w-4 h-full z-50 pointer-events-none"
        >
          {/* Visible line */}
          <div className={`absolute top-0 left-1/2 -translate-x-1/2 w-px h-full transition-colors ${isResizing ? 'bg-brand-400' : 'bg-gray-200'}`} />
          {/* Grip handle - only this element captures mouse events */}
          <div
            onMouseDown={handleMouseDown}
            className={`absolute top-1/2 left-1/2 -translate-y-1/2 w-4 h-12 flex flex-col items-center justify-center gap-1 cursor-col-resize pointer-events-auto transition-all duration-[400ms] ${isRoomListHovered ? 'translate-x-0 rounded-r-md rounded-l-none' : '-translate-x-1/2 rounded-md'} ${isResizing ? 'bg-brand-400' : 'bg-gray-300 hover:bg-gray-400'}`}
            style={{ transitionTimingFunction: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }}
          >
            <div className="w-1 h-1 bg-white rounded-full" />
            <div className="w-1 h-1 bg-white rounded-full" />
            <div className="w-1 h-1 bg-white rounded-full" />
          </div>
        </div>
      )}
      </div>
    </>
  );
}
