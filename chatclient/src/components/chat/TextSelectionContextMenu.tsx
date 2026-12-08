import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, Quote, Forward } from 'lucide-react';

interface TextSelectionContextMenuProps {
  containerRef: React.RefObject<HTMLElement | null>;
  onCopy: (text: string) => void;
  onQuote: (text: string) => void;
  onForward: (text: string) => void;
}

interface MenuPosition {
  x: number;
  y: number;
}

const LONG_PRESS_DURATION = 300;

export function TextSelectionContextMenu({
  containerRef,
  onCopy,
  onQuote,
  onForward,
}: TextSelectionContextMenuProps) {
  const { t } = useTranslation();
  const [isVisible, setIsVisible] = useState(false);
  const [position, setPosition] = useState<MenuPosition>({ x: 0, y: 0 });
  const [selectedText, setSelectedText] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);
  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);

  // Check if a point is within the selection bounds
  const isPointInSelection = useCallback((x: number, y: number): boolean => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
      return false;
    }

    const range = selection.getRangeAt(0);
    const rects = range.getClientRects();

    for (let i = 0; i < rects.length; i++) {
      const rect = rects[i];
      if (
        x >= rect.left &&
        x <= rect.right &&
        y >= rect.top &&
        y <= rect.bottom
      ) {
        return true;
      }
    }
    return false;
  }, []);

  // Get selected text
  const getSelectedText = useCallback((): string => {
    const selection = window.getSelection();
    return selection ? selection.toString().trim() : '';
  }, []);

  // Position the menu within viewport bounds
  const calculateMenuPosition = useCallback((x: number, y: number): MenuPosition => {
    const menuWidth = 160;
    const menuHeight = 120;
    const padding = 8;

    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    let menuX = x;
    let menuY = y;

    // Clamp to viewport
    if (menuX + menuWidth > viewportWidth - padding) {
      menuX = viewportWidth - menuWidth - padding;
    }
    if (menuX < padding) {
      menuX = padding;
    }
    if (menuY + menuHeight > viewportHeight - padding) {
      menuY = y - menuHeight - 8; // Show above cursor
    }
    if (menuY < padding) {
      menuY = padding;
    }

    return { x: menuX, y: menuY };
  }, []);

  // Show the context menu
  const showMenu = useCallback((x: number, y: number, text: string) => {
    const pos = calculateMenuPosition(x, y);
    setPosition(pos);
    setSelectedText(text);
    setIsVisible(true);
  }, [calculateMenuPosition]);

  // Hide the context menu
  const hideMenu = useCallback(() => {
    setIsVisible(false);
    setSelectedText('');
  }, []);

  // Clear selection
  const clearSelection = useCallback(() => {
    const selection = window.getSelection();
    if (selection) {
      selection.removeAllRanges();
    }
  }, []);

  // Handle context menu (right-click)
  const handleContextMenu = useCallback((e: MouseEvent) => {
    const container = containerRef.current;
    if (!container || !container.contains(e.target as Node)) {
      return;
    }

    const text = getSelectedText();

    if (text && isPointInSelection(e.clientX, e.clientY)) {
      // Right-click within selected text - show custom menu
      e.preventDefault();
      showMenu(e.clientX, e.clientY, text);
    } else {
      // Right-click outside selection - clear selection and hide menu
      clearSelection();
      hideMenu();
    }
  }, [containerRef, getSelectedText, isPointInSelection, showMenu, clearSelection, hideMenu]);

  // Handle touch start (for long-press)
  const handleTouchStart = useCallback((e: TouchEvent) => {
    const container = containerRef.current;
    if (!container || !container.contains(e.target as Node)) {
      return;
    }

    const touch = e.touches[0];
    touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };

    longPressTimerRef.current = setTimeout(() => {
      const text = getSelectedText();
      if (text && touchStartPosRef.current) {
        const { x, y } = touchStartPosRef.current;
        if (isPointInSelection(x, y)) {
          e.preventDefault();
          showMenu(x, y, text);
        }
      }
    }, LONG_PRESS_DURATION);
  }, [containerRef, getSelectedText, isPointInSelection, showMenu]);

  // Handle touch move (cancel long-press if moved)
  const handleTouchMove = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  // Handle touch end
  const handleTouchEnd = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    touchStartPosRef.current = null;
  }, []);

  // Handle click outside to close menu
  const handleClickOutside = useCallback((e: MouseEvent) => {
    if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
      hideMenu();
    }
  }, [hideMenu]);

  // Handle escape key
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      hideMenu();
    }
  }, [hideMenu]);

  // Handle scroll to close menu
  const handleScroll = useCallback(() => {
    if (isVisible) {
      hideMenu();
    }
  }, [isVisible, hideMenu]);

  // Setup event listeners
  useEffect(() => {
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('scroll', handleScroll, true);
    document.addEventListener('touchstart', handleTouchStart, { passive: false });
    document.addEventListener('touchmove', handleTouchMove);
    document.addEventListener('touchend', handleTouchEnd);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('scroll', handleScroll, true);
      document.removeEventListener('touchstart', handleTouchStart);
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);

      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
      }
    };
  }, [handleContextMenu, handleClickOutside, handleKeyDown, handleScroll, handleTouchStart, handleTouchMove, handleTouchEnd]);

  // Menu action handlers
  const handleCopy = () => {
    onCopy(selectedText);
    hideMenu();
  };

  const handleQuote = () => {
    onQuote(selectedText);
    hideMenu();
    clearSelection();
  };

  const handleForward = () => {
    onForward(selectedText);
    hideMenu();
    clearSelection();
  };

  if (!isVisible) {
    return null;
  }

  return (
    <div
      ref={menuRef}
      className="fixed z-[9999] bg-white rounded-lg shadow-xl border border-gray-200 py-1 min-w-[160px] animate-in fade-in zoom-in-95 duration-100"
      style={{
        left: position.x,
        top: position.y,
      }}
    >
      <button
        onClick={handleCopy}
        className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
      >
        <Copy className="w-4 h-4 text-gray-500" />
        {t('contextMenu.copy')}
      </button>
      <button
        onClick={handleQuote}
        className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
      >
        <Quote className="w-4 h-4 text-gray-500" />
        {t('contextMenu.quoteInReply')}
      </button>
      <button
        onClick={handleForward}
        className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
      >
        <Forward className="w-4 h-4 text-gray-500" />
        {t('contextMenu.forwardTo')}
      </button>
    </div>
  );
}
