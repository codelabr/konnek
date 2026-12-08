import { Navigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import type { UserRole } from '../../types';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRole?: UserRole;
  requiredAnyRole?: UserRole[];
}

export function ProtectedRoute({
  children,
  requiredRole,
  requiredAnyRole
}: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, hasRole, hasAnyRole, getHighestRole, user } = useAuth();

  // Wait for user to be loaded (authenticated but no user yet = still loading from API)
  if (isLoading || (isAuthenticated && !user)) {
    return (
      <div className="h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  const highestRole = getHighestRole();

  // If user only has KONNEK_USER role, redirect to access denied
  if (highestRole === 'KONNEK_USER' && !hasAnyRole(['KONNEK_ADMIN', 'KONNEK_MODERATOR'])) {
    return <Navigate to="/access-denied" replace />;
  }

  // Check specific role requirement
  if (requiredRole && !hasRole(requiredRole)) {
    return <Navigate to="/access-denied" replace />;
  }

  // Check if user has any of the required roles
  if (requiredAnyRole && !hasAnyRole(requiredAnyRole)) {
    return <Navigate to="/access-denied" replace />;
  }

  return <>{children}</>;
}
