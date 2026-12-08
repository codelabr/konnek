import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldError24Filled, SignOut24Regular } from '@fluentui/react-icons';
import { useAuth } from '@/hooks/useAuth';
import { logout } from '@/services/authService';

export function AccessDenied() {
  const { user, hasAnyRole, logout: authLogout } = useAuth();
  const navigate = useNavigate();

  // Auto-redirect admins/moderators away from access-denied page
  useEffect(() => {
    if (user && hasAnyRole(['KONNEK_ADMIN', 'KONNEK_MODERATOR'])) {
      navigate('/', { replace: true });
    }
  }, [user, hasAnyRole, navigate]);

  const handleLogout = () => {
    // Clear auth store state first
    authLogout();
    // Then trigger BFF logout (redirects to Keycloak SSO logout)
    logout(true);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="max-w-md w-full bg-white rounded-lg shadow-sm border border-gray-200 p-8">
        <div className="text-center">
          {/* Icon */}
          <div className="flex justify-center mb-6">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center">
              <ShieldError24Filled className="w-8 h-8 text-red-600" />
            </div>
          </div>

          {/* Heading */}
          <h1 className="text-2xl font-semibold text-gray-900 mb-2">
            Access Restricted
          </h1>

          {/* Message */}
          <p className="text-gray-600 mb-6">
            Your account has limited permissions. Please contact your administrator to
            request access to the chat application.
          </p>

          {/* Current Role Info */}
          {user && (
            <div className="bg-gray-50 rounded-lg p-4 mb-6">
              <p className="text-sm text-gray-500 mb-1">Current Roles</p>
              <div className="flex flex-wrap gap-1 mb-3">
                {user.roles && user.roles.length > 0 ? (
                  user.roles.map((role) => (
                    <span
                      key={role}
                      className="px-2 py-1 text-xs font-medium rounded bg-purple-100 text-purple-700"
                    >
                      {role.replace('KONNEK_', '')}
                    </span>
                  ))
                ) : (
                  <p className="text-sm text-gray-900">No roles assigned</p>
                )}
              </div>
              {user.username && (
                <>
                  <p className="text-sm text-gray-500 mb-1">Username</p>
                  <p className="text-sm font-medium text-gray-900">{user.username}</p>
                </>
              )}
            </div>
          )}

          {/* Contact Information */}
          <div className="bg-blue-50 rounded-lg p-4 mb-6">
            <p className="text-sm text-gray-700 mb-2">
              <span className="font-medium">Need access?</span>
            </p>
            <p className="text-sm text-gray-600">
              Contact your system administrator to request role elevation.
            </p>
          </div>

          {/* Logout Button */}
          <button
            onClick={handleLogout}
            className="w-full px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center justify-center gap-2 font-medium"
          >
            <SignOut24Regular className="w-5 h-5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
