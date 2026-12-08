import React from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import type { ImageQuality } from '../../types';
import { formatFileSize, estimateCompressedSize } from '../../utils/imageCompression';

interface AttachedImage {
  id: string;
  file: File;
  preview: string;
  uploadProgress?: number;
}

interface ImageGalleryPreviewProps {
  images: AttachedImage[];
  quality: ImageQuality;
  onQualityChange: (quality: ImageQuality) => void;
  onRemove: (id: string) => void;
  onFocusRequest?: () => void;
  disabled?: boolean;
}

export const ImageGalleryPreview: React.FC<ImageGalleryPreviewProps> = ({
  images,
  quality,
  onQualityChange,
  onRemove,
  onFocusRequest,
  disabled = false,
}) => {
  const { t } = useTranslation();

  if (images.length === 0) return null;

  const totalSize = images.reduce((sum, img) => sum + img.file.size, 0);
  const estimatedSize = estimateCompressedSize(totalSize);

  const handleRemove = (id: string) => {
    onRemove(id);
    // Request focus back to input after removal
    onFocusRequest?.();
  };

  const renderRemoveButton = (id: string, isUploading: boolean) => {
    if (isUploading || disabled) return null;
    return (
      <button
        onClick={() => handleRemove(id)}
        className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-1 hover:bg-black/80 transition-colors z-10"
        aria-label={t('common.removeImage', 'Remove image')}
      >
        <X size={14} />
      </button>
    );
  };

  const renderUploadProgress = (progress?: number) => {
    if (progress === undefined) return null;
    return (
      <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
        <span className="text-white text-sm font-medium">{progress}%</span>
      </div>
    );
  };

  // Render image grid based on count
  const renderImageGrid = () => {
    // Single image
    if (images.length === 1) {
      const img = images[0];
      return (
        <div className="relative rounded-lg overflow-hidden bg-gray-100 w-36 h-36 flex-shrink-0">
          <img
            src={img.preview}
            alt="preview"
            className="w-full h-full object-cover"
          />
          {renderRemoveButton(img.id, img.uploadProgress !== undefined)}
          {renderUploadProgress(img.uploadProgress)}
        </div>
      );
    }

    // Two images
    if (images.length === 2) {
      return (
        <div className="rounded-lg overflow-hidden bg-gray-100 w-36 flex-shrink-0">
          <div className="relative h-20">
            <img src={images[0].preview} alt="preview" className="w-full h-full object-cover" />
            {renderRemoveButton(images[0].id, images[0].uploadProgress !== undefined)}
            {renderUploadProgress(images[0].uploadProgress)}
          </div>
          <div className="relative h-16 border-t-2 border-white">
            <img src={images[1].preview} alt="preview" className="w-full h-full object-cover" />
            {renderRemoveButton(images[1].id, images[1].uploadProgress !== undefined)}
            {renderUploadProgress(images[1].uploadProgress)}
          </div>
        </div>
      );
    }

    // Three images
    if (images.length === 3) {
      return (
        <div className="rounded-lg overflow-hidden bg-gray-100 w-36 flex-shrink-0">
          <div className="relative h-20">
            <img src={images[0].preview} alt="preview" className="w-full h-full object-cover" />
            {renderRemoveButton(images[0].id, images[0].uploadProgress !== undefined)}
            {renderUploadProgress(images[0].uploadProgress)}
          </div>
          <div className="flex border-t-2 border-white h-16">
            {images.slice(1).map((img, idx) => (
              <div key={img.id} className={`relative flex-1 ${idx === 0 ? 'border-r border-white' : ''}`}>
                <img src={img.preview} alt="preview" className="w-full h-full object-cover" />
                {renderRemoveButton(img.id, img.uploadProgress !== undefined)}
                {renderUploadProgress(img.uploadProgress)}
              </div>
            ))}
          </div>
        </div>
      );
    }

    // Four or more images
    const visibleImages = images.slice(0, 4);
    const remainingCount = images.length - 4;

    return (
      <div className="flex-shrink-0">
        <div className="rounded-lg overflow-hidden bg-gray-100 w-36">
          <div className="relative h-20">
            <img src={visibleImages[0].preview} alt="preview" className="w-full h-full object-cover" />
            {renderRemoveButton(visibleImages[0].id, visibleImages[0].uploadProgress !== undefined)}
            {renderUploadProgress(visibleImages[0].uploadProgress)}
          </div>
          <div className="flex border-t-2 border-white h-16">
            {visibleImages.slice(1).map((img, idx) => (
              <div key={img.id} className={`relative flex-1 ${idx < 2 ? 'border-r border-white' : ''}`}>
                <img src={img.preview} alt="preview" className="w-full h-full object-cover" />
                {renderRemoveButton(img.id, img.uploadProgress !== undefined)}
                {renderUploadProgress(img.uploadProgress)}
                {idx === 2 && remainingCount > 0 && (
                  <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                    <span className="text-white text-lg font-bold">+{remainingCount}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
        {/* Hidden images as small removable badges */}
        {remainingCount > 0 && (
          <div className="flex flex-wrap gap-1 mt-1.5">
            {images.slice(4).map((img) => (
              <div key={img.id} className="relative w-8 h-8 rounded overflow-hidden">
                <img src={img.preview} alt="preview" className="w-full h-full object-cover" />
                {renderRemoveButton(img.id, img.uploadProgress !== undefined)}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg mx-3 mb-2">
      {renderImageGrid()}
      <QualitySelector
        quality={quality}
        onQualityChange={onQualityChange}
        onFocusRequest={onFocusRequest}
        totalSize={totalSize}
        estimatedSize={estimatedSize}
        disabled={disabled}
        t={t}
      />
    </div>
  );
};

interface QualitySelectorProps {
  quality: ImageQuality;
  onQualityChange: (quality: ImageQuality) => void;
  onFocusRequest?: () => void;
  totalSize: number;
  estimatedSize: number;
  disabled: boolean;
  t: (key: string, options?: Record<string, unknown>) => string;
}

const QualitySelector: React.FC<QualitySelectorProps> = ({
  quality,
  onQualityChange,
  onFocusRequest,
  totalSize,
  estimatedSize,
  disabled,
  t,
}) => {
  const handleQualityClick = (newQuality: ImageQuality) => {
    onQualityChange(newQuality);
    // Brief delay for accessibility (screen reader announcement), then focus input
    setTimeout(() => {
      onFocusRequest?.();
    }, 100);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <button
        onClick={() => handleQualityClick('original')}
        disabled={disabled}
        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm transition-colors ${
          quality === 'original'
            ? 'bg-brand-50 border border-brand-200'
            : 'bg-gray-50 border border-transparent hover:bg-gray-100'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <span className="text-gray-700">
          {t('composer.qualityOriginal')} ({formatFileSize(totalSize)})
        </span>
        {quality === 'original' && (
          <div className="w-4 h-4 rounded-full bg-brand-600 flex items-center justify-center flex-shrink-0">
            <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
            </svg>
          </div>
        )}
      </button>
      <button
        onClick={() => handleQualityClick('standard')}
        disabled={disabled}
        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm transition-colors ${
          quality === 'standard'
            ? 'bg-brand-50 border border-brand-200'
            : 'bg-gray-50 border border-transparent hover:bg-gray-100'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <span className="text-gray-700">
          {t('composer.qualityStandard')} (~{formatFileSize(estimatedSize)})
        </span>
        {quality === 'standard' && (
          <div className="w-4 h-4 rounded-full bg-brand-600 flex items-center justify-center flex-shrink-0">
            <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
            </svg>
          </div>
        )}
      </button>
    </div>
  );
};
