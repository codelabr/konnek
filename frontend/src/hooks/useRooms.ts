import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { roomService } from '../services/roomService';
import type { AdminRoomListParams } from '../types';

export const DEFAULT_ROOM_PAGE_SIZE = 24;

/** Prefix key of every admin room query (lists and details) */
export const ROOMS_KEY = ['rooms'] as const;

export function useRooms({ search = '', type, archived, page = 0, size = DEFAULT_ROOM_PAGE_SIZE }: AdminRoomListParams = {}) {
  const queryClient = useQueryClient();

  const { data: roomsPage, isLoading, isPlaceholderData, error } = useQuery({
    queryKey: [...ROOMS_KEY, 'list', { search, type, archived, page, size }],
    queryFn: () => roomService.getRooms({ search, type, archived, page, size }),
    placeholderData: keepPreviousData,
  });

  const createRoomMutation = useMutation({
    mutationFn: roomService.createRoom,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ROOMS_KEY }),
  });

  return {
    rooms: roomsPage?.items ?? [],
    roomsPage,
    isLoading,
    isPlaceholderData,
    error,
    createRoomAsync: createRoomMutation.mutateAsync,
    isCreating: createRoomMutation.isPending,
    createError: createRoomMutation.error,
  };
}
