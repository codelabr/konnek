import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MainLayout } from './components/layout/MainLayout';
import { Dashboard } from './pages/Dashboard';
import { Users } from './pages/Users';
import { Rooms } from './pages/Rooms';
import { MediaLibrary } from './pages/MediaLibrary';
import { Analytics } from './pages/Analytics';
import { Settings } from './pages/Settings';
import { AccessDenied } from './pages/AccessDenied';
import { AccountDisabled } from './pages/AccountDisabled';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { ToastProvider } from './components/common/Toast';
import { useAuthStore } from './store/authStore';
import { initAuth, login } from './services/authService';
import { userService } from './services/userService';
import { ACCOUNT_DISABLED_PATH } from './services/api';
import { useHeartbeat } from './hooks/useHeartbeat';
import { getHttpStatus, getServerErrorCode, getServerErrorMessage } from './utils/apiError';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function App() {
  // A disabled account must not start a login, session refresh or heartbeat (each would bounce back here)
  if (window.location.pathname === ACCOUNT_DISABLED_PATH) {
    return <AccountDisabled />;
  }
  return <AuthenticatedApp />;
}

function AuthenticatedApp() {
  const { setUser, setIsAuthenticated, setIsLoading, isLoading } = useAuthStore();
  // Set when /api/users/me fails for a reason other than 403; the retry button bumps `attempt`
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // Send periodic heartbeats to update user status
  useHeartbeat();

  useEffect(() => {
    let cancelled = false;

    const initAuthentication = async () => {
      try {
        const authenticated = await initAuth();
        if (cancelled) return;

        if (!authenticated) {
          login();
          return;
        }

        setIsAuthenticated(true);

        try {
          const currentUser = await userService.getCurrentUser();
          if (cancelled) return;
          setUser(currentUser);
        } catch (userError) {
          if (cancelled) return;
          if (getHttpStatus(userError) === 403) {
            if (getServerErrorCode(userError) === 'account_disabled') {
              // The API interceptor is already redirecting to the account-disabled page
              return;
            }
            setUser({
              id: 0,
              username: 'Unknown User',
              displayName: 'Unknown User',
              roles: ['KONNEK_USER'],
              status: 'ONLINE',
              lastSeen: new Date().toISOString()
            });
          } else if (getHttpStatus(userError) !== 401) {
            // 401 is handled by the interceptor (login redirect); anything else gets a retry screen
            setLoadError(getServerErrorMessage(userError) ?? 'The server could not be reached.');
          }
        }
      } catch {
        if (!cancelled) setIsAuthenticated(false);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    initAuthentication();
    return () => {
      cancelled = true;
    };
  }, [setUser, setIsAuthenticated, setIsLoading, attempt]);

  const handleRetry = () => {
    setLoadError(null);
    setIsLoading(true);
    setAttempt((value) => value + 1);
  };

  if (loadError) {
    return (
      <div className="h-screen flex items-center justify-center bg-neutral-100 px-4">
        <div className="max-w-sm w-full bg-white border border-neutral-300 rounded-lg p-6 text-center" role="alert">
          <h1 className="text-lg font-semibold text-neutral-900">Could not load your account</h1>
          <p className="mt-2 text-sm text-neutral-600">{loadError}</p>
          <button
            type="button"
            onClick={handleRetry}
            className="mt-5 px-4 py-2 bg-primary-500 text-white rounded text-sm font-medium hover:bg-primary-600 transition-colors duration-150"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="h-screen flex items-center justify-center bg-neutral-100">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-primary-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="mt-4 text-sm text-neutral-700">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            {/* Access Denied page - accessible to all authenticated users */}
            <Route path="/access-denied" element={<AccessDenied />} />

            {/* Protected routes */}
            <Route
              path="/"
              element={
                <ProtectedRoute requiredAnyRole={['KONNEK_ADMIN', 'KONNEK_MODERATOR']}>
                  <MainLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Dashboard />} />
              <Route path="users" element={<Users />} />
              <Route path="rooms" element={<Rooms />} />
              <Route path="media" element={<MediaLibrary />} />
              <Route path="analytics" element={<Analytics />} />

              {/* Settings - ADMIN only */}
              <Route
                path="settings"
                element={
                  <ProtectedRoute requiredRole="KONNEK_ADMIN">
                    <Settings />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

export default App;
