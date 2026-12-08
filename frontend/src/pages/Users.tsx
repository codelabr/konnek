import { keycloakAdminUsersUrl } from '@/config/keycloak';
import { useState } from 'react';
import { useUrlSearchQuery } from '../hooks/useUrlSearchQuery';
import { ExternalLink } from 'lucide-react';
import type { User, UserStatus } from '../types';
import { UserFilters } from '../components/users/UserFilters';
import { UserTable } from '../components/users/UserTable';
import { UserTablePagination } from '../components/users/UserTablePagination';
import { EditUserModal } from '../components/users/EditUserModal';
import { useUsers } from '../hooks/useUsers';
import { useDebounce } from '../hooks/useDebounce';
import { useResettablePage } from '../hooks/useResettablePage';
import { useToast } from '../components/common/ToastContextValue';
import { getServerErrorMessage } from '../utils/apiError';
import { cn } from '../utils/cn';

const SEARCH_DEBOUNCE_MS = 300;

export function Users() {
  const [searchQuery, setSearchQuery] = useUrlSearchQuery();
  const [selectedFilter, setSelectedFilter] = useState<'all' | UserStatus>('all');
  const [togglingUserId, setTogglingUserId] = useState<number | null>(null);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const { showToast } = useToast();

  const search = useDebounce(searchQuery.trim(), SEARCH_DEBOUNCE_MS);
  const status = selectedFilter === 'all' ? undefined : selectedFilter;
  const [page, setPage] = useResettablePage(`${search}|${selectedFilter}`);

  const {
    users,
    usersPage,
    currentUser,
    isLoading,
    isPlaceholderData,
    error,
    invalidateUsers,
    setUserEnabled,
  } = useUsers({ search, status, page });

  // The current page can empty out after a refresh (e.g. users went offline); jump back to the last real page
  if (usersPage && !isPlaceholderData && usersPage.items.length === 0 && page > 0) {
    setPage(Math.max(0, Math.ceil(usersPage.total / usersPage.size) - 1));
  }

  const handleEditUser = (user: User) => {
    setEditingUser(user);
  };

  const handleCloseEditModal = () => {
    setEditingUser(null);
  };

  const handleEditSuccess = () => {
    invalidateUsers();
  };

  const handleToggleEnabled = async (userId: number, enabled: boolean) => {
    if (!enabled) {
      const target = users.find((u) => u.id === userId);
      const name = target?.displayName || target?.username || 'this user';
      const confirmed = window.confirm(
        `Disable ${name}? They are signed out of every open session immediately and cannot sign in until re-enabled.`
      );
      if (!confirmed) return;
    }
    setTogglingUserId(userId);
    try {
      await setUserEnabled({ userId, enabled });
      showToast('success', `User has been ${enabled ? 'enabled' : 'disabled'}`);
    } catch (error) {
      const backendMessage = getServerErrorMessage(error);
      const defaultMessage = `Failed to ${enabled ? 'enable' : 'disable'} user`;
      showToast('error', backendMessage || defaultMessage);
    } finally {
      setTogglingUserId(null);
    }
  };

  if (error) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <p className="text-red-600 font-medium">Failed to load users</p>
          <p className="text-gray-500 text-sm mt-2">{error.message}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold text-gray-900">User Management</h1>
            <p className="text-sm text-gray-600">
              Manage user accounts, roles, and permissions
            </p>
          </div>
          <a
            href={keycloakAdminUsersUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors text-sm font-normal whitespace-nowrap"
          >
            <ExternalLink className="w-4 h-4" />
            Manage in Keycloak
          </a>
        </div>

        {/* Info banner */}
        <div className="bg-blue-50 border border-blue-200 rounded p-3">
          <div className="flex gap-3">
            <div className="flex-shrink-0">
              <svg className="w-5 h-5 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
              </svg>
            </div>
            <div className="flex-1">
              <h3 className="text-sm font-medium text-blue-900">User Authentication via Keycloak</h3>
              <p className="text-sm text-blue-700 mt-1">
                Users are authenticated through Keycloak SSO. To add new users or manage roles, please use the Keycloak Admin Console.
                New users will be automatically created in the database upon their first login.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Users table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-6 border-b border-gray-200 bg-gray-50">
          <UserFilters
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedFilter={selectedFilter}
            onFilterChange={setSelectedFilter}
          />
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <div className="text-center">
              <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
              <p className="mt-4 text-gray-600">Loading users...</p>
            </div>
          </div>
        ) : users.length === 0 ? (
          <div className="flex items-center justify-center py-16">
            <div className="text-center">
              <p className="text-gray-600 font-medium">No users found</p>
              <p className="text-gray-500 text-sm mt-1">
                {searchQuery || selectedFilter !== 'all'
                  ? 'Try adjusting your filters'
                  : 'No users have logged in yet'}
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className={cn('transition-opacity duration-150', isPlaceholderData && 'opacity-60')}>
              <UserTable
                users={users}
                currentUser={currentUser}
                onEdit={handleEditUser}
                onToggleEnabled={handleToggleEnabled}
                isTogglingUser={togglingUserId}
              />
            </div>
            {usersPage && (
              <UserTablePagination
                page={usersPage.page}
                size={usersPage.size}
                total={usersPage.total}
                itemCount={users.length}
                hasMore={usersPage.hasMore}
                onPageChange={setPage}
                disabled={isPlaceholderData}
              />
            )}
          </>
        )}
      </div>

      {/* Edit User Modal */}
      <EditUserModal
        open={editingUser !== null}
        onClose={handleCloseEditModal}
        user={editingUser}
        onSuccess={handleEditSuccess}
        showToast={showToast}
      />
    </div>
  );
}
