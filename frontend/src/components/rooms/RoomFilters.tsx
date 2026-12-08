import { Search, Filter } from 'lucide-react';
import type { RoomType } from '../../types';

export type ArchivedFilter = 'all' | 'active' | 'archived';

interface RoomFiltersProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedFilter: 'all' | RoomType;
  onFilterChange: (filter: 'all' | RoomType) => void;
  archivedFilter: ArchivedFilter;
  onArchivedFilterChange: (filter: ArchivedFilter) => void;
}

export function RoomFilters({
  searchQuery,
  onSearchChange,
  selectedFilter,
  onFilterChange,
  archivedFilter,
  onArchivedFilterChange,
}: RoomFiltersProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
        <input
          type="text"
          placeholder="Search rooms or direct-message participants..."
          aria-label="Search rooms"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        />
      </div>
      <div className="flex items-center gap-2">
        <Filter className="w-5 h-5 text-gray-400" />
        <select
          value={selectedFilter}
          aria-label="Room type"
          onChange={(e) => onFilterChange(e.target.value as 'all' | RoomType)}
          className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        >
          <option value="all">All Types</option>
          <option value="DIRECT">Direct</option>
          <option value="GROUP">Group</option>
          <option value="CHANNEL">Channel</option>
        </select>
        <select
          value={archivedFilter}
          aria-label="Archive status"
          onChange={(e) => onArchivedFilterChange(e.target.value as ArchivedFilter)}
          className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
        </select>
      </div>
    </div>
  );
}
