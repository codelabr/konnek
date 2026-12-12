import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { roomApi } from '../api/roomApi';
import { websocketService } from '../services/websocketService';
import { useChatStore } from '../store/chatStore';

export function useRooms() {
  const setRooms = useChatStore((state) => state.setRooms);
  const rooms = useChatStore((state) => state.rooms);
  const queryClient = useQueryClient();

  const { isLoading, refetch } = useQuery({
    queryKey: ['rooms'],
    queryFn: async () => {
      const data = await roomApi.getRooms();
      setRooms(data);
      return data;
    },
  });

  // Last messages, unread counts and new rooms may have changed while the socket was down
  useEffect(
    () => websocketService.onReconnect(() => {
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
    }),
    [queryClient]
  );

  return {
    rooms,
    isLoading,
    refetch,
  };
}
