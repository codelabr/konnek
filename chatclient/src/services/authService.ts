import apiClient, { getApiBaseUrl } from '../api/axiosConfig';
import { userApi } from '../api/userApi';
import { websocketService } from './websocketService';

interface SessionStatus {
  authenticated: boolean;
  expiresAt?: number;
}

let sessionCheckInterval: NodeJS.Timeout | null = null;

/**
 * Check if user is authenticated by calling the session endpoint
 */
export const checkSession = async (): Promise<SessionStatus> => {
  try {
    const response = await apiClient.get<SessionStatus>('/auth/session');
    return response.data;
  } catch {
    return { authenticated: false };
  }
};

/**
 * Redirect to login page (backend handles Keycloak redirect)
 */
export const login = (returnUrl?: string): void => {
  const baseUrl = getApiBaseUrl();
  const currentUrl = returnUrl || window.location.href;
  window.location.href = `${baseUrl}/api/auth/login?returnUrl=${encodeURIComponent(currentUrl)}`;
};

/**
 * Open Keycloak's change-password page (backend: Keycloak's UPDATE_PASSWORD action). Keycloak asks for the current
 * password again when the sign-in is old and checks the password policy; afterwards it returns here with
 * `?passwordChange=success|cancelled|error` (read by `consumePasswordChangeResult`). The session stays signed in.
 */
export const changePassword = (language: string): void => {
  const baseUrl = getApiBaseUrl();
  const params = new URLSearchParams({ returnUrl: urlWithoutPasswordChangeResult(), lang: language });
  window.location.href = `${baseUrl}/api/auth/change-password?${params}`;
};

export type PasswordChangeResult = 'success' | 'cancelled' | 'error';

const PASSWORD_CHANGE_PARAM = 'passwordChange';

const urlWithoutPasswordChangeResult = (): string => {
  const url = new URL(window.location.href);
  url.searchParams.delete(PASSWORD_CHANGE_PARAM);
  return url.toString();
};

/** Reads the result of a change-password round trip from the URL once and removes it (no toast again on reload). */
export const consumePasswordChangeResult = (): PasswordChangeResult | null => {
  const value = new URL(window.location.href).searchParams.get(PASSWORD_CHANGE_PARAM);
  if (value === null) return null;
  window.history.replaceState(window.history.state, '', urlWithoutPasswordChangeResult());
  return value === 'success' || value === 'cancelled' || value === 'error' ? value : null;
};

/**
 * Logout - clears session and optionally redirects to Keycloak logout
 */
export const logout = async (fullLogout: boolean = false): Promise<void> => {
  // Clear session check interval
  if (sessionCheckInterval) {
    clearInterval(sessionCheckInterval);
    sessionCheckInterval = null;
  }

  // Disconnect WebSocket immediately
  websocketService.disconnect();

  // Notify backend of logout (fire and forget - don't block redirect)
  userApi.logout().catch(error => {
    console.error('Failed to notify backend of logout:', error);
  });

  if (fullLogout) {
    // Full Keycloak logout (SSO logout) - pass current origin to redirect back
    const baseUrl = getApiBaseUrl();
    const currentOrigin = window.location.origin;
    window.location.href = `${baseUrl}/api/auth/logout/keycloak?returnUrl=${encodeURIComponent(currentOrigin)}`;
  } else {
    // Clear session cookie and redirect immediately
    apiClient.post('/auth/logout').catch(error => {
      console.error('Failed to logout:', error);
    });
    // Redirect to login without waiting
    login();
  }
};

/**
 * Refresh the session token
 */
export const refreshSession = async (): Promise<boolean> => {
  try {
    const response = await apiClient.post<{ success: boolean; expiresAt?: number }>('/auth/refresh');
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
