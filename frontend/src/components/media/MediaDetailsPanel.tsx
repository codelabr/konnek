import { useState } from 'react';
import {
  X,
  Download,
  Trash2,
  Copy,
  ExternalLink,
  User,
  MessageSquare,
  Calendar,
  HardDrive,
  Image as ImageIcon,
  Video,
  FileAudio,
  FileText,
  File,
} from 'lucide-react';
import type { MediaItem } from '@/types';
import { mediaService } from '@/services/mediaService';
import { Button } from '@/components/common/Button';
import { format } from 'date-fns';

interface MediaDetailsPanelProps {
  media: MediaItem | null;
  /** ADMIN only: preview and download (each opened file is audited by the server) */
  canOpenFiles: boolean;
  onClose: () => void;
  onDownload: (media: MediaItem) => void;
  onDelete: (media: MediaItem) => void;
}

/** Remount per file (key = media id) so the preview error state never carries over. */
export function MediaDetailsPanel({
  media,
  canOpenFiles,
  onClose,
  onDownload,
  onDelete,
}: MediaDetailsPanelProps) {
  const [previewFailed, setPreviewFailed] = useState(false);

  if (!media) return null;

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(media.storageUrl);
    // Could add toast notification here
  };

  const mimeType = media.mimeType.toLowerCase();
  const isImage = mimeType.startsWith('image/');
  const isVideo = mimeType.startsWith('video/');
  const showPreview = canOpenFiles && !previewFailed && (isImage || isVideo);
  const previewUrl = mediaService.adminFileUrl(media.id, 'preview');
  const TypeIcon = isImage
    ? ImageIcon
    : isVideo
      ? Video
      : mimeType.startsWith('audio/')
        ? FileAudio
        : mimeType.includes('pdf') || mimeType.includes('document')
          ? FileText
          : File;

  return (
    // Below lg the panel overlays the grid instead of squeezing it
    <aside className="fixed inset-y-0 right-0 z-40 w-full max-w-sm shadow-elevation-16 lg:static lg:z-auto lg:w-80 lg:max-w-none lg:shadow-none lg:shrink-0 bg-white border-l border-neutral-300 flex flex-col h-full animate-fade-in">
      {/* Header */}
      <div className="px-4 py-3 border-b border-neutral-200 flex items-center justify-between">
        <h2 className="font-semibold text-sm text-neutral-900">File Details</h2>
        <button
          onClick={onClose}
          className="p-1 hover:bg-neutral-100 rounded transition-all duration-150"
          title="Close panel"
        >
          <X className="w-4 h-4 text-neutral-600" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {/* Preview */}
        <div className="p-4 border-b border-neutral-200">
          <div className="aspect-square bg-neutral-100 rounded overflow-hidden flex items-center justify-center">
            {showPreview && isImage && (
              <img
                src={previewUrl}
                alt={media.filename}
                className="w-full h-full object-contain"
                onError={() => setPreviewFailed(true)}
              />
            )}
            {showPreview && isVideo && (
              <video
                src={previewUrl}
                controls
                preload="metadata"
                className="w-full h-full object-contain"
                onError={() => setPreviewFailed(true)}
              />
            )}
            {!showPreview && (
              <div className="flex flex-col items-center gap-2 text-center px-4">
                <TypeIcon className="w-16 h-16 text-neutral-400" />
                {previewFailed && <p className="text-xs text-neutral-500">Preview not available</p>}
              </div>
            )}
          </div>
        </div>

        {/* Metadata */}
        <div className="p-4 space-y-4">
          {/* File Name */}
          <div>
            <div className="flex items-center gap-2 text-xs text-neutral-600 mb-1">
              <HardDrive className="w-3.5 h-3.5" />
              <span className="font-medium">File Name</span>
            </div>
            <p className="text-sm text-neutral-900 break-all">{media.filename}</p>
          </div>

          {/* File Info Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs text-neutral-600 mb-0.5">Type</p>
              <p className="text-sm font-medium text-neutral-900">{media.mimeType}</p>
            </div>
            <div>
              <p className="text-xs text-neutral-600 mb-0.5">Size</p>
              <p className="text-sm font-medium text-neutral-900">{formatBytes(media.size)}</p>
            </div>
          </div>

          {/* Upload Date */}
          <div>
            <div className="flex items-center gap-2 text-xs text-neutral-600 mb-1">
              <Calendar className="w-3.5 h-3.5" />
              <span className="font-medium">Uploaded</span>
            </div>
            <p className="text-sm text-neutral-900">
              {format(new Date(media.uploadedAt), 'MMM d, yyyy')}
            </p>
            <p className="text-xs text-neutral-500">
              {format(new Date(media.uploadedAt), 'h:mm a')}
            </p>
          </div>

          {/* Uploader */}
          <div>
            <div className="flex items-center gap-2 text-xs text-neutral-600 mb-2">
              <User className="w-3.5 h-3.5" />
              <span className="font-medium">Uploaded By</span>
            </div>
            <div className="flex items-center gap-2 p-2 bg-neutral-50 rounded border border-neutral-200">
              <div className="w-8 h-8 bg-primary-500 rounded-full flex items-center justify-center text-white text-xs font-semibold">
                {media.uploader.displayName[0]?.toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-neutral-900 truncate">
                  {media.uploader.displayName}
                </p>
                <p className="text-xs text-neutral-600 truncate">{media.uploader.username}</p>
              </div>
            </div>
          </div>

          {/* Room */}
          {media.room && (
            <div>
              <div className="flex items-center gap-2 text-xs text-neutral-600 mb-2">
                <MessageSquare className="w-3.5 h-3.5" />
                <span className="font-medium">Room</span>
              </div>
              <div className="p-2 bg-neutral-50 rounded border border-neutral-200 flex items-center justify-between">
                <p className="text-sm text-neutral-900">{media.room.name}</p>
                <button
                  className="p-1 hover:bg-neutral-200 rounded transition-all duration-150"
                  title="View room"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-neutral-600" />
                </button>
              </div>
            </div>
          )}

          {/* Message ID */}
          {media.messageId && (
            <div>
              <p className="text-xs text-neutral-600 mb-1">Message ID</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-2 py-1 bg-neutral-100 rounded text-xs font-mono text-neutral-900">
                  {media.messageId}
                </code>
                <button
                  className="p-1 hover:bg-neutral-200 rounded transition-all duration-150"
                  title="View message"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-neutral-600" />
                </button>
              </div>
            </div>
          )}

          {/* Storage URL */}
          <div>
            <p className="text-xs text-neutral-600 mb-1">Storage Path</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-2 py-1 bg-neutral-100 rounded text-xs font-mono text-neutral-900 truncate">
                {media.storageUrl}
              </code>
              <button
                onClick={handleCopyUrl}
                className="p-1 hover:bg-neutral-200 rounded transition-all duration-150"
                title="Copy URL"
              >
                <Copy className="w-3.5 h-3.5 text-neutral-600" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Actions Footer */}
      <div className="px-4 py-3 border-t border-neutral-200 space-y-2">
        {canOpenFiles && (
          <Button
            variant="primary"
            size="sm"
            icon={<Download className="w-4 h-4" />}
            onClick={() => onDownload(media)}
            className="w-full"
          >
            Download
          </Button>
        )}
        <Button
          variant="default"
          size="sm"
          icon={<Copy className="w-4 h-4" />}
          onClick={handleCopyUrl}
          className="w-full"
        >
          Copy URL
        </Button>
        <Button
          variant="default"
          size="sm"
          icon={<Trash2 className="w-4 h-4" />}
          onClick={() => onDelete(media)}
          className="w-full text-error hover:text-error/90"
        >
          Delete File
        </Button>
      </div>
    </aside>
  );
}
