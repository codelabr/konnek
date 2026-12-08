import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Download, ZoomIn, ImageIcon } from 'lucide-react';
import axios from 'axios';
import { mediaApi } from '../../api/mediaApi';
import { useSettingsStore } from '../../store/settingsStore';
import { shouldAutoDownload } from '../../utils/autoDownloadUtils';

interface ImageMessageProps {
  mediaId: number;
  filename: string;
  isSent: boolean;
}

export const ImageMessage: React.FC<ImageMessageProps> = ({
  mediaId,
  filename,
  isSent: _isSent,
}) => {
  const { t } = useTranslation();
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [showLightbox, setShowLightbox] = useState(false);
  const [manualLoadRequested, setManualLoadRequested] = useState(false);

  const autoDownloadMedia = useSettingsStore((state) => state.synced?.autoDownloadMedia ?? 'ALWAYS');
  const shouldLoad = shouldAutoDownload(autoDownloadMedia) || manualLoadRequested;
  const isLoading = shouldLoad && !imageUrl && !error;

  useEffect(() => {
    if (!shouldLoad || !mediaId || imageUrl || error) return;

    let cancelled = false;
    axios
      .get(mediaApi.getMediaUrl(mediaId), { withCredentials: true, responseType: 'blob' })
      .then((response) => {
        if (!cancelled) setImageUrl(URL.createObjectURL(response.data));
      })
      .catch((err) => {
        console.error('Failed to fetch image:', err);
        if (!cancelled) setError(true);
      });

    return () => {
      cancelled = true;
    };
  }, [shouldLoad, mediaId, imageUrl, error]);

  // Revoke the blob URL when it is replaced or the component unmounts
  useEffect(() => {
    return () => {
      if (imageUrl) {
        URL.revokeObjectURL(imageUrl);
      }
    };
  }, [imageUrl]);

  const handleManualLoad = () => {
    setManualLoadRequested(true);
  };

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!imageUrl) return;

    const link = document.createElement('a');
    link.href = imageUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (error) {
    return (
      <div className="w-full min-w-48 h-48 bg-gray-200 flex items-center justify-center">
        <span className="text-gray-500 text-sm">{t('media.imageUnavailable')}</span>
      </div>
    );
  }

  // Show placeholder when auto-download is disabled and image not yet loaded
  if (!shouldLoad && !imageUrl) {
    return (
      <div
        className="w-full min-w-48 h-48 bg-gray-100 flex flex-col items-center justify-center cursor-pointer hover:bg-gray-200 transition-colors"
        onClick={handleManualLoad}
      >
        <ImageIcon className="w-12 h-12 text-gray-400 mb-2" />
        <span className="text-gray-500 text-sm">{t('media.tapToLoad')}</span>
        <span className="text-gray-400 text-xs mt-1">{filename}</span>
      </div>
    );
  }

  return (
    <>
      <div
        className="relative group cursor-pointer"
        onClick={() => imageUrl ? setShowLightbox(true) : handleManualLoad()}
      >
        {isLoading || !imageUrl ? (
          <div className="w-full min-w-48 h-48 bg-gray-200 animate-pulse flex items-center justify-center">
            <div className="w-6 h-6 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <img
            src={imageUrl}
            alt={filename}
            className="w-full max-h-72 object-cover"
          />
        )}

        {/* Hover overlay */}
        {!isLoading && (
          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
            <ZoomIn className="text-white" size={24} />
          </div>
        )}
      </div>

      {/* Lightbox */}
      {showLightbox && imageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center"
          onClick={() => setShowLightbox(false)}
        >
          {/* Close button */}
          <button
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white"
            onClick={() => setShowLightbox(false)}
          >
            <X size={24} />
          </button>

          {/* Download button */}
          <button
            className="absolute top-4 right-16 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white"
            onClick={handleDownload}
          >
            <Download size={24} />
          </button>

          {/* Image */}
          <img
            src={imageUrl}
            alt={filename}
            className="max-w-[90vw] max-h-[90vh] object-contain"
            onClick={(e) => e.stopPropagation()}
          />

          {/* Filename */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-white text-sm bg-black/50 px-4 py-2 rounded-full">
            {filename}
          </div>
        </div>
      )}
    </>
  );
};
