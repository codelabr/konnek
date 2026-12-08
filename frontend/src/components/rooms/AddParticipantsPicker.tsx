import { useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { Button } from '../common/Button';
import { useUsers } from '../../hooks/useUsers';
import { useDebounce } from '../../hooks/useDebounce';

const SEARCH_DEBOUNCE_MS = 300;
const PICKER_PAGE_SIZE = 20;

interface AddParticipantsPickerProps {
  /** Users already in the room; they are not offered */
  memberIds: number[];
  /** Resolves true when the users were added */
  onAdd: (userIds: number[]) => Promise<boolean>;
  onCancel: () => void;
  isAdding: boolean;
}

/** Searches users (server-side) and adds the selected enabled ones to the room */
export function AddParticipantsPicker({ memberIds, onAdd, onCancel, isAdding }: AddParticipantsPickerProps) {
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const search = useDebounce(query.trim(), SEARCH_DEBOUNCE_MS);
  const { users, isLoading } = useUsers({ search, size: PICKER_PAGE_SIZE });

  const candidates = users.filter((user) => !memberIds.includes(user.id) && user.enabled !== false);

  const toggle = (userId: number) => {
    setSelectedIds((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]));
  };

  const handleAdd = async () => {
    if (await onAdd(selectedIds)) {
      setSelectedIds([]);
    }
  };

  return (
    <div className="border border-blue-200 bg-blue-50/40 rounded p-3 space-y-3">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search users by name, username or email"
          aria-label="Search users to add"
          className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
          autoFocus
        />
      </div>

      <div className="border border-gray-200 bg-white rounded max-h-56 overflow-y-auto">
        {isLoading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
          </div>
        ) : candidates.length === 0 ? (
          <p className="p-4 text-sm text-gray-500 text-center">
            {search ? 'No matching users who are not already members' : 'No users available to add'}
          </p>
        ) : (
          <div className="divide-y divide-gray-200">
            {candidates.map((user) => (
              <label key={user.id} className="flex items-center gap-3 p-2.5 hover:bg-gray-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(user.id)}
                  onChange={() => toggle(user.id)}
                  className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                  disabled={isAdding}
                />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-gray-900 truncate">{user.displayName}</div>
                  <div className="text-xs text-gray-500 truncate">{user.username}</div>
                </div>
              </label>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-gray-600">{selectedIds.length} selected</span>
        <div className="flex gap-2">
          <Button type="button" variant="default" size="sm" onClick={onCancel} disabled={isAdding}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={handleAdd}
            loading={isAdding}
            disabled={selectedIds.length === 0}
          >
            Add {selectedIds.length > 0 ? selectedIds.length : ''}
          </Button>
        </div>
      </div>
    </div>
  );
}
