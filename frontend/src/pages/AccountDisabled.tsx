import { ShieldError24Filled, SignOut24Regular } from '@fluentui/react-icons';
import { logout } from '@/services/authService';

/**
 * Rendered outside the authenticated app shell: no session check, login redirect or heartbeat runs here.
 * Signing out goes through /api/auth/logout/keycloak (clears the session cookie and the Keycloak SSO session).
 */
export function AccountDisabled() {
  const handleLogout = () => {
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
            Account Disabled
          </h1>

          {/* Message */}
          <p className="text-gray-600 mb-6">
            Your account has been disabled by an administrator. You cannot access
            the application until your account is re-enabled.
          </p>

          {/* Contact Information */}
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6">
            <p className="text-sm text-amber-800 mb-2">
              <span className="font-medium">Need help?</span>
            </p>
            <p className="text-sm text-amber-700">
              Please contact your system administrator to request account reactivation.
            </p>
          </div>

          {/* Sign Out Button */}
          <button
            onClick={handleLogout}
            className="w-full px-4 py-2.5 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors flex items-center justify-center gap-2 font-medium"
          >
            <SignOut24Regular className="w-5 h-5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
