import { useEffect, useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { summaryApi } from '../api/summaryApi';
import { useToastStore } from '../store/toastStore';
import { websocketService } from '../services/websocketService';
import { getHttpStatus, getRetryAfterSeconds, getServerErrorCode } from '../utils/apiError';
import type { RoomSummaryPage, SummaryRefreshResult } from '../types/summary';

const PAGE_SIZE = 10;
/** While a job is waiting or running, reload now and then in case its completion event is missed */
const QUEUED_POLL_MS = 15_000;

export const summariesQueryKey = (roomId: number | null) => ['summaries', roomId] as const;

/**
 * A room's summaries (newest first, older pages on demand), where they stand, and "Summarize now".
 * Refresh answers are reported as toasts; a 429/503 blocks the button until its Retry-After has passed.
 */
export function useRoomSummaries(roomId: number | null) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [blockedUntil, setBlockedUntil] = useState<number | null>(null);

  const query = useInfiniteQuery({
    queryKey: summariesQueryKey(roomId),
    enabled: roomId !== null,
    initialPageParam: null as number | null,
    queryFn: ({ pageParam }) => summaryApi.list(roomId as number, pageParam, PAGE_SIZE),
    getNextPageParam: (last: RoomSummaryPage) => last.nextCursor ?? undefined,
    // Reloaded on every open: summary events are only listened to while the panel is mounted
    staleTime: 0,
    refetchInterval: (q) => (q.state.data?.pages[0]?.state.queued ? QUEUED_POLL_MS : false),
  });

  // New or stale summaries arrive as events without text; reload, and after a reconnect (missed events)
  useEffect(() => {
    if (roomId === null) return;
    const reload = () => queryClient.invalidateQueries({ queryKey: summariesQueryKey(roomId) });
    const onEvent = (event: WindowEventMap['room-summary-updated']) => {
      if (event.detail.roomId === roomId) reload();
    };
    window.addEventListener('room-summary-updated', onEvent);
    const stopReconnect = websocketService.onReconnect(reload);
    return () => {
      window.removeEventListener('room-summary-updated', onEvent);
      stopReconnect();
    };
  }, [roomId, queryClient]);

  const notify = (message: string, type: 'info' | 'success' | 'error' | 'warning') =>
    useToastStore.getState().addToast({ message, type });

  const refresh = useMutation({
    mutationFn: () => summaryApi.refresh(roomId as number),
    onSuccess: (result: SummaryRefreshResult) => {
      setBlockedUntil(null);
      if (result.status === 'QUEUED') {
        notify(t('summary.queued'), 'success');
      } else {
        notify(t('summary.nothingNew'), 'info');
      }
      queryClient.invalidateQueries({ queryKey: summariesQueryKey(roomId) });
    },
    onError: (error: unknown) => {
      const status = getHttpStatus(error);
      const code = getServerErrorCode(error);
      const retryAfter = getRetryAfterSeconds(error);
      if (retryAfter && (status === 429 || status === 503)) {
        setBlockedUntil(Date.now() + retryAfter * 1000);
      }
      if (code === 'SUMMARY_QUOTA') notify(t('summary.limitReached'), 'warning');
      else if (code === 'SUMMARY_ROOM_COOLDOWN') notify(t('summary.cooldown'), 'info');
      else if (code === 'SUMMARY_BUSY') notify(t('summary.busy'), 'warning');
      else if (code === 'SUMMARY_UNAVAILABLE') notify(t('summary.unavailable'), 'error');
      else notify(t('summary.requestFailed'), 'error');
      queryClient.invalidateQueries({ queryKey: summariesQueryKey(roomId) });
    },
  });

  const pages = query.data?.pages ?? [];
  return {
    segments: pages.flatMap((page) => page.segments),
    state: pages[0]?.state,
    isLoading: query.isLoading,
    isError: query.isError,
    retry: query.refetch,
    hasOlder: query.hasNextPage,
    loadOlder: query.fetchNextPage,
    isLoadingOlder: query.isFetchingNextPage,
    refresh,
    /** Client-side block after a 429/503 (epoch ms; compare with the current time), null when none */
    blockedUntil,
  };
}
