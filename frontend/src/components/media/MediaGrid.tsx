import { useState } from 'react';
import { MediaCard } from './MediaCard';
import type { MediaItem } from '@/types';
import { Image, Trash2, Download, X } from 'lucide-react';
import { Button } from '@/components/common/Button';

interface MediaGridProps {
  media: MediaItem[];
  isLoading?: boolean;
  /** ADMIN only: thumbnails and (bulk) downloads */
  canOpenFiles: boolean;
  isDownloading?: boolean;
  onMediaClick: (media: MediaItem) => void;
  onDownload: (media: MediaItem) => void;
  onDelete: (media: MediaItem) => void;
  onBulkDelete?: (ids: number[]) => void;
  onBulkDownload?: (items: MediaItem[]) => void;
}

export function MediaGrid({
  media,
  isLoading,
  canOpenFiles,
  isDownloading,
  onMediaClick,
  onDownload,
  onDelete,
  onBulkDelete,
  onBulkDownload,
}: MediaGridProps) {
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  const handleSelect = (id: number) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);
  };

  const handleSelectAll = () => {
    if (selectedIds.size === media.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(media.map((m) => m.id)));
    }
  };

  const handleBulkDelete = () => {
    if (selectedIds.size > 0 && onBulkDelete) {
      onBulkDelete(Array.from(selectedIds));
      setSelectedIds(new Set());
    }
  };

  const handleBulkDownload = () => {
    if (selectedIds.size > 0 && onBulkDownload) {
      onBulkDownload(media.filter((item) => selectedIds.has(item.id)));
    }
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  if (isLoading) {
    return (
      <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3 sm:gap-4">
        {[...Array(12)].map((_, i) => (
          <div
            key={i}
            className="bg-white border border-neutral-300 rounded overflow-hidden animate-pulse"
          >
            <div className="aspect-square bg-neutral-200" />
            <div className="p-3 space-y-2">
              <div className="h-4 bg-neutral-200 rounded w-3/4" />
              <div className="h-3 bg-neutral-200 rounded w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (media.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-4">
        <div className="w-20 h-20 bg-neutral-100 rounded-full flex items-center justify-center mb-4">
          <Image className="w-10 h-10 text-neutral-400" />
        </div>
        <h3 className="text-lg font-semibold text-neutral-900 mb-2">No media files found</h3>
        <p className="text-sm text-neutral-600 text-center max-w-md">
          No media files match your current filters. Try adjusting your search criteria or clearing filters.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Bulk Selection Bar */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-white border border-neutral-300 rounded-lg shadow-elevation-16 px-4 py-3 flex items-center gap-4 z-30 animate-fade-in">
          <span className="text-sm font-medium text-neutral-900">
            {selectedIds.size} item{selectedIds.size !== 1 ? 's' : ''} selected
          </span>
          <div className="flex items-center gap-2">
            {canOpenFiles && onBulkDownload && (
              <Button
                variant="default"
                size="sm"
                icon={<Download className="w-4 h-4" />}
                onClick={handleBulkDownload}
                disabled={isDownloading}
              >
                {isDownloading ? 'Downloading…' : 'Download'}
              </Button>
            )}
            <Button
              variant="default"
              size="sm"
              icon={<Trash2 className="w-4 h-4" />}
              onClick={handleBulkDelete}
              className="text-error hover:text-error/90"
            >
              Delete
            </Button>
            <div className="w-px h-6 bg-neutral-300 mx-1" />
            <button
              onClick={handleClearSelection}
              className="p-1.5 hover:bg-neutral-100 rounded transition-all duration-150"
              title="Clear selection"
            >
              <X className="w-4 h-4 text-neutral-600" />
            </button>
          </div>
        </div>
      )}

      {/* Select All Checkbox */}
      <div className="flex items-center gap-2 pb-2">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={selectedIds.size === media.length && media.length > 0}
            onChange={handleSelectAll}
            className="w-4 h-4 text-primary-500 border-neutral-300 rounded focus:ring-primary-500 focus:ring-2"
          />
          <span className="text-sm text-neutral-700">
            Select all ({media.length})
          </span>
        </label>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3 sm:gap-4">
        {media.map((item) => (
          <MediaCard
            key={item.id}
            media={item}
            isSelected={selectedIds.has(item.id)}
            canOpenFiles={canOpenFiles}
            onSelect={handleSelect}
            onClick={onMediaClick}
            onDownload={onDownload}
            onDelete={onDelete}
          />
        ))}
      </div>
    </div>
  );
}
