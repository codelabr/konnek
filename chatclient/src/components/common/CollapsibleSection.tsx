import { useState, useRef, useEffect, type ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface CollapsibleSectionProps {
  title: string;
  count?: number;
  total?: number;
  defaultExpanded?: boolean;
  children: ReactNode;
  onLoadMore?: () => void;
  hasMore?: boolean;
  loadMoreText?: string;
  maxReachedText?: string;
  isLoading?: boolean;
  emptyText?: string;
  isEmpty?: boolean;
  variant?: 'default' | 'subtle';
}

export function CollapsibleSection({
  title,
  count,
  total,
  defaultExpanded = true,
  children,
  onLoadMore,
  hasMore,
  loadMoreText = 'Load more',
  maxReachedText = 'Use search to find more',
  isLoading = false,
  emptyText = 'No items',
  isEmpty = false,
  variant = 'default',
}: CollapsibleSectionProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const contentRef = useRef<HTMLDivElement>(null);
  const [contentHeight, setContentHeight] = useState<number | undefined>(undefined);

  // Update content height when children change
  useEffect(() => {
    if (contentRef.current) {
      setContentHeight(contentRef.current.scrollHeight);
    }
  }, [children, isExpanded]);

  const toggleExpanded = () => {
    setIsExpanded(!isExpanded);
  };

  const showCount = count !== undefined;
  const showTotal = total !== undefined && total > 0;

  const isSubtle = variant === 'subtle';

  return (
    <div className={isSubtle ? 'mb-1' : 'mb-2'}>
      {/* Header */}
      <button
        onClick={toggleExpanded}
        className={`w-full flex items-center gap-2 transition-colors ${
          isSubtle
            ? 'px-2 py-1.5 hover:bg-gray-50 rounded'
            : 'px-3 py-2 bg-gray-50 hover:bg-gray-100 rounded-lg'
        }`}
      >
        {isExpanded ? (
          <ChevronDown className={`text-gray-400 ${isSubtle ? 'w-3.5 h-3.5' : 'w-4 h-4'}`} />
        ) : (
          <ChevronRight className={`text-gray-400 ${isSubtle ? 'w-3.5 h-3.5' : 'w-4 h-4'}`} />
        )}
        <span className={`text-gray-500 ${isSubtle ? 'text-xs font-medium uppercase tracking-wide' : 'text-sm font-medium'}`}>
          {title}
        </span>
        {showCount && (
          <span className={`text-gray-400 ${isSubtle ? 'text-xs' : 'text-sm'}`}>
            ({count}{showTotal && count < total ? `/${total}` : ''})
          </span>
        )}
      </button>

      {/* Content with animation */}
      <div
        className="overflow-hidden transition-all duration-200 ease-in-out"
        style={{
          maxHeight: isExpanded ? contentHeight : 0,
          opacity: isExpanded ? 1 : 0,
        }}
      >
        <div ref={contentRef} className={isSubtle ? 'pt-0.5' : 'pt-1'}>
          {isEmpty ? (
            <p className={`text-center text-gray-400 py-4 ${isSubtle ? 'text-xs' : 'text-sm'}`}>{emptyText}</p>
          ) : (
            <>
              {children}

              {/* Load more / Max reached message */}
              {hasMore && onLoadMore && (
                <div className="pt-1 pb-1 px-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onLoadMore();
                    }}
                    disabled={isLoading}
                    className="w-full text-center text-xs text-brand-600 hover:text-brand-700 py-1.5 rounded hover:bg-brand-50 transition-colors disabled:opacity-50"
                  >
                    {isLoading ? 'Loading...' : loadMoreText}
                  </button>
                </div>
              )}

              {!hasMore && count !== undefined && count > 0 && total !== undefined && count < total && (
                <p className="text-center text-gray-400 text-xs py-1.5">{maxReachedText}</p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
