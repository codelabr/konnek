import { create } from 'zustand';
import type {
  SearchCategory,
  UniversalSearchResponse,
  MessageSearchItem,
  FileSearchItem,
} from '../types';

// Cache entry for per-tab results
interface TabCache {
  query: string;
  results: UniversalSearchResponse | null;
  messageItems: MessageSearchItem[];
  fileItems: FileSearchItem[];
  messageOffset: number;
  fileOffset: number;
}

interface SearchState {
  // Search input state
  query: string;
  isExpanded: boolean;

  // Active tab
  activeTab: SearchCategory;

  // Results per category
  results: UniversalSearchResponse | null;

  // Per-tab cache for smooth switching
  tabCache: Record<SearchCategory, TabCache | null>;

  // Pagination for messages and files
  messageItems: MessageSearchItem[];
  fileItems: FileSearchItem[];
  messageOffset: number;
  fileOffset: number;

  // Loading states
  isLoading: boolean;
  isLoadingMoreMessages: boolean;
  isLoadingMoreFiles: boolean;

  // Actions
  setQuery: (query: string) => void;
  setExpanded: (expanded: boolean) => void;
  setActiveTab: (tab: SearchCategory) => void;
  setResults: (results: UniversalSearchResponse | null) => void;
  setLoading: (loading: boolean) => void;

  // Append more messages/files
  appendMessages: (messages: MessageSearchItem[], hasMore: boolean) => void;
  appendFiles: (files: FileSearchItem[], hasMore: boolean) => void;
  setLoadingMoreMessages: (loading: boolean) => void;
  setLoadingMoreFiles: (loading: boolean) => void;

  // Cache helpers
  getCachedResults: (tab: SearchCategory, query: string) => TabCache | null;
  cacheCurrentTab: () => void;
  clearCache: () => void;

  // Reset
  reset: () => void;
  closeSearch: () => void;
}

const emptyTabCache: Record<SearchCategory, TabCache | null> = {
  all: null,
  contacts: null,
  messages: null,
  files: null,
};

const initialState = {
  query: '',
  isExpanded: false,
  activeTab: 'all' as SearchCategory,
  results: null,
  tabCache: { ...emptyTabCache },
  messageItems: [] as MessageSearchItem[],
  fileItems: [] as FileSearchItem[],
  messageOffset: 0,
  fileOffset: 0,
  isLoading: false,
  isLoadingMoreMessages: false,
  isLoadingMoreFiles: false,
};

export const useSearchStore = create<SearchState>((set, get) => ({
  ...initialState,

  setQuery: (query) => {
    // Clear cache when query changes
    if (query !== get().query) {
      set({ query, tabCache: { ...emptyTabCache } });
    } else {
      set({ query });
    }
  },

  setExpanded: (isExpanded) => {
    // Restore last active tab from session storage when expanding
    if (isExpanded) {
      const savedTab = sessionStorage.getItem('searchActiveTab');
      if (savedTab && ['all', 'contacts', 'messages', 'files'].includes(savedTab)) {
        set({ isExpanded, activeTab: savedTab as SearchCategory });
        return;
      }
    }
    set({ isExpanded });
  },

  setActiveTab: (activeTab) => {
    const state = get();
    // Cache current tab results before switching
    if (state.results && state.query) {
      const currentCache: TabCache = {
        query: state.query,
        results: state.results,
        messageItems: state.messageItems,
        fileItems: state.fileItems,
        messageOffset: state.messageOffset,
        fileOffset: state.fileOffset,
      };
      set({
        tabCache: {
          ...state.tabCache,
          [state.activeTab]: currentCache,
        },
      });
    }

    // Check if we have cached results for the new tab
    const cached = state.tabCache[activeTab];
    if (cached && cached.query === state.query) {
      // Restore from cache
      set({
        activeTab,
        results: cached.results,
        messageItems: cached.messageItems,
        fileItems: cached.fileItems,
        messageOffset: cached.messageOffset,
        fileOffset: cached.fileOffset,
      });
    } else {
      set({ activeTab });
    }

    // Save to session storage
    sessionStorage.setItem('searchActiveTab', activeTab);
  },

  setResults: (results) => {
    const state = get();
    if (results) {
      const newState = {
        results,
        messageItems: results.messages?.items || [],
        fileItems: results.files?.items || [],
        messageOffset: results.messages?.items?.length || 0,
        fileOffset: results.files?.items?.length || 0,
      };
      // Also cache this result
      const cacheEntry: TabCache = {
        query: state.query,
        ...newState,
      };
      set({
        ...newState,
        tabCache: {
          ...state.tabCache,
          [state.activeTab]: cacheEntry,
        },
      });
    } else {
      set({
        results: null,
        messageItems: [],
        fileItems: [],
        messageOffset: 0,
        fileOffset: 0,
      });
    }
  },

  setLoading: (isLoading) => set({ isLoading }),

  appendMessages: (messages, hasMore) => {
    const current = get().messageItems;
    const results = get().results;
    const state = get();
    const newMessageItems = [...current, ...messages];
    const newOffset = current.length + messages.length;
    const newResults = results ? {
      ...results,
      messages: {
        ...results.messages,
        items: newMessageItems,
        hasMore,
      },
    } : null;

    // Update cache as well
    const cacheEntry: TabCache = {
      query: state.query,
      results: newResults,
      messageItems: newMessageItems,
      fileItems: state.fileItems,
      messageOffset: newOffset,
      fileOffset: state.fileOffset,
    };

    set({
      messageItems: newMessageItems,
      messageOffset: newOffset,
      results: newResults,
      tabCache: {
        ...state.tabCache,
        [state.activeTab]: cacheEntry,
      },
    });
  },

  appendFiles: (files, hasMore) => {
    const current = get().fileItems;
    const results = get().results;
    const state = get();
    const newFileItems = [...current, ...files];
    const newOffset = current.length + files.length;
    const newResults = results ? {
      ...results,
      files: {
        ...results.files,
        items: newFileItems,
        hasMore,
      },
    } : null;

    // Update cache as well
    const cacheEntry: TabCache = {
      query: state.query,
      results: newResults,
      messageItems: state.messageItems,
      fileItems: newFileItems,
      messageOffset: state.messageOffset,
      fileOffset: newOffset,
    };

    set({
      fileItems: newFileItems,
      fileOffset: newOffset,
      results: newResults,
      tabCache: {
        ...state.tabCache,
        [state.activeTab]: cacheEntry,
      },
    });
  },

  setLoadingMoreMessages: (isLoadingMoreMessages) => set({ isLoadingMoreMessages }),
  setLoadingMoreFiles: (isLoadingMoreFiles) => set({ isLoadingMoreFiles }),

  getCachedResults: (tab, query) => {
    const cached = get().tabCache[tab];
    if (cached && cached.query === query) {
      return cached;
    }
    return null;
  },

  cacheCurrentTab: () => {
    const state = get();
    if (state.results && state.query) {
      const cacheEntry: TabCache = {
        query: state.query,
        results: state.results,
        messageItems: state.messageItems,
        fileItems: state.fileItems,
        messageOffset: state.messageOffset,
        fileOffset: state.fileOffset,
      };
      set({
        tabCache: {
          ...state.tabCache,
          [state.activeTab]: cacheEntry,
        },
      });
    }
  },

  clearCache: () => set({ tabCache: { ...emptyTabCache } }),

  reset: () => set(initialState),

  closeSearch: () => set({
    isExpanded: false,
    query: '',
    results: null,
    tabCache: { ...emptyTabCache },
    messageItems: [],
    fileItems: [],
    messageOffset: 0,
    fileOffset: 0,
    isLoading: false,
    isLoadingMoreMessages: false,
    isLoadingMoreFiles: false,
  }),
}));
