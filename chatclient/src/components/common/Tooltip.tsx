import { useState, useRef, useCallback, useEffect } from 'react';
import { Portal } from './Portal';
import { usePortalContainer } from '../../contexts/portalContainerContextValue';

export interface TooltipProps {
  text: string;
  children: React.ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right';
  align?: 'start' | 'center' | 'end';
  delay?: number;
}

interface TooltipStyle {
  top: number;
  left: number;
  opacity: number;
}

/**
 * Reusable Tooltip component with configurable position and alignment
 * Uses Portal to render outside parent stacking context
 *
 * @param text - The tooltip text to display
 * @param children - The element that triggers the tooltip
 * @param position - Where the tooltip appears relative to the trigger (default: 'top')
 * @param align - Alignment along the position axis (default: 'center')
 * @param delay - Delay in ms before showing tooltip (default: 300)
 */
export function Tooltip({
  text,
  children,
  position = 'top',
  align = 'center',
  delay = 300
}: TooltipProps) {
  const [show, setShow] = useState(false);
  const [tooltipStyle, setTooltipStyle] = useState<TooltipStyle>({ top: 0, left: 0, opacity: 0 });
  const triggerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const portalContainer = usePortalContainer();

  const handleMouseEnter = useCallback(() => {
    timeoutRef.current = setTimeout(() => setShow(true), delay);
  }, [delay]);

  // Also on press: a click often opens something on top of the trigger (a call screen, a dialog), after which
  // the trigger never gets mouseleave and the tooltip would stay up
  const hide = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setShow(false);
    setTooltipStyle({ top: 0, left: 0, opacity: 0 });
  }, []);

  // Calculate position after tooltip is rendered - use requestAnimationFrame to wait for Portal
  useEffect(() => {
    if (!show) return;

    const calculatePosition = () => {
      if (!triggerRef.current || !tooltipRef.current) return;

      const triggerRect = triggerRef.current.getBoundingClientRect();
      const tooltipRect = tooltipRef.current.getBoundingClientRect();
      const gap = 6;

      let top = 0;
      let left = 0;

      // Calculate position based on direction
      switch (position) {
        case 'top':
          top = triggerRect.top - tooltipRect.height - gap;
          break;
        case 'bottom':
          top = triggerRect.bottom + gap;
          break;
        case 'left':
          left = triggerRect.left - tooltipRect.width - gap;
          break;
        case 'right':
          left = triggerRect.right + gap;
          break;
      }

      // Calculate alignment
      if (position === 'top' || position === 'bottom') {
        switch (align) {
          case 'start':
            left = triggerRect.left;
            break;
          case 'center':
            left = triggerRect.left + (triggerRect.width - tooltipRect.width) / 2;
            break;
          case 'end':
            left = triggerRect.right - tooltipRect.width;
            break;
        }
      } else {
        switch (align) {
          case 'start':
            top = triggerRect.top;
            break;
          case 'center':
            top = triggerRect.top + (triggerRect.height - tooltipRect.height) / 2;
            break;
          case 'end':
            top = triggerRect.bottom - tooltipRect.height;
            break;
        }
      }

      // Clamp to viewport bounds
      const padding = 8;
      left = Math.max(padding, Math.min(left, window.innerWidth - tooltipRect.width - padding));
      top = Math.max(padding, Math.min(top, window.innerHeight - tooltipRect.height - padding));

      setTooltipStyle({ top, left, opacity: 1 });
    };

    // Use requestAnimationFrame to ensure Portal has rendered
    const frameId = requestAnimationFrame(() => {
      requestAnimationFrame(calculatePosition);
    });

    return () => cancelAnimationFrame(frameId);
  }, [show, position, align]);

  // Arrow styles based on position and alignment
  const getArrowStyles = () => {
    const baseStyles = 'absolute border-4';

    // Determine horizontal alignment for top/bottom positions
    const getHorizontalAlign = () => {
      switch (align) {
        case 'start':
          return 'left-3'; // Arrow near left edge, pointing to trigger center
        case 'end':
          return 'right-3'; // Arrow near right edge
        case 'center':
        default:
          return 'left-1/2 -translate-x-1/2'; // Centered
      }
    };

    // Determine vertical alignment for left/right positions
    const getVerticalAlign = () => {
      switch (align) {
        case 'start':
          return 'top-2';
        case 'end':
          return 'bottom-2';
        case 'center':
        default:
          return 'top-1/2 -translate-y-1/2';
      }
    };

    switch (position) {
      case 'top':
        return `${baseStyles} top-full ${getHorizontalAlign()} border-t-gray-800 border-x-transparent border-b-transparent`;
      case 'bottom':
        return `${baseStyles} bottom-full ${getHorizontalAlign()} border-b-gray-800 border-x-transparent border-t-transparent`;
      case 'left':
        return `${baseStyles} left-full ${getVerticalAlign()} border-l-gray-800 border-y-transparent border-r-transparent`;
      case 'right':
        return `${baseStyles} right-full ${getVerticalAlign()} border-r-gray-800 border-y-transparent border-l-transparent`;
    }
  };

  return (
    <div
      ref={triggerRef}
      className="relative inline-flex items-center"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={hide}
      onPointerDownCapture={hide}
    >
      {children}
      {show && (
        <Portal container={portalContainer}>
          <div
            ref={tooltipRef}
            className="fixed px-2 py-1 text-xs text-white bg-gray-800 rounded whitespace-nowrap z-[99999] pointer-events-none transition-opacity duration-100"
            style={{
              top: tooltipStyle.top,
              left: tooltipStyle.left,
              opacity: tooltipStyle.opacity,
            }}
          >
            {text}
            <div className={getArrowStyles()} />
          </div>
        </Portal>
      )}
    </div>
  );
}
