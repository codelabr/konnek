import { useQuery } from '@tanstack/react-query';
import { roomApi } from '../api/roomApi';
import { useChatStore } from '../store/chatStore';

export function useRooms() {
  const setRooms = useChatStore((state) => state.setRooms);
  const rooms = useChatStore((state) => state.rooms);

  const { isLoading, refetch } = useQuery({
    queryKey: ['rooms'],
    queryFn: async () => {
      const data = await roomApi.getRooms();
      setRooms(data);
      return data;
    },
  });

  return {
    rooms,
    isLoading,
    refetch,
  };
}
