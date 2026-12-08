import { useState, useRef, useCallback, useEffect } from 'react';

/**
 * Visibility of a bubble's hover action bar: shown on hover / long press, kept open while the bar
 * or its menu is hovered/open, hidden on scroll. `interactionTime` is the time the user last opened
 * the bar/menu; edit/withdraw expiry is evaluated against it (set in event handlers) so a bubble
 * left on screen doesn't offer a stale "Edit".
 */
export function useBubbleActionBar(supportsActionBar: boolean) {
  const [isHovered, setIsHovered] = useState(false);
  const [isBarHovered, setIsBarHovered] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [showActionBar, setShowActionBar] = useState(false);
  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [interactionTime, setInteractionTime] = useState(0);

  // Handle hover state
  const handleMouseEnter = useCallback(() => {
    setIsHovered(true);
    if (supportsActionBar) {
      setInteractionTime(Date.now());
      setShowActionBar(true);
    }
  }, [supportsActionBar]);

  const handleMouseLeave = useCallback(() => {
    setIsHovered(false);
    // Only hide action bar if menu is not open and bar is not hovered
    if (!isMenuOpen && !isBarHovered) {
      setShowActionBar(false);
    }
  }, [isMenuOpen, isBarHovered]);

  // Handle bar hover state
  const handleBarHover = useCallback((hovered: boolean) => {
    setIsBarHovered(hovered);
    if (!hovered && !isHovered && !isMenuOpen) {
      setShowActionBar(false);
    }
  }, [isHovered, isMenuOpen]);

  // Handle long press for mobile
  const handleTouchStart = useCallback(() => {
    if (!supportsActionBar) return;
    longPressTimerRef.current = setTimeout(() => {
      setInteractionTime(Date.now());
      setShowActionBar(true);
    }, 300);
  }, [supportsActionBar]);

  const handleTouchEnd = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  // Handle menu open state change from MessageActionBar
  const handleMenuOpenChange = useCallback((isOpen: boolean) => {
    setIsMenuOpen(isOpen);
    if (isOpen) {
      setInteractionTime(Date.now());
    }
    if (!isOpen && !isHovered && !isBarHovered) {
      setShowActionBar(false);
    }
  }, [isHovered, isBarHovered]);

  // Hide action bar on scroll
  useEffect(() => {
    if (!showActionBar) return;

    const handleScroll = () => {
      setShowActionBar(false);
      setIsMenuOpen(false);
    };

    // Listen on capture phase to catch scroll before it bubbles
    window.addEventListener('scroll', handleScroll, true);
    return () => window.removeEventListener('scroll', handleScroll, true);
  }, [showActionBar]);

  return {
    showActionBar,
    setShowActionBar,
    interactionTime,
    handleMouseEnter,
    handleMouseLeave,
    handleBarHover,
    handleTouchStart,
    handleTouchEnd,
    handleMenuOpenChange,
  };
}
