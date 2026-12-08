import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  MessageSquare,
  Image,
  BarChart3,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '../../utils/cn';
import { useAuth } from '../../hooks/useAuth';
import { useServerName } from '../../hooks/useSettings';
import type { UserRole } from '../../types';

const navItems: Array<{ path: string; icon: LucideIcon; label: string; requiredRole?: UserRole }> = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { path: '/users', icon: Users, label: 'Users' },
  { path: '/rooms', icon: MessageSquare, label: 'Rooms' },
  { path: '/media', icon: Image, label: 'Media Library' },
  { path: '/analytics', icon: BarChart3, label: 'Analytics' },
  { path: '/settings', icon: Settings, label: 'Settings', requiredRole: 'KONNEK_ADMIN' },
];

interface SidebarProps {
  /** Desktop (lg+) only: icon-only rail */
  isCollapsed: boolean;
  /** Below lg: the sidebar is an off-canvas drawer */
  isDrawerOpen: boolean;
  /** Called after a navigation item is chosen (closes the drawer) */
  onNavigate: () => void;
}

export function Sidebar({ isCollapsed: collapsedOnDesktop, isDrawerOpen, onNavigate }: SidebarProps) {
  const { hasRole } = useAuth();
  const serverName = useServerName();
  // The drawer always shows labels; the collapsed rail exists only on desktop
  const isCollapsed = collapsedOnDesktop && !isDrawerOpen;

  // Filter nav items based on user role
  const visibleNavItems = navItems.filter((item) => {
    if (item.requiredRole) {
      return hasRole(item.requiredRole);
    }
    return true;
  });
  return (
    <aside
      className={cn(
        'flex flex-col h-full border-r border-neutral-300 bg-neutral-50',
        // Drawer below lg: fixed, slides in over the content
        'fixed inset-y-0 left-0 z-40 w-64 max-w-[85vw] shadow-elevation-16 transition-transform duration-150',
        isDrawerOpen ? 'translate-x-0' : '-translate-x-full',
        // Inline column from lg
        'lg:static lg:z-auto lg:max-w-none lg:translate-x-0 lg:shadow-none lg:transition-[width]',
        collapsedOnDesktop ? 'lg:w-16' : 'lg:w-60'
      )}
      aria-label="Main navigation"
    >
      {/* Logo/Brand */}
      <div className={cn(
        'px-4 py-3 border-b border-neutral-200',
        isCollapsed ? 'px-2' : 'px-4'
      )}>
        <div className={cn(
          'flex items-center',
          isCollapsed ? 'justify-center' : 'gap-2'
        )}>
          <div className="w-8 h-8">
            <img src="/favicon.svg" alt="Logo" className="w-8 h-8" />
          </div>
          {!isCollapsed && (
            <div className="flex flex-col">
              <span className="font-semibold text-neutral-900 text-sm truncate">{serverName}</span>
              <span className="text-xs text-neutral-600">Admin Portal</span>
            </div>
          )}
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-2 py-2 space-y-0.5 overflow-y-auto">
        {visibleNavItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2.5 px-3 py-2.5 lg:py-2 rounded transition-all duration-150 group relative text-sm',
                isActive
                  ? 'bg-primary-50 text-primary-700 font-medium'
                  : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900',
                isCollapsed && 'justify-center px-2'
              )
            }
            title={isCollapsed ? item.label : undefined}
          >
            {({ isActive }) => (
              <>
                <item.icon className={cn(
                  'w-4 h-4 flex-shrink-0',
                  isActive && 'text-primary-600'
                )} />

                {!isCollapsed && (
                  <span>{item.label}</span>
                )}

                {isActive && !isCollapsed && (
                  <div className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-primary-600 rounded-r" />
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Footer - Version info */}
      {!isCollapsed && (
        <div className="px-4 py-3 border-t border-neutral-200">
          <div className="text-xs text-neutral-500">
            Version 1.0.0
          </div>
        </div>
      )}
    </aside>
  );
}
