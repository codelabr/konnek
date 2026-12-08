import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/utils/cn';

interface HorizontalScrollerProps {
  children: ReactNode;
  /** Classes for the scrolling row itself (layout, gap, responsive overrides). */
  className?: string;
  /** Classes for the outer wrapper. */
  wrapperClassName?: string;
}

/** Share of the visible width moved by one arrow click; the rest keeps context on screen. */
const SCROLL_STEP_RATIO = 0.7;
/** Sub-pixel slack so fractional scroll positions don't leave an arrow visible at the ends. */
const EDGE_TOLERANCE_PX = 1;

/**
 * A row that scrolls horizontally without a visible scrollbar; left/right arrow buttons appear
 * only while content is hidden on that side. When the row does not overflow (for example after a
 * responsive class switches it to a column), no arrows are shown and layout is untouched.
 */
export function HorizontalScroller({ children, className, wrapperClassName }: HorizontalScrollerProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateArrows = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > EDGE_TOLERANCE_PX);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - EDGE_TOLERANCE_PX);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    updateArrows();
    el.addEventListener('scroll', updateArrows, { passive: true });
    // Observe the row and its items: either changing size can create or remove overflow
    const observer = new ResizeObserver(updateArrows);
    observer.observe(el);
    Array.from(el.children).forEach((child) => observer.observe(child));
    return () => {
      el.removeEventListener('scroll', updateArrows);
      observer.disconnect();
    };
  }, [updateArrows, children]);

  const scrollByStep = (direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * el.clientWidth * SCROLL_STEP_RATIO, behavior: 'smooth' });
  };

  // Bring a clicked item fully into view, so a half-hidden tab is not left under an arrow
  const revealClickedItem = (event: MouseEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const item = (event.target as Element).closest('button, a');
    item?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
  };

  return (
    <div className={cn('relative', wrapperClassName)}>
      <div
        ref={scrollRef}
        onClickCapture={revealClickedItem}
        className={cn('overflow-x-auto scrollbar-none scroll-px-10', className)}
      >
        {children}
      </div>
      {canScrollLeft && (
        <div className="absolute inset-y-0 left-0 flex items-center pr-6 bg-gradient-to-r from-white via-white to-transparent">
          <button
            type="button"
            onClick={() => scrollByStep(-1)}
            aria-label="Scroll left"
            className="flex items-center justify-center w-8 h-8 rounded-full text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 transition-colors duration-150"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>
      )}
      {canScrollRight && (
        <div className="absolute inset-y-0 right-0 flex items-center pl-6 bg-gradient-to-l from-white via-white to-transparent">
          <button
            type="button"
            onClick={() => scrollByStep(1)}
            aria-label="Scroll right"
            className="flex items-center justify-center w-8 h-8 rounded-full text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 transition-colors duration-150"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
}
