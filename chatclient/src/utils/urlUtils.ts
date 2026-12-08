// URL detection regex - matches http, https, and www URLs
const URL_REGEX = /(?:https?:\/\/|www\.)[^\s<>"\])}]+/gi;

// YouTube patterns
const YOUTUBE_REGEX = /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/;

// X (formerly Twitter) patterns - post/status URLs with ID
const X_POST_REGEX = /(?:twitter\.com|x\.com)\/\w+\/status\/(\d+)/;
// X (formerly Twitter) - any X URL (profiles, posts, etc.)
const X_URL_REGEX = /(?:twitter\.com|x\.com)\/[\w/]+/;

// Facebook patterns - posts, videos, watch, reels
const FACEBOOK_REGEX = /(?:facebook\.com|fb\.watch|fb\.com)\/(?:[\w.]+\/(?:posts|videos|watch|reel)\/[\w-]+|watch\/?\?v=\d+|[\w.]+\/permalink\/\d+|story\.php\?story_fbid=\d+|photo(?:\.php)?\?fbid=\d+)/i;

export interface ParsedUrl {
  url: string;
  type: 'url' | 'email' | 'youtube' | 'x' | 'facebook' | 'image';
  videoId?: string;
  postId?: string;
}

export interface TextSegment {
  type: 'text' | 'url' | 'email';
  content: string;
  parsed?: ParsedUrl;
}

/**
 * Extract all URLs from text
 */
export function extractUrls(text: string): ParsedUrl[] {
  const urls: ParsedUrl[] = [];
  const matches = text.match(URL_REGEX);

  if (matches) {
    for (const match of matches) {
      let url = match;
      // Add https:// if missing
      if (url.startsWith('www.')) {
        url = 'https://' + url;
      }

      // Check for YouTube
      const youtubeMatch = url.match(YOUTUBE_REGEX);
      if (youtubeMatch) {
        urls.push({
          url,
          type: 'youtube',
          videoId: youtubeMatch[1],
        });
        continue;
      }

      // Check for X (formerly Twitter) - first try post URL, then any X URL
      const xPostMatch = url.match(X_POST_REGEX);
      if (xPostMatch) {
        urls.push({
          url,
          type: 'x',
          postId: xPostMatch[1],
        });
        continue;
      }

      // Check for any X URL (profiles, etc.)
      if (X_URL_REGEX.test(url)) {
        urls.push({
          url,
          type: 'x',
          // No postId for non-post URLs
        });
        continue;
      }

      // Check for Facebook
      if (FACEBOOK_REGEX.test(url)) {
        urls.push({
          url,
          type: 'facebook',
        });
        continue;
      }

      // Check for direct image
      if (isImageUrl(url)) {
        urls.push({
          url,
          type: 'image',
        });
        continue;
      }

      // Regular URL
      urls.push({
        url,
        type: 'url',
      });
    }
  }

  return urls;
}

/**
 * Parse text into segments (text + URLs + emails)
 */
export function parseTextWithUrls(text: string): TextSegment[] {
  const segments: TextSegment[] = [];
  let lastIndex = 0;

  // Combined regex for URLs and emails
  const combinedRegex = /(?:https?:\/\/|www\.)[^\s<>"\])}]+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi;

  let match;
  while ((match = combinedRegex.exec(text)) !== null) {
    // Add text before match
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        content: text.slice(lastIndex, match.index),
      });
    }

    const matchedText = match[0];

    // Check if it's an email
    if (matchedText.includes('@') && !matchedText.startsWith('http')) {
      segments.push({
        type: 'email',
        content: matchedText,
      });
    } else {
      // It's a URL
      let url = matchedText;
      if (url.startsWith('www.')) {
        url = 'https://' + url;
      }

      const parsed = extractUrls(matchedText)[0];
      segments.push({
        type: 'url',
        content: matchedText,
        parsed,
      });
    }

    lastIndex = match.index + matchedText.length;
  }

  // Add remaining text
  if (lastIndex < text.length) {
    segments.push({
      type: 'text',
      content: text.slice(lastIndex),
    });
  }

  return segments;
}

// Known image hosting domains
const IMAGE_HOSTING_DOMAINS = [
  'images.unsplash.com',
  'i.imgur.com',
  'i.redd.it',
  'pbs.twimg.com',
  'media.giphy.com',
  'i.giphy.com',
  'cdn.discordapp.com/attachments',
  'media.discordapp.net',
  'i.pinimg.com',
  'upload.wikimedia.org',
  'raw.githubusercontent.com',
];

// Image file extensions
const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.bmp', '.ico'];

/**
 * Check if URL is a direct image link
 */
export function isImageUrl(url: string): boolean {
  try {
    const urlObj = new URL(url.startsWith('www.') ? 'https://' + url : url);
    const pathname = urlObj.pathname.toLowerCase();
    const hostname = urlObj.hostname.toLowerCase();

    // Check if pathname ends with image extension (before query params)
    if (IMAGE_EXTENSIONS.some(ext => pathname.endsWith(ext))) {
      return true;
    }

    // Check for known image hosting domains
    if (IMAGE_HOSTING_DOMAINS.some(domain => hostname.includes(domain) || url.includes(domain))) {
      return true;
    }

    // Check for image format in query params (common for CDNs)
    const format = urlObj.searchParams.get('format') || urlObj.searchParams.get('fm');
    if (format && ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(format.toLowerCase())) {
      return true;
    }

    return false;
  } catch {
    // Fallback to simple extension check if URL parsing fails
    const lower = url.toLowerCase();
    return IMAGE_EXTENSIONS.some(ext => lower.endsWith(ext));
  }
}
