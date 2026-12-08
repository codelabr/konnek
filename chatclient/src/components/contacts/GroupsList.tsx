import { useState, useMemo, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, ChevronDown, ArrowRight, Users, UsersRound, Megaphone } from 'lucide-react';
import { useChatStore } from '../../store/chatStore';
import { useUIStore } from '../../store/uiStore';
import { useAuthStore } from '../../store/authStore';
import { StackedGroupAvatar } from '../common/StackedGroupAvatar';

type SortOption = 'name' | 'recent' | 'members';

export function GroupsList() {
  const { t } = useTranslation();
  const rooms = useChatStore((state) => state.rooms);
  const setActiveRoom = useChatStore((state) => state.setActiveRoom);
  const setActiveNavTab = useUIStore((state) => state.setActiveNavTab);
  const openModalWithOrigin = useUIStore((state) => state.openModalWithOrigin);
  const currentUser = useAuthStore((state) => state.user);

  // Get GROUP and CHANNEL type rooms (communities)
  const communities = useMemo(() => rooms.filter((room) => room.type === 'GROUP' || room.type === 'CHANNEL'), [rooms]);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('name');
  const [showSortMenu, setShowSortMenu] = useState(false);

  const sortMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(event.target as Node)) {
        setShowSortMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredAndSortedCommunities = useMemo(() => {
    let result = [...communities];

    // Filter by search query
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (community) =>
          community.name?.toLowerCase().includes(query) ||
          community.description?.toLowerCase().includes(query)
      );
    }

    // Sort
    switch (sortBy) {
      case 'name':
        result.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        break;
      case 'recent':
        result.sort((a, b) => {
          const aTime = a.lastMessage?.timestamp || a.updatedAt;
          const bTime = b.lastMessage?.timestamp || b.updatedAt;
          return new Date(bTime).getTime() - new Date(aTime).getTime();
        });
        break;
      case 'members':
        result.sort((a, b) => (b.participants?.length || 0) - (a.participants?.length || 0));
        break;
    }

    return result;
  }, [communities, searchQuery, sortBy]);

  const handleOpenCommunity = (roomId: number) => {
    setActiveRoom(roomId);
    setActiveNavTab('chat');
  };

  const handleCreateGroup = (e: React.MouseEvent) => {
    openModalWithOrigin('newGroup', e);
  };

  const handleFindChannels = (e: React.MouseEvent) => {
    openModalWithOrigin('findChannels', e);
  };

  const sortOptions: { value: SortOption; label: string }[] = [
    { value: 'name', label: t('contacts.sortByName') },
    { value: 'recent', label: t('contacts.sortByRecent') },
    { value: 'members', label: t('contacts.sortByMembers') },
  ];

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header with Search and Sort on same row */}
      <div className="px-4 py-4 border-b border-gray-200">
        <div className="flex items-center gap-3">
          {/* Search */}
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('contacts.searchCommunities')}
              className="w-full pl-9 pr-4 py-2 bg-gray-100 border border-transparent rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white text-sm"
            />
          </div>

          {/* Sort dropdown */}
          <div className="relative" ref={sortMenuRef}>
            <button
              onClick={() => setShowSortMenu(!showSortMenu)}
              className="flex items-center gap-1 px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition-colors border border-gray-200"
            >
              {sortOptions.find((o) => o.value === sortBy)?.label}
              <ChevronDown className="w-4 h-4" />
            </button>

            {showSortMenu && (
              <div className="absolute right-0 top-full mt-1 w-40 bg-white rounded-lg shadow-xl border border-gray-200 py-1 z-50">
                {sortOptions.map((option) => (
                  <button
                    key={option.value}
                    onClick={() => {
                      setSortBy(option.value);
                      setShowSortMenu(false);
                    }}
                    className={`w-full px-4 py-2 text-sm text-left hover:bg-gray-50 ${
                      sortBy === option.value ? 'text-gray-900 font-medium' : 'text-gray-600'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Communities List */}
      <div className="flex-1 overflow-y-auto">
        {filteredAndSortedCommunities.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-6">
            {/* Empty state illustration */}
            <div className="w-24 h-24 mb-4 rounded-full bg-brand-50 flex items-center justify-center">
              <UsersRound className="w-12 h-12 text-brand-300" />
            </div>
            <h3 className="text-lg font-medium text-gray-800 mb-2">
              {searchQuery ? t('common.noResults') : t('contacts.noCommunities')}
            </h3>
            <p className="text-sm text-gray-500 mb-4 max-w-xs">
              {searchQuery
                ? t('contacts.noCommunitiesMatchSearch')
                : t('contacts.noCommunitiesDescription')}
            </p>
            {!searchQuery && (
              <div className="flex flex-col items-center gap-2">
                <button
                  onClick={handleCreateGroup}
                  className="px-4 py-2 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-lg transition-colors"
                >
                  {t('contacts.createGroup')}
                </button>
                <button
                  onClick={handleFindChannels}
                  className="text-sm text-brand-600 hover:text-brand-700 hover:underline transition-colors"
                >
                  {t('contacts.orJoinChannel')}
                </button>
              </div>
            )}
          </div>
        ) : (
          filteredAndSortedCommunities.map((community) => (
            <div
              key={community.id}
              className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors group"
            >
              {/* Community Avatar - Stacked style like room list */}
              <StackedGroupAvatar room={community} currentUserId={currentUser?.id} />

              {/* Community Info */}
              <div className="flex-1 min-w-0">
                <p className="font-medium text-gray-800 truncate">{community.name}</p>
                <div className="flex items-center gap-1.5 text-sm text-gray-500">
                  <Users className="w-3.5 h-3.5" />
                  <span>
                    {community.participants?.length || 0} {t('contacts.members')}
                  </span>
                  <span className="text-gray-300">•</span>
                  {community.type === 'CHANNEL' ? (
                    <span className="flex items-center gap-1 text-brand-600">
                      <Megaphone className="w-3 h-3" />
                      {t('contacts.channel')}
                    </span>
                  ) : (
                    <span className="text-gray-500">{t('contacts.privateGroup')}</span>
                  )}
                </div>
              </div>

              {/* Quick Action */}
              <button
                onClick={() => handleOpenCommunity(community.id)}
                className="p-2 rounded-lg text-gray-400 hover:text-brand-600 hover:bg-brand-50 transition-colors opacity-0 group-hover:opacity-100"
                title={t('contacts.openChat')}
              >
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
