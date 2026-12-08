import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { clsx } from 'clsx';
import { Portal } from './Portal';

interface DraggableDialogProps {
  open: boolean;
  onClose: () => void;
  title?: string; // Made optional when using renderHeader
  renderHeader?: React.ReactNode; // Custom header content
  children: React.ReactNode;
  footer?: React.ReactNode;
  renderFooter?: React.ReactNode; // Custom footer content (bypasses default footer styling)
  className?: string;
  width?: string; // e.g., 'max-w-2xl', 'max-w-4xl'
  minWidth?: string; // e.g., 'min-w-[400px]', 'min-w-96'
  height?: string; // e.g., 'max-h-[90vh]'
  noPadding?: boolean; // Remove body padding for full-bleed content
  noBodyScroll?: boolean; // Disable body scroll (for custom scroll containers inside)
  zIndex?: string; // e.g., 'z-50', 'z-[2000]'
  fullScreenOnMobile?: boolean; // Make dialog full screen on mobile devices
  mobileBreakpoint?: number; // Breakpoint in pixels for mobile detection (default: 640)
}

interface Position {
  x: number;
  y: number;
}

interface SubComponentProps {
  children: React.ReactNode;
  className?: string;
}

interface DraggableDialogComponent extends React.FC<DraggableDialogProps> {
  Header: React.FC<SubComponentProps>;
  Body: React.FC<SubComponentProps>;
  Footer: React.FC<SubComponentProps>;
}

const DraggableDialogBase: React.FC<DraggableDialogProps> = ({
  open,
  onClose,
  title,
  renderHeader,
  children,
  footer,
  renderFooter,
  className,
  width = 'max-w-2xl',
  minWidth = 'min-w-[400px]',
  height = 'max-h-[90vh]',
  noPadding = false,
  noBodyScroll = false,
  zIndex = 'z-[60]',
  fullScreenOnMobile = false,
  mobileBreakpoint = 640,
}) => {
  const { t } = useTranslation();
  const [position, setPosition] = useState<Position>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const dragStartRef = useRef<Position>({ x: 0, y: 0 });
  const dialogRef = useRef<HTMLDivElement>(null);

  // Detect mobile viewport
  useEffect(() => {
    if (!fullScreenOnMobile) return;

    const checkMobile = () => {
      setIsMobile(window.innerWidth < mobileBreakpoint);
    };

    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, [fullScreenOnMobile, mobileBreakpoint]);

  // Reset position when dialog opens (adjusting state during render)
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) {
      setPosition({ x: 0, y: 0 });
    }
  }

  // Determine if dragging should be enabled
  const isDraggingEnabled = !fullScreenOnMobile || !isMobile;

  // Handle mouse down on header - start dragging
  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    // Disable dragging on mobile full-screen mode
    if (!isDraggingEnabled) return;

    // Only allow dragging from the header, not buttons
    if ((e.target as HTMLElement).closest('button')) {
      return;
    }

    e.preventDefault();
    setIsDragging(true);

    dragStartRef.current = {
      x: e.clientX - position.x,
      y: e.clientY - position.y,
    };
  }, [position, isDraggingEnabled]);

  // Handle touch start on header - start dragging
  const handleTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    // Disable dragging on mobile full-screen mode
    if (!isDraggingEnabled) return;

    // Only allow dragging from the header, not buttons
    if ((e.target as HTMLElement).closest('button')) {
      return;
    }

    const touch = e.touches[0];
    setIsDragging(true);

    dragStartRef.current = {
      x: touch.clientX - position.x,
      y: touch.clientY - position.y,
    };
  }, [position, isDraggingEnabled]);

  // Handle mouse move - update position
  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!dialogRef.current) return;

      const dialogRect = dialogRef.current.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const dialogWidth = dialogRect.width;
      const dialogHeight = dialogRect.height;

      // Calculate new position
      let newX = e.clientX - dragStartRef.current.x;
      let newY = e.clientY - dragStartRef.current.y;

      // Boundary constraints - dialog starts centered due to flex items-center justify-center
      // position (0,0) = centered on screen
      // To allow dialog to reach edges, we need to account for the centered starting position

      // minX: allow left edge of dialog to reach left edge of viewport (with 8px padding)
      const minX = -(viewportWidth - dialogWidth) / 2 + 8;
      // maxX: allow right edge of dialog to reach right edge of viewport (with 8px padding)
      const maxX = (viewportWidth - dialogWidth) / 2 - 8;
      // minY: allow top edge of dialog to reach top of viewport (with 8px padding)
      const minY = -(viewportHeight - dialogHeight) / 2 + 8;
      // maxY: allow bottom edge of dialog to reach bottom of viewport (with 8px padding)
      const maxY = (viewportHeight - dialogHeight) / 2 - 8;

      newX = Math.max(minX, Math.min(newX, maxX));
      newY = Math.max(minY, Math.min(newY, maxY));

      setPosition({ x: newX, y: newY });
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!dialogRef.current) return;

      const touch = e.touches[0];
      const dialogRect = dialogRef.current.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const dialogWidth = dialogRect.width;
      const dialogHeight = dialogRect.height;

      let newX = touch.clientX - dragStartRef.current.x;
      let newY = touch.clientY - dragStartRef.current.y;

      const minX = -(viewportWidth - dialogWidth) / 2 + 8;
      const maxX = (viewportWidth - dialogWidth) / 2 - 8;
      const minY = -(viewportHeight - dialogHeight) / 2 + 8;
      const maxY = (viewportHeight - dialogHeight) / 2 - 8;

      newX = Math.max(minX, Math.min(newX, maxX));
      newY = Math.max(minY, Math.min(newY, maxY));

      setPosition({ x: newX, y: newY });
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    const handleTouchEnd = () => {
      setIsDragging(false);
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
  }, [isDragging]);

  // Add cursor style to body when dragging
  useEffect(() => {
    if (isDragging) {
      document.body.style.cursor = 'grabbing';
      document.body.style.userSelect = 'none';
    } else {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    }

    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isDragging]);

  if (!open) return null;

  return (
    <Portal>
      <div className={clsx('fixed inset-0 flex items-center justify-center', zIndex)}>
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-neutral-900/40 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Dialog - handles drag position */}
      <div
        ref={dialogRef}
        className={clsx(
          'relative bg-white flex flex-col overflow-hidden',
          // Mobile full-screen mode
          fullScreenOnMobile && isMobile
            ? 'fixed inset-0 w-full h-full'
            : [
                'rounded-lg shadow-elevation-64 border border-neutral-300',
                width,
                minWidth,
                height,
              ],
          className
        )}
        style={
          fullScreenOnMobile && isMobile
            ? undefined
            : {
                transform: `translate(${position.x}px, ${position.y}px)`,
                transition: isDragging ? 'none' : 'transform 0.15s cubic-bezier(0.1, 0.9, 0.2, 1)',
              }
        }
      >
        {/* HEADER - Draggable (except on mobile full-screen) */}
        {renderHeader ? (
          // Custom header - user is responsible for styling
          <div
            className={clsx(
              'flex-shrink-0',
              isDraggingEnabled && (isDragging ? 'cursor-grabbing' : 'cursor-grab')
            )}
            onMouseDown={handleMouseDown}
            onTouchStart={handleTouchStart}
          >
            {renderHeader}
          </div>
        ) : (
          // Default header - Fluent style
          <div
            className={clsx(
              'flex items-center justify-between px-6 py-4 border-b border-neutral-200 flex-shrink-0',
              isDraggingEnabled && (isDragging ? 'cursor-grabbing' : 'cursor-grab')
            )}
            onMouseDown={handleMouseDown}
            onTouchStart={handleTouchStart}
          >
            <h2 className="text-lg font-semibold text-neutral-900 select-none">
              {title}
            </h2>
            <button
              onClick={onClose}
              className="p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded transition-all duration-150"
              aria-label={t('common.closeDialog', 'Close dialog')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* SCROLLABLE BODY */}
        <div className={clsx(
          'flex-1 min-h-0',
          noBodyScroll ? 'overflow-hidden' : 'overflow-y-auto',
          !noPadding && 'px-6 py-4'
        )}>
          {children}
        </div>

        {/* FIXED FOOTER (if provided) */}
        {renderFooter ? (
          // Custom footer - user controls all styling
          <div className="flex-shrink-0">
            {renderFooter}
          </div>
        ) : footer ? (
          // Default footer - Fluent style
          <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-neutral-200 bg-neutral-50 flex-shrink-0">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
    </Portal>
  );
};

// Compound component pattern for more flexibility
const Header: React.FC<SubComponentProps> = ({ children, className }) => (
  <div className={clsx('px-6 py-4 border-b border-neutral-200 flex-shrink-0', className)}>
    {children}
  </div>
);

const Body: React.FC<SubComponentProps> = ({ children, className }) => (
  <div className={clsx('flex-1 overflow-y-auto px-6 py-4 min-h-0', className)}>
    {children}
  </div>
);

const Footer: React.FC<SubComponentProps> = ({ children, className }) => (
  <div className={clsx('px-6 py-4 border-t border-neutral-200 bg-neutral-50 flex-shrink-0', className)}>
    {children}
  </div>
);

// Attach sub-components to create the compound component
export const DraggableDialog = DraggableDialogBase as DraggableDialogComponent;
DraggableDialog.Header = Header;
DraggableDialog.Body = Body;
DraggableDialog.Footer = Footer;
