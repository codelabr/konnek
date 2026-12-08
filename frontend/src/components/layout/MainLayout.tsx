import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';

// Below this width the sidebar is an off-canvas drawer; from it on, an inline column that can collapse
const DESKTOP_QUERY = '(min-width: 1024px)';

export function MainLayout() {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const toggleSidebar = () => {
    if (window.matchMedia(DESKTOP_QUERY).matches) {
      setIsSidebarCollapsed((prev) => !prev);
    } else {
      setIsDrawerOpen((prev) => !prev);
    }
  };

  const closeDrawer = () => setIsDrawerOpen(false);

  // Escape closes the drawer; growing past the breakpoint closes it too (the sidebar becomes inline)
  useEffect(() => {
    if (!isDrawerOpen) return;
    const desktop = window.matchMedia(DESKTOP_QUERY);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsDrawerOpen(false);
    };
    const onResize = () => {
      if (desktop.matches) setIsDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    desktop.addEventListener('change', onResize);
    return () => {
      window.removeEventListener('keydown', onKey);
      desktop.removeEventListener('change', onResize);
    };
  }, [isDrawerOpen]);

  return (
    <div className="h-screen flex overflow-hidden bg-neutral-100">
      {/* Backdrop for the mobile/tablet drawer */}
      {isDrawerOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 lg:hidden"
          onClick={closeDrawer}
          aria-hidden="true"
        />
      )}

      <Sidebar isCollapsed={isSidebarCollapsed} isDrawerOpen={isDrawerOpen} onNavigate={closeDrawer} />

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <Header onToggleSidebar={toggleSidebar} isDrawerOpen={isDrawerOpen} />

        {/* Page content */}
        <main className="flex-1 overflow-auto bg-neutral-100 p-3 sm:p-4 lg:p-6">
          <div className="max-w-[1600px] mx-auto min-w-0">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
