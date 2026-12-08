import React, { useState, useEffect } from 'react';
import { ExternalLink, Globe } from 'lucide-react';
import { linkPreviewApi, type LinkMetadata } from '../../api/linkPreviewApi';

interface LinkPreviewProps {
  url: string;
  isSent: boolean;
}

export const LinkPreview: React.FC<LinkPreviewProps> = ({ url, isSent }) => {
  const [metadata, setMetadata] = useState<LinkMetadata | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const fetchPreview = async () => {
      try {
        const data = await linkPreviewApi.fetchPreview(url);
        if (!cancelled) {
          if (data.error) {
            setError(true);
          } else {
            setMetadata(data);
          }
          setIsLoading(false);
        }
      } catch {
        if (!cancelled) {
          setError(true);
          setIsLoading(false);
        }
      }
    };

    fetchPreview();

    return () => {
      cancelled = true;
    };
  }, [url]);

  const handleClick = () => {
    // Security: Validate URL before opening
    try {
      const urlObj = new URL(url.startsWith('www.') ? 'https://' + url : url);
      const protocol = urlObj.protocol.toLowerCase();

      // Only allow http and https protocols to prevent javascript: XSS
      if (protocol !== 'http:' && protocol !== 'https:') {
        console.warn('Blocked attempt to open unsafe URL:', url);
        return;
      }

      window.open(urlObj.href, '_blank', 'noopener,noreferrer');
    } catch {
      console.warn('Invalid URL:', url);
    }
  };

  if (isLoading) {
    return (
      <div
        className={
          'w-full p-3 animate-pulse rounded-lg ' +
          (isSent ? 'bg-white/50 ring-1 ring-brand-200' : 'bg-gray-100')
        }
      >
        <div className="flex gap-3">
          <div className="w-20 h-20 bg-gray-300 rounded" />
          <div className="flex-1 space-y-2">
            <div className="h-4 bg-gray-300 rounded w-3/4" />
            <div className="h-3 bg-gray-300 rounded w-full" />
            <div className="h-3 bg-gray-300 rounded w-1/2" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !metadata) {
    return null; // Don't show anything on error
  }

  const hasImage = metadata.imageUrl && !imageError;
  const hasContent = metadata.title || metadata.description;

  if (!hasContent && !hasImage) {
    return null; // No useful preview data
  }

  return (
    <div
      onClick={handleClick}
      className={
        'w-full overflow-hidden cursor-pointer transition-all rounded-lg ' +
        (isSent
          ? 'bg-white/50 ring-1 ring-brand-200 hover:bg-white/70'
          : 'bg-gray-50 hover:bg-gray-100')
      }
    >
      <div className="flex">
        {/* Thumbnail */}
        {hasImage && (
          <div className="flex-shrink-0 w-24 h-24 bg-gray-100">
            <img
              src={metadata.imageUrl}
              alt=""
              className="w-full h-full object-cover"
              onError={() => setImageError(true)}
            />
          </div>
        )}

        {/* Content */}
        <div className="flex-1 p-3 min-w-0">
          {/* Title */}
          {metadata.title && (
            <h4 className="font-medium text-base line-clamp-2 text-gray-800">
              {metadata.title}
            </h4>
          )}

          {/* Description */}
          {metadata.description && (
            <p className="text-sm mt-1 line-clamp-2 text-gray-600">
              {metadata.description}
            </p>
          )}

          {/* Domain */}
          <div className="flex items-center gap-1 mt-2 text-xs text-gray-500">
            {metadata.favicon ? (
              <img
                src={metadata.favicon}
                alt=""
                className="w-4 h-4"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
            ) : (
              <Globe size={14} />
            )}
            <span>{metadata.siteName || metadata.domain}</span>
            <ExternalLink size={12} className="ml-auto" />
          </div>
        </div>
      </div>
    </div>
  );
};
