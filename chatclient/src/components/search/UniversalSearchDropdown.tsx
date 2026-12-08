import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, Loader2, X } from 'lucide-react';
import { SearchResultGroup } from './SearchResultGroup';
import { searchApi } from '../../api/searchApi';
import { roomApi } from '../../api/roomApi';
import { useChatStore } from '../../store/chatStore';
import { useUIStore } from '../../store/uiStore';
import type {
  UniversalSearchResponse,
  RoomSearchItem,
  ChannelSearchItem,
  FriendSearchItem,
  StrangerSearchItem,
} from '../../types';

interface UniversalSearchDropdownProps {
  placeholder?: string;
  onLocalSearch?: (query: string) => void;
}

export function UniversalSearchDropdown({
  placeholder,
  onLocalSearch,
}: UniversalSearchDropdownProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<UniversalSearchResponse | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceTimerRef = useRef<number | null>(null);

  const setActiveRoom = useChatStore((state) => state.setActiveRoom);
  const addRoom = useChatStore((state) => state.addRoom);
  const rooms = useChatStore((state) => state.rooms);
  const setActiveNavTab = useUIStore((state) => state.setActiveNavTab);
  const setViewProfileUserId = useUIStore((state) => state.setViewProfileUserId);
  const openModalWithOrigin = useUIStore((state) => state.openModalWithOrigin);
  const openFriendsWithQuery = useUIStore((state) => state.openFriendsWithQuery);
  const openAddFriendWithQuery = useUIStore((state) => state.openAddFriendWithQuery);

  // Debounced search
  useEffect(() => {
    // Always update local search (for filtering room list)
    onLocalSearch?.(query);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    const trimmedQuery = query.trim();
    if (trimmedQuery.length < 2) {
      setResults(null);
      setIsOpen(false);
      return;
    }

    setIsLoading(true);
    debounceTimerRef.current = window.setTimeout(async () => {
      try {
        const response = await searchApi.searchContacts(trimmedQuery, 3);
        setResults(response);
        setIsOpen(true);
        setSelectedIndex(-1);
      } catch (error) {
        console.error('Search failed:', error);
        setResults(null);
      } finally {
        setIsLoading(false);
      }
    }, 300);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [query, onLocalSearch]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Calculate total results for keyboard navigation
  const getAllItems = useCallback(() => {
    if (!results) return [];
    const items: Array<{ type: string; item: RoomSearchItem | ChannelSearchItem | FriendSearchItem | StrangerSearchItem }> = [];

    results.rooms.items.forEach((item) => items.push({ type: 'room', item }));
    results.friends.items.forEach((item) => items.push({ type: 'friend', item }));
    results.publicChannels.items.forEach((item) => items.push({ type: 'channel', item }));
    results.strangers.items.forEach((item) => items.push({ type: 'stranger', item }));

    return items;
  }, [results]);

  // Handle item click actions
  const handleItemClick = useCallback(
    async (
      type: string,
      item: RoomSearchItem | ChannelSearchItem | FriendSearchItem | StrangerSearchItem
    ) => {
      setIsOpen(false);
      setQuery('');
      onLocalSearch?.('');

      switch (type) {
        case 'room': {
          const roomItem = item as RoomSearchItem;
          setActiveRoom(roomItem.id);
          setActiveNavTab('chat');
          break;
        }
        case 'friend': {
          const friendItem = item as FriendSearchItem;
          // Find existing direct room or create one
          const existingRoom = rooms.find(
            (room) =>
              room.type === 'DIRECT' &&
              room.participants?.some((p) => p.id === friendItem.friendUserId)
          );
          if (existingRoom) {
            setActiveRoom(existingRoom.id);
          } else {
            try {
              const newRoom = await roomApi.createDirectRoom(friendItem.friendUserId);
              addRoom(newRoom);
              setActiveRoom(newRoom.id);
            } catch (error) {
              console.error('Failed to create direct room:', error);
            }
          }
          setActiveNavTab('chat');
          break;
        }
        case 'channel': {
          const channelItem = item as ChannelSearchItem;
          // Open channel preview modal
          openModalWithOrigin('findChannels', { target: document.body } as unknown as React.MouseEvent);
          // Store the channel ID to highlight/scroll to in the modal
          sessionStorage.setItem('highlightChannelId', channelItem.id.toString());
          break;
        }
        case 'stranger': {
          const strangerItem = item as StrangerSearchItem;
          // Open profile modal
          setViewProfileUserId(strangerItem.id, { clientX: 0, clientY: 0 } as React.MouseEvent);
          break;
        }
      }
    },
    [rooms, setActiveRoom, addRoom, setActiveNavTab, openModalWithOrigin, setViewProfileUserId, onLocalSearch]
  );

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!isOpen || !results) return;

      const allItems = getAllItems();
      const totalItems = allItems.length;

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex((prev) => (prev < totalItems - 1 ? prev + 1 : 0));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex((prev) => (prev > 0 ? prev - 1 : totalItems - 1));
          break;
        case 'Enter':
          e.preventDefault();
          if (selectedIndex >= 0 && selectedIndex < totalItems) {
            const selected = allItems[selectedIndex];
            handleItemClick(selected.type, selected.item);
          }
          break;
        case 'Escape':
          e.preventDefault();
          setIsOpen(false);
          inputRef.current?.blur();
          break;
      }
    },
    [isOpen, results, selectedIndex, getAllItems, handleItemClick]
  );

  const handleClear = () => {
    setQuery('');
    setResults(null);
    setIsOpen(false);
    onLocalSearch?.('');
    inputRef.current?.focus();
  };

  const hasResults = results && (
    results.rooms.items.length > 0 ||
    results.friends.items.length > 0 ||
    results.publicChannels.items.length > 0 ||
    results.strangers.items.length > 0
  );

  const noResults = results && !hasResults;

  // Calculate index offsets for each group
  const indexOffsets = useMemo(() => {
    if (!results) return { rooms: 0, friends: 0, channels: 0, strangers: 0 };

    const roomsOffset = 0;
    const friendsOffset = roomsOffset + results.rooms.items.length;
    const channelsOffset = friendsOffset + results.friends.items.length;
    const strangersOffset = channelsOffset + results.publicChannels.items.length;

    return {
      rooms: roomsOffset,
      friends: friendsOffset,
      channels: channelsOffset,
      strangers: strangersOffset,
    };
  }, [results]);

  return (
    <div ref={containerRef} className="relative flex-1">
      {/* Search Input */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => {
            if (results && query.trim().length >= 2) {
              setIsOpen(true);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder || t('search.placeholder')}
          className="w-full pl-10 pr-10 py-2 bg-gray-100 border border-transparent rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white text-sm"
        />
        {isLoading && (
          <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 animate-spin" />
        )}
        {!isLoading && query && (
          <button
            onClick={handleClear}
            className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 hover:text-gray-600"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-1 bg-white rounded-lg shadow-xl border border-gray-200 max-h-[70vh] overflow-y-auto z-50">
          {noResults ? (
            <div className="px-4 py-8 text-center text-gray-500">
              <p className="text-sm">{t('search.noResults', { query: results.query })}</p>
            </div>
          ) : (
            <>
              {/* Rooms */}
              {results && results.rooms.items.length > 0 && (
                <SearchResultGroup
                  title={t('search.rooms')}
                  type="room"
                  items={results.rooms.items}
                  hasMore={results.rooms.hasMore}
                  total={results.rooms.total}
                  onItemClick={(item) => handleItemClick('room', item)}
                  onSeeMore={() => {
                    // Just close dropdown - the search query already filters the room list via onLocalSearch
                    setIsOpen(false);
                  }}
                  selectedIndex={selectedIndex}
                  indexOffset={indexOffsets.rooms}
                />
              )}

              {/* Friends */}
              {results && results.friends.items.length > 0 && (
                <SearchResultGroup
                  title={t('search.friends')}
                  type="friend"
                  items={results.friends.items}
                  hasMore={results.friends.hasMore}
                  total={results.friends.total}
                  onItemClick={(item) => handleItemClick('friend', item)}
                  onSeeMore={() => {
                    openFriendsWithQuery(query.trim());
                    setIsOpen(false);
                    setQuery('');
                    onLocalSearch?.('');
                  }}
                  selectedIndex={selectedIndex}
                  indexOffset={indexOffsets.friends}
                />
              )}

              {/* Public Channels */}
              {results && results.publicChannels.items.length > 0 && (
                <SearchResultGroup
                  title={t('search.publicChannels')}
                  type="channel"
                  items={results.publicChannels.items}
                  hasMore={results.publicChannels.hasMore}
                  total={results.publicChannels.total}
                  onItemClick={(item) => handleItemClick('channel', item)}
                  onSeeMore={() => {
                    openModalWithOrigin('findChannels', { target: document.body } as unknown as React.MouseEvent);
                    setIsOpen(false);
                    setQuery('');
                    onLocalSearch?.('');
                  }}
                  selectedIndex={selectedIndex}
                  indexOffset={indexOffsets.channels}
                />
              )}

              {/* Strangers */}
              {results && results.strangers.items.length > 0 && (
                <SearchResultGroup
                  title={t('search.people')}
                  type="stranger"
                  items={results.strangers.items}
                  hasMore={results.strangers.hasMore}
                  total={results.strangers.total}
                  onItemClick={(item) => handleItemClick('stranger', item)}
                  onSeeMore={() => {
                    openAddFriendWithQuery(query.trim());
                    setIsOpen(false);
                    setQuery('');
                    onLocalSearch?.('');
                  }}
                  selectedIndex={selectedIndex}
                  indexOffset={indexOffsets.strangers}
                />
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
