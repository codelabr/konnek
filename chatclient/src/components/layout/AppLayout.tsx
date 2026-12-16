import { Outlet } from 'react-router-dom';
import { useState, useEffect, useRef, Suspense } from 'react';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { MasterPanel } from './MasterPanel';
import { ContactsSidebar } from './ContactsSidebar';
import { ContactsContent } from '../contacts/ContactsContent';
import { LazyRightPanel, LazySearchPanel, LazySummaryPanel } from './lazyPanels';
import { NotificationPermissionModal } from '../modals/NotificationPermissionModal';
import { useUIStore } from '../../store/uiStore';
import { useChatStore } from '../../store/chatStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useDesktopNotifications } from '../../hooks/useDesktopNotifications';
import { notificationService } from '../../services/notificationService';

const MOBILE_BREAKPOINT = 1024;

export function AppLayout() {
  const isRightPanelOpen = useUIStore((state) => state.isRightPanelOpen);
  const isSearchPanelOpen = useUIStore((state) => state.isSearchPanelOpen);
  const isSummaryPanelOpen = useUIStore((state) => state.isSummaryPanelOpen);
  const isMobileMenuOpen = useUIStore((state) => state.isMobileMenuOpen);
  const setMobileMenuOpen = useUIStore((state) => state.setMobileMenuOpen);
  const activeNavTab = useUIStore((state) => state.activeNavTab);
  const activeRoomId = useChatStore((state) => state.activeRoomId);
  const [isMobileView, setIsMobileView] = useState(window.innerWidth < MOBILE_BREAKPOINT);
  const prevActiveRoomIdRef = useRef<number | null>(activeRoomId);

  // Desktop notifications
  useDesktopNotifications();
  const hasPromptedPermission = useSettingsStore((state) => state.local.hasPromptedNotificationPermission);
  const [showNotificationModal, setShowNotificationModal] = useState(false);

  // Show notification permission modal on first load if not prompted yet
  useEffect(() => {
    if (!hasPromptedPermission && notificationService.isSupported()) {
      // Check if permission is not yet determined
      const permissionStatus = notificationService.getPermissionStatus();
      if (permissionStatus === 'default') {
        // Delay showing the modal slightly so the app loads first
        const timer = setTimeout(() => {
          setShowNotificationModal(true);
        }, 2000);
        return () => clearTimeout(timer);
      }
    }
  }, [hasPromptedPermission]);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < MOBILE_BREAKPOINT;
      setIsMobileView(mobile);

      // Auto-close mobile menu when expanding to desktop
      if (!mobile && isMobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isMobileMenuOpen, setMobileMenuOpen]);

  // On mobile: auto-show sidebar when no room selected, auto-hide when room is newly selected
  useEffect(() => {
    if (!isMobileView || activeNavTab !== 'chat') {
      prevActiveRoomIdRef.current = activeRoomId;
      return;
    }

    const prevRoomId = prevActiveRoomIdRef.current;

    if (activeRoomId === null && !isMobileMenuOpen) {
      // No room selected on mobile - show sidebar so user can select a room
      setMobileMenuOpen(true);
    } else if (activeRoomId !== null && prevRoomId !== activeRoomId && isMobileMenuOpen) {
      // Room was NEWLY selected (changed) on mobile - hide sidebar to show chat
      setMobileMenuOpen(false);
    }

    prevActiveRoomIdRef.current = activeRoomId;
  }, [isMobileView, activeRoomId, activeNavTab, isMobileMenuOpen, setMobileMenuOpen]);

  const isContactsView = activeNavTab === 'contacts';

  return (
    <div className="h-screen flex bg-gray-100 select-none">
      {/* Master Panel - Always visible */}
      <MasterPanel />

      {/* Main Content Area */}
      <div className={`flex-1 ${isMobileView ? 'relative' : 'flex'} overflow-hidden`}>
        {/* Sidebar - Chat rooms or Contacts navigation */}
        {isContactsView ? (
          <ContactsSidebar isMobileView={isMobileView} />
        ) : (
          <Sidebar isMobileView={isMobileView} />
        )}

        {/* Content Area */}
        <div
          className={`${isMobileView ? 'absolute inset-0' : 'flex-1'} flex flex-col overflow-hidden transition-all duration-300 ease-out will-change-auto`}
          style={isMobileView && isMobileMenuOpen ? { transform: 'translateX(320px)' } : undefined}
        >
          {isContactsView ? (
            <ContactsContent isMobileView={isMobileView} />
          ) : (
            <>
              <TopBar isMobileView={isMobileView} />
              <main className="flex-1 flex flex-col overflow-hidden">
                <Outlet />
              </main>
            </>
          )}
        </div>

        {/* Right Panel - Only for chat view */}
        {!isContactsView && isRightPanelOpen && (
          <Suspense fallback={null}>
            <LazyRightPanel />
          </Suspense>
        )}

        {/* Search Panel - Slides from right */}
        {!isContactsView && isSearchPanelOpen && (
          <Suspense fallback={null}>
            <LazySearchPanel />
          </Suspense>
        )}

        {/* Summary Panel - Slides from right */}
        {!isContactsView && isSummaryPanelOpen && (
          <Suspense fallback={null}>
            <LazySummaryPanel />
          </Suspense>
        )}
      </div>

      {/* Notification Permission Modal */}
      <NotificationPermissionModal
        isOpen={showNotificationModal}
        onClose={() => setShowNotificationModal(false)}
      />
    </div>
  );
}
