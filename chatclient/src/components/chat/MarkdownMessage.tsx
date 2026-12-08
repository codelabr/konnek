import React, { useState, useEffect, lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { FileText, X, Download, Maximize2 } from 'lucide-react';
import axios from 'axios';
import { mediaApi } from '../../api/mediaApi';

const MarkdownRenderer = lazy(() =>
  import('./MarkdownRenderer').then((m) => ({ default: m.MarkdownRenderer })),
);

interface MarkdownMessageProps {
  mediaId: number;
  filename: string;
  isSent: boolean;
}

export const MarkdownMessage: React.FC<MarkdownMessageProps> = ({
  mediaId,
  filename,
  isSent,
}) => {
  const { t } = useTranslation();
  const [content, setContent] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);
  const [showFullscreen, setShowFullscreen] = useState(false);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!mediaId) return;

    let cancelled = false;

    const fetchMarkdown = async () => {
      try {
        const response = await axios.get(
          mediaApi.getMediaUrl(mediaId),
          {
            withCredentials: true,
            responseType: 'blob',
          }
        );

        if (cancelled) return;

        // Create blob URL for download
        const url = URL.createObjectURL(response.data);
        setBlobUrl(url);

        // Read content as text
        const text = await response.data.text();
        setContent(text);
        setIsLoading(false);
      } catch (err) {
        if (!cancelled) {
          console.error('Failed to fetch Markdown:', err);
          setError(true);
          setIsLoading(false);
        }
      }
    };

    fetchMarkdown();

    return () => {
      cancelled = true;
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [mediaId]);

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!blobUrl) return;

    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (error) {
    return (
      <div
        className={
          'flex items-center gap-3 p-3 w-full rounded-lg ' +
          (isSent ? 'bg-white/50 ring-1 ring-brand-200' : 'bg-gray-100')
        }
      >
        <FileText className="text-purple-500" size={32} />
        <div className="flex-1">
          <div className="text-gray-800">
            {t('media.markdownUnavailable')}
          </div>
        </div>
      </div>
    );
  }

  // Truncate content for preview
  const previewContent = content
    ? content.length > 500
      ? content.substring(0, 500) + '...'
      : content
    : '';

  return (
    <>
      <div
        className={
          'w-full cursor-pointer rounded-lg overflow-hidden ' +
          (isSent ? 'bg-white/50 ring-1 ring-brand-200' : 'bg-gray-100')
        }
        onClick={() => setShowFullscreen(true)}
      >
        {isLoading ? (
          <div className="w-full h-32 flex items-center justify-center">
            <div className="w-8 h-8 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="relative group">
            {/* Markdown Preview */}
            <div className="w-full max-h-48 overflow-hidden bg-white p-3">
              <div className="prose prose-sm max-w-none text-gray-800 overflow-hidden">
                <Suspense fallback={<div className="whitespace-pre-wrap">{previewContent}</div>}>
                  <MarkdownRenderer content={previewContent} />
                </Suspense>
              </div>
            </div>

            {/* Overlay with actions */}
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
              <Maximize2 className="text-white" size={24} />
            </div>

            {/* Filename bar */}
            <div
              className={
                'flex items-center gap-2 p-2 ' +
                (isSent ? 'bg-gray-50' : 'bg-gray-200')
              }
            >
              <FileText className="text-purple-500 flex-shrink-0" size={20} />
              <span className="text-sm flex-1 break-words text-gray-800">
                {filename}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Fullscreen Modal */}
      {showFullscreen && content && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col"
          onClick={() => setShowFullscreen(false)}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 bg-black/50">
            <span className="text-white text-sm">{filename}</span>
            <div className="flex items-center gap-2">
              <button
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white"
                onClick={handleDownload}
              >
                <Download size={20} />
              </button>
              <button
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white"
                onClick={() => setShowFullscreen(false)}
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* Markdown Content */}
          <div
            className="flex-1 overflow-auto p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="max-w-4xl mx-auto bg-white rounded-lg p-6">
              <div className="prose prose-lg max-w-none">
                <Suspense fallback={<div className="whitespace-pre-wrap">{content}</div>}>
                  <MarkdownRenderer content={content} />
                </Suspense>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
