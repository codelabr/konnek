import { useState, useCallback, useEffect, type RefObject } from 'react';

interface UseCoverDragParams {
  isPositioningCover: boolean;
  coverPositionY: number;
  setCoverPositionY: (positionY: number) => void;
  coverContainerRef: RefObject<HTMLDivElement | null>;
}

/** Mouse/touch dragging of the cover photo's vertical position while in positioning mode. */
export function useCoverDrag({ isPositioningCover, coverPositionY, setCoverPositionY, coverContainerRef }: UseCoverDragParams) {
  const [isDragging, setIsDragging] = useState(false);
  const [dragStartY, setDragStartY] = useState(0);
  const [dragStartPosition, setDragStartPosition] = useState(50);

  // Handle cover position drag start
  const handleCoverDragStart = useCallback((clientY: number) => {
    if (!isPositioningCover) return;
    setIsDragging(true);
    setDragStartY(clientY);
    setDragStartPosition(coverPositionY);
  }, [isPositioningCover, coverPositionY]);

  // Handle cover position drag move - INVERTED direction (drag down = viewport moves down = see higher parts)
  const handleCoverDragMove = useCallback((clientY: number) => {
    if (!isDragging || !coverContainerRef.current) return;

    const containerHeight = coverContainerRef.current.offsetHeight;
    const deltaY = clientY - dragStartY;
    // INVERTED: subtract delta (dragging down decreases position = shows higher parts of image)
    const deltaPercent = (deltaY / containerHeight) * 100;
    const newPosition = Math.max(0, Math.min(100, dragStartPosition - deltaPercent));
    setCoverPositionY(newPosition);
  }, [isDragging, dragStartY, dragStartPosition, coverContainerRef, setCoverPositionY]);

  // Handle cover position drag end
  const handleCoverDragEnd = useCallback(() => {
    setIsDragging(false);
  }, []);

  // Mouse event handlers for cover drag
  const handleCoverMouseDown = useCallback((e: React.MouseEvent) => {
    if (!isPositioningCover) return;
    e.preventDefault();
    handleCoverDragStart(e.clientY);
  }, [isPositioningCover, handleCoverDragStart]);

  // Touch event handlers for cover drag
  const handleCoverTouchStart = useCallback((e: React.TouchEvent) => {
    if (!isPositioningCover) return;
    handleCoverDragStart(e.touches[0].clientY);
  }, [isPositioningCover, handleCoverDragStart]);

  // Global mouse/touch move and end handlers
  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      handleCoverDragMove(e.clientY);
    };

    const handleTouchMove = (e: TouchEvent) => {
      handleCoverDragMove(e.touches[0].clientY);
    };

    const handleMouseUp = () => {
      handleCoverDragEnd();
    };

    const handleTouchEnd = () => {
      handleCoverDragEnd();
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('touchmove', handleTouchMove);
    document.addEventListener('touchend', handleTouchEnd);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
    };
  }, [isDragging, handleCoverDragMove, handleCoverDragEnd]);

  return { isDragging, handleCoverMouseDown, handleCoverTouchStart };
}
