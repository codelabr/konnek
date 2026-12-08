import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { X, ChevronLeft, ChevronRight, Download, ImageIcon } from 'lucide-react';
import axios from 'axios';
import { mediaApi } from '../../api/mediaApi';
import { useSettingsStore } from '../../store/settingsStore';
import { shouldAutoDownload } from '../../utils/autoDownloadUtils';
import type { GalleryImage } from '../../types';

interface ImageGalleryMessageProps {
  images: GalleryImage[];
  isSent: boolean;
}

export const ImageGalleryMessage: React.FC<ImageGalleryMessageProps> = ({
  images,
  isSent: _isSent,
}) => {
  const { t } = useTranslation();
  const [imageUrls, setImageUrls] = useState<Map<number, string>>(new Map());
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [manualLoadRequested, setManualLoadRequested] = useState(false);

  const autoDownloadMedia = useSettingsStore((state) => state.synced?.autoDownloadMedia ?? 'ALWAYS');
  const shouldLoad = shouldAutoDownload(autoDownloadMedia) || manualLoadRequested;

  useEffect(() => {
    if (images.length === 0 || !shouldLoad) return;

    let cancelled = false;
    const createdUrls: string[] = [];

    const load = async () => {
      for (const image of images) {
        if (cancelled) return;
        const mediaId = Number(image.mediaId);
        try {
          const response = await axios.get(mediaApi.getMediaUrl(mediaId), {
            withCredentials: true,
            responseType: 'blob',
          });
          if (cancelled) return;
          const url = URL.createObjectURL(response.data);
          createdUrls.push(url);

          // Update state incrementally for each loaded image
          setImageUrls(prev => {
            const newMap = new Map(prev);
            newMap.set(mediaId, url);
            return newMap;
          });
        } catch (error) {
          console.error(`Failed to load image ${mediaId}:`, error);
        }
      }
    };
    load();

    return () => {
      cancelled = true;
      createdUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [images, shouldLoad]);

  const handleManualLoad = () => {
    setManualLoadRequested(true);
  };

  const openLightbox = (index: number) => {
    setLightboxIndex(index);
  };

  const closeLightbox = () => {
    setLightboxIndex(null);
  };

  const goToPrev = () => {
    if (lightboxIndex !== null && lightboxIndex > 0) {
      setLightboxIndex(lightboxIndex - 1);
    }
  };

  const goToNext = () => {
    if (lightboxIndex !== null && lightboxIndex < images.length - 1) {
      setLightboxIndex(lightboxIndex + 1);
    }
  };

  const handleDownload = async () => {
    if (lightboxIndex === null) return;
    const image = images[lightboxIndex];
    const url = imageUrls.get(image.mediaId);
    if (!url) return;

    const link = document.createElement('a');
    link.href = url;
    link.download = image.filename || `image-${image.mediaId}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderImage = (image: GalleryImage, index: number, className: string) => {
    const mediaId = Number(image.mediaId);
    const url = imageUrls.get(mediaId);

    if (!url) {
      return (
        <div className={`${className} bg-gray-200 animate-pulse`} />
      );
    }

    return (
      <img
        src={url}
        alt={image.filename}
        className={`${className} cursor-pointer hover:opacity-90 transition-opacity`}
        onClick={() => openLightbox(index)}
      />
    );
  };

  // Show placeholder when auto-download is disabled and images not yet loaded
  if (!shouldLoad && imageUrls.size === 0) {
    return (
      <div
        className="w-full min-w-48 h-48 bg-gray-100 flex flex-col items-center justify-center cursor-pointer hover:bg-gray-200 transition-colors"
        onClick={handleManualLoad}
      >
        <ImageIcon className="w-12 h-12 text-gray-400 mb-2" />
        <span className="text-gray-500 text-sm">{t('media.tapToLoad')}</span>
        <span className="text-gray-400 text-xs mt-1">{images.length} {images.length === 1 ? 'image' : 'images'}</span>
      </div>
    );
  }

  // Single image
  if (images.length === 1) {
    return (
      <>
        <div className="w-full min-w-48">
          {renderImage(images[0], 0, 'w-full max-h-72 object-cover')}
        </div>
        {lightboxIndex !== null && (
          <Lightbox
            images={images}
            imageUrls={imageUrls}
            currentIndex={lightboxIndex}
            onClose={closeLightbox}
            onPrev={goToPrev}
            onNext={goToNext}
            onDownload={handleDownload}
          />
        )}
      </>
    );
  }

  // Two images
  if (images.length === 2) {
    return (
      <>
        <div className="w-full min-w-48">
          <div className="w-full">
            {renderImage(images[0], 0, 'w-full h-36 object-cover')}
          </div>
          <div className="w-full border-t border-white/30">
            {renderImage(images[1], 1, 'w-full h-28 object-cover')}
          </div>
        </div>
        {lightboxIndex !== null && (
          <Lightbox
            images={images}
            imageUrls={imageUrls}
            currentIndex={lightboxIndex}
            onClose={closeLightbox}
            onPrev={goToPrev}
            onNext={goToNext}
            onDownload={handleDownload}
          />
        )}
      </>
    );
  }

  // Three images
  if (images.length === 3) {
    return (
      <>
        <div className="w-full min-w-48">
          <div className="w-full">
            {renderImage(images[0], 0, 'w-full h-36 object-cover')}
          </div>
          <div className="flex border-t border-white/30">
            <div className="flex-1 border-r border-white/30">
              {renderImage(images[1], 1, 'w-full h-24 object-cover')}
            </div>
            <div className="flex-1">
              {renderImage(images[2], 2, 'w-full h-24 object-cover')}
            </div>
          </div>
        </div>
        {lightboxIndex !== null && (
          <Lightbox
            images={images}
            imageUrls={imageUrls}
            currentIndex={lightboxIndex}
            onClose={closeLightbox}
            onPrev={goToPrev}
            onNext={goToNext}
            onDownload={handleDownload}
          />
        )}
      </>
    );
  }

  // Four or more images
  const visibleImages = images.slice(0, 4);
  const remainingCount = images.length - 4;

  return (
    <>
      <div className="w-full min-w-48">
        <div className="w-full">
          {renderImage(visibleImages[0], 0, 'w-full h-36 object-cover')}
        </div>
        <div className="flex border-t border-white/30">
          {visibleImages.slice(1).map((image, idx) => {
            const actualIndex = idx + 1;
            const isLast = idx === 2;
            return (
              <div
                key={image.mediaId}
                className={`relative flex-1 ${idx < 2 ? 'border-r border-white/30' : ''}`}
              >
                {renderImage(image, actualIndex, 'w-full h-24 object-cover')}
                {isLast && remainingCount > 0 && (
                  <div
                    className="absolute inset-0 bg-black/60 flex items-center justify-center cursor-pointer"
                    onClick={() => openLightbox(actualIndex)}
                  >
                    <span className="text-white text-xl font-bold">+{remainingCount}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {lightboxIndex !== null && (
        <Lightbox
          images={images}
          imageUrls={imageUrls}
          currentIndex={lightboxIndex}
          onClose={closeLightbox}
          onPrev={goToPrev}
          onNext={goToNext}
          onDownload={handleDownload}
        />
      )}
    </>
  );
};

interface LightboxProps {
  images: GalleryImage[];
  imageUrls: Map<number, string>;
  currentIndex: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onDownload: () => void;
}

const Lightbox: React.FC<LightboxProps> = ({
  images,
  imageUrls,
  currentIndex,
  onClose,
  onPrev,
  onNext,
  onDownload,
}) => {
  const currentImage = images[currentIndex];
  const currentUrl = imageUrls.get(Number(currentImage.mediaId));

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') onPrev();
      if (e.key === 'ArrowRight') onNext();
    };

    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [onClose, onPrev, onNext]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center"
      onClick={onClose}
    >
      {/* Close button */}
      <button
        className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white z-10"
        onClick={onClose}
      >
        <X size={24} />
      </button>

      {/* Download button */}
      <button
        className="absolute top-4 right-16 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white z-10"
        onClick={(e) => {
          e.stopPropagation();
          onDownload();
        }}
      >
        <Download size={24} />
      </button>

      {/* Previous button */}
      {currentIndex > 0 && (
        <button
          className="absolute left-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white z-10"
          onClick={(e) => {
            e.stopPropagation();
            onPrev();
          }}
        >
          <ChevronLeft size={32} />
        </button>
      )}

      {/* Next button */}
      {currentIndex < images.length - 1 && (
        <button
          className="absolute right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white z-10"
          onClick={(e) => {
            e.stopPropagation();
            onNext();
          }}
        >
          <ChevronRight size={32} />
        </button>
      )}

      {/* Image */}
      {currentUrl && (
        <img
          src={currentUrl}
          alt={currentImage.filename}
          className="max-w-[90vw] max-h-[90vh] object-contain"
          onClick={(e) => e.stopPropagation()}
        />
      )}

      {/* Counter */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-white text-sm bg-black/50 px-4 py-2 rounded-full">
        {currentIndex + 1} / {images.length}
      </div>
    </div>
  );
};
