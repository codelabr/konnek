import axios from 'axios';

// Empty = same origin (nginx in production, the Vite dev proxy locally), like the chat client
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

/** Absolute URL of an API path, for places the browser loads directly (img/video src, download links). */
export function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

export const ACCOUNT_DISABLED_PATH = '/account-disabled';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true, // Enable cookie transmission for BFF authentication
});

// Response interceptor for handling errors
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    console.error('API error:', error.response?.status, error.response?.data);

    const onAccountDisabledPage = window.location.pathname === ACCOUNT_DISABLED_PATH;

    // Handle 401 errors - session expired (the account-disabled page never starts a new login)
    if (error.response?.status === 401 && !onAccountDisabledPage) {
      // Import dynamically to avoid circular dependency
      import('./authService').then(({ login }) => {
        login();
      });
    }

    // Handle 403 errors - account disabled; no redirect when already there (would reload in a loop)
    if (
      error.response?.status === 403 &&
      error.response?.data?.error === 'account_disabled' &&
      !onAccountDisabledPage
    ) {
      window.location.href = ACCOUNT_DISABLED_PATH;
    }

    return Promise.reject(error);
  }
);

export default apiClient;
