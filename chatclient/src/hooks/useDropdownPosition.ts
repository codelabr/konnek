import { useState, useCallback, useEffect, useRef } from 'react';

interface Position {
  top: number;
  left: number;
}

interface UseDropdownPositionOptions {
  isOpen: boolean;
  triggerRef: React.RefObject<HTMLElement | null>;
  dropdownRef?: React.RefObject<HTMLElement | null>;
  dropdownWidth?: number;
  dropdownHeight?: number; // Fallback height if dropdown hasn't rendered yet
  preferredPlacement?: 'top' | 'bottom';
  offset?: number;
}

interface UseDropdownPositionReturn {
  position: Position;
  placement: 'top' | 'bottom';
  arrowOffset: number; // Offset from center for the arrow (positive = right, negative = left)
  updatePosition: () => void;
}

export function useDropdownPosition({
  isOpen,
  triggerRef,
  dropdownRef,
  dropdownWidth = 300,
  dropdownHeight = 350,
  preferredPlacement = 'top',
  offset = 12,
}: UseDropdownPositionOptions): UseDropdownPositionReturn {
  const [position, setPosition] = useState<Position>({ top: 0, left: 0 });
  const [placement, setPlacement] = useState<'top' | 'bottom'>(preferredPlacement);
  const [arrowOffset, setArrowOffset] = useState<number>(0);
  const rafRef = useRef<number | null>(null);

  const calculatePosition = useCallback(() => {
    if (!triggerRef.current) return;

    const triggerRect = triggerRef.current.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    // Use actual dropdown height if available, otherwise use estimate
    const actualDropdownHeight = dropdownRef?.current?.offsetHeight || dropdownHeight;

    // Calculate ideal horizontal center alignment
    const idealLeft = triggerRect.left + triggerRect.width / 2 - dropdownWidth / 2;
    let left = idealLeft;

    // Keep within viewport horizontally
    if (left < 8) {
      left = 8;
    } else if (left + dropdownWidth > viewportWidth - 8) {
      left = viewportWidth - dropdownWidth - 8;
    }

    // Calculate arrow offset (how much the dropdown was shifted from ideal)
    // Positive = dropdown shifted left, so arrow needs to move right
    // Negative = dropdown shifted right, so arrow needs to move left
    const arrowOffsetValue = idealLeft - left;

    // Determine vertical placement
    const spaceAbove = triggerRect.top;
    const spaceBelow = viewportHeight - triggerRect.bottom;

    let top: number;
    let actualPlacement: 'top' | 'bottom';

    if (preferredPlacement === 'top') {
      // Prefer top, but flip to bottom if not enough space
      if (spaceAbove >= actualDropdownHeight + offset) {
        top = triggerRect.top - actualDropdownHeight - offset;
        actualPlacement = 'top';
      } else if (spaceBelow >= actualDropdownHeight + offset) {
        top = triggerRect.bottom + offset;
        actualPlacement = 'bottom';
      } else {
        // Not enough space either way, use the side with more space
        if (spaceAbove > spaceBelow) {
          top = Math.max(8, triggerRect.top - actualDropdownHeight - offset);
          actualPlacement = 'top';
        } else {
          top = triggerRect.bottom + offset;
          actualPlacement = 'bottom';
        }
      }
    } else {
      // Prefer bottom, but flip to top if not enough space
      if (spaceBelow >= actualDropdownHeight + offset) {
        top = triggerRect.bottom + offset;
        actualPlacement = 'bottom';
      } else if (spaceAbove >= actualDropdownHeight + offset) {
        top = triggerRect.top - actualDropdownHeight - offset;
        actualPlacement = 'top';
      } else {
        // Not enough space either way, use the side with more space
        if (spaceBelow > spaceAbove) {
          top = triggerRect.bottom + offset;
          actualPlacement = 'bottom';
        } else {
          top = Math.max(8, triggerRect.top - actualDropdownHeight - offset);
          actualPlacement = 'top';
        }
      }
    }

    setPosition({ top, left });
    setPlacement(actualPlacement);
    setArrowOffset(arrowOffsetValue);
  }, [triggerRef, dropdownRef, dropdownWidth, dropdownHeight, preferredPlacement, offset]);

  const updatePosition = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = requestAnimationFrame(calculatePosition);
  }, [calculatePosition]);

  // Update position when opened - wait for next frame so dropdown can render first
  useEffect(() => {
    if (isOpen) {
      // Double RAF to ensure dropdown has rendered and we can measure its actual height
      const frameId = requestAnimationFrame(() => {
        requestAnimationFrame(calculatePosition);
      });
      return () => cancelAnimationFrame(frameId);
    }
  }, [isOpen, calculatePosition]);

  // Update position on scroll/resize and continuously while open
  useEffect(() => {
    if (!isOpen) return;

    // Use a continuous update loop to track dialog movement
    let animationId: number;
    const continuousUpdate = () => {
      calculatePosition();
      animationId = requestAnimationFrame(continuousUpdate);
    };
    animationId = requestAnimationFrame(continuousUpdate);

    // Also listen for scroll and resize events
    const handleScroll = () => updatePosition();
    const handleResize = () => updatePosition();

    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [isOpen, calculatePosition, updatePosition]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  return {
    position,
    placement,
    arrowOffset,
    updatePosition,
  };
}
