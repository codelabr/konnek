import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { securityService } from '@/services/securityService';
import type { AuditLogParams } from '@/types';

export const DEFAULT_AUDIT_PAGE_SIZE = 50;

/** Prefix key: invalidate it after any admin action that writes an audit event */
export const AUDIT_LOG_KEY = ['audit-log'] as const;

export function useAuditLog(
  { action, actor = '', from, to, page = 0, size = DEFAULT_AUDIT_PAGE_SIZE }: AuditLogParams = {},
  { enabled = true }: { enabled?: boolean } = {}
) {
  const { data, isLoading, isFetching, isPlaceholderData, error, refetch } = useQuery({
    queryKey: [...AUDIT_LOG_KEY, 'list', { action, actor, from, to, page, size }],
    queryFn: () => securityService.getAuditLog({ action, actor, from, to, page, size }),
    placeholderData: keepPreviousData,
    enabled,
  });

  return {
    events: data?.items ?? [],
    eventsPage: data,
    isLoading,
    isFetching,
    isPlaceholderData,
    error,
    refetch,
  };
}
