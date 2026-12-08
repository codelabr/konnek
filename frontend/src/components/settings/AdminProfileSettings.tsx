import { Person24Regular, Mail24Regular, Calendar24Regular, Key24Regular } from '@fluentui/react-icons';
import { useAdminProfile } from '@/hooks/useSettings';
import { formatDistanceToNow } from 'date-fns';

export default function AdminProfileSettings() {
  const { data: profile, isLoading } = useAdminProfile();

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-32 bg-surface-secondary rounded-lg"></div>
          <div className="h-48 bg-surface-secondary rounded-lg"></div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="p-6">
        <div className="text-center py-12 text-text-secondary">
          Unable to load profile information
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-lg font-semibold text-text-primary">Admin Profile</h2>
        <p className="text-sm text-text-secondary mt-1">
          View your administrator account information
        </p>
      </div>

      {/* Profile Card */}
      <div className="bg-surface-base border border-stroke-default rounded-lg p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row items-start gap-4">
          {/* Avatar */}
          <div className="flex-shrink-0">
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.displayName}
                className="w-20 h-20 rounded-full object-cover border-2 border-stroke-default"
              />
            ) : (
              <div className="w-20 h-20 rounded-full bg-accent-primary/10 flex items-center justify-center border-2 border-accent-primary/20">
                <Person24Regular className="text-accent-primary text-3xl" />
              </div>
            )}
          </div>

          {/* Profile Info */}
          <div className="flex-1 min-w-0 w-full">
            <h3 className="text-xl font-semibold text-text-primary">
              {profile.displayName}
            </h3>
            {profile.role && (
              <div className="mt-1 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-accent-primary/10 text-accent-primary">
                {profile.role}
              </div>
            )}

            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Email */}
              <div className="flex items-center gap-3">
                <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-surface-secondary flex items-center justify-center">
                  <Mail24Regular className="text-text-secondary" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-text-tertiary">Email Address</div>
                  <div className="text-sm font-medium text-text-primary break-all">{profile.email || 'Not set'}</div>
                </div>
              </div>

              {/* Username */}
              <div className="flex items-center gap-3">
                <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-surface-secondary flex items-center justify-center">
                  <Person24Regular className="text-text-secondary" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-text-tertiary">Username</div>
                  <div className="text-sm font-medium text-text-primary break-all">{profile.username}</div>
                </div>
              </div>

              {/* Sign-in time of the current session */}
              {profile.signedInAt && (
                <div className="flex items-center gap-3">
                  <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-surface-secondary flex items-center justify-center">
                    <Calendar24Regular className="text-text-secondary" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-text-tertiary">Signed In</div>
                    <div
                      className="text-sm font-medium text-text-primary"
                      title={new Date(profile.signedInAt).toLocaleString()}
                    >
                      {formatDistanceToNow(new Date(profile.signedInAt), { addSuffix: true })}
                    </div>
                  </div>
                </div>
              )}

              {/* Keycloak ID */}
              <div className="flex items-center gap-3">
                <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-surface-secondary flex items-center justify-center">
                  <Key24Regular className="text-text-secondary" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-text-tertiary">Keycloak ID</div>
                  <div className="text-xs font-medium text-text-primary font-mono break-all">
                    {profile.keycloakId}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Info Notice */}
      <div className="bg-surface-secondary border border-stroke-default rounded-lg p-4">
        <div className="flex gap-3">
          <div className="flex-shrink-0 w-5 h-5 rounded-full bg-accent-primary/10 flex items-center justify-center">
            <span className="text-accent-primary text-xs">i</span>
          </div>
          <div className="flex-1">
            <h4 className="text-sm font-medium text-text-primary">About Your Profile</h4>
            <p className="text-sm text-text-secondary mt-1">
              Your sign-in account (password, one-time password and roles) is managed in Keycloak, not in
              this portal. Roles are read from your Keycloak session each time you sign in.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
