import { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, XCircle, Loader2 } from 'lucide-react';
import { searchApi } from '../../api/searchApi';
import { useSearchStore } from '../../store/searchStore';

const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 300;

interface SidebarSearchProps {
  placeholder?: string;
  onLocalSearch?: (query: string) => void;
  isNewButtonVisible: boolean;
  setNewButtonVisible: (visible: boolean) => void;
}

export function SidebarSearch({
  placeholder,
  onLocalSearch,
  isNewButtonVisible: _isNewButtonVisible,
  setNewButtonVisible,
}: SidebarSearchProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const debounceTimerRef = useRef<number | null>(null);

  const {
    query,
    isExpanded,
    activeTab,
    isLoading,
    setQuery,
    setExpanded,
    setResults,
    setLoading,
    closeSearch,
  } = useSearchStore();

  const [localQuery, setLocalQuery] = useState(query);

  // Sync localQuery with store query
  useEffect(() => {
    setLocalQuery(query);
  }, [query]);

  // Handle focus - expand the search
  const handleFocus = () => {
    setExpanded(true);
    setNewButtonVisible(false);
  };

  // Handle clear/close
  const handleClose = () => {
    closeSearch();
    setNewButtonVisible(true);
    onLocalSearch?.('');
    inputRef.current?.blur();
  };

  // Handle input change
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setLocalQuery(value);
    setQuery(value);
    onLocalSearch?.(value);
  };

  // Handle Enter key for immediate search
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      performSearch(localQuery.trim());
    } else if (e.key === 'Escape') {
      handleClose();
    }
  };

  // Perform search (with cache check)
  const performSearch = useCallback(async (searchQuery: string, forceRefresh = false) => {
    if (searchQuery.length < MIN_QUERY_LENGTH) {
      setResults(null);
      return;
    }

    // Check cache first (unless force refresh)
    if (!forceRefresh) {
      const cached = useSearchStore.getState().getCachedResults(activeTab, searchQuery);
      if (cached) {
        // Results already loaded from cache in setActiveTab
        return;
      }
    }

    setLoading(true);
    try {
      // For "all" tab, get limited results from all categories
      // For specific tabs, get more results for that category
      const limit = activeTab === 'all' ? 5 : 10;
      const messageLimit = activeTab === 'all' ? 5 : 20;
      const fileLimit = activeTab === 'all' ? 5 : 20;

      const response = await searchApi.search({
        q: searchQuery,
        categories: activeTab === 'all' ? 'all' : activeTab,
        limit,
        messageLimit,
        fileLimit,
      });
      setResults(response);
    } catch (error) {
      console.error('Search failed:', error);
      setResults(null);
    } finally {
      setLoading(false);
    }
  }, [activeTab, setResults, setLoading]);

  // Debounced search effect
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    const trimmedQuery = localQuery.trim();
    if (trimmedQuery.length < MIN_QUERY_LENGTH) {
      setResults(null);
      return;
    }

    debounceTimerRef.current = window.setTimeout(() => {
      performSearch(trimmedQuery);
    }, DEBOUNCE_MS);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [localQuery, performSearch, setResults]);

  // Re-search when tab changes (only if no cached results)
  useEffect(() => {
    if (isExpanded && localQuery.trim().length >= MIN_QUERY_LENGTH) {
      const cached = useSearchStore.getState().getCachedResults(activeTab, localQuery.trim());
      if (!cached) {
        performSearch(localQuery.trim());
      }
    }
  }, [activeTab, isExpanded, localQuery, performSearch]);

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0">
      {/* Search Input */}
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 z-10" />
      <input
        ref={inputRef}
        type="text"
        value={localQuery}
        onChange={handleInputChange}
        onFocus={handleFocus}
        onKeyDown={handleKeyDown}
        placeholder={placeholder || t('search.placeholder')}
        className="w-full pl-10 pr-10 py-2 bg-gray-100 border border-transparent rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white text-sm"
      />
      {isLoading && (
        <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 animate-spin z-10" />
      )}
      {!isLoading && isExpanded && localQuery && (
        <button
          onClick={() => {
            setLocalQuery('');
            setQuery('');
            setResults(null);
            onLocalSearch?.('');
            inputRef.current?.focus();
          }}
          className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 flex items-center justify-center text-gray-400 hover:text-gray-600 transition-colors z-10"
        >
          <XCircle className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
