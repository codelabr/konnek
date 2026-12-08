import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink, Facebook } from 'lucide-react';
import { sanitizeUrl } from '../../utils/sanitize';

interface FacebookEmbedProps {
  postUrl: string;
  isSent: boolean;
}

// Facebook's post plugin page, framed and sandboxed: Facebook's SDK runs in its own origin instead of
// being injected into Konnek's page (where it would have full access to the DOM and the session).
const FACEBOOK_PLUGIN_URL = 'https://www.facebook.com/plugins/post.php';
const EMBED_WIDTH = 350;
const EMBED_HEIGHT = 520;

export const FacebookEmbed: React.FC<FacebookEmbedProps> = ({
  postUrl,
  isSent,
}) => {
  const { t } = useTranslation();
  const [isLoaded, setIsLoaded] = useState(false);
  // Only real http(s) Facebook URLs are framed; anything else gets the link card
  const safeUrl = sanitizeUrl(postUrl);
  const error = !safeUrl || !/^https:\/\/(www\.|m\.)?(facebook\.com|fb\.watch)\//i.test(safeUrl);

  const handleOpenExternal = () => {
    window.open(postUrl, '_blank', 'noopener,noreferrer');
  };

  if (error) {
    // Fallback to simple link card - full bleed design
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
          <Facebook size={20} className="text-[#1877F2]" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-gray-800 font-medium">
            {t('preview.viewOnFacebook', 'View on Facebook')}
          </div>
          <div className="text-xs break-all line-clamp-1 text-gray-500">
            {postUrl}
          </div>
        </div>
        <ExternalLink size={16} className="flex-shrink-0 text-gray-400" />
      </div>
    );
  }

  const embedSrc = `${FACEBOOK_PLUGIN_URL}?href=${encodeURIComponent(safeUrl ?? '')}&show_text=true&width=${EMBED_WIDTH}`;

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
            <div className="h-3 bg-gray-300 rounded w-3/5" />
          </div>
        </div>
      )}
      <iframe
        src={embedSrc}
        title={t('preview.viewOnFacebook', 'View on Facebook')}
        loading="lazy"
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        referrerPolicy="strict-origin-when-cross-origin"
        onLoad={() => setIsLoaded(true)}
        className={isLoaded ? 'border-0 rounded-lg max-w-full' : 'absolute w-px h-px opacity-0 pointer-events-none'}
        style={{ width: EMBED_WIDTH, height: EMBED_HEIGHT }}
      />
    </div>
  );
};
