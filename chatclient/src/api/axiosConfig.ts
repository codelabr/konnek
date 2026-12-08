import axios from 'axios';

// Use environment variable for base URL, fallback to relative path for proxy
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

const apiClient = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  headers: {
    'Content-Type': 'application/json',
  },
  // Enable credentials for cookie-based authentication (BFF pattern)
  withCredentials: true,
});

// Export for use in other modules
export const getApiBaseUrl = () => API_BASE_URL;

// No request interceptor needed - cookies are automatically sent with withCredentials: true

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    // Handle 401 Unauthorized - redirect to login
    if (error.response?.status === 401) {
      // Check if this is an auth endpoint to avoid redirect loops
      const isAuthEndpoint = error.config?.url?.includes('/auth/');
      if (!isAuthEndpoint) {
        // Redirect to backend login endpoint
        window.location.href = `${API_BASE_URL}/api/auth/login?returnUrl=${encodeURIComponent(window.location.href)}`;
      }
    }
    return Promise.reject(error);
  }
);

export default apiClient;
