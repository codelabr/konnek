import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Download, ExternalLink } from 'lucide-react';

interface ImagePreviewEmbedProps {
  url: string;
  isSent: boolean;
}

export const ImagePreviewEmbed: React.FC<ImagePreviewEmbedProps> = ({
  url,
  isSent,
}) => {
  const { t } = useTranslation();
  const [showLightbox, setShowLightbox] = useState(false);
  const [imageError, setImageError] = useState(false);

  if (imageError) {
    return null;
  }

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleOpenExternal = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <>
      <div
        className={
          'mt-2 rounded-lg overflow-hidden cursor-pointer group relative ' +
          (isSent ? 'bg-white/50 ring-1 ring-brand-200' : 'bg-gray-100')
        }
        onClick={() => setShowLightbox(true)}
      >
        <img
          src={url}
          alt="Linked image"
          className="max-w-xs max-h-64 object-contain"
          onError={() => setImageError(true)}
        />

        {/* Overlay */}
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
          <button
            onClick={handleOpenExternal}
            className="p-2 bg-white/20 rounded-full hover:bg-white/40"
            title={t('preview.openInNewTab')}
          >
            <ExternalLink size={20} className="text-white" />
          </button>
        </div>

        {/* Domain badge */}
        <div className="absolute bottom-2 left-2 bg-black/60 text-white text-xs px-2 py-1 rounded">
          {getDomain(url)}
        </div>
      </div>

      {/* Lightbox */}
      {showLightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center"
          onClick={() => setShowLightbox(false)}
        >
          <button
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white"
            onClick={() => setShowLightbox(false)}
          >
            <X size={24} />
          </button>

          <button
            className="absolute top-4 right-16 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white"
            onClick={handleDownload}
          >
            <Download size={24} />
          </button>

          <img
            src={url}
            alt="Linked image"
            className="max-w-[90vw] max-h-[90vh] object-contain"
            onClick={(e) => e.stopPropagation()}
          />

          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-white text-sm bg-black/50 px-4 py-2 rounded-full">
            {url}
          </div>
        </div>
      )}
    </>
  );
};

function getDomain(url: string): string {
  try {
    const urlObj = new URL(url);
    return urlObj.hostname.replace(/^www\./, '');
  } catch {
    return 'image';
  }
}
