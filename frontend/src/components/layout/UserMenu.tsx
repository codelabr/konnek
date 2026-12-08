import { keycloakAccountUrl } from '@/config/keycloak';
import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Settings, LogOut, ChevronDown, ExternalLink } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { logout } from '../../services/authService';
import { cn } from '../../utils/cn';

export function UserMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const user = useAuthStore((state) => state.user);
  const getHighestRole = useAuthStore((state) => state.getHighestRole);
  const authLogout = useAuthStore((state) => state.logout);
  const isAdmin = useAuthStore((state) => state.user?.roles.includes('KONNEK_ADMIN') ?? false);
  const navigate = useNavigate();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleLogout = () => {
    setIsOpen(false);
    // Clear auth store state first
    authLogout();
    // Then trigger BFF logout (redirects to Keycloak SSO logout)
    logout(true);
  };

  const handleSettings = () => {
    setIsOpen(false);
    navigate('/settings');
  };

  const handleMyAccount = () => {
    window.open(keycloakAccountUrl, '_blank', 'noopener,noreferrer');
    setIsOpen(false);
  };

  return (
    <div className="relative" ref={menuRef}>
      {/* Trigger Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-2 py-1.5 hover:bg-gray-100 rounded transition-colors group"
      >
        <div className="w-7 h-7 bg-gradient-to-br from-blue-500 to-blue-700 rounded-full flex items-center justify-center text-white font-medium text-xs">
          {user?.displayName?.[0]?.toUpperCase() || 'U'}
        </div>
        <div className="text-left hidden md:block">
          <div className="text-sm font-normal text-gray-900 leading-tight">
            {user?.displayName || 'User'}
          </div>
          <div className="text-xs text-gray-500 leading-tight">
            {user?.username || ''}
          </div>
        </div>
        <ChevronDown
          className={cn(
            'w-3.5 h-3.5 text-gray-400 group-hover:text-gray-600 hidden md:block transition-transform',
            isOpen && 'rotate-180'
          )}
        />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute right-0 mt-1 w-60 bg-white rounded shadow-lg border border-gray-200 py-1 z-50 animate-fade-in">
          {/* User Info Header */}
          <div className="px-3 py-2 border-b border-gray-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-blue-700 rounded-full flex items-center justify-center text-white font-medium text-xs">
                {user?.displayName?.[0]?.toUpperCase() || 'U'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-gray-900 truncate">
                  {user?.displayName || 'User'}
                </div>
                <div className="text-xs text-gray-500 truncate">
                  {user?.username || ''}
                </div>
                {getHighestRole() && (
                  <div className="mt-1">
                    <span className="px-1.5 py-0.5 text-xs font-normal rounded bg-purple-100 text-purple-700">
                      {getHighestRole()?.replace('KONNEK_', '')}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Menu Items */}
          <div className="py-0.5">
            <button
              onClick={handleMyAccount}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
            >
              <User className="w-[15px] h-[15px] text-gray-400" />
              <span className="flex-1 text-left">My Account</span>
              <ExternalLink className="w-3 h-3 text-gray-400" />
            </button>

            {/* The Settings route is ADMIN only */}
            {isAdmin && (
              <button
                onClick={handleSettings}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <Settings className="w-[15px] h-[15px] text-gray-400" />
                <span className="flex-1 text-left">Settings</span>
              </button>
            )}
          </div>

          {/* Divider */}
          <div className="border-t border-gray-100 my-0.5" />

          {/* Logout */}
          <div className="py-0.5">
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
            >
              <LogOut className="w-[15px] h-[15px]" />
              <span className="flex-1 text-left font-normal">Logout</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
