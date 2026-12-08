import type { User } from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import { cn } from '../../utils/cn';

interface UserTableProps {
  users: User[];
  currentUser?: User | null;
  onEdit?: (user: User) => void;
  onToggleEnabled?: (userId: number, enabled: boolean) => void;
  isTogglingUser?: number | null;
}

/**
 * Check if the current user can edit the target user.
 * Rules:
 * - Admin can edit everyone
 * - Moderator cannot edit admin or other moderators
 * - Moderator can edit regular users
 */
function canEditUser(currentUser: User | null | undefined, targetUser: User): boolean {
  if (!currentUser) return false;

  const isCurrentUserAdmin = currentUser.roles.includes('KONNEK_ADMIN');
  const isTargetUserAdmin = targetUser.roles.includes('KONNEK_ADMIN');
  const isTargetUserModerator = targetUser.roles.includes('KONNEK_MODERATOR');

  // Admin can edit everyone
  if (isCurrentUserAdmin) return true;

  // Moderator cannot edit admin or other moderators
  if (isTargetUserAdmin || isTargetUserModerator) return false;

  // Moderator can edit regular users
  return true;
}

/**
 * Check if the current user can toggle the enabled status of the target user.
 * Rules:
 * - Cannot disable yourself
 * - Admin can enable/disable everyone
 * - Moderator cannot enable/disable admin or other moderators
 */
function canToggleUser(currentUser: User | null | undefined, targetUser: User): boolean {
  if (!currentUser) return false;

  // Rule 1: Cannot disable yourself
  if (currentUser.id === targetUser.id) return false;

  const isCurrentUserAdmin = currentUser.roles.includes('KONNEK_ADMIN');
  const isTargetUserAdmin = targetUser.roles.includes('KONNEK_ADMIN');
  const isTargetUserModerator = targetUser.roles.includes('KONNEK_MODERATOR');

  // Rule 2: Admin can enable/disable everyone
  if (isCurrentUserAdmin) return true;

  // Rule 3: Moderator cannot enable/disable admin or other moderators
  if (isTargetUserAdmin || isTargetUserModerator) return false;

  // Moderator can enable/disable regular users
  return true;
}

function UserAvatar({ user, isEnabled }: { user: User; isEnabled: boolean }) {
  return (
    <div
      className={cn(
        'w-10 h-10 shrink-0 bg-gradient-to-br from-blue-500 to-blue-700 rounded-full flex items-center justify-center text-white font-medium shadow-sm',
        !isEnabled && 'grayscale'
      )}
    >
      {user.displayName?.[0]?.toUpperCase() || user.username?.[0]?.toUpperCase() || 'U'}
    </div>
  );
}

function RoleBadges({ roles }: { roles: User['roles'] }) {
  return (
    <div className="flex gap-1 flex-wrap">
      {roles.map((role) => (
        <span
          key={role}
          className={cn(
            'px-2 py-1 text-xs font-medium rounded',
            role === 'KONNEK_ADMIN'
              ? 'bg-purple-100 text-purple-700'
              : role === 'KONNEK_MODERATOR'
              ? 'bg-blue-100 text-blue-700'
              : 'bg-gray-100 text-gray-700'
          )}
        >
          {role.replace('KONNEK_', '')}
        </span>
      ))}
    </div>
  );
}

interface RowState {
  user: User;
  isEnabled: boolean;
  isToggling: boolean;
  canEdit: boolean;
  canToggle: boolean;
}

interface RowActionsProps extends RowState {
  onEdit?: (user: User) => void;
  onToggleEnabled?: (userId: number, enabled: boolean) => void;
}

function RowActions({ user, isEnabled, isToggling, canEdit, canToggle, onEdit, onToggleEnabled }: RowActionsProps) {
  return (
    <div className="flex items-center gap-2">
      {canEdit && (
        <button
          onClick={() => onEdit?.(user)}
          className="px-2.5 py-1.5 md:py-1 text-xs font-medium text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded transition-colors"
        >
          Edit
        </button>
      )}
      {canToggle && (
        <button
          onClick={() => onToggleEnabled?.(user.id, !isEnabled)}
          disabled={isToggling}
          className={cn(
            'px-2.5 py-1.5 md:py-1 text-xs font-medium rounded transition-colors min-w-[60px]',
            isEnabled
              ? 'text-orange-600 hover:text-orange-800 hover:bg-orange-50'
              : 'text-green-600 hover:text-green-800 hover:bg-green-50',
            isToggling && 'opacity-50 cursor-not-allowed'
          )}
        >
          {isToggling ? '...' : isEnabled ? 'Disable' : 'Enable'}
        </button>
      )}
    </div>
  );
}

const lastSeenFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' });

function lastSeenLabel(user: User): string {
  return user.lastSeen ? lastSeenFormatter.format(new Date(user.lastSeen)) : 'Never';
}

export function UserTable({ users, currentUser, onEdit, onToggleEnabled, isTogglingUser }: UserTableProps) {
  const rows: RowState[] = users.map((user) => ({
    user,
    isEnabled: user.enabled !== false, // Default to true if undefined
    isToggling: isTogglingUser === user.id,
    canEdit: canEditUser(currentUser, user),
    canToggle: canToggleUser(currentUser, user),
  }));

  return (
    <>
      {/* Phones: one card per user (a 6-column table would need sideways scrolling) */}
      <ul className="md:hidden divide-y divide-gray-200 bg-white">
        {rows.map((row) => (
          <li key={row.user.id} className={cn('p-4', !row.isEnabled && 'bg-gray-50 opacity-60')}>
            <div className="flex items-start gap-3">
              <UserAvatar user={row.user} isEnabled={row.isEnabled} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={cn('text-sm font-medium text-gray-900 truncate', !row.isEnabled && 'text-gray-500')}
                  >
                    {row.user.displayName}
                  </div>
                  <StatusBadge status={row.user.status} />
                </div>
                <div className="text-xs text-gray-500 truncate">@{row.user.username}</div>
                {!row.isEnabled && <div className="text-xs text-red-500 font-medium">Disabled</div>}
                <div className="mt-2">
                  <RoleBadges roles={row.user.roles} />
                </div>
                <div className="mt-2 text-xs text-gray-500">Last seen: {lastSeenLabel(row.user)}</div>
                <div className="mt-2 -ml-2.5">
                  <RowActions {...row} onEdit={onEdit} onToggleEnabled={onToggleEnabled} />
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* Tablet and up: table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="px-4 xl:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-[140px]">
                Actions
              </th>
              <th className="px-4 xl:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                User
              </th>
              <th className="hidden xl:table-cell px-4 xl:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Username
              </th>
              <th className="px-4 xl:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Status
              </th>
              <th className="px-4 xl:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Roles
              </th>
              <th className="px-4 xl:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Last Seen
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {rows.map((row) => (
              <tr key={row.user.id} className={cn('hover:bg-gray-50', !row.isEnabled && 'bg-gray-50 opacity-60')}>
                <td className="px-4 xl:px-6 py-4 whitespace-nowrap text-sm font-medium">
                  <RowActions {...row} onEdit={onEdit} onToggleEnabled={onToggleEnabled} />
                </td>
                <td className="px-4 xl:px-6 py-4 whitespace-nowrap">
                  <div className="flex items-center">
                    <UserAvatar user={row.user} isEnabled={row.isEnabled} />
                    <div className="ml-4">
                      <div className={cn('text-sm font-medium text-gray-900', !row.isEnabled && 'text-gray-500')}>
                        {row.user.displayName}
                      </div>
                      {/* The Username column is hidden below xl to keep the table within tablet and small-laptop widths */}
                      <div className="xl:hidden text-xs text-gray-500">@{row.user.username}</div>
                      {!row.isEnabled && <div className="text-xs text-red-500 font-medium">Disabled</div>}
                    </div>
                  </div>
                </td>
                <td className="hidden xl:table-cell px-4 xl:px-6 py-4 whitespace-nowrap">
                  <div className="text-sm text-gray-900">{row.user.username}</div>
                </td>
                <td className="px-4 xl:px-6 py-4 whitespace-nowrap">
                  <StatusBadge status={row.user.status} />
                </td>
                <td className="px-4 xl:px-6 py-4 whitespace-nowrap">
                  <RoleBadges roles={row.user.roles} />
                </td>
                <td className="px-4 xl:px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  {lastSeenLabel(row.user)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
