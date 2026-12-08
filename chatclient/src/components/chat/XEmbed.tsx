import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';

interface XEmbedProps {
  postId?: string;
  url: string;
  isSent: boolean;
}

// Official tweet embed page. It runs X's scripts inside its own (cross-origin, sandboxed) iframe instead of
// loading widgets.js into Konnek's origin, where it would have full access to the page and the session.
const X_EMBED_ORIGIN = 'https://platform.twitter.com';
const DEFAULT_EMBED_HEIGHT = 420;
const MAX_EMBED_HEIGHT = 2000;

// X logo as inline SVG component
const XLogo: React.FC<{ className?: string; size?: number }> = ({ className, size = 20 }) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
    className={className}
    fill="currentColor"
  >
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

// Extract username from X URL
const extractUsername = (url: string): string | null => {
  try {
    const urlObj = new URL(url);
    const pathname = urlObj.pathname;
    // Match /username or /username/...
    const match = pathname.match(/^\/(@?\w+)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
};

// Get display info from X URL
const getXUrlInfo = (url: string): { title: string; subtitle: string } => {
  const username = extractUsername(url);

  // Check if it's a status/post URL
  if (url.includes('/status/')) {
    return {
      title: username ? `@${username.replace('@', '')}` : 'X Post',
      subtitle: 'View post on X',
    };
  }

  // Profile URL
  if (username) {
    return {
      title: `@${username.replace('@', '')}`,
      subtitle: 'View profile on X',
    };
  }

  return {
    title: 'X',
    subtitle: 'View on X',
  };
};

export const XEmbed: React.FC<XEmbedProps> = ({
  postId,
  url,
  isSent,
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [height, setHeight] = useState<number | null>(null);
  // Post ids are numeric; anything else falls back to the link card
  const safePostId = postId && /^\d{1,25}$/.test(postId) ? postId : undefined;

  // The embed reports its content height via postMessage; accept it only from that exact iframe
  useEffect(() => {
    if (!safePostId) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== X_EMBED_ORIGIN || event.source !== iframeRef.current?.contentWindow) return;
      let data: unknown = event.data;
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data);
        } catch {
          return;
        }
      }
      const embed = (data as { 'twttr.embed'?: { method?: string; params?: Array<{ height?: number }> } } | null)?.['twttr.embed'];
      if (embed?.method === 'twttr.private.resize') {
        const reported = Number(embed.params?.[0]?.height);
        if (reported > 0) setHeight(Math.min(Math.ceil(reported), MAX_EMBED_HEIGHT));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [safePostId]);

  const handleOpenExternal = () => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // Show link card for non-post URLs
  if (!safePostId) {
    const urlInfo = getXUrlInfo(url);

    return (
      <div
        onClick={handleOpenExternal}
        className={
          'w-full cursor-pointer flex items-center gap-3 p-3 rounded-lg ' +
          (isSent
            ? 'bg-white/50 ring-1 ring-brand-200 hover:bg-white/70'
            : 'bg-gray-50 hover:bg-gray-100')
        }
      >
        <div
          className={
            'w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ' +
            (isSent ? 'bg-gray-100' : 'bg-gray-200')
          }
        >
          <XLogo size={20} className="text-black" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-gray-800 font-medium">
            {urlInfo.title}
          </div>
          <div className="text-xs text-gray-500">
            {urlInfo.subtitle}
          </div>
        </div>
        <ExternalLink size={16} className="flex-shrink-0 text-gray-400" />
      </div>
    );
  }

  const embedSrc = `${X_EMBED_ORIGIN}/embed/Tweet.html?id=${safePostId}&theme=${isSent ? 'dark' : 'light'}&dnt=true&hideThread=true`;

  return (
    <div className="w-full relative">
      {!isLoaded && (
        <div
          className={
            'p-4 animate-pulse rounded-lg ' +
            (isSent ? 'bg-white/50 ring-1 ring-brand-200' : 'bg-gray-100')
          }
        >
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-full bg-gray-300" />
            <div className="flex-1 space-y-2">
              <div className="h-3 bg-gray-300 rounded w-1/3" />
              <div className="h-2 bg-gray-300 rounded w-1/4" />
            </div>
          </div>
          <div className="space-y-2">
            <div className="h-3 bg-gray-300 rounded w-full" />
            <div className="h-3 bg-gray-300 rounded w-4/5" />
          </div>
        </div>
      )}
      <iframe
        ref={iframeRef}
        src={embedSrc}
        title="X post"
        loading="lazy"
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        referrerPolicy="strict-origin-when-cross-origin"
        onLoad={() => setIsLoaded(true)}
        className={isLoaded ? 'w-full border-0 rounded-lg' : 'absolute w-px h-px opacity-0 pointer-events-none'}
        style={{ height: height ?? DEFAULT_EMBED_HEIGHT, maxWidth: 550 }}
      />
    </div>
  );
};
