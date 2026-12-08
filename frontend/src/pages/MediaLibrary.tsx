import { useState } from 'react';
import { Search, Grid, List } from 'lucide-react';
import { MediaStatsCards } from '@/components/media/MediaStatsCards';
import { MediaFilterPanel } from '@/components/media/MediaFilterPanel';
import { MediaGrid } from '@/components/media/MediaGrid';
import { MediaDetailsPanel } from '@/components/media/MediaDetailsPanel';
import type { MediaItem, MediaFilters } from '@/types';
import { useMedia } from '@/hooks/useMedia';
import { useDebounce } from '@/hooks/useDebounce';
import { useResettablePage } from '@/hooks/useResettablePage';
import { PaginationBar } from '@/components/common/PaginationBar';
import { cn } from '@/utils/cn';
import { useAuthStore } from '@/store/authStore';
import { useToast } from '@/components/common/ToastContextValue';
import { getServerErrorMessage } from '@/utils/apiError';

const INITIAL_FILTERS: MediaFilters = {
  mediaTypes: [],
};

const SEARCH_DEBOUNCE_MS = 300;

export function MediaLibrary() {
  const [filters, setFilters] = useState<MediaFilters>(INITIAL_FILTERS);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedMedia, setSelectedMedia] = useState<MediaItem | null>(null);

  const search = useDebounce(searchQuery.trim(), SEARCH_DEBOUNCE_MS);
  // Sorted so toggling the same types in a different order hits the same cache entry
  const types = [...filters.mediaTypes].sort();
  const resetKey = `${search}|${types.join(',')}`;
  const [page, setPage] = useResettablePage(resetKey);

  const {
    media,
    mediaPage,
    stats,
    isLoading,
    isLoadingStats,
    isPlaceholderData,
    error,
    deleteMedia,
    bulkDeleteMedia,
    downloadMedia,
    isDownloading,
  } = useMedia({ search, types, page });
  // Previews and downloads bypass room membership, so they are ADMIN only (and audited by the server)
  const canOpenFiles = useAuthStore((state) => state.user?.roles.includes('KONNEK_ADMIN') ?? false);
  const { showToast } = useToast();

  // A delete can empty the current page; jump back to the last page that still has items
  if (mediaPage && !isPlaceholderData && mediaPage.items.length === 0 && page > 0) {
    setPage(Math.max(0, Math.ceil(mediaPage.total / mediaPage.size) - 1));
  }

  const handleClearFilters = () => {
    setFilters(INITIAL_FILTERS);
    setSearchQuery('');
  };

  const handleMediaClick = (media: MediaItem) => {
    setSelectedMedia(media);
  };

  const handleDownload = (media: MediaItem) => handleBulkDownload([media]);

  const handleBulkDownload = async (items: MediaItem[]) => {
    try {
      await downloadMedia(items);
    } catch (error) {
      showToast('error', getServerErrorMessage(error) ?? 'Download failed');
    }
  };

  const handleDelete = async (media: MediaItem) => {
    if (window.confirm(`Are you sure you want to delete "${media.filename}"?`)) {
      try {
        await deleteMedia(media.id);
        setSelectedMedia(null);
      } catch (error) {
        console.error('Delete failed:', error);
      }
    }
  };

  const handleBulkDelete = async (ids: number[]) => {
    if (window.confirm(`Are you sure you want to delete ${ids.length} file(s)?`)) {
      try {
        await bulkDeleteMedia(ids);
      } catch (error) {
        console.error('Bulk delete failed:', error);
      }
    }
  };

  return (
    <div className="h-full flex flex-col">
      {/* Page Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-neutral-900">Media Library</h1>
        <p className="text-sm text-neutral-600 mt-1">Manage uploaded media files</p>
      </div>

      {/* Stats Cards */}
      <MediaStatsCards stats={stats} isLoading={isLoadingStats} />

      {/* Action Bar */}
      <div className="flex items-center gap-3 mb-4">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
          <input
            type="text"
            placeholder="Search files..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-white border border-neutral-300 rounded text-sm text-neutral-900 placeholder:text-neutral-500 hover:border-neutral-400 focus:outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 transition-all duration-150"
          />
        </div>

        {/* View Mode Toggle */}
        <div className="flex items-center gap-1 bg-white border border-neutral-300 rounded p-1">
          <button
            onClick={() => setViewMode('grid')}
            className={`p-1.5 rounded transition-all duration-150 ${
              viewMode === 'grid'
                ? 'bg-primary-50 text-primary-700'
                : 'text-neutral-600 hover:bg-neutral-100'
            }`}
            title="Grid view"
          >
            <Grid className="w-4 h-4" />
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={`p-1.5 rounded transition-all duration-150 ${
              viewMode === 'list'
                ? 'bg-primary-50 text-primary-700'
                : 'text-neutral-600 hover:bg-neutral-100'
            }`}
            title="List view"
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main content: filters above the grid below lg, three columns from lg */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-0 overflow-hidden border-t border-neutral-200">
        {/* Left: Filter Panel */}
        <MediaFilterPanel
          filters={filters}
          onFiltersChange={setFilters}
          onClearFilters={handleClearFilters}
        />

        {/* Center: Media Grid */}
        <div className="flex-1 min-w-0 min-h-0 overflow-auto p-4 sm:p-6 bg-neutral-50">
          {error ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <p className="text-red-600 font-medium">Failed to load media</p>
              <p className="text-neutral-500 text-sm mt-2">{error.message}</p>
            </div>
          ) : (
            <>
              <div className={cn('transition-opacity duration-150', isPlaceholderData && 'opacity-60')}>
                {/* Keyed by page + filters so a selection never carries over to items that are no longer shown */}
                <MediaGrid
                  key={`${resetKey}|${page}`}
                  media={media}
                  isLoading={isLoading}
                  canOpenFiles={canOpenFiles}
                  isDownloading={isDownloading}
                  onMediaClick={handleMediaClick}
                  onDownload={handleDownload}
                  onDelete={handleDelete}
                  onBulkDelete={handleBulkDelete}
                  onBulkDownload={handleBulkDownload}
                />
              </div>
              {mediaPage && mediaPage.total > 0 && (
                <PaginationBar
                  page={mediaPage.page}
                  size={mediaPage.size}
                  total={mediaPage.total}
                  itemCount={media.length}
                  hasMore={mediaPage.hasMore}
                  onPageChange={setPage}
                  itemLabel="files"
                  disabled={isPlaceholderData}
                  className="mt-6"
                />
              )}
            </>
          )}
        </div>

        {/* Right: Details Panel */}
        {selectedMedia && (
          <MediaDetailsPanel
            key={selectedMedia.id}
            media={selectedMedia}
            canOpenFiles={canOpenFiles}
            onClose={() => setSelectedMedia(null)}
            onDownload={handleDownload}
            onDelete={handleDelete}
          />
        )}
      </div>
    </div>
  );
}
