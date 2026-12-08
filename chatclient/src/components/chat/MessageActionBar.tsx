import { useState, useRef, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageSquareQuote, MoreHorizontal, Forward, Copy, Pin, Trash2, Undo2, Download, Pencil } from 'lucide-react';
import type { Message } from '../../types';
import { Tooltip } from '../common/Tooltip';

interface MessageActionBarProps {
  message: Message;
  isSent: boolean;
  isVisible: boolean;
  onReact: (emoji: string) => void;
  onQuote: () => void;
  onForward: () => void;
  onCopy: () => void;
  onPin: () => void;
  onEdit?: () => void;
  canEdit?: boolean; // Whether the message can be edited (within time limit)
  isEditableType?: boolean; // Whether the message type supports editing
  isEditExpired?: boolean; // Whether the edit time limit has passed
  editTimeLimitMinutes?: number; // The edit time limit in minutes
  isWithdrawExpired?: boolean; // Whether the withdraw time limit has passed
  withdrawTimeLimitMinutes?: number; // The withdraw time limit in minutes
  onDeleteForMe: () => void;
  onDeleteForEveryone: () => void;
  onDownload?: () => void;
  downloadCount?: number; // For image galleries
  onMenuOpenChange?: (isOpen: boolean) => void;
  onBarHover?: (isHovered: boolean) => void;
  currentUserReaction?: string | null; // The emoji the current user has reacted with
}

const QUICK_REACTIONS = [
  { emoji: '👍', labelKey: 'reactions.like' },
  { emoji: '❤️', labelKey: 'reactions.heart' },
  { emoji: '😂', labelKey: 'reactions.laugh' },
  { emoji: '😮', labelKey: 'reactions.surprise' },
  { emoji: '😭', labelKey: 'reactions.cry' },
  { emoji: '😡', labelKey: 'reactions.angry' },
];

export function MessageActionBar({
  message,
  isSent,
  isVisible,
  onReact,
  onQuote,
  onForward,
  onCopy,
  onPin,
  onEdit,
  canEdit: _canEdit,
  isEditableType,
  isEditExpired,
  editTimeLimitMinutes,
  isWithdrawExpired,
  withdrawTimeLimitMinutes,
  onDeleteForMe,
  onDeleteForEveryone,
  onDownload,
  downloadCount,
  onMenuOpenChange,
  onBarHover,
  currentUserReaction,
}: MessageActionBarProps) {
  const { t } = useTranslation();
  const [showMenu, setShowMenu] = useState(false);
  const [hoveredEmoji, setHoveredEmoji] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState<'below' | 'above'>('below');
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  const MENU_HEIGHT = 200; // Approximate height of menu (5 items × ~40px)

  // Notify parent when menu state changes
  useEffect(() => {
    onMenuOpenChange?.(showMenu);
  }, [showMenu, onMenuOpenChange]);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Element;

      if (showMenu && menuRef.current && !menuRef.current.contains(target)) {
        setShowMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showMenu]);

  // Handle quick reaction click
  const handleQuickReact = (emoji: string) => {
    onReact(emoji);
  };

  // Handle menu item click
  const handleMenuItemClick = (action: () => void) => {
    action();
    setShowMenu(false);
  };

  // Find the closest scrollable ancestor (message container)
  const findScrollableParent = useCallback((element: HTMLElement | null): HTMLElement | null => {
    if (!element) return null;

    let parent = element.parentElement;
    while (parent) {
      const style = window.getComputedStyle(parent);
      const overflowY = style.overflowY;
      if (overflowY === 'auto' || overflowY === 'scroll') {
        return parent;
      }
      parent = parent.parentElement;
    }
    return null;
  }, []);

  // Handle menu toggle with position calculation
  const handleMenuToggle = useCallback(() => {
    if (!showMenu && menuButtonRef.current) {
      const buttonRect = menuButtonRef.current.getBoundingClientRect();

      // Find the scrollable message container
      const scrollContainer = findScrollableParent(menuButtonRef.current);

      // Calculate available space below the button
      // Use scroll container's bottom if found, otherwise fallback to viewport
      const containerBottom = scrollContainer
        ? scrollContainer.getBoundingClientRect().bottom
        : window.innerHeight;

      const spaceBelow = containerBottom - buttonRect.bottom;

      // If not enough space below, position above
      setMenuPosition(spaceBelow < MENU_HEIGHT ? 'above' : 'below');
    }
    setShowMenu(!showMenu);
  }, [showMenu, MENU_HEIGHT, findScrollableParent]);

  return (
    <div
      ref={barRef}
      className={`absolute bottom-full z-20 flex items-center transition-opacity duration-150 pb-1 ${
        isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      } ${isSent ? 'right-0' : 'left-0'}`}
      onMouseEnter={() => onBarHover?.(true)}
      onMouseLeave={() => onBarHover?.(false)}
    >
      <div className="flex items-center bg-gray-50 border border-gray-300 rounded-lg shadow-lg p-1 gap-0.5">
        {/* Quick reactions */}
        {QUICK_REACTIONS.map(({ emoji, labelKey }) => {
          const isSelected = currentUserReaction === emoji;
          return (
            <Tooltip key={labelKey} text={isSelected ? t('reactions.clickToRemove') : t(labelKey)}>
              <button
                onClick={() => handleQuickReact(emoji)}
                onMouseEnter={() => setHoveredEmoji(emoji)}
                onMouseLeave={() => setHoveredEmoji(null)}
                className={`w-7 h-7 rounded flex items-center justify-center text-base transition-all duration-150 ${
                  isSelected
                    ? 'bg-brand-100 ring-2 ring-brand-400'
                    : hoveredEmoji === emoji
                      ? 'bg-gray-200 scale-110'
                      : 'hover:bg-gray-200'
                }`}
              >
                {emoji}
              </button>
            </Tooltip>
          );
        })}

        {/* Separator */}
        <div className="w-px h-5 bg-gray-300 mx-1" />

        {/* Quote button */}
        <Tooltip text={t('contextMenu.quoteInReply')}>
          <button
            onClick={onQuote}
            className="w-7 h-7 rounded flex items-center justify-center hover:bg-gray-200 transition-colors"
          >
            <MessageSquareQuote className="w-4 h-4 text-gray-500" />
          </button>
        </Tooltip>

        {/* Download button - only for downloadable types */}
        {onDownload && (
          <Tooltip text={downloadCount && downloadCount > 1 ? t('download.downloadAll', { count: downloadCount }) : t('download.download')}>
            <button
              onClick={onDownload}
              className="w-7 h-7 rounded flex items-center justify-center hover:bg-gray-200 transition-colors"
            >
              <Download className="w-4 h-4 text-gray-500" />
            </button>
          </Tooltip>
        )}

        {/* Separator */}
        <div className="w-px h-5 bg-gray-300 mx-1" />

        {/* Three-dot menu */}
        <div className="relative" ref={menuRef}>
          <Tooltip text={t('message.moreOptions')} align={isSent ? 'end' : 'start'}>
            <button
              ref={menuButtonRef}
              onClick={handleMenuToggle}
              className={`w-7 h-7 rounded flex items-center justify-center transition-colors ${
                showMenu ? 'bg-gray-200' : 'hover:bg-gray-200'
              }`}
            >
              <MoreHorizontal className="w-4 h-4 text-gray-500" />
            </button>
          </Tooltip>

          {/* Dropdown menu */}
          {showMenu && (
            <div
              className={`absolute bg-white border border-gray-200 rounded-lg shadow-lg py-1 z-50 ${
                menuPosition === 'above' ? 'bottom-full mb-1' : 'top-full mt-1'
              } ${isSent ? 'right-0' : 'left-0'}`}
            >
              <button
                onClick={() => handleMenuItemClick(onForward)}
                className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors whitespace-nowrap"
              >
                <Forward className="w-4 h-4 flex-shrink-0" />
                <span>{t('message.forward')}</span>
              </button>
              <button
                onClick={() => handleMenuItemClick(onCopy)}
                className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors whitespace-nowrap"
              >
                <Copy className="w-4 h-4 flex-shrink-0" />
                <span>{t('message.copy')}</span>
              </button>
              <button
                onClick={() => handleMenuItemClick(onPin)}
                className={`w-full flex items-center gap-3 px-3 py-2 text-sm transition-colors whitespace-nowrap ${
                  message.isPinned
                    ? 'text-amber-600 hover:bg-amber-50'
                    : 'text-gray-700 hover:bg-gray-100'
                }`}
              >
                <Pin className={`w-4 h-4 flex-shrink-0 ${message.isPinned ? 'fill-current' : ''}`} />
                <span>{message.isPinned ? t('message.unpin') : t('message.pinForEveryone')}</span>
              </button>

              {/* Edit option - visible for sent editable messages, disabled if expired */}
              {isSent && isEditableType && onEdit && (
                <>
                  <div className="border-t border-gray-100 my-1" />
                  {isEditExpired ? (
                    <Tooltip
                      text={t('message.editExpired', { minutes: editTimeLimitMinutes })}
                      align={isSent ? 'end' : 'start'}
                    >
                      <button
                        disabled
                        className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-400 cursor-not-allowed whitespace-nowrap opacity-60"
                      >
                        <Pencil className="w-4 h-4 flex-shrink-0" />
                        <span>{t('message.edit')}</span>
                      </button>
                    </Tooltip>
                  ) : (
                    <button
                      onClick={() => handleMenuItemClick(onEdit)}
                      className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors whitespace-nowrap"
                    >
                      <Pencil className="w-4 h-4 flex-shrink-0" />
                      <span>{t('message.edit')}</span>
                    </button>
                  )}
                </>
              )}

              {/* Separator before delete options */}
              <div className="border-t border-gray-100 my-1" />

              {/* Delete for me */}
              <button
                onClick={() => handleMenuItemClick(onDeleteForMe)}
                className="w-full flex items-center gap-3 px-3 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4 flex-shrink-0" />
                <span>{t('message.deleteForMe')}</span>
              </button>

              {/* Withdraw message - only for sent messages, disabled if expired */}
              {isSent && (
                isWithdrawExpired ? (
                  <Tooltip
                    text={t('message.withdrawExpired', { minutes: withdrawTimeLimitMinutes })}
                    align={isSent ? 'end' : 'start'}
                  >
                    <button
                      disabled
                      className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-400 cursor-not-allowed whitespace-nowrap opacity-60"
                    >
                      <Undo2 className="w-4 h-4 flex-shrink-0" />
                      <span>{t('message.deleteForEveryone')}</span>
                    </button>
                  </Tooltip>
                ) : (
                  <button
                    onClick={() => handleMenuItemClick(onDeleteForEveryone)}
                    className="w-full flex items-center gap-3 px-3 py-2 text-sm text-amber-600 hover:bg-amber-50 transition-colors whitespace-nowrap"
                  >
                    <Undo2 className="w-4 h-4 flex-shrink-0" />
                    <span>{t('message.deleteForEveryone')}</span>
                  </button>
                )
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
