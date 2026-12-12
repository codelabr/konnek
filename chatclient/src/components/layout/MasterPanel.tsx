import { useState, useRef, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageCircle, Users, Settings, LogOut, User, Globe, Check, ChevronRight, KeyRound } from 'lucide-react';
import { useUIStore, type NavTab } from '../../store/uiStore';
import { useAuthStore } from '../../store/authStore';
import { useFriendStore } from '../../store/friendStore';
import { Avatar } from '../common/Avatar';
import { Tooltip } from '../common/Tooltip';
import { Portal } from '../common/Portal';
import { changePassword, logout } from '../../services/authService';
import { userApi } from '../../api/userApi';
import { LANGUAGES, isCurrentLanguage, type SupportedLanguage } from '../../i18n';

interface NavButtonProps {
  icon: React.ReactNode;
  isActive: boolean;
  onClick: () => void;
  tooltip: string;
  badge?: number;
}

function NavButton({ icon, isActive, onClick, tooltip, badge }: NavButtonProps) {
  const formatBadge = (count: number) => {
    if (count >= 10) return '9+';
    return count.toString();
  };

  return (
    <Tooltip text={tooltip} position="right">
      <button
        onClick={onClick}
        className={`relative w-11 h-11 rounded-xl flex items-center justify-center transition-all duration-200 ${
          isActive
            ? 'bg-brand-500/10 text-brand-600'
            : 'text-gray-500 hover:text-brand-600 hover:bg-gray-200'
        }`}
      >
        {icon}
        {badge !== undefined && badge > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 flex items-center justify-center text-[10px] font-semibold text-white bg-red-500 rounded-full">
            {formatBadge(badge)}
          </span>
        )}
      </button>
    </Tooltip>
  );
}

interface MenuPosition {
  top: number;
  left: number;
  opacity: number;
}

interface SubmenuPosition {
  top: number;
  left: number;
  opacity: number;
}

export function MasterPanel() {
  const { t, i18n } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const activeNavTab = useUIStore((state) => state.activeNavTab);
  const setActiveNavTab = useUIStore((state) => state.setActiveNavTab);
  const pendingRequestsCount = useFriendStore((state) => state.pendingRequests.length);
  const setShowSettingsModal = useUIStore((state) => state.setShowSettingsModal);

  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [showLanguageSubmenu, setShowLanguageSubmenu] = useState(false);

  // Timer ref for delayed submenu hide
  const languageSubmenuTimerRef = useRef<NodeJS.Timeout | null>(null);

  const userButtonRef = useRef<HTMLButtonElement>(null);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const settingsMenuRef = useRef<HTMLDivElement>(null);
  const languageItemRef = useRef<HTMLDivElement>(null);
  const languageSubmenuRef = useRef<HTMLDivElement>(null);

  const [userMenuPosition, setUserMenuPosition] = useState<MenuPosition>({ top: 0, left: 0, opacity: 0 });
  const [settingsMenuPosition, setSettingsMenuPosition] = useState<MenuPosition>({ top: 0, left: 0, opacity: 0 });
  const [languageSubmenuPosition, setLanguageSubmenuPosition] = useState<SubmenuPosition>({ top: 0, left: 0, opacity: 0 });

  // Calculate user menu position
  useEffect(() => {
    if (!showUserMenu) return;

    const calculatePosition = () => {
      if (!userButtonRef.current || !userMenuRef.current) return;

      const buttonRect = userButtonRef.current.getBoundingClientRect();
      const menuRect = userMenuRef.current.getBoundingClientRect();
      const gap = 8;

      let top = buttonRect.top;
      let left = buttonRect.right + gap;

      // Clamp to viewport
      if (top + menuRect.height > window.innerHeight - 8) {
        top = window.innerHeight - menuRect.height - 8;
      }
      if (left + menuRect.width > window.innerWidth - 8) {
        left = buttonRect.left - menuRect.width - gap;
      }

      setUserMenuPosition({ top, left, opacity: 1 });
    };

    const frameId = requestAnimationFrame(() => {
      requestAnimationFrame(calculatePosition);
    });

    return () => cancelAnimationFrame(frameId);
  }, [showUserMenu]);

  // Calculate settings menu position
  useEffect(() => {
    if (!showSettingsMenu) return;

    const calculatePosition = () => {
      if (!settingsButtonRef.current || !settingsMenuRef.current) return;

      const buttonRect = settingsButtonRef.current.getBoundingClientRect();
      const menuRect = settingsMenuRef.current.getBoundingClientRect();
      const gap = 8;

      let left = buttonRect.right + gap;
      let top = buttonRect.bottom - menuRect.height;

      // Clamp to viewport
      if (top < 8) {
        top = 8;
      }
      if (left + menuRect.width > window.innerWidth - 8) {
        left = buttonRect.left - menuRect.width - gap;
      }

      setSettingsMenuPosition({ top, left, opacity: 1 });
    };

    const frameId = requestAnimationFrame(() => {
      requestAnimationFrame(calculatePosition);
    });

    return () => cancelAnimationFrame(frameId);
  }, [showSettingsMenu]);

  // Calculate language submenu position
  useEffect(() => {
    if (!showLanguageSubmenu) return;

    const calculatePosition = () => {
      if (!languageItemRef.current || !languageSubmenuRef.current || !settingsMenuRef.current) return;

      const itemRect = languageItemRef.current.getBoundingClientRect();
      const submenuRect = languageSubmenuRef.current.getBoundingClientRect();
      const menuRect = settingsMenuRef.current.getBoundingClientRect();
      const overlap = 4; // Overlap with parent menu like RoomContextMenu

      let top = itemRect.top;
      let left = menuRect.right - overlap;

      // Clamp to viewport
      if (top + submenuRect.height > window.innerHeight - 8) {
        top = window.innerHeight - submenuRect.height - 8;
      }
      if (left + submenuRect.width > window.innerWidth - 8) {
        left = menuRect.left - submenuRect.width + overlap;
      }

      setLanguageSubmenuPosition({ top, left, opacity: 1 });
    };

    const frameId = requestAnimationFrame(() => {
      requestAnimationFrame(calculatePosition);
    });

    return () => cancelAnimationFrame(frameId);
  }, [showLanguageSubmenu]);

  // Close menus when clicking outside
  useEffect(() => {
    if (!showUserMenu && !showSettingsMenu) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;

      // User menu
      if (showUserMenu) {
        const clickedUserButton = userButtonRef.current?.contains(target);
        const clickedUserMenu = userMenuRef.current?.contains(target);
        if (!clickedUserButton && !clickedUserMenu) {
          setShowUserMenu(false);
        }
      }

      // Settings menu
      if (showSettingsMenu) {
        const clickedSettingsButton = settingsButtonRef.current?.contains(target);
        const clickedSettingsMenu = settingsMenuRef.current?.contains(target);
        const clickedLanguageSubmenu = languageSubmenuRef.current?.contains(target);
        if (!clickedSettingsButton && !clickedSettingsMenu && !clickedLanguageSubmenu) {
          setShowSettingsMenu(false);
          setShowLanguageSubmenu(false);
        }
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowUserMenu(false);
        setShowSettingsMenu(false);
        setShowLanguageSubmenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [showUserMenu, showSettingsMenu]);

  const handleNavClick = useCallback((tab: NavTab) => {
    setActiveNavTab(tab);
  }, [setActiveNavTab]);

  const handleUserProfileClick = useCallback((e: React.MouseEvent) => {
    setShowUserMenu(false);
    useUIStore.getState().openModalWithOrigin('userProfile', e);
  }, []);

  const handleSettingsClick = useCallback(() => {
    setShowSettingsMenu(false);
    setShowSettingsModal(true);
  }, [setShowSettingsModal]);

  const handleLanguageChange = useCallback(async (lang: SupportedLanguage) => {
    // Change language immediately for responsive UI
    i18n.changeLanguage(lang);
    setShowLanguageSubmenu(false);
    setShowSettingsMenu(false);

    // Save to user profile (fire and forget)
    try {
      await userApi.updateLanguage(lang);
    } catch (error) {
      console.error('Failed to save language preference:', error);
    }
  }, [i18n]);

  // Handle language submenu show/hide with delay
  const handleLanguageSubmenuEnter = useCallback(() => {
    // Clear any pending hide timer
    if (languageSubmenuTimerRef.current) {
      clearTimeout(languageSubmenuTimerRef.current);
      languageSubmenuTimerRef.current = null;
    }
    setShowLanguageSubmenu(true);
  }, []);

  const handleLanguageSubmenuLeave = useCallback(() => {
    // Delay hiding the submenu to allow mouse to move to it
    languageSubmenuTimerRef.current = setTimeout(() => {
      setShowLanguageSubmenu(false);
    }, 300);
  }, []);

  // Cleanup timer on unmount or when settings menu closes
  useEffect(() => {
    if (!showSettingsMenu && languageSubmenuTimerRef.current) {
      clearTimeout(languageSubmenuTimerRef.current);
      languageSubmenuTimerRef.current = null;
    }
    return () => {
      if (languageSubmenuTimerRef.current) {
        clearTimeout(languageSubmenuTimerRef.current);
      }
    };
  }, [showSettingsMenu]);

  const handleChangePassword = useCallback(() => {
    setShowUserMenu(false);
    setShowSettingsMenu(false);
    changePassword(i18n.language);
  }, [i18n]);

  const handleLogout = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setShowUserMenu(false);
    setShowSettingsMenu(false);
    logout();
  }, []);

  const getUserRole = () => {
    if (!user?.roles) return '';
    if (user.roles.includes('KONNEK_ADMIN')) return t('roles.admin');
    if (user.roles.includes('KONNEK_MODERATOR')) return t('roles.moderator');
    return t('roles.user');
  };

  return (
    <div className="w-[60px] h-screen bg-gray-100 flex flex-col items-center py-4 flex-shrink-0 relative z-50">
      {/* User Avatar */}
      <div className="relative mb-6">
        <Tooltip text={user?.displayName || ''} position="right">
          <button
            ref={userButtonRef}
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="w-10 h-10 rounded-full ring-2 ring-gray-300 hover:ring-brand-400 transition-all overflow-hidden"
          >
            <Avatar
              src={user?.avatarUrl}
              alt={user?.displayName || ''}
              size="md"
              positionX={user?.avatarPositionX}
              positionY={user?.avatarPositionY}
              zoom={user?.avatarZoom}
            />
          </button>
        </Tooltip>
      </div>

      {/* User Menu Dropdown - Portal */}
      {showUserMenu && (
        <Portal>
          <div
            ref={userMenuRef}
            className="fixed w-56 bg-white rounded-lg shadow-xl border border-gray-200 py-2 z-[99999] transition-opacity duration-100"
            style={{
              top: userMenuPosition.top,
              left: userMenuPosition.left,
              opacity: userMenuPosition.opacity,
            }}
          >
            {/* User Info Header */}
            <div className="px-4 py-3 border-b border-gray-100">
              <p className="font-semibold text-gray-800 truncate">{user?.displayName}</p>
              <p className="text-sm text-gray-500 truncate">
                @{user?.username} <span className="text-gray-300">•</span> {getUserRole()}
              </p>
            </div>

            {/* Menu Items */}
            <div className="py-1">
              <button
                onClick={handleUserProfileClick}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <User className="w-4 h-4 text-gray-500" />
                {t('masterPanel.userProfile')}
              </button>
              <button
                onClick={handleChangePassword}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <KeyRound className="w-4 h-4 text-gray-500" />
                {t('masterPanel.changePassword')}
              </button>
            </div>

            <div className="border-t border-gray-100 py-1">
              <button
                onClick={() => {
                  setShowUserMenu(false);
                  setShowSettingsModal(true);
                }}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <Settings className="w-4 h-4 text-gray-500" />
                {t('masterPanel.settings')}
              </button>
            </div>

            <div className="border-t border-gray-100 py-1">
              <button
                onMouseDown={handleLogout}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                {t('masterPanel.signOut')}
              </button>
            </div>
          </div>
        </Portal>
      )}

      {/* Navigation Buttons */}
      <div className="flex flex-col gap-2">
        <NavButton
          icon={<MessageCircle className="w-5 h-5" />}
          isActive={activeNavTab === 'chat'}
          onClick={() => handleNavClick('chat')}
          tooltip={t('masterPanel.chat')}
        />
        <NavButton
          icon={<Users className="w-5 h-5" />}
          isActive={activeNavTab === 'contacts'}
          onClick={() => handleNavClick('contacts')}
          tooltip={t('masterPanel.contacts')}
          badge={pendingRequestsCount}
        />
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Settings Button */}
      <div className="relative">
        <Tooltip text={t('masterPanel.settings')} position="right">
          <button
            ref={settingsButtonRef}
            onClick={() => setShowSettingsMenu(!showSettingsMenu)}
            className="w-11 h-11 rounded-xl flex items-center justify-center text-gray-500 hover:text-brand-600 hover:bg-gray-200 transition-all duration-200"
          >
            <Settings className="w-5 h-5" />
          </button>
        </Tooltip>
      </div>

      {/* Settings Menu Dropdown - Portal */}
      {showSettingsMenu && (
        <Portal>
          <div
            ref={settingsMenuRef}
            className="fixed w-52 bg-white rounded-lg shadow-xl border border-gray-200 py-2 z-[99999] transition-opacity duration-100"
            style={{
              top: settingsMenuPosition.top,
              left: settingsMenuPosition.left,
              opacity: settingsMenuPosition.opacity,
            }}
          >
            <button
              onClick={handleSettingsClick}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
            >
              <Settings className="w-4 h-4 text-gray-500" />
              {t('masterPanel.settings')}
            </button>
            <button
              onClick={handleChangePassword}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
            >
              <KeyRound className="w-4 h-4 text-gray-500" />
              {t('masterPanel.changePassword')}
            </button>

            <div className="border-t border-gray-100 my-1" />

            {/* Language Submenu Trigger */}
            <div
              ref={languageItemRef}
              className="relative"
              onMouseEnter={handleLanguageSubmenuEnter}
              onMouseLeave={handleLanguageSubmenuLeave}
            >
              <button className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors">
                <div className="flex items-center gap-3">
                  <Globe className="w-4 h-4 text-gray-500" />
                  {t('masterPanel.language')}
                </div>
                <ChevronRight className="w-4 h-4 text-gray-400" />
              </button>
            </div>

            <div className="border-t border-gray-100 my-1" />

            <button
              onMouseDown={handleLogout}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              {t('masterPanel.signOut')}
            </button>
          </div>
        </Portal>
      )}

      {/* Language Submenu - Portal */}
      {showSettingsMenu && showLanguageSubmenu && (
        <Portal>
          <div
            ref={languageSubmenuRef}
            className="fixed w-40 bg-white rounded-lg shadow-xl border border-gray-200 py-1 z-[99999] transition-opacity duration-100"
            style={{
              top: languageSubmenuPosition.top,
              left: languageSubmenuPosition.left,
              opacity: languageSubmenuPosition.opacity,
            }}
            onMouseEnter={handleLanguageSubmenuEnter}
            onMouseLeave={handleLanguageSubmenuLeave}
          >
            {LANGUAGES.map((language) => (
              <button
                key={language.code}
                lang={language.code}
                onClick={() => handleLanguageChange(language.code)}
                className="w-full flex items-center justify-between px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
              >
                {language.nativeName}
                {isCurrentLanguage(language.code) && <Check className="w-4 h-4 text-brand-500" />}
              </button>
            ))}
          </div>
        </Portal>
      )}
    </div>
  );
}
