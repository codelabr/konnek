import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Play, ExternalLink } from 'lucide-react';

interface YouTubeEmbedProps {
  videoId: string;
  url: string;
  isSent: boolean;
}

export const YouTubeEmbed: React.FC<YouTubeEmbedProps> = ({
  videoId,
  url,
  isSent,
}) => {
  const { t } = useTranslation();
  const [showEmbed, setShowEmbed] = useState(false);

  const thumbnailUrl = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
  // youtube-nocookie.com is the only YouTube origin in the CSP frame-src; the player's scripts stay in its own sandboxed frame.
  const embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1`;

  const handleOpenExternal = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  if (showEmbed) {
    return (
      <div className="mt-2 rounded-lg overflow-hidden">
        <div className="relative w-full" style={{ paddingBottom: '56.25%' }}>
          <iframe
            src={embedUrl}
            className="absolute inset-0 w-full h-full"
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
            referrerPolicy="strict-origin-when-cross-origin"
            title={t('youtube.video')}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        'mt-2 rounded-lg overflow-hidden cursor-pointer group relative ' +
        (isSent ? 'bg-white/50 ring-1 ring-brand-200' : 'bg-gray-100')
      }
      onClick={() => setShowEmbed(true)}
    >
      {/* Thumbnail */}
      <div className="relative">
        <img
          src={thumbnailUrl}
          alt="YouTube video thumbnail"
          className="w-full aspect-video object-cover"
        />

        {/* Play button overlay */}
        <div className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/40 transition-colors">
          <div className="w-16 h-16 rounded-full bg-red-600 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
            <Play size={32} className="text-white ml-1" fill="white" />
          </div>
        </div>

        {/* YouTube logo */}
        <div className="absolute top-2 left-2 bg-black/70 text-white text-xs px-2 py-1 rounded flex items-center gap-1">
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-red-600">
            <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
          </svg>
          YouTube
        </div>

        {/* External link button */}
        <button
          onClick={handleOpenExternal}
          className="absolute top-2 right-2 p-2 bg-black/70 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black"
          title={t('youtube.openInYouTube')}
        >
          <ExternalLink size={16} />
        </button>
      </div>

      {/* Click to play hint */}
      <div
        className={
          'px-3 py-2 text-xs ' + (isSent ? 'text-gray-500' : 'text-gray-600')
        }
      >
        {t('youtube.clickToPlay')}
      </div>
    </div>
  );
};
