import { useState, useEffect, lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Music,
  FileText,
  FileSpreadsheet,
  FileImage,
  FileArchive,
  File,
  Images,
  Video,
} from 'lucide-react';
import axios from 'axios';

// Leaflet (~370 KB) is only needed for LOCATION quotes, so the mini map is a lazy chunk
const LocationThumbnail = lazy(() =>
  import('./QuoteLocationThumbnail').then((m) => ({ default: m.QuoteLocationThumbnail })),
);

interface QuoteThumbnailProps {
  mediaType: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'FILE' | 'IMAGE_GALLERY' | 'LOCATION';
  thumbnailUrl?: string;
  filename?: string;
  mimeType?: string;
  duration?: number;
  location?: { latitude: number; longitude: number };
  galleryCount?: number;
}

// Get file icon based on mime type
const getFileIcon = (mimeType?: string, filename?: string) => {
  const ext = filename?.split('.').pop()?.toLowerCase();

  // Check by extension first
  if (ext) {
    if (['pdf'].includes(ext)) return FileText;
    if (['doc', 'docx'].includes(ext)) return FileText;
    if (['xls', 'xlsx', 'csv'].includes(ext)) return FileSpreadsheet;
    if (['ppt', 'pptx'].includes(ext)) return FileText;
    if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return FileArchive;
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext)) return FileImage;
  }

  // Check by mime type
  if (mimeType) {
    if (mimeType.startsWith('image/')) return FileImage;
    if (mimeType.includes('pdf')) return FileText;
    if (mimeType.includes('word') || mimeType.includes('document')) return FileText;
    if (mimeType.includes('sheet') || mimeType.includes('excel')) return FileSpreadsheet;
    if (mimeType.includes('presentation') || mimeType.includes('powerpoint')) return FileText;
    if (mimeType.includes('zip') || mimeType.includes('compressed')) return FileArchive;
  }

  return File;
};

// Format duration for audio
const formatDuration = (seconds?: number): string => {
  if (!seconds) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

export function QuoteThumbnail({
  mediaType,
  thumbnailUrl,
  filename,
  mimeType,
  duration,
  location,
  galleryCount,
}: QuoteThumbnailProps) {
  const { t } = useTranslation();
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(false);

  // Fetch authenticated image for IMAGE, IMAGE_GALLERY only (not VIDEO)
  useEffect(() => {
    if (!thumbnailUrl || !['IMAGE', 'IMAGE_GALLERY'].includes(mediaType)) {
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setError(false);

    const fetchThumbnail = async () => {
      try {
        const response = await axios.get(thumbnailUrl, {
          withCredentials: true,
          responseType: 'blob',
        });

        if (cancelled) return;

        const url = URL.createObjectURL(response.data);
        setImageUrl(url);
      } catch (err) {
        if (!cancelled) {
          console.error('Failed to fetch quote thumbnail:', err);
          setError(true);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    fetchThumbnail();

    return () => {
      cancelled = true;
      if (imageUrl) {
        URL.revokeObjectURL(imageUrl);
      }
    };
  }, [thumbnailUrl, mediaType]);

  // Audio message - show music icon with duration
  if (mediaType === 'AUDIO') {
    return (
      <div className="flex items-center gap-1.5 px-2 py-1 bg-gray-200 rounded">
        <Music className="w-4 h-4 text-gray-500" />
        <span className="text-xs text-gray-600">{formatDuration(duration)}</span>
      </div>
    );
  }

  // File message - show file icon with truncated filename
  if (mediaType === 'FILE') {
    const FileIcon = getFileIcon(mimeType, filename);
    const displayName = filename || t('quote.file');
    const truncatedName = displayName.length > 15
      ? displayName.substring(0, 12) + '...' + displayName.split('.').pop()
      : displayName;

    return (
      <div className="flex items-center gap-1.5 px-2 py-1 bg-gray-200 rounded max-w-[120px]">
        <FileIcon className="w-4 h-4 text-gray-500 flex-shrink-0" />
        <span className="text-xs text-gray-600 truncate">{truncatedName}</span>
      </div>
    );
  }

  // Location message - show Leaflet mini map
  if (mediaType === 'LOCATION' && location) {
    return (
      <Suspense fallback={<div className="w-12 h-12 rounded bg-gray-100 dark:bg-gray-700 flex-shrink-0" />}>
        <LocationThumbnail latitude={location.latitude} longitude={location.longitude} />
      </Suspense>
    );
  }

  // Video message - show video icon with filename
  if (mediaType === 'VIDEO') {
    const displayName = filename || t('quote.video');
    const truncatedName = displayName.length > 12
      ? displayName.substring(0, 9) + '...'
      : displayName;

    return (
      <div className="flex items-center gap-1.5 px-2 py-1 bg-gray-200 rounded max-w-[120px]">
        <Video className="w-4 h-4 text-gray-500 flex-shrink-0" />
        <span className="text-xs text-gray-600 truncate">{truncatedName}</span>
      </div>
    );
  }

  // Image, Gallery - show thumbnail
  if (['IMAGE', 'IMAGE_GALLERY'].includes(mediaType)) {
    if (isLoading) {
      return (
        <div className="w-12 h-12 rounded bg-gray-200 animate-pulse flex-shrink-0" />
      );
    }

    if (error || !imageUrl) {
      return (
        <div className="w-12 h-12 rounded bg-gray-200 flex items-center justify-center flex-shrink-0">
          {mediaType === 'IMAGE_GALLERY' ? (
            <Images className="w-5 h-5 text-gray-400" />
          ) : (
            <FileImage className="w-5 h-5 text-gray-400" />
          )}
        </div>
      );
    }

    return (
      <div className="relative w-12 h-12 rounded overflow-hidden flex-shrink-0">
        <img
          src={imageUrl}
          alt=""
          className="w-full h-full object-cover"
        />
        {/* Gallery count overlay */}
        {mediaType === 'IMAGE_GALLERY' && galleryCount && galleryCount > 1 && (
          <div className="absolute bottom-0 right-0 px-1 py-0.5 bg-black/60 text-white text-xs rounded-tl">
            +{galleryCount - 1}
          </div>
        )}
      </div>
    );
  }

  return null;
}
