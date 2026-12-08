import { useAuthStore } from '../store/authStore';

export function useAuth() {
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isLoading = useAuthStore((state) => state.isLoading);
  const logout = useAuthStore((state) => state.logout);
  const hasRole = useAuthStore((state) => state.hasRole);
  const hasAnyRole = useAuthStore((state) => state.hasAnyRole);
  const getHighestRole = useAuthStore((state) => state.getHighestRole);

  return {
    user,
    isAuthenticated,
    isLoading,
    logout,
    hasRole,
    hasAnyRole,
    getHighestRole,
  };
}
