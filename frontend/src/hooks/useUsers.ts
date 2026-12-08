import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { userService } from '../services/userService';
import type { UserListParams } from '../types';

export const DEFAULT_USER_PAGE_SIZE = 25;

const USERS_KEY = ['users'] as const;

export function useUsers({ search = '', status, page = 0, size = DEFAULT_USER_PAGE_SIZE }: UserListParams = {}) {
  const queryClient = useQueryClient();

  const {
    data: usersPage,
    isLoading,
    isFetching,
    isPlaceholderData,
    error,
  } = useQuery({
    queryKey: [...USERS_KEY, 'list', { search, status, page, size }],
    queryFn: () => userService.getUsers({ search, status, page, size }),
    placeholderData: keepPreviousData,
  });

  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: userService.getCurrentUser,
  });

  // Prefix match: refreshes every cached page/filter combination, refetching only the visible one
  const invalidateUsers = () => queryClient.invalidateQueries({ queryKey: USERS_KEY });

  const setUserEnabledMutation = useMutation({
    mutationFn: ({ userId, enabled }: { userId: number; enabled: boolean }) =>
      userService.setUserEnabled(userId, enabled),
    onSuccess: invalidateUsers,
  });

  return {
    users: usersPage?.items ?? [],
    usersPage,
    currentUser,
    isLoading,
    isFetching,
    isPlaceholderData,
    error,
    invalidateUsers,
    setUserEnabled: setUserEnabledMutation.mutateAsync,
  };
}
