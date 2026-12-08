import { useState, useRef, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Check, Move, ZoomIn, ZoomOut } from 'lucide-react';
import { clsx } from 'clsx';

interface AvatarPositionModalProps {
  isOpen: boolean;
  imageUrl: string;
  initialPositionX: number;
  initialPositionY: number;
  initialZoom: number;
  onSave: (positionX: number, positionY: number, zoom: number) => void;
  onCancel: () => void;
  isSaving?: boolean;
}

export function AvatarPositionModal({
  isOpen,
  imageUrl,
  initialPositionX,
  initialPositionY,
  initialZoom,
  onSave,
  onCancel,
  isSaving = false,
}: AvatarPositionModalProps) {
  const { t } = useTranslation();
  const [positionX, setPositionX] = useState(initialPositionX);
  const [positionY, setPositionY] = useState(initialPositionY);
  const [zoom, setZoom] = useState(initialZoom);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStartX, setDragStartX] = useState(0);
  const [dragStartY, setDragStartY] = useState(0);
  const [dragStartPositionX, setDragStartPositionX] = useState(50);
  const [dragStartPositionY, setDragStartPositionY] = useState(50);

  const containerRef = useRef<HTMLDivElement>(null);

  // Reset position when modal opens with new image (adjusting state during render)
  const resetKey = isOpen ? `${initialPositionX}|${initialPositionY}|${initialZoom}` : null;
  const [prevResetKey, setPrevResetKey] = useState(resetKey);
  if (prevResetKey !== resetKey) {
    setPrevResetKey(resetKey);
    if (isOpen) {
      setPositionX(initialPositionX);
      setPositionY(initialPositionY);
      setZoom(initialZoom);
    }
  }

  // Handle drag start
  const handleDragStart = useCallback((clientX: number, clientY: number) => {
    setIsDragging(true);
    setDragStartX(clientX);
    setDragStartY(clientY);
    setDragStartPositionX(positionX);
    setDragStartPositionY(positionY);
  }, [positionX, positionY]);

  // Handle drag move - INVERTED direction (drag right = viewport moves right = image appears to move left)
  const handleDragMove = useCallback((clientX: number, clientY: number) => {
    if (!isDragging || !containerRef.current) return;

    const containerWidth = containerRef.current.offsetWidth;
    const containerHeight = containerRef.current.offsetHeight;

    const deltaX = clientX - dragStartX;
    const deltaY = clientY - dragStartY;

    // Convert pixel movement to percentage
    // INVERTED: subtract delta instead of add (dragging right increases position = moves viewport right)
    const deltaPercentX = (deltaX / containerWidth) * 100;
    const deltaPercentY = (deltaY / containerHeight) * 100;

    // Adjust sensitivity based on zoom level (higher zoom = more sensitive panning)
    const sensitivity = zoom;

    // Update positions (clamped to 0-100) - INVERTED direction
    const newPositionX = Math.max(0, Math.min(100, dragStartPositionX - deltaPercentX * sensitivity));
    const newPositionY = Math.max(0, Math.min(100, dragStartPositionY - deltaPercentY * sensitivity));

    setPositionX(newPositionX);
    setPositionY(newPositionY);
  }, [isDragging, dragStartX, dragStartY, dragStartPositionX, dragStartPositionY, zoom]);

  // Handle drag end
  const handleDragEnd = useCallback(() => {
    setIsDragging(false);
  }, []);

  // Mouse event handlers
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    handleDragStart(e.clientX, e.clientY);
  }, [handleDragStart]);

  // Touch event handlers
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    handleDragStart(e.touches[0].clientX, e.touches[0].clientY);
  }, [handleDragStart]);

  // Global mouse/touch move and end handlers
  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      handleDragMove(e.clientX, e.clientY);
    };

    const handleTouchMove = (e: TouchEvent) => {
      handleDragMove(e.touches[0].clientX, e.touches[0].clientY);
    };

    const handleMouseUp = () => {
      handleDragEnd();
    };

    const handleTouchEnd = () => {
      handleDragEnd();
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
  }, [isDragging, handleDragMove, handleDragEnd]);

  // Handle zoom change
  const handleZoomChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setZoom(parseFloat(e.target.value));
  };

  // Handle save
  const handleSave = () => {
    onSave(positionX, positionY, zoom);
  };

  // Close on escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onCancel();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60"
        onClick={onCancel}
      />

      {/* Modal */}
      <div className="relative bg-white dark:bg-gray-800 rounded-xl shadow-2xl p-6 max-w-sm w-full mx-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
            {t('userProfile.repositionAvatar')}
          </h3>
          <button
            onClick={onCancel}
            className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors"
          >
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* Avatar preview container */}
        <div className="flex flex-col items-center">
          <div
            ref={containerRef}
            className={clsx(
              'w-48 h-48 rounded-full overflow-hidden relative',
              'ring-4 ring-brand-100 dark:ring-brand-900',
              'cursor-grab',
              isDragging && 'cursor-grabbing'
            )}
            onMouseDown={handleMouseDown}
            onTouchStart={handleTouchStart}
          >
            <img
              src={imageUrl}
              alt=""
              className="w-full h-full object-cover select-none"
              style={{
                transformOrigin: `${positionX}% ${positionY}%`,
                transform: `scale(${zoom})`,
              }}
              draggable={false}
            />

            {/* Overlay with hint */}
            <div className="absolute inset-0 bg-black/20 flex items-center justify-center pointer-events-none">
              <div className="flex items-center gap-2 px-3 py-1.5 bg-black/50 rounded-full text-white text-xs">
                <Move className="w-3 h-3" />
                <span>{t('userProfile.dragToMove')}</span>
              </div>
            </div>
          </div>

          {/* Zoom slider */}
          <div className="w-full mt-4 px-2">
            <div className="flex items-center gap-3">
              <ZoomOut className="w-4 h-4 text-gray-400 flex-shrink-0" />
              <input
                type="range"
                min="1"
                max="3"
                step="0.1"
                value={zoom}
                onChange={handleZoomChange}
                className="flex-1 h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer accent-brand-600"
              />
              <ZoomIn className="w-4 h-4 text-gray-400 flex-shrink-0" />
            </div>
            <p className="text-xs text-gray-400 text-center mt-1">
              {t('userProfile.zoom')}: {zoom.toFixed(1)}x
            </p>
          </div>

          {/* Helper text */}
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-3 text-center">
            {t('userProfile.avatarPositionHint')}
          </p>
        </div>

        {/* Action buttons */}
        <div className="flex justify-end gap-3 mt-6">
          <button
            onClick={onCancel}
            disabled={isSaving}
            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors disabled:opacity-50"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="px-4 py-2 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-2"
          >
            {isSaving ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                {t('common.saving')}
              </>
            ) : (
              <>
                <Check className="w-4 h-4" />
                {t('common.save')}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
