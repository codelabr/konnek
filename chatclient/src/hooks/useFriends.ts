import { useQuery } from '@tanstack/react-query';
import { friendApi } from '../api/friendApi';
import { useFriendStore } from '../store/friendStore';

export function useFriends() {
  const setFriends = useFriendStore((state) => state.setFriends);
  const setPendingRequests = useFriendStore((state) => state.setPendingRequests);
  const setSentRequests = useFriendStore((state) => state.setSentRequests);
  const setBlockedUsers = useFriendStore((state) => state.setBlockedUsers);

  const friends = useFriendStore((state) => state.friends);
  const pendingRequests = useFriendStore((state) => state.pendingRequests);
  const sentRequests = useFriendStore((state) => state.sentRequests);
  const blockedUsers = useFriendStore((state) => state.blockedUsers);

  const { isLoading: isLoadingFriends, refetch: refetchFriends } = useQuery({
    queryKey: ['friends'],
    queryFn: async () => {
      const data = await friendApi.getFriends();
      setFriends(data);
      return data;
    },
  });

  const { isLoading: isLoadingPending, refetch: refetchPending } = useQuery({
    queryKey: ['friends', 'pending'],
    queryFn: async () => {
      const data = await friendApi.getPendingRequests();
      setPendingRequests(data);
      return data;
    },
  });

  const { isLoading: isLoadingSent, refetch: refetchSent } = useQuery({
    queryKey: ['friends', 'sent'],
    queryFn: async () => {
      const data = await friendApi.getSentRequests();
      setSentRequests(data);
      return data;
    },
  });

  const { isLoading: isLoadingBlocked, refetch: refetchBlocked } = useQuery({
    queryKey: ['friends', 'blocked'],
    queryFn: async () => {
      const data = await friendApi.getBlockedUsers();
      setBlockedUsers(data);
      return data;
    },
  });

  const refetchAll = () => {
    refetchFriends();
    refetchPending();
    refetchSent();
    refetchBlocked();
  };

  return {
    friends,
    pendingRequests,
    sentRequests,
    blockedUsers,
    isLoading: isLoadingFriends || isLoadingPending || isLoadingSent || isLoadingBlocked,
    refetchFriends,
    refetchPending,
    refetchSent,
    refetchBlocked,
    refetchAll,
  };
}
