import React, { useState, useRef, useEffect, useCallback } from 'react';
import { X } from 'lucide-react';
import { clsx } from 'clsx';

interface DraggableDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  width?: string; // e.g., 'max-w-2xl', 'max-w-4xl'
  height?: string; // e.g., 'max-h-[90vh]'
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
  children,
  footer,
  className,
  width = 'max-w-2xl',
  height = 'max-h-[90vh]',
}) => {
  const [position, setPosition] = useState<Position>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<Position>({ x: 0, y: 0 });
  const dialogRef = useRef<HTMLDivElement>(null);

  // Reset position when the dialog opens (adjusted during render, not in an effect)
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setPosition({ x: 0, y: 0 });
    }
  }

  // Handle mouse down on header - start dragging
  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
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
  }, [position]);

  // Handle mouse move - update position
  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!dialogRef.current) return;

      const dialogRect = dialogRef.current.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      // Calculate new position
      let newX = e.clientX - dragStartRef.current.x;
      let newY = e.clientY - dragStartRef.current.y;

      // Dialog starts centered, so position (0,0) is the center of viewport
      // To reach edges, we need to allow movement based on centering offset
      const centerOffsetX = (viewportWidth - dialogRect.width) / 2;
      const centerOffsetY = (viewportHeight - dialogRect.height) / 2;

      // Boundary constraints - allow dialog to reach all corners
      const minX = -centerOffsetX; // Allow reaching left edge
      const maxX = centerOffsetX;  // Allow reaching right edge
      const minY = -centerOffsetY; // Allow reaching top edge
      const maxY = centerOffsetY;  // Allow reaching bottom edge

      newX = Math.max(minX, Math.min(newX, maxX));
      newY = Math.max(minY, Math.min(newY, maxY));

      setPosition({ x: newX, y: newY });
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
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
    <div className="fixed top-0 left-0 right-0 bottom-0 z-50 flex items-center justify-center">
      {/* Backdrop - Fluent style */}
      <div
        className="fixed top-0 left-0 right-0 bottom-0 bg-neutral-900/40 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
      />

      {/* Dialog - Fluent style */}
      <div
        ref={dialogRef}
        className={clsx(
          'relative bg-white rounded-lg shadow-elevation-64 flex flex-col border border-neutral-300 w-full mx-3 sm:mx-4',
          width,
          height,
          className
        )}
        style={{
          transform: `translate(${position.x}px, ${position.y}px)`,
          transition: isDragging ? 'none' : 'transform 0.15s cubic-bezier(0.1, 0.9, 0.2, 1)',
        }}
      >
        {/* FIXED HEADER - Draggable - Fluent style */}
        <div
          className={clsx(
            'flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-neutral-200 flex-shrink-0',
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          )}
          onMouseDown={handleMouseDown}
        >
          <h2 className="text-lg font-semibold text-neutral-900 select-none">
            {title}
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded transition-all duration-150"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* SCROLLABLE BODY */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-3 sm:py-4 min-h-0">
          {children}
        </div>

        {/* FIXED FOOTER (if provided) - Fluent style */}
        {footer && (
          <div className="flex items-center justify-end gap-2 px-4 sm:px-6 py-3 sm:py-4 border-t border-neutral-200 bg-neutral-50 flex-shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

// Compound component pattern for more flexibility
const Header: React.FC<SubComponentProps> = ({ children, className }) => (
  <div className={clsx('px-4 sm:px-6 py-3 sm:py-4 border-b border-neutral-200 flex-shrink-0', className)}>
    {children}
  </div>
);

const Body: React.FC<SubComponentProps> = ({ children, className }) => (
  <div className={clsx('flex-1 overflow-y-auto px-4 sm:px-6 py-3 sm:py-4 min-h-0', className)}>
    {children}
  </div>
);

const Footer: React.FC<SubComponentProps> = ({ children, className }) => (
  <div className={clsx('px-4 sm:px-6 py-3 sm:py-4 border-t border-neutral-200 bg-neutral-50 flex-shrink-0', className)}>
    {children}
  </div>
);

// Attach sub-components to create the compound component
export const DraggableDialog = DraggableDialogBase as DraggableDialogComponent;
DraggableDialog.Header = Header;
DraggableDialog.Body = Body;
DraggableDialog.Footer = Footer;
