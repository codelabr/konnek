import { useState, useEffect, useCallback, useRef, useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Search, ChevronDown, Loader2 } from 'lucide-react';
import { useUIStore } from '../../store/uiStore';
import { useChatStore } from '../../store/chatStore';
import { Avatar } from '../common/Avatar';
import { messageApi } from '../../api/messageApi';
import { mentionsToPlainText } from '../../utils/mentions';
import { sanitizeHighlightHtml } from '../../utils/sanitize';
import type { Message } from '../../types/message';

type DateFilter = 'any' | 'today' | 'week' | 'month';

const RESULTS_PER_PAGE = 20;

interface SearchResult {
  message: Message;
  highlight: string;
}

export function SearchPanel() {
  const { t } = useTranslation();
  const closeSearchPanel = useUIStore((state) => state.closeSearchPanel);
  const activeRoomId = useChatStore((state) => state.activeRoomId);
  const rooms = useChatStore((state) => state.rooms);
  const setTargetMessageId = useChatStore((state) => state.setTargetMessageId);
  const activeRoom = rooms.find((r) => r.id === activeRoomId);

  const [keyword, setKeyword] = useState('');
  const [dateFilter, setDateFilter] = useState<DateFilter>('any');
  const [selectedSenderId, setSelectedSenderId] = useState<number | null>(null);
  const [showDateDropdown, setShowDateDropdown] = useState(false);
  const [showSenderDropdown, setShowSenderDropdown] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [isVisible, setIsVisible] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  const dateDropdownRef = useRef<HTMLDivElement>(null);
  const senderDropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const currentKeywordRef = useRef('');

  // Trigger slide-in animation on mount
  useLayoutEffect(() => {
    // Small delay to ensure the initial state is rendered first
    const timer = requestAnimationFrame(() => {
      setIsVisible(true);
    });
    return () => cancelAnimationFrame(timer);
  }, []);

  // Handle close with animation
  const handleClose = useCallback(() => {
    if (isClosing) return; // Prevent double-close
    setIsClosing(true);
    setIsVisible(false);
    // Wait for animation to complete before actually closing
    setTimeout(() => {
      closeSearchPanel();
    }, 300);
  }, [closeSearchPanel, isClosing]);

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dateDropdownRef.current && !dateDropdownRef.current.contains(event.target as Node)) {
        setShowDateDropdown(false);
      }
      if (senderDropdownRef.current && !senderDropdownRef.current.contains(event.target as Node)) {
        setShowSenderDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isGroupOrChannel = activeRoom?.type === 'GROUP' || activeRoom?.type === 'CHANNEL';

  const dateOptions: { value: DateFilter; label: string }[] = [
    { value: 'any', label: t('searchPanel.dateAny') },
    { value: 'today', label: t('searchPanel.dateToday') },
    { value: 'week', label: t('searchPanel.dateWeek') },
    { value: 'month', label: t('searchPanel.dateMonth') },
  ];

  const getDateRange = useCallback((filter: DateFilter): { from?: string; to?: string } => {
    const now = new Date();
    const to = now.toISOString();

    switch (filter) {
      case 'today': {
        const from = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
        return { from, to };
      }
      case 'week': {
        const from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
        return { from, to };
      }
      case 'month': {
        const from = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
        return { from, to };
      }
      default:
        return {};
    }
  }, []);

  const getMessageText = (content: unknown): string => {
    if (!content) return '';
    let text = '';
    if (typeof content === 'string') text = content;
    else if (typeof content === 'object' && 'text' in content && typeof content.text === 'string') text = content.text;
    // Convert mention tokens to readable @displayName format
    return mentionsToPlainText(text);
  };

  /** File name of an attachment, or the names of a gallery's images (media results can match by name) */
  const getFileNames = (content: unknown): string => {
    if (!content || typeof content !== 'object') return '';
    const c = content as { filename?: unknown; images?: unknown };
    if (typeof c.filename === 'string') return c.filename;
    if (Array.isArray(c.images)) {
      return c.images
        .map((image) => (image && typeof image === 'object' ? (image as { filename?: unknown }).filename : undefined))
        .filter((name): name is string => typeof name === 'string' && name.length > 0)
        .join(', ');
    }
    return '';
  };

  const highlightKeyword = (content: unknown, searchKeyword: string): string => {
    const caption = getMessageText(content);
    const fileNames = getFileNames(content);
    const pattern = searchKeyword.trim();
    const regex = pattern ? new RegExp(`(${pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi') : null;
    const mark = (value: string) => (regex ? value.replace(regex, '<mark class="bg-yellow-200">$1</mark>') : value);
    // Show the caption when it matched (or there is no file); otherwise the matching file name
    if (caption && (!fileNames || !regex || caption.toLowerCase().includes(pattern.toLowerCase()))) {
      return mark(caption);
    }
    return fileNames ? `📎 ${mark(fileNames)}` : mark(caption);
  };

  const handleSearch = useCallback(async () => {
    if (!activeRoomId || !keyword.trim()) return;

    setIsSearching(true);
    setHasSearched(true);
    setOffset(0);
    setResults([]);
    currentKeywordRef.current = keyword.trim();

    try {
      const dateRange = getDateRange(dateFilter);
      const response = await messageApi.searchMessages(activeRoomId, {
        keyword: keyword.trim(),
        senderId: selectedSenderId || undefined,
        fromDate: dateRange.from,
        toDate: dateRange.to,
        limit: RESULTS_PER_PAGE,
        offset: 0,
      });

      setResults(
        response.results.map((message: Message) => ({
          message,
          highlight: highlightKeyword(message.content, currentKeywordRef.current),
        }))
      );
      setTotalCount(response.total);
      setHasMore(response.hasMore);
      setOffset(response.results.length);
    } catch (error) {
      console.error('Search failed:', error);
      setResults([]);
      setTotalCount(0);
      setHasMore(false);
    } finally {
      setIsSearching(false);
    }
  }, [activeRoomId, keyword, dateFilter, selectedSenderId, getDateRange]);

  const handleLoadMore = useCallback(async () => {
    if (!activeRoomId || !currentKeywordRef.current || isLoadingMore || !hasMore) return;

    setIsLoadingMore(true);

    try {
      const dateRange = getDateRange(dateFilter);
      const response = await messageApi.searchMessages(activeRoomId, {
        keyword: currentKeywordRef.current,
        senderId: selectedSenderId || undefined,
        fromDate: dateRange.from,
        toDate: dateRange.to,
        limit: RESULTS_PER_PAGE,
        offset: offset,
      });

      const newResults = response.results.map((message: Message) => ({
        message,
        highlight: highlightKeyword(message.content, currentKeywordRef.current),
      }));

      setResults((prev) => [...prev, ...newResults]);
      setHasMore(response.hasMore);
      setOffset((prev) => prev + response.results.length);
    } catch (error) {
      console.error('Load more failed:', error);
    } finally {
      setIsLoadingMore(false);
    }
  }, [activeRoomId, dateFilter, selectedSenderId, offset, hasMore, isLoadingMore, getDateRange]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };

  const handleResultClick = (messageId: number) => {
    setTargetMessageId(messageId);
    handleClose();
  };

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();

    if (isToday) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  return (
    <>
      {/* Backdrop - click to close */}
      <div
        className={`fixed inset-0 z-40 transition-opacity duration-300 ease-out ${
          isVisible ? 'bg-black/20' : 'bg-transparent'
        }`}
        onClick={handleClose}
      />

      {/* Panel */}
      <div
        className={`fixed inset-y-0 right-0 w-[400px] bg-white shadow-2xl z-50 flex flex-col transition-transform duration-300 ease-out ${
          isVisible ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-800">{t('searchPanel.title')}</h2>
          <button
            onClick={handleClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

      {/* Search Input */}
      <div className="p-4 border-b border-gray-200">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            ref={inputRef}
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t('searchPanel.placeholder')}
            className="w-full pl-10 pr-4 py-2 bg-gray-100 border border-transparent rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white text-sm"
          />
        </div>

        {/* Filters */}
        <div className="flex gap-2 mt-3">
          {/* Date Filter */}
          <div className="relative" ref={dateDropdownRef}>
            <button
              onClick={() => setShowDateDropdown(!showDateDropdown)}
              className="flex items-center gap-1 px-3 py-1.5 text-sm text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
            >
              {dateOptions.find((o) => o.value === dateFilter)?.label}
              <ChevronDown className="w-4 h-4" />
            </button>

            {showDateDropdown && (
              <div className="absolute left-0 top-full mt-1 w-36 bg-white rounded-lg shadow-xl border border-gray-200 py-1 z-50">
                {dateOptions.map((option) => (
                  <button
                    key={option.value}
                    onClick={() => {
                      setDateFilter(option.value);
                      setShowDateDropdown(false);
                    }}
                    className={`w-full px-4 py-2 text-sm text-left hover:bg-gray-50 ${
                      dateFilter === option.value ? 'text-gray-900 font-medium' : 'text-gray-600'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Sender Filter - Only for groups/channels */}
          {isGroupOrChannel && activeRoom?.participants && (
            <div className="relative" ref={senderDropdownRef}>
              <button
                onClick={() => setShowSenderDropdown(!showSenderDropdown)}
                className="flex items-center gap-1 px-3 py-1.5 text-sm text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
              >
                {selectedSenderId
                  ? activeRoom.participants.find((p) => p.id === selectedSenderId)?.displayName ||
                    t('searchPanel.sender')
                  : t('searchPanel.anySender')}
                <ChevronDown className="w-4 h-4" />
              </button>

              {showSenderDropdown && (
                <div className="absolute left-0 top-full mt-1 w-48 bg-white rounded-lg shadow-xl border border-gray-200 py-1 z-50 max-h-60 overflow-y-auto">
                  <button
                    onClick={() => {
                      setSelectedSenderId(null);
                      setShowSenderDropdown(false);
                    }}
                    className={`w-full px-4 py-2 text-sm text-left hover:bg-gray-50 ${
                      !selectedSenderId ? 'text-gray-900 font-medium' : 'text-gray-600'
                    }`}
                  >
                    {t('searchPanel.anySender')}
                  </button>
                  {activeRoom.participants.map((participant) => (
                    <button
                      key={participant.id}
                      onClick={() => {
                        setSelectedSenderId(participant.id);
                        setShowSenderDropdown(false);
                      }}
                      className={`w-full flex items-center gap-2 px-4 py-2 text-sm text-left hover:bg-gray-50 ${
                        selectedSenderId === participant.id
                          ? 'text-gray-900 font-medium'
                          : 'text-gray-600'
                      }`}
                    >
                      <Avatar
                        src={participant.avatarUrl}
                        alt={participant.displayName || participant.username || ''}
                        size="sm"
                      />
                      <span className="truncate">
                        {participant.displayName || participant.username}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Total Count */}
        {hasSearched && totalCount > 0 && (
          <div className="mt-3 text-sm text-gray-600">
            {t('searchPanel.foundMessages', { count: totalCount })}
          </div>
        )}
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto relative">
        {/* Loading Overlay */}
        {(isSearching || isLoadingMore) && (
          <div className="absolute inset-0 bg-white/80 flex items-center justify-center z-10">
            <div className="flex flex-col items-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-gray-500" />
              <span className="text-sm text-gray-500">{t('common.searching')}</span>
            </div>
          </div>
        )}

        {hasSearched && !isSearching && results.length === 0 ? (
          <div className="flex items-center justify-center h-32 text-gray-500">
            {t('common.noResults')}
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {results.map((result) => (
              <button
                key={result.message.id}
                onClick={() => handleResultClick(result.message.id)}
                className="w-full p-4 text-left hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-start gap-3">
                  <Avatar
                    src={result.message.sender.avatarUrl}
                    alt={result.message.sender.displayName || ''}
                    size="sm"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-gray-800 text-sm truncate">
                        {result.message.sender.displayName || result.message.sender.username}
                      </span>
                      <span className="text-xs text-gray-400 flex-shrink-0">
                        {formatTime(result.message.timestamp)}
                      </span>
                    </div>
                    <p
                      className="text-sm text-gray-600 line-clamp-2 mt-0.5"
                      dangerouslySetInnerHTML={{ __html: sanitizeHighlightHtml(result.highlight) }}
                    />
                  </div>
                </div>
              </button>
            ))}

            {/* Load More / No More Results */}
            {hasSearched && results.length > 0 && (
              <div className="py-4 text-center">
                {hasMore ? (
                  <button
                    onClick={handleLoadMore}
                    disabled={isLoadingMore}
                    className="text-sm text-gray-500 hover:text-gray-700 hover:underline transition-colors"
                  >
                    {t('searchPanel.loadMore')}
                  </button>
                ) : (
                  <span className="text-sm text-gray-400">
                    {t('searchPanel.noMoreResults')}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      </div>
    </>
  );
}
