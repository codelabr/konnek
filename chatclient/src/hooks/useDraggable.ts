import { useState, useRef, useCallback, useEffect } from 'react';

interface Position {
  x: number;
  y: number;
}

interface UseDraggableOptions {
  initialPosition?: Position;
  storageKey?: string;
  bounds?: 'viewport' | 'parent' | { top: number; right: number; bottom: number; left: number };
  padding?: number;
  disabled?: boolean;
}

interface UseDraggableReturn {
  position: Position;
  isDragging: boolean;
  handleMouseDown: (e: React.MouseEvent) => void;
  handleTouchStart: (e: React.TouchEvent) => void;
  resetPosition: () => void;
  setPosition: (pos: Position) => void;
}

export function useDraggable(options: UseDraggableOptions = {}): UseDraggableReturn {
  const {
    initialPosition = { x: 0, y: 0 },
    storageKey,
    bounds = 'viewport',
    padding = 16,
    disabled = false,
  } = options;

  // Load saved position from localStorage
  const getSavedPosition = useCallback((): Position => {
    if (!storageKey) return initialPosition;

    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
          return parsed;
        }
      }
    } catch (e) {
      console.error('Failed to load saved position:', e);
    }

    return initialPosition;
  }, [storageKey, initialPosition]);

  const [position, setPosition] = useState<Position>(getSavedPosition);
  const [isDragging, setIsDragging] = useState(false);

  const dragStartRef = useRef<Position>({ x: 0, y: 0 });
  const elementStartRef = useRef<Position>({ x: 0, y: 0 });
  const elementRef = useRef<HTMLElement | null>(null);

  // Save position to localStorage
  const savePosition = useCallback((pos: Position) => {
    if (storageKey) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(pos));
      } catch (e) {
        console.error('Failed to save position:', e);
      }
    }
  }, [storageKey]);

  // Constrain position within bounds
  const constrainPosition = useCallback((pos: Position, elementWidth: number, elementHeight: number): Position => {
    let minX = padding;
    let minY = padding;
    let maxX = window.innerWidth - elementWidth - padding;
    let maxY = window.innerHeight - elementHeight - padding;

    if (typeof bounds === 'object') {
      minX = bounds.left;
      minY = bounds.top;
      maxX = window.innerWidth - bounds.right - elementWidth;
      maxY = window.innerHeight - bounds.bottom - elementHeight;
    }

    return {
      x: Math.max(minX, Math.min(maxX, pos.x)),
      y: Math.max(minY, Math.min(maxY, pos.y)),
    };
  }, [bounds, padding]);

  // Handle drag move
  const handleDragMove = useCallback((clientX: number, clientY: number) => {
    if (!isDragging) return;

    const deltaX = clientX - dragStartRef.current.x;
    const deltaY = clientY - dragStartRef.current.y;

    const newPosition = {
      x: elementStartRef.current.x + deltaX,
      y: elementStartRef.current.y + deltaY,
    };

    // Get element dimensions for bounds checking
    const elementWidth = elementRef.current?.offsetWidth || 320;
    const elementHeight = elementRef.current?.offsetHeight || 420;

    const constrainedPosition = constrainPosition(newPosition, elementWidth, elementHeight);
    setPosition(constrainedPosition);
  }, [isDragging, constrainPosition]);

  // Handle drag end
  const handleDragEnd = useCallback(() => {
    if (isDragging) {
      setIsDragging(false);
      savePosition(position);
    }
  }, [isDragging, position, savePosition]);

  // Mouse event handlers
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    // Only start drag on left click and when not disabled
    if (e.button !== 0 || disabled) return;

    e.preventDefault();
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    elementStartRef.current = { ...position };

    // Store reference to the dragged element
    elementRef.current = (e.target as HTMLElement).closest('[data-draggable]') as HTMLElement;
  }, [position, disabled]);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    handleDragMove(e.clientX, e.clientY);
  }, [handleDragMove]);

  const handleMouseUp = useCallback(() => {
    handleDragEnd();
  }, [handleDragEnd]);

  // Touch event handlers
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (disabled) return;

    const touch = e.touches[0];
    setIsDragging(true);
    dragStartRef.current = { x: touch.clientX, y: touch.clientY };
    elementStartRef.current = { ...position };
    elementRef.current = (e.target as HTMLElement).closest('[data-draggable]') as HTMLElement;
  }, [position, disabled]);

  const handleTouchMove = useCallback((e: TouchEvent) => {
    const touch = e.touches[0];
    handleDragMove(touch.clientX, touch.clientY);
  }, [handleDragMove]);

  const handleTouchEnd = useCallback(() => {
    handleDragEnd();
  }, [handleDragEnd]);

  // Reset position to initial
  const resetPosition = useCallback(() => {
    setPosition(initialPosition);
    savePosition(initialPosition);
  }, [initialPosition, savePosition]);

  // Update position externally
  const updatePosition = useCallback((pos: Position) => {
    const elementWidth = elementRef.current?.offsetWidth || 320;
    const elementHeight = elementRef.current?.offsetHeight || 420;
    const constrainedPosition = constrainPosition(pos, elementWidth, elementHeight);
    setPosition(constrainedPosition);
    savePosition(constrainedPosition);
  }, [constrainPosition, savePosition]);

  // Add global event listeners when dragging
  useEffect(() => {
    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.addEventListener('touchmove', handleTouchMove, { passive: false });
      document.addEventListener('touchend', handleTouchEnd);

      // Prevent text selection while dragging
      document.body.style.userSelect = 'none';

      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
        document.removeEventListener('touchmove', handleTouchMove);
        document.removeEventListener('touchend', handleTouchEnd);
        document.body.style.userSelect = '';
      };
    }
  }, [isDragging, handleMouseMove, handleMouseUp, handleTouchMove, handleTouchEnd]);

  // Ensure position is within bounds on window resize
  useEffect(() => {
    const handleResize = () => {
      const elementWidth = elementRef.current?.offsetWidth || 320;
      const elementHeight = elementRef.current?.offsetHeight || 420;
      setPosition(prev => constrainPosition(prev, elementWidth, elementHeight));
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [constrainPosition]);

  return {
    position,
    isDragging,
    handleMouseDown,
    handleTouchStart,
    resetPosition,
    setPosition: updatePosition,
  };
}
