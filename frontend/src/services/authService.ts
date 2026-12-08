import apiClient from './api';

interface SessionStatus {
  authenticated: boolean;
  expiresAt?: number;
}

let sessionCheckInterval: ReturnType<typeof setInterval> | null = null;

// Empty = same origin (nginx in production, the Vite dev proxy locally), like the chat client
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

/**
 * Check if user is authenticated by calling the session endpoint
 */
export const checkSession = async (): Promise<SessionStatus> => {
  try {
    const response = await apiClient.get<SessionStatus>('/api/auth/session');
    return response.data;
  } catch {
    return { authenticated: false };
  }
};

/**
 * Redirect to login page (backend handles Keycloak redirect)
 */
export const login = (returnUrl?: string): void => {
  const currentUrl = returnUrl || window.location.href;
  window.location.href = `${API_BASE_URL}/api/auth/login?returnUrl=${encodeURIComponent(currentUrl)}`;
};

/**
 * Logout - clears session and optionally redirects to Keycloak logout
 */
export const logout = async (fullLogout: boolean = true): Promise<void> => {
  // Clear session check interval
  if (sessionCheckInterval) {
    clearInterval(sessionCheckInterval);
    sessionCheckInterval = null;
  }

  if (fullLogout) {
    // Full Keycloak logout (SSO logout) - pass current origin to redirect back
    const currentOrigin = window.location.origin;
    window.location.href = `${API_BASE_URL}/api/auth/logout/keycloak?returnUrl=${encodeURIComponent(currentOrigin)}`;
  } else {
    // Clear session cookie only
    try {
      await apiClient.post('/api/auth/logout');
    } catch (error) {
      console.error('Failed to logout:', error);
    }
    // Redirect to login
    login();
  }
};

/**
 * Refresh the session token
 */
export const refreshSession = async (): Promise<boolean> => {
  try {
    const response = await apiClient.post<{ success: boolean; expiresAt?: number }>('/api/auth/refresh');
    return response.data.success;
  } catch {
    return false;
  }
};

/**
 * Set up periodic session refresh
 */
export const setupSessionRefresh = (): void => {
  // Refresh session every 4 minutes (tokens typically expire in 5 minutes)
  if (sessionCheckInterval) {
    clearInterval(sessionCheckInterval);
  }

  sessionCheckInterval = setInterval(async () => {
    const session = await checkSession();
    if (!session.authenticated) {
      // Session expired, redirect to login
      login();
    } else if (session.expiresAt) {
      // Check if token is about to expire (within 2 minutes)
      const timeUntilExpiry = session.expiresAt - Date.now();
      if (timeUntilExpiry < 120000) {
        await refreshSession();
      }
    }
  }, 240000); // 4 minutes
};

/**
 * Initialize authentication - check session and set up refresh
 */
export const initAuth = async (): Promise<boolean> => {
  const session = await checkSession();

  if (session.authenticated) {
    setupSessionRefresh();
    return true;
  }

  return false;
};

/**
 * Get the current session status (for UI purposes)
 */
export const isAuthenticated = async (): Promise<boolean> => {
  const session = await checkSession();
  return session.authenticated;
};
