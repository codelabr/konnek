import { useState } from 'react';
import { Plus, Loader2, AlertCircle, MessagesSquare } from 'lucide-react';
import type { RoomType } from '../types';
import { RoomFilters, type ArchivedFilter } from '../components/rooms/RoomFilters';
import { RoomGrid } from '../components/rooms/RoomGrid';
import { CreateRoomModal } from '../components/rooms/CreateRoomModal';
import { RoomDetailsModal } from '../components/rooms/RoomDetailsModal';
import { ManageRoomModal } from '../components/rooms/ManageRoomModal';
import { PaginationBar } from '../components/common/PaginationBar';
import { useRooms } from '../hooks/useRooms';
import { useDebounce } from '../hooks/useDebounce';
import { useResettablePage } from '../hooks/useResettablePage';
import { useUrlSearchQuery } from '../hooks/useUrlSearchQuery';
import { cn } from '../utils/cn';

const SEARCH_DEBOUNCE_MS = 300;

const ARCHIVED_PARAM: Record<ArchivedFilter, boolean | undefined> = {
  all: undefined,
  active: false,
  archived: true,
};

export function Rooms() {
  const [searchQuery, setSearchQuery] = useUrlSearchQuery();
  const [selectedFilter, setSelectedFilter] = useState<'all' | RoomType>('all');
  const [archivedFilter, setArchivedFilter] = useState<ArchivedFilter>('all');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [viewRoomId, setViewRoomId] = useState<number | null>(null);
  const [manageRoomId, setManageRoomId] = useState<number | null>(null);

  const search = useDebounce(searchQuery.trim(), SEARCH_DEBOUNCE_MS);
  const type = selectedFilter === 'all' ? undefined : selectedFilter;
  const archived = ARCHIVED_PARAM[archivedFilter];
  const [page, setPage] = useResettablePage(`${search}|${selectedFilter}|${archivedFilter}`);

  const { rooms, roomsPage, isLoading, isPlaceholderData, error } = useRooms({ search, type, archived, page });

  // The current page can empty out after a change (e.g. the last room on it was deleted); go to the last real page
  if (roomsPage && !isPlaceholderData && roomsPage.items.length === 0 && page > 0) {
    setPage(Math.max(0, Math.ceil(roomsPage.total / roomsPage.size) - 1));
  }

  const hasFilters = Boolean(searchQuery) || selectedFilter !== 'all' || archivedFilter !== 'all';

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-gray-900">Room Management</h1>
          <p className="text-sm text-gray-600">
            All chat rooms, channels, and direct messages in the organisation
          </p>
        </div>
        <button
          onClick={() => setIsCreateModalOpen(true)}
          className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors text-sm font-normal"
        >
          <Plus className="w-4 h-4" />
          Create Room
        </button>
      </div>

      {/* Rooms content */}
      <div className="bg-white rounded shadow-sm border border-gray-200 overflow-hidden">
        <div className="p-4 border-b border-gray-200 bg-gray-50">
          <RoomFilters
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedFilter={selectedFilter}
            onFilterChange={setSelectedFilter}
            archivedFilter={archivedFilter}
            onArchivedFilterChange={setArchivedFilter}
          />
        </div>

        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
            <span className="ml-3 text-gray-600">Loading rooms...</span>
          </div>
        )}

        {error && !isLoading && (
          <div className="p-6">
            <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <div>
                <p className="font-medium">Failed to load rooms</p>
                <p className="text-sm mt-1">Please try refreshing the page</p>
              </div>
            </div>
          </div>
        )}

        {!isLoading && !error && rooms.length === 0 && (
          <div className="p-12 text-center">
            <div className="w-16 h-16 mx-auto bg-gray-100 rounded-full flex items-center justify-center mb-4">
              <MessagesSquare className="w-8 h-8 text-gray-400" />
            </div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">No rooms found</h3>
            <p className="text-gray-500 mb-4">
              {hasFilters ? 'Try adjusting your filters' : 'Get started by creating the first room'}
            </p>
            {!hasFilters && (
              <button
                onClick={() => setIsCreateModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                <Plus className="w-5 h-5" />
                Create Room
              </button>
            )}
          </div>
        )}

        {!isLoading && !error && rooms.length > 0 && (
          <>
            <div className={cn('transition-opacity duration-150', isPlaceholderData && 'opacity-60')}>
              <RoomGrid rooms={rooms} onViewRoom={setViewRoomId} onManageRoom={setManageRoomId} />
            </div>
            {roomsPage && (
              <PaginationBar
                page={roomsPage.page}
                size={roomsPage.size}
                total={roomsPage.total}
                itemCount={rooms.length}
                hasMore={roomsPage.hasMore}
                onPageChange={setPage}
                itemLabel="rooms"
                disabled={isPlaceholderData}
                className="px-6 pb-6"
              />
            )}
          </>
        )}
      </div>

      <CreateRoomModal open={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} />

      <RoomDetailsModal
        open={viewRoomId !== null}
        onClose={() => setViewRoomId(null)}
        roomId={viewRoomId}
        onManage={() => setManageRoomId(viewRoomId)}
      />

      <ManageRoomModal
        key={manageRoomId ?? 'none'}
        open={manageRoomId !== null}
        onClose={() => setManageRoomId(null)}
        roomId={manageRoomId}
      />
    </div>
  );
}
