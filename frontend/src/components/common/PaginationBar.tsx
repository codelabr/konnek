import { cn } from '../../utils/cn';

interface PaginationBarProps {
  /** 0-based page index */
  page: number;
  size: number;
  total: number;
  /** Number of items actually on this page */
  itemCount: number;
  hasMore: boolean;
  onPageChange: (page: number) => void;
  itemLabel: string;
  disabled?: boolean;
  className?: string;
}

export function PaginationBar({
  page,
  size,
  total,
  itemCount,
  hasMore,
  onPageChange,
  itemLabel,
  disabled = false,
  className,
}: PaginationBarProps) {
  const first = itemCount > 0 ? page * size + 1 : 0;
  const last = page * size + itemCount;

  return (
    <div className={cn('flex items-center justify-between gap-4', className)}>
      <div className="text-sm text-gray-700">
        <span className="font-medium">
          {first}–{last}
        </span>{' '}
        of <span className="font-medium">{total}</span> {itemLabel}
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={disabled || page === 0}
          className="px-3 py-1 border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Previous
        </button>
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={disabled || !hasMore}
          className="px-3 py-1 border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Next
        </button>
      </div>
    </div>
  );
}
