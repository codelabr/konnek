import { useState, useRef, useCallback, useEffect } from 'react';

interface Size {
  width: number;
  height: number;
}

interface UseResizableOptions {
  initialSize?: Size;
  minSize?: Size;
  maxSize?: Size;
  storageKey?: string;
  disabled?: boolean;
  aspectRatio?: number; // If set, maintains this aspect ratio
}

export type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export interface UseResizableReturn {
  size: Size;
  isResizing: boolean;
  resizeHandleProps: {
    onMouseDown: (edge: ResizeEdge) => (e: React.MouseEvent) => void;
    onTouchStart: (edge: ResizeEdge) => (e: React.TouchEvent) => void;
  };
  resetSize: () => void;
  setSize: (size: Size) => void;
}

export function useResizable(options: UseResizableOptions = {}): UseResizableReturn {
  const {
    initialSize = { width: 600, height: 500 },
    minSize = { width: 320, height: 240 },
    maxSize = { width: window.innerWidth * 0.9, height: window.innerHeight * 0.9 },
    storageKey,
    disabled = false,
    aspectRatio,
  } = options;

  // Load saved size from localStorage, clamped to current viewport
  const getSavedSize = useCallback((): Size => {
    if (!storageKey) return initialSize;

    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.width === 'number' && typeof parsed.height === 'number') {
          // Clamp to current viewport — prevents overflow when the saved size
          // was from a larger window (e.g., fullscreen → Chrome with bookmarks bar)
          return {
            width: Math.max(minSize.width, Math.min(maxSize.width, parsed.width)),
            height: Math.max(minSize.height, Math.min(maxSize.height, parsed.height)),
          };
        }
      }
    } catch (e) {
      console.error('Failed to load saved size:', e);
    }

    return initialSize;
  }, [storageKey, initialSize, minSize, maxSize]);

  const [size, setSize] = useState<Size>(getSavedSize);
  const [isResizing, setIsResizing] = useState(false);

  const resizeStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const sizeStartRef = useRef<Size>({ width: 0, height: 0 });
  const edgeRef = useRef<ResizeEdge>('se');

  // Save size to localStorage
  const saveSize = useCallback((newSize: Size) => {
    if (storageKey) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(newSize));
      } catch (e) {
        console.error('Failed to save size:', e);
      }
    }
  }, [storageKey]);

  // Constrain size within bounds
  const constrainSize = useCallback((newSize: Size): Size => {
    let width = Math.max(minSize.width, Math.min(maxSize.width, newSize.width));
    let height = Math.max(minSize.height, Math.min(maxSize.height, newSize.height));

    // Maintain aspect ratio if specified
    if (aspectRatio) {
      const currentRatio = width / height;
      if (currentRatio > aspectRatio) {
        width = height * aspectRatio;
      } else {
        height = width / aspectRatio;
      }
    }

    return { width, height };
  }, [minSize, maxSize, aspectRatio]);

  // Handle resize move
  const handleResizeMove = useCallback((clientX: number, clientY: number) => {
    if (!isResizing) return;

    const deltaX = clientX - resizeStartRef.current.x;
    const deltaY = clientY - resizeStartRef.current.y;
    const edge = edgeRef.current;

    let newWidth = sizeStartRef.current.width;
    let newHeight = sizeStartRef.current.height;

    // Calculate new size based on which edge is being dragged
    if (edge.includes('e')) {
      newWidth = sizeStartRef.current.width + deltaX;
    }
    if (edge.includes('w')) {
      newWidth = sizeStartRef.current.width - deltaX;
    }
    if (edge.includes('s')) {
      newHeight = sizeStartRef.current.height + deltaY;
    }
    if (edge.includes('n')) {
      newHeight = sizeStartRef.current.height - deltaY;
    }

    const constrainedSize = constrainSize({ width: newWidth, height: newHeight });
    setSize(constrainedSize);
  }, [isResizing, constrainSize]);

  // Handle resize end
  const handleResizeEnd = useCallback(() => {
    if (isResizing) {
      setIsResizing(false);
      saveSize(size);
    }
  }, [isResizing, size, saveSize]);

  // Mouse event handlers
  const handleMouseDown = useCallback((edge: ResizeEdge) => (e: React.MouseEvent) => {
    if (disabled) return;

    e.preventDefault();
    e.stopPropagation();
    setIsResizing(true);
    edgeRef.current = edge;
    resizeStartRef.current = { x: e.clientX, y: e.clientY };
    sizeStartRef.current = { ...size };
  }, [size, disabled]);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    handleResizeMove(e.clientX, e.clientY);
  }, [handleResizeMove]);

  const handleMouseUp = useCallback(() => {
    handleResizeEnd();
  }, [handleResizeEnd]);

  // Touch event handlers
  const handleTouchStart = useCallback((edge: ResizeEdge) => (e: React.TouchEvent) => {
    if (disabled) return;

    const touch = e.touches[0];
    setIsResizing(true);
    edgeRef.current = edge;
    resizeStartRef.current = { x: touch.clientX, y: touch.clientY };
    sizeStartRef.current = { ...size };
  }, [size, disabled]);

  const handleTouchMove = useCallback((e: TouchEvent) => {
    const touch = e.touches[0];
    handleResizeMove(touch.clientX, touch.clientY);
  }, [handleResizeMove]);

  const handleTouchEnd = useCallback(() => {
    handleResizeEnd();
  }, [handleResizeEnd]);

  // Reset size to initial
  const resetSize = useCallback(() => {
    setSize(initialSize);
    saveSize(initialSize);
  }, [initialSize, saveSize]);

  // Update size externally
  const updateSize = useCallback((newSize: Size) => {
    const constrainedSize = constrainSize(newSize);
    setSize(constrainedSize);
    saveSize(constrainedSize);
  }, [constrainSize, saveSize]);

  // Add global event listeners when resizing
  useEffect(() => {
    if (isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.addEventListener('touchmove', handleTouchMove, { passive: false });
      document.addEventListener('touchend', handleTouchEnd);

      // Prevent text selection while resizing
      document.body.style.userSelect = 'none';
      document.body.style.cursor = getCursorForEdge(edgeRef.current);

      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
        document.removeEventListener('touchmove', handleTouchMove);
        document.removeEventListener('touchend', handleTouchEnd);
        document.body.style.userSelect = '';
        document.body.style.cursor = '';
      };
    }
  }, [isResizing, handleMouseMove, handleMouseUp, handleTouchMove, handleTouchEnd]);

  // Update max size on window resize
  useEffect(() => {
    const handleWindowResize = () => {
      setSize(prev => constrainSize(prev));
    };

    window.addEventListener('resize', handleWindowResize);
    return () => window.removeEventListener('resize', handleWindowResize);
  }, [constrainSize]);

  return {
    size,
    isResizing,
    resizeHandleProps: {
      onMouseDown: handleMouseDown,
      onTouchStart: handleTouchStart,
    },
    resetSize,
    setSize: updateSize,
  };
}

function getCursorForEdge(edge: ResizeEdge): string {
  switch (edge) {
    case 'n':
    case 's':
      return 'ns-resize';
    case 'e':
    case 'w':
      return 'ew-resize';
    case 'ne':
    case 'sw':
      return 'nesw-resize';
    case 'nw':
    case 'se':
      return 'nwse-resize';
    default:
      return 'default';
  }
}
