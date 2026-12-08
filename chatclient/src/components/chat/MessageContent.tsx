import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link2 } from 'lucide-react';
import { parseTextWithUrls, extractUrls, type ParsedUrl } from '../../utils/urlUtils';
import { analyzeEmojiContent } from '../../utils/emojiUtils';
import { MentionCapsule } from './MentionCapsule';
import { parseMentions } from '../../utils/mentions';
import { LinkPreview } from './LinkPreview';
import { YouTubeEmbed } from './YouTubeEmbed';
import { XEmbed } from './XEmbed';
import { FacebookEmbed } from './FacebookEmbed';
import { ImagePreviewEmbed } from './ImagePreviewEmbed';

/**
 * Smart truncation for URLs - shows domain prominently with truncated path
 */
function formatUrlForDisplay(urlString: string, maxLength: number = 40): string {
  try {
    const url = new URL(urlString);
    const domain = url.hostname.replace(/^www\./, '');
    const pathAndQuery = url.pathname + url.search + url.hash;

    // If just domain or very short, return as-is
    if (pathAndQuery === '/' || pathAndQuery === '') {
      return domain;
    }

    const fullDisplay = domain + pathAndQuery;

    // If within limit, show full URL
    if (fullDisplay.length <= maxLength) {
      return fullDisplay;
    }

    // Calculate how much space we have for the path
    const availableForPath = maxLength - domain.length - 3; // 3 for "..."

    if (availableForPath <= 5) {
      // Not enough space for meaningful path, just show domain with indicator
      return domain + '/...';
    }

    // Show beginning of path with ellipsis
    const truncatedPath = pathAndQuery.substring(0, availableForPath) + '...';
    return domain + truncatedPath;
  } catch {
    // If URL parsing fails, do simple truncation
    if (urlString.length <= maxLength) {
      return urlString;
    }
    return urlString.substring(0, maxLength - 3) + '...';
  }
}

interface MessageContentProps {
  text: string;
  isSent: boolean;
  onMentionClick?: (userId: number) => void;
  fontSizeClass?: string;
  showLinkPreviews?: boolean;
}

// Maximum visible lines when collapsed
const MAX_VISIBLE_LINES = 5;
// Line height in pixels (matches leading-relaxed with text-base)
const LINE_HEIGHT = 24;
// Max height = 5 lines * line height
const MAX_HEIGHT = MAX_VISIBLE_LINES * LINE_HEIGHT;

export const MessageContent: React.FC<MessageContentProps> = ({
  text,
  isSent,
  onMentionClick,
  fontSizeClass = 'text-base leading-relaxed',
  showLinkPreviews = true,
}) => {
  const { t } = useTranslation();
  const [isExpanded, setIsExpanded] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const contentRef = useRef<HTMLParagraphElement>(null);

  // First parse mentions, then parse URLs within text segments
  const mentionSegments = useMemo(() => parseMentions(text), [text]);
  const urls = extractUrls(text);

  // Analyze emoji content for dynamic sizing
  const emojiInfo = useMemo(() => analyzeEmojiContent(text), [text]);

  // Get unique URLs for previews (only first of each type)
  const previewUrls = getUniquePreviewUrls(urls);

  // Check if content overflows
  const checkOverflow = useCallback(() => {
    if (contentRef.current) {
      const { scrollHeight } = contentRef.current;
      setIsOverflowing(scrollHeight > MAX_HEIGHT);
    }
  }, []);

  // Check overflow on mount and when text changes
  useEffect(() => {
    checkOverflow();
    // Also check after a short delay for fonts to load
    const timeout = setTimeout(checkOverflow, 100);
    return () => clearTimeout(timeout);
  }, [text, checkOverflow]);

  // Check overflow on window resize
  useEffect(() => {
    window.addEventListener('resize', checkOverflow);
    return () => window.removeEventListener('resize', checkOverflow);
  }, [checkOverflow]);

  const handleToggleExpand = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsExpanded(!isExpanded);
  };

  const shouldShowCollapsed = isOverflowing && !isExpanded;

  return (
    <div>
      {/* Render text with inline links */}
      <div className="relative">
        <p
          ref={contentRef}
          className={`${emojiInfo.isEmojiOnly ? emojiInfo.sizeClasses : fontSizeClass} ${emojiInfo.isEmojiOnly ? '' : 'pr-16'} whitespace-pre-wrap transition-all duration-200 ${
            shouldShowCollapsed ? 'overflow-hidden' : ''
          }`}
          style={shouldShowCollapsed ? { maxHeight: MAX_HEIGHT } : undefined}
        >
          {mentionSegments.map((mentionSegment, mentionIndex) => {
            // Render mention capsule
            if (mentionSegment.type === 'mention' && mentionSegment.mention) {
              return (
                <MentionCapsule
                  key={`mention-${mentionIndex}`}
                  userId={mentionSegment.mention.userId}
                  displayName={mentionSegment.mention.displayName}
                  avatarUrl={mentionSegment.mention.avatarUrl}
                  isSent={isSent}
                  onClick={onMentionClick ? () => onMentionClick(mentionSegment.mention!.userId) : undefined}
                />
              );
            }

            // For text segments, parse URLs
            const urlSegments = parseTextWithUrls(mentionSegment.content);
            return (
              <React.Fragment key={`text-${mentionIndex}`}>
                {urlSegments.map((segment, index) => {
                  if (segment.type === 'text') {
                    return <span key={index}>{segment.content}</span>;
                  }

                  if (segment.type === 'email') {
                    return (
                      <a
                        key={index}
                        href={`mailto:${segment.content}`}
                        className={
                          'underline hover:no-underline text-brand-600'
                        }
                        onClick={(e) => e.stopPropagation()}
                      >
                        {segment.content}
                      </a>
                    );
                  }

                  // URL
                  const url = segment.parsed?.url || segment.content;
                  const displayUrl = formatUrlForDisplay(url);
                  return (
                    <a
                      key={index}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-brand-600 hover:text-brand-700 hover:underline rounded px-1 -mx-1 transition-colors"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Link2 className="w-3.5 h-3.5 flex-shrink-0" />
                      <span className="break-all">{displayUrl}</span>
                    </a>
                  );
                })}
              </React.Fragment>
            );
          })}
        </p>

        {/* Gradient fade overlay when collapsed */}
        {shouldShowCollapsed && (
          <div
            className="absolute bottom-0 left-0 right-0 h-12 pointer-events-none"
            style={{
              background: isSent
                ? 'linear-gradient(to bottom, transparent, rgb(224 231 255))' // brand-100
                : 'linear-gradient(to bottom, transparent, white)',
            }}
          />
        )}
      </div>

      {/* Show more/less button */}
      {isOverflowing && (
        <div className="flex justify-center mt-2">
          <button
            onClick={handleToggleExpand}
            className={`px-3 py-1 text-xs font-medium rounded-full border transition-colors ${
              isSent
                ? 'bg-white/60 border-brand-200 text-gray-600 hover:bg-white hover:border-brand-300'
                : 'bg-gray-100 border-gray-200 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {isExpanded ? t('message.showLess') : t('message.showMore')}
          </button>
        </div>
      )}

      {/* Render link previews (only if enabled) */}
      {showLinkPreviews && previewUrls.map((parsed, index) => (
        <div key={`preview-${index}`}>
          {parsed.type === 'youtube' && parsed.videoId && (
            <YouTubeEmbed
              videoId={parsed.videoId}
              url={parsed.url}
              isSent={isSent}
            />
          )}
          {parsed.type === 'x' && (
            <XEmbed
              postId={parsed.postId}
              url={parsed.url}
              isSent={isSent}
            />
          )}
          {parsed.type === 'facebook' && (
            <FacebookEmbed
              postUrl={parsed.url}
              isSent={isSent}
            />
          )}
          {parsed.type === 'image' && (
            <ImagePreviewEmbed url={parsed.url} isSent={isSent} />
          )}
          {parsed.type === 'url' && (
            <LinkPreview url={parsed.url} isSent={isSent} />
          )}
        </div>
      ))}
    </div>
  );
};

/**
 * Get unique URLs for preview, limiting to reasonable number
 */
function getUniquePreviewUrls(urls: ParsedUrl[]): ParsedUrl[] {
  const seen = new Set<string>();
  const result: ParsedUrl[] = [];

  // Prioritize special embeds (YouTube, X, Facebook)
  const specialEmbeds = urls.filter(
    (u) => u.type === 'youtube' || u.type === 'x' || u.type === 'facebook'
  );
  const images = urls.filter((u) => u.type === 'image');
  const regularUrls = urls.filter((u) => u.type === 'url');

  // Add special embeds first (max 3)
  for (const url of specialEmbeds) {
    if (!seen.has(url.url) && result.length < 3) {
      seen.add(url.url);
      result.push(url);
    }
  }

  // Add images (max 2)
  for (const url of images) {
    if (!seen.has(url.url) && result.filter((u) => u.type === 'image').length < 2) {
      seen.add(url.url);
      result.push(url);
    }
  }

  // Add first regular URL preview
  for (const url of regularUrls) {
    if (!seen.has(url.url) && result.filter((u) => u.type === 'url').length < 1) {
      seen.add(url.url);
      result.push(url);
    }
  }

  return result;
}
