import DOMPurify from 'dompurify';

/**
 * Sanitize search highlight HTML (only allows mark/span tags)
 */
export function sanitizeHighlightHtml(dirty: string): string {
  return DOMPurify.sanitize(dirty, {
    ALLOWED_TAGS: ['mark', 'span', 'b', 'strong'],
    ALLOWED_ATTR: ['class'],
  });
}

/**
 * Validate and sanitize a URL
 * Returns null if the URL is invalid or potentially malicious
 */
export function sanitizeUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    // Only allow http, https protocols
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}
