import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Users, UsersRound, Send, Inbox, Phone } from 'lucide-react';
import { useUIStore, type ContactsView } from '../../store/uiStore';
import { CloseButton } from '../common/CloseButton';
import { useFriendStore } from '../../store/friendStore';
import { useChatStore } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';
import { usePresenceStore } from '../../store/presenceStore';
import { useSipStore } from '../../store/sipStore';
import { useExternalContactStore } from '../../store/externalContactStore';
import { ContactNavItem, type StatusIndicator } from '../contacts/ContactNavItem';

const MIN_WIDTH = 280;
const MAX_WIDTH = 500;
const DEFAULT_WIDTH = 320;
const MOBILE_SIDEBAR_WIDTH = 320;

interface ContactsSidebarProps {
  isMobileView: boolean;
}

export function ContactsSidebar({ isMobileView }: ContactsSidebarProps) {
  const { t } = useTranslation();
  const contactsView = useUIStore((state) => state.contactsView);
  const setContactsView = useUIStore((state) => state.setContactsView);
  const isMobileMenuOpen = useUIStore((state) => state.isMobileMenuOpen);
  const setMobileMenuOpen = useUIStore((state) => state.setMobileMenuOpen);

  const currentUser = useAuthStore((state) => state.user);
  const friends = useFriendStore((state) => state.friends);
  const pendingRequests = useFriendStore((state) => state.pendingRequests);
  const sentRequests = useFriendStore((state) => state.sentRequests);
  const rooms = useChatStore((state) => state.rooms);
  const userStatuses = usePresenceStore((state) => state.userStatuses);

  // Count communities (rooms where type is GROUP or CHANNEL)
  const communitiesCount = useMemo(() => rooms.filter((room) => room.type === 'GROUP' || room.type === 'CHANNEL').length, [rooms]);

  // SIP state
  const hasSipAccess = useSipStore((state) => state.hasSipAccess);
  const sipConnectionStatus = useSipStore((state) => state.connectionStatus);
  const phoneContacts = useExternalContactStore((state) => state.contacts);

  // Convert SIP connection status to status indicator
  const sipStatusIndicator: StatusIndicator = hasSipAccess ? sipConnectionStatus : null;

  // Count online friends
  const onlineFriendsCount = useMemo(() => {
    return friends.filter((friendship) => {
      // Get the other user in the friendship (not the current user)
      const otherUser = friendship.user.id === currentUser?.id
        ? friendship.friend
        : friendship.user;
      // Check real-time status from presenceStore
      const status = userStatuses.get(otherUser.id) || otherUser.status;
      return status === 'ONLINE';
    }).length;
  }, [friends, userStatuses, currentUser?.id]);

  // Sidebar width state (for desktop resizing)
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = localStorage.getItem('contactsSidebarWidth');
    return saved ? parseInt(saved, 10) : DEFAULT_WIDTH;
  });
  const [isResizing, setIsResizing] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const sidebarLeftRef = useRef<number>(0);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (!isMobileView && sidebarRef.current) {
      e.preventDefault();
      const rect = sidebarRef.current.getBoundingClientRect();
      sidebarLeftRef.current = rect.left;
      setIsResizing(true);
    }
  }, [isMobileView]);

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isResizing) return;
      const newWidth = e.clientX - sidebarLeftRef.current;
      if (newWidth >= MIN_WIDTH && newWidth <= MAX_WIDTH) {
        setSidebarWidth(newWidth);
      }
    },
    [isResizing]
  );

  const handleMouseUp = useCallback(() => {
    if (isResizing) {
      setIsResizing(false);
      localStorage.setItem('contactsSidebarWidth', sidebarWidth.toString());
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

  type NavItem = {
    id: ContactsView;
    icon: React.ReactNode;
    title: string;
    subtitle: string;
    badge: number;
    isHighlighted?: boolean;
    statusIndicator?: StatusIndicator;
    hidden?: boolean;
  };

  // Main navigation items (friends, communities, requests)
  const mainNavItems: NavItem[] = [
    {
      id: 'friends',
      icon: <Users className="w-5 h-5" />,
      title: t('contacts.friends'),
      subtitle: t('contacts.onlineCount', { count: onlineFriendsCount }),
      badge: friends.length,
    },
    {
      id: 'communities',
      icon: <UsersRound className="w-5 h-5" />,
      title: t('contacts.communities'),
      subtitle: t('contacts.communitiesSubtitle', { count: communitiesCount }),
      badge: communitiesCount,
    },
    {
      id: 'sent',
      icon: <Send className="w-5 h-5" />,
      title: t('contacts.sentRequests'),
      subtitle: t('contacts.waitingForResponse'),
      badge: sentRequests.length,
    },
    {
      id: 'pending',
      icon: <Inbox className="w-5 h-5" />,
      title: t('contacts.pendingRequests'),
      subtitle: t('contacts.awaitingYourResponse'),
      badge: pendingRequests.length,
      isHighlighted: true,
    },
  ];

  // Phone contacts item (shown at bottom with separator)
  const phoneNavItem: NavItem = {
    id: 'phone',
    icon: <Phone className="w-5 h-5" />,
    title: t('sip.phoneContacts'),
    subtitle: t('sip.externalContacts'),
    badge: phoneContacts.length,
    statusIndicator: sipStatusIndicator,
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
              : 'transition-[width] duration-150 ease-out z-50'
        }`}
        style={{ width: isMobileView ? MOBILE_SIDEBAR_WIDTH : sidebarWidth }}
      >
        {/* Header */}
        <div className="px-4 py-4 border-b border-gray-200 flex items-center gap-2 flex-shrink-0">
          {isMobileView && (
            <CloseButton
              onClick={() => setMobileMenuOpen(false)}
              tooltip={t('common.close')}
              size="sm"
            />
          )}
          <h2 className="text-lg font-semibold text-gray-800 flex-1">
            {t('contacts.title')}
          </h2>
        </div>

        {/* Navigation Items */}
        <div
          className={`flex-1 py-2 overflow-y-auto scrollbar-hover-container flex flex-col ${isHovered ? 'is-hovering' : ''}`}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          {/* Main navigation items */}
          <div className="space-y-1">
            {mainNavItems
              .filter((item) => !item.hidden)
              .map((item) => (
                <ContactNavItem
                  key={item.id}
                  icon={item.icon}
                  title={item.title}
                  subtitle={item.subtitle}
                  badge={item.badge}
                  isActive={contactsView === item.id}
                  isHighlighted={item.isHighlighted}
                  statusIndicator={item.statusIndicator}
                  onClick={() => {
                    setContactsView(item.id);
                    if (isMobileView) {
                      setMobileMenuOpen(false);
                    }
                  }}
                />
              ))}
          </div>

          {/* Spacer to push phone contacts to bottom */}
          <div className="flex-1" />

          {/* Phone contacts section (only if user has SIP access) */}
          {hasSipAccess && (
            <>
              {/* Separator with label */}
              <div className="flex items-center gap-3 px-4 py-2">
                <div className="flex-1 h-px bg-gray-200" />
                <span className="text-xs font-medium text-gray-400 uppercase tracking-wider">
                  {t('contacts.phoneSection', 'Phone')}
                </span>
                <div className="flex-1 h-px bg-gray-200" />
              </div>

              {/* Phone contacts nav item */}
              <div className="space-y-1 pb-1">
                <ContactNavItem
                  icon={phoneNavItem.icon}
                  title={phoneNavItem.title}
                  subtitle={phoneNavItem.subtitle}
                  badge={phoneNavItem.badge}
                  isActive={contactsView === phoneNavItem.id}
                  statusIndicator={phoneNavItem.statusIndicator}
                  onClick={() => {
                    setContactsView(phoneNavItem.id);
                    if (isMobileView) {
                      setMobileMenuOpen(false);
                    }
                  }}
                />
              </div>
            </>
          )}
        </div>

        {/* Resize Handle - Only in desktop mode */}
        {!isMobileView && (
          <div className="absolute top-0 -right-2 w-4 h-full z-50 pointer-events-none">
            {/* Visible line */}
            <div
              className={`absolute top-0 left-1/2 -translate-x-1/2 w-px h-full transition-colors ${
                isResizing ? 'bg-brand-400' : 'bg-gray-200'
              }`}
            />
            {/* Grip handle */}
            <div
              onMouseDown={handleMouseDown}
              className={`absolute top-1/2 left-1/2 -translate-y-1/2 w-4 h-12 flex flex-col items-center justify-center gap-1 cursor-col-resize pointer-events-auto transition-all duration-[400ms] ${
                isHovered ? 'translate-x-0 rounded-r-md rounded-l-none' : '-translate-x-1/2 rounded-md'
              } ${isResizing ? 'bg-brand-400' : 'bg-gray-300 hover:bg-gray-400'}`}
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
