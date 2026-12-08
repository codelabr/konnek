import React from 'react';
import { useTranslation } from 'react-i18next';
import { Paperclip, X } from 'lucide-react';
import type { AttachedFile } from './types';

interface AttachedFilesPreviewProps {
  /** Non-image attachments (images are shown by ImageGalleryPreview). */
  files: AttachedFile[];
  isUploading: boolean;
  onRemove: (fileId: string) => void;
}

/** Thumbnails for attached videos, audio and generic files, with upload progress. */
export const AttachedFilesPreview: React.FC<AttachedFilesPreviewProps> = ({ files, isUploading, onRemove }) => {
  const { t } = useTranslation();

  return (
    <div className="flex flex-wrap gap-3 px-4 py-2">
      {files.map((file) => (
        <div key={file.id} className="relative">
          {/* Video preview */}
          {file.type === 'video' && file.preview && (
            <div className="relative w-24 h-24 rounded border border-gray-200 overflow-hidden bg-gray-900">
              <video
                src={file.preview}
                className="w-full h-full object-cover"
                muted
              />
              <div className="absolute inset-0 flex items-center justify-center">
                {file.uploadProgress !== undefined ? (
                  <span className="text-white text-sm font-medium">{file.uploadProgress}%</span>
                ) : (
                  <div className="w-8 h-8 rounded-full bg-white/80 flex items-center justify-center">
                    <div className="w-0 h-0 border-l-[8px] border-l-gray-800 border-y-[6px] border-y-transparent ml-1" />
                  </div>
                )}
              </div>
              {!file.uploadProgress && !isUploading && (
                <button
                  onClick={() => onRemove(file.id)}
                  className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600"
                  aria-label={t('common.removeFile', 'Remove file')}
                >
                  <X size={16} />
                </button>
              )}
            </div>
          )}
          {/* Generic file preview */}
          {(file.type === 'file' || file.type === 'audio') && (
            <div className="relative w-24 h-24 rounded border border-gray-200 flex flex-col items-center justify-center bg-gray-50 p-2">
              <Paperclip size={24} className="text-gray-400 mb-1" />
              <div className="text-xs font-medium text-gray-600 truncate w-full text-center">
                {file.file.name.length > 12
                  ? file.file.name.substring(0, 10) + '...'
                  : file.file.name}
              </div>
              <div className="text-xs text-gray-400">
                {(file.file.size / 1024).toFixed(0)} KB
              </div>
              {file.uploadProgress !== undefined && (
                <div className="absolute inset-0 bg-black/50 flex items-center justify-center rounded">
                  <span className="text-white text-sm font-medium">{file.uploadProgress}%</span>
                </div>
              )}
              {file.uploadError && (
                <div className="absolute inset-0 bg-red-500/80 flex items-center justify-center rounded">
                  <span className="text-white text-xs">{t('common.failed')}</span>
                </div>
              )}
              {!file.uploadProgress && !file.uploadError && !isUploading && (
                <button
                  onClick={() => onRemove(file.id)}
                  className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600"
                  aria-label={t('common.removeFile', 'Remove file')}
                >
                  <X size={16} />
                </button>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
};
