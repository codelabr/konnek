import { create } from 'zustand';
import type { User, UserRole } from '../types';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setUser: (user: User | null) => void;
  setIsAuthenticated: (isAuthenticated: boolean) => void;
  setIsLoading: (isLoading: boolean) => void;
  logout: () => void;
  hasRole: (role: UserRole) => boolean;
  hasAnyRole: (roles: UserRole[]) => boolean;
  getHighestRole: () => UserRole | null;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,

  setUser: (user) => set({ user }),
  setIsAuthenticated: (isAuthenticated) => set({ isAuthenticated }),
  setIsLoading: (isLoading) => set({ isLoading }),

  logout: () => {
    // With cookie-based auth, no need to clear localStorage
    // Logout is handled by the auth service which clears the HttpOnly cookie
    set({ user: null, isAuthenticated: false, isLoading: false });
  },
  
  hasRole: (role: UserRole) => {
    const { user } = get();
    return user?.roles?.includes(role) ?? false;
  },
  
  hasAnyRole: (roles: UserRole[]) => {
    const { user } = get();
    return roles.some((role) => user?.roles?.includes(role)) ?? false;
  },
  
  getHighestRole: () => {
    const { user } = get();
    if (!user || !user.roles || user.roles.length === 0) return null;
    
    if (user.roles.includes('KONNEK_ADMIN')) return 'KONNEK_ADMIN';
    if (user.roles.includes('KONNEK_MODERATOR')) return 'KONNEK_MODERATOR';
    if (user.roles.includes('KONNEK_USER')) return 'KONNEK_USER';
    return null;
  },
}));
