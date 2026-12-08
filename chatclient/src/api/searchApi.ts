import apiClient from './axiosConfig';
import type { UniversalSearchResponse, SearchParams, SearchCategory } from '../types';

export const searchApi = {
  /**
   * Universal search across rooms, channels, friends, strangers, messages, and files.
   * @param params - Search parameters
   */
  search: async (params: SearchParams): Promise<UniversalSearchResponse> => {
    const response = await apiClient.get('/search', { params });
    return response.data;
  },

  /**
   * Simple search (backwards compatible) - contacts only.
   * @param query - Search query string
   * @param limit - Maximum results per category (default: 3)
   */
  searchContacts: async (query: string, limit: number = 3): Promise<UniversalSearchResponse> => {
    return searchApi.search({
      q: query,
      categories: 'contacts',
      limit,
    });
  },

  /**
   * Search by specific category.
   * @param query - Search query string
   * @param category - Category to search: all, contacts, messages, files
   * @param limit - Maximum results per contact category (default: 5)
   * @param messageLimit - Maximum message results (default: 20)
   * @param fileLimit - Maximum file results (default: 20)
   */
  searchByCategory: async (
    query: string,
    category: SearchCategory,
    limit: number = 5,
    messageLimit: number = 20,
    fileLimit: number = 20
  ): Promise<UniversalSearchResponse> => {
    return searchApi.search({
      q: query,
      categories: category,
      limit,
      messageLimit,
      fileLimit,
    });
  },

  /**
   * Load more messages.
   * @param query - Search query string
   * @param offset - Offset for pagination
   * @param limit - Number of messages to load (default: 20)
   */
  loadMoreMessages: async (
    query: string,
    offset: number,
    limit: number = 20
  ): Promise<UniversalSearchResponse> => {
    return searchApi.search({
      q: query,
      categories: 'messages',
      messageLimit: limit,
      messageOffset: offset,
    });
  },

  /**
   * Load more files.
   * @param query - Search query string
   * @param offset - Offset for pagination
   * @param limit - Number of files to load (default: 20)
   */
  loadMoreFiles: async (
    query: string,
    offset: number,
    limit: number = 20
  ): Promise<UniversalSearchResponse> => {
    return searchApi.search({
      q: query,
      categories: 'files',
      fileLimit: limit,
      fileOffset: offset,
    });
  },
};
