import { useState } from 'react';
import { FileText, Download, Trash2, Eye, Image as ImageIcon, Video, FileAudio, File } from 'lucide-react';
import { cn } from '@/utils/cn';
import type { MediaItem } from '@/types';
import { mediaService } from '@/services/mediaService';

interface MediaCardProps {
  media: MediaItem;
  isSelected: boolean;
  /** ADMIN only: thumbnails and downloads (moderators see file info only) */
  canOpenFiles: boolean;
  onSelect: (id: number) => void;
  onClick: (media: MediaItem) => void;
  onDownload: (media: MediaItem) => void;
  onDelete: (media: MediaItem) => void;
}

export function MediaCard({
  media,
  isSelected,
  canOpenFiles,
  onSelect,
  onClick,
  onDownload,
  onDelete,
}: MediaCardProps) {
  const [imageError, setImageError] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const getMediaTypeInfo = () => {
    const mimeType = media.mimeType.toLowerCase();
    if (mimeType.startsWith('image/')) {
      return { icon: ImageIcon, label: 'IMAGE', color: 'bg-blue-50 text-blue-700 border-blue-200' };
    }
    if (mimeType.startsWith('video/')) {
      return { icon: Video, label: 'VIDEO', color: 'bg-purple-50 text-purple-700 border-purple-200' };
    }
    if (mimeType.startsWith('audio/')) {
      return { icon: FileAudio, label: 'AUDIO', color: 'bg-green-50 text-green-700 border-green-200' };
    }
    if (mimeType.includes('pdf') || mimeType.includes('document')) {
      return { icon: FileText, label: 'DOC', color: 'bg-orange-50 text-orange-700 border-orange-200' };
    }
    return { icon: File, label: 'FILE', color: 'bg-neutral-100 text-neutral-700 border-neutral-300' };
  };

  const typeInfo = getMediaTypeInfo();
  const TypeIcon = typeInfo.icon;
  // Only admins may load file bytes; everyone else sees the type icon without any request. Images have no
  // generated thumbnail: the admin thumbnail route serves the image itself for them.
  const isImage = media.mimeType?.startsWith('image/') ?? false;
  const canShowThumbnail = canOpenFiles && (media.hasThumbnail === true || isImage) && !imageError;

  return (
    <div
      className={cn(
        'group relative bg-white border rounded overflow-hidden transition-all duration-150 cursor-pointer',
        isSelected
          ? 'border-primary-500 ring-2 ring-primary-500 shadow-elevation-8'
          : 'border-neutral-300 hover:border-neutral-400 hover:shadow-elevation-8'
      )}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={() => onClick(media)}
    >
      {/* Checkbox */}
      <div className="absolute top-2 left-2 z-10">
        <input
          type="checkbox"
          checked={isSelected}
          onChange={(e) => {
            e.stopPropagation();
            onSelect(media.id);
          }}
          onClick={(e) => e.stopPropagation()}
          className={cn(
            'w-4 h-4 text-primary-500 border-2 border-white rounded shadow-sm focus:ring-primary-500 focus:ring-2 transition-opacity duration-150',
            isHovered || isSelected ? 'opacity-100' : 'opacity-0'
          )}
        />
      </div>

      {/* Type Badge */}
      <div className="absolute top-2 right-2 z-10">
        <span className={cn('px-2 py-0.5 text-xs font-medium rounded border', typeInfo.color)}>
          {typeInfo.label}
        </span>
      </div>

      {/* Thumbnail/Preview */}
      <div className="aspect-square bg-neutral-100 flex items-center justify-center overflow-hidden">
        {canShowThumbnail ? (
          <img
            src={mediaService.adminThumbnailUrl(media.id)}
            alt={media.filename}
            loading="lazy"
            className="w-full h-full object-cover"
            onError={() => setImageError(true)}
          />
        ) : (
          <TypeIcon className="w-16 h-16 text-neutral-400" />
        )}

        {/* Quick Actions Overlay */}
        {isHovered && (
          <div className="absolute inset-0 bg-neutral-900/60 flex items-center justify-center gap-2 animate-fade-in">
            <button
              onClick={(e) => {
                e.stopPropagation();
                onClick(media);
              }}
              className="p-2 bg-white/90 hover:bg-white rounded transition-colors"
              title={canOpenFiles ? 'Preview' : 'Details'}
            >
              <Eye className="w-4 h-4 text-neutral-900" />
            </button>
            {canOpenFiles && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDownload(media);
                }}
                className="p-2 bg-white/90 hover:bg-white rounded transition-colors"
                title="Download"
              >
                <Download className="w-4 h-4 text-neutral-900" />
              </button>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete(media);
              }}
              className="p-2 bg-white/90 hover:bg-white rounded transition-colors"
              title="Delete"
            >
              <Trash2 className="w-4 h-4 text-error" />
            </button>
          </div>
        )}
      </div>

      {/* Info */}
      <div className="p-3">
        <h3
          className="text-sm font-medium text-neutral-900 truncate mb-1"
          title={media.filename}
        >
          {media.filename}
        </h3>
        <p className="text-xs text-neutral-600">{formatBytes(media.size)}</p>
      </div>
    </div>
  );
}
