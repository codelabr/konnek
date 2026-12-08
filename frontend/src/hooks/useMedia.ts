import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mediaService } from '@/services/mediaService';
import type { MediaItem, MediaListParams } from '@/types';
import { AUDIT_LOG_KEY } from './useAuditLog';

export const DEFAULT_MEDIA_PAGE_SIZE = 50;

const MEDIA_KEY = ['media'] as const;

export function useMedia({ search = '', types = [], page = 0, size = DEFAULT_MEDIA_PAGE_SIZE }: MediaListParams = {}) {
  const queryClient = useQueryClient();

  const {
    data: mediaPage,
    isLoading: isLoadingMedia,
    isFetching: isFetchingMedia,
    isPlaceholderData,
    error: mediaError,
  } = useQuery({
    queryKey: [...MEDIA_KEY, 'list', { search, types, page, size }],
    queryFn: () => mediaService.getMedia({ search, types, page, size }),
    placeholderData: keepPreviousData,
  });

  const { data: stats, isLoading: isLoadingStats } = useQuery({
    queryKey: [...MEDIA_KEY, 'stats'],
    queryFn: mediaService.getStats,
  });

  // Prefix match covers both the list pages and the stats
  const invalidateMedia = () => queryClient.invalidateQueries({ queryKey: MEDIA_KEY });

  const deleteMediaMutation = useMutation({
    mutationFn: mediaService.deleteMedia,
    onSuccess: invalidateMedia,
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: mediaService.bulkDeleteMedia,
    onSuccess: invalidateMedia,
  });

  // Downloads are audited by the server, so the audit log is marked stale (refetched when next viewed)
  const markAuditLogStale = () =>
    queryClient.invalidateQueries({ queryKey: AUDIT_LOG_KEY, refetchType: 'none' });

  const downloadMutation = useMutation({
    mutationFn: async (items: Array<Pick<MediaItem, 'id' | 'filename'>>) => mediaService.downloadMany(items),
    onSettled: markAuditLogStale,
  });

  return {
    media: mediaPage?.items ?? [],
    mediaPage,
    stats,
    isLoading: isLoadingMedia,
    isLoadingStats,
    isFetching: isFetchingMedia,
    isPlaceholderData,
    error: mediaError,
    deleteMedia: deleteMediaMutation.mutateAsync,
    bulkDeleteMedia: bulkDeleteMutation.mutateAsync,
    /** Downloads the given files one after another (ADMIN only) */
    downloadMedia: downloadMutation.mutateAsync,
    isDeleting: deleteMediaMutation.isPending,
    isBulkDeleting: bulkDeleteMutation.isPending,
    isDownloading: downloadMutation.isPending,
  };
}
