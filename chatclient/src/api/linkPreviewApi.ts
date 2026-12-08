import axios from 'axios';
import { getApiBaseUrl } from './axiosConfig';

export interface LinkMetadata {
  url: string;
  domain: string;
  type: string;
  title?: string;
  description?: string;
  imageUrl?: string;
  siteName?: string;
  favicon?: string;
  videoId?: string;
  tweetId?: string;
  embedUrl?: string;
  thumbnailUrl?: string;
  error?: string;
}

interface CacheEntry {
  data: LinkMetadata;
  timestamp: number;
}

// Security: Bounded cache with TTL and max size
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_CACHE_SIZE = 100;

const previewCache = new Map<string, CacheEntry>();

/**
 * Security: Validate URL before making requests
 * Blocks javascript:, data:, and other dangerous protocols
 */
function isUrlSafe(url: string): boolean {
  try {
    const urlObj = new URL(url.startsWith('www.') ? 'https://' + url : url);
    const protocol = urlObj.protocol.toLowerCase();

    // Only allow http and https protocols
    if (protocol !== 'http:' && protocol !== 'https:') {
      console.warn('Blocked unsafe URL protocol:', protocol);
      return false;
    }

    // Block localhost and private IPs (client-side defense in depth)
    const hostname = urlObj.hostname.toLowerCase();
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0' ||
      hostname.startsWith('192.168.') ||
      hostname.startsWith('10.') ||
      hostname.startsWith('172.16.') ||
      hostname === '169.254.169.254'
    ) {
      console.warn('Blocked internal URL:', hostname);
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Evict expired and overflow entries from cache
 */
function cleanupCache(): void {
  const now = Date.now();

  // Remove expired entries
  for (const [key, entry] of previewCache.entries()) {
    if (now - entry.timestamp > CACHE_TTL_MS) {
      previewCache.delete(key);
    }
  }

  // If still over max size, remove oldest entries
  if (previewCache.size > MAX_CACHE_SIZE) {
    const entries = Array.from(previewCache.entries())
      .sort((a, b) => a[1].timestamp - b[1].timestamp);

    const toRemove = entries.slice(0, previewCache.size - MAX_CACHE_SIZE);
    for (const [key] of toRemove) {
      previewCache.delete(key);
    }
  }
}

export const linkPreviewApi = {
  fetchPreview: async (url: string): Promise<LinkMetadata> => {
    // Security: Validate URL before fetching
    if (!isUrlSafe(url)) {
      return {
        url,
        domain: getDomainFromUrl(url),
        type: 'website',
        error: 'URL not allowed',
      };
    }

    // Check cache first (with TTL validation)
    const cached = previewCache.get(url);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return cached.data;
    }

    try {
      const response = await axios.get<LinkMetadata>(
        `${getApiBaseUrl()}/api/link-preview`,
        {
          params: { url },
          withCredentials: true,
          timeout: 10000,
        }
      );

      const metadata = response.data;

      // Clean up cache periodically
      cleanupCache();

      // Cache the result
      previewCache.set(url, {
        data: metadata,
        timestamp: Date.now(),
      });

      return metadata;
    } catch (error) {
      console.error('Failed to fetch link preview:', error);

      // Return minimal metadata on error
      const fallback: LinkMetadata = {
        url,
        domain: getDomainFromUrl(url),
        type: 'website',
        error: 'Failed to fetch preview',
      };

      return fallback;
    }
  },

  clearCache: () => {
    previewCache.clear();
  },

  getCacheSize: () => {
    return previewCache.size;
  },
};

function getDomainFromUrl(url: string): string {
  try {
    const urlObj = new URL(url.startsWith('www.') ? 'https://' + url : url);
    return urlObj.hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
