import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster, ToastBar, toast as hotToast } from 'react-hot-toast';
import { AppLayout } from './components/layout/AppLayout';
import { Chat } from './pages/Chat';
import { useAuthStore } from './store/authStore';
import { consumePasswordChangeResult, initAuth, login } from './services/authService';
import { userApi } from './api/userApi';
import { usePresence } from './hooks/usePresence';
import { useUserNotifications } from './hooks/useUserNotifications';
import { useServerSettingsSync } from './hooks/useServerSettingsSync';
import { useWebSocket } from './hooks/useWebSocket';
import { useServiceWorker } from './hooks/useServiceWorker';
import i18n, { changeLanguage, getCurrentLanguage, normalizeLanguage } from './i18n';
import { AppModals } from './components/modals/AppModals';
import { appModalLoaders } from './components/modals/appModalLoaders';
import { loadLiveKit } from './services/livekitLoader';
import { prefetchWhenIdle } from './utils/prefetch';
import { loadRightPanel, loadSearchPanel, loadSummaryPanel } from './components/layout/lazyPanels';
import { useSettingsStore } from './store/settingsStore';
import { LiveLocationProvider } from './contexts/LiveLocationContext';
import { DownloadProvider } from './contexts/DownloadContext';
import { LiveLocationIndicatorWrapper } from './components/location/LiveLocationIndicatorWrapper';
import { CallProvider } from './components/call';
import { SipProvider } from './components/sip';
import { InstallPrompt } from './components/pwa/InstallPrompt';
import { ErrorBoundary } from './components/common/ErrorBoundary';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function App() {
  const { t } = useTranslation();
  const { setUser, setIsAuthenticated, setIsLoading, isLoading } = useAuthStore();
  const fetchClientSettings = useSettingsStore((state) => state.fetchClientSettings);
  const fetchUserSettings = useSettingsStore((state) => state.fetchUserSettings);

  // Initialize WebSocket connection (must be before hooks that depend on it)
  useWebSocket();

  // Initialize presence tracking (heartbeat, activity detection, WebSocket subscription)
  usePresence();

  // Initialize user notifications (nicknames, classifications, room settings via WebSocket)
  useUserNotifications();

  // Server settings: live updates, periodic refresh, document title, message send errors
  useServerSettingsSync();

  // Initialize Service Worker for notifications and audio unlock
  useServiceWorker();

  useEffect(() => {
    const initAuthentication = async () => {
      try {
        // Check if user has a valid session (cookie-based auth)
        const authenticated = await initAuth();
        setIsAuthenticated(authenticated);

        if (authenticated) {
          try {
            const currentUser = await userApi.getCurrentUser();
            setUser(currentUser);

            // The profile's language wins; without one, keep the language already shown (English by default)
            // and save it to the profile
            const userLanguage = currentUser.language ? normalizeLanguage(currentUser.language) : getCurrentLanguage();
            changeLanguage(userLanguage);

            // Back from Keycloak's change-password page (authService.changePassword)
            const passwordChange = consumePasswordChangeResult();
            if (passwordChange === 'success') {
              hotToast.success(i18n.t('passwordChange.success'));
            } else if (passwordChange === 'error') {
              hotToast.error(i18n.t('passwordChange.error'));
            }

            if (currentUser.language !== userLanguage) {
              try {
                await userApi.updateLanguage(userLanguage);
              } catch {
                // Language update failed silently - not critical
              }
            }

            // Fetch client settings and user settings from server
            fetchClientSettings();
            fetchUserSettings();
          } catch {
            // If we can't fetch user, redirect to login
            login();
          }
        } else {
          // Not authenticated, redirect to login
          login();
        }
      } catch {
        setIsAuthenticated(false);
        login();
      } finally {
        setIsLoading(false);
      }
    };

    initAuthentication();
  }, [setUser, setIsAuthenticated, setIsLoading, fetchClientSettings, fetchUserSettings]);

  // Warm the lazy chunks once the app is up: LiveKit first so accepting a call never waits on it
  useEffect(() => {
    if (isLoading) return;
    return prefetchWhenIdle([
      loadLiveKit,
      loadRightPanel,
      loadSearchPanel,
      loadSummaryPanel,
      ...appModalLoaders,
      () => import('./components/chat/ForwardDialog'),
      () => import('./components/chat/EmojiPickerPanel'),
    ]);
  }, [isLoading]);

  // Disable system context menu globally
  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    document.addEventListener('contextmenu', handleContextMenu);
    return () => document.removeEventListener('contextmenu', handleContextMenu);
  }, []);

  if (isLoading) {
    return (
      <div className="h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-brand-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="mt-4 text-sm text-gray-700">{t('common.loading')}</p>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <LiveLocationProvider>
          <DownloadProvider>
            <CallProvider>
              <SipProvider>
                {/* Vite serves the app under base '/webchat/'; without basename every URL would fall through to "*" and be rewritten to "/" */}
                <BrowserRouter basename={import.meta.env.BASE_URL}>
                  <Routes>
                    <Route path="/" element={<AppLayout />}>
                      <Route index element={<Chat />} />
                    </Route>
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </BrowserRouter>
                <AppModals />
                <LiveLocationIndicatorWrapper />
                <InstallPrompt />
              <Toaster
                position="top-right"
                containerStyle={{
                  top: 16,
                  right: 16,
                }}
                toastOptions={{
                  duration: 4000,
                  style: {
                    background: 'rgba(31, 41, 55, 0.95)',
                    backdropFilter: 'blur(12px)',
                    color: '#f3f4f6',
                    borderRadius: '12px',
                    border: '1px solid rgba(75, 85, 99, 0.5)',
                    padding: '12px 16px',
                    boxShadow: '0 10px 40px -10px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.05)',
                    fontSize: '14px',
                    fontWeight: 500,
                    maxWidth: '380px',
                  },
                  success: {
                    iconTheme: {
                      primary: '#22c55e',
                      secondary: '#f0fdf4',
                    },
                    style: {
                      borderLeft: '3px solid #22c55e',
                    },
                  },
                  error: {
                    iconTheme: {
                      primary: '#ef4444',
                      secondary: '#fef2f2',
                    },
                    style: {
                      borderLeft: '3px solid #ef4444',
                    },
                  },
                }}
              >
                {(toastData) => (
                  <ToastBar
                    toast={toastData}
                    style={{
                      ...toastData.style,
                      animation: toastData.visible
                        ? 'toast-enter 0.3s cubic-bezier(0.21, 1.02, 0.73, 1) forwards'
                        : 'toast-exit 0.2s cubic-bezier(0.06, 0.71, 0.55, 1) forwards',
                    }}
                  >
                    {({ icon, message }) => (
                      <div className="flex items-center gap-3">
                        {icon}
                        <div className="flex-1 min-w-0">
                          {message}
                        </div>
                        {toastData.type !== 'loading' && (
                          <button
                            onClick={() => hotToast.dismiss(toastData.id)}
                            className="flex-shrink-0 p-1 rounded-full hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
                          >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        )}
                      </div>
                    )}
                  </ToastBar>
                )}
              </Toaster>
              </SipProvider>
            </CallProvider>
          </DownloadProvider>
        </LiveLocationProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
