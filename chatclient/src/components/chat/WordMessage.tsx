import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { FileText, X, Download, Maximize2 } from 'lucide-react';
import DOMPurify from 'dompurify';
import axios from 'axios';
import { mediaApi } from '../../api/mediaApi';
import { useSettingsStore } from '../../store/settingsStore';
import { shouldAutoDownload } from '../../utils/autoDownloadUtils';

interface WordMessageProps {
  mediaId: number;
  filename: string;
  isSent: boolean;
}

export const WordMessage: React.FC<WordMessageProps> = ({
  mediaId,
  filename,
  isSent,
}) => {
  const { t } = useTranslation();
  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [showFullscreen, setShowFullscreen] = useState(false);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [manualLoadRequested, setManualLoadRequested] = useState(false);

  const autoDownloadMedia = useSettingsStore((state) => state.synced?.autoDownloadMedia ?? 'ALWAYS');
  const shouldLoad = shouldAutoDownload(autoDownloadMedia) || manualLoadRequested;
  const isLoading = shouldLoad && !blobUrl && !error;

  useEffect(() => {
    if (!shouldLoad || !mediaId || blobUrl || error) return;

    let cancelled = false;
    const load = async () => {
      let url: string | null = null;
      try {
        const response = await axios.get(mediaApi.getMediaUrl(mediaId), {
          withCredentials: true,
          responseType: 'arraybuffer',
        });

        // Blob URL for download
        const blob = new Blob([response.data], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        });
        url = URL.createObjectURL(blob);

        // Convert to HTML using mammoth and sanitize
        // mammoth (~900 KB with its deps) is loaded on demand, only when a Word preview is rendered
        const { default: mammoth } = await import('mammoth');
        const result = await mammoth.convertToHtml({ arrayBuffer: response.data });
        // Sanitize the HTML to prevent XSS from malicious Word documents
        const sanitizedHtml = DOMPurify.sanitize(result.value, {
          ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'b', 'i', 'u', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'span', 'div', 'a'],
          ALLOWED_ATTR: ['href', 'target', 'rel', 'class', 'style'],
          FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
        });
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        setHtmlContent(sanitizedHtml);
        setBlobUrl(url);
      } catch {
        if (cancelled) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        // Keep the file downloadable even when the preview conversion fails
        if (url) setBlobUrl(url);
        setError(true);
      }
    };
    load();

    return () => {
      cancelled = true;
    };
  }, [shouldLoad, mediaId, blobUrl, error]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [blobUrl]);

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

  const handleManualLoad = () => {
    setManualLoadRequested(true);
  };

  if (error) {
    return (
      <div
        className={
          'flex items-center gap-3 p-3 w-full rounded-lg ' +
          (isSent ? 'bg-white/50 ring-1 ring-brand-200' : 'bg-gray-100')
        }
      >
        <FileText className="text-brand-600" size={32} />
        <div className="flex-1">
          <div className="text-gray-800">
            {t('media.wordUnavailable')}
          </div>
        </div>
      </div>
    );
  }

  // Show placeholder when auto-download is disabled and not manually requested
  if (!shouldLoad && !blobUrl) {
    return (
      <div
        className={`w-full cursor-pointer rounded-lg overflow-hidden transition-colors ${
          isSent ? 'bg-white/50 ring-1 ring-brand-200 hover:bg-white/70' : 'bg-gray-100 hover:bg-gray-200'
        }`}
        onClick={handleManualLoad}
      >
        <div className="w-full h-32 flex flex-col items-center justify-center gap-2">
          <FileText className="text-brand-600" size={32} />
          <span className="text-sm font-medium text-gray-800">{filename}</span>
          <span className={`text-xs ${isSent ? 'text-brand-600' : 'text-gray-500'}`}>
            {t('media.tapToLoad')}
          </span>
        </div>
      </div>
    );
  }

  // Truncate content for preview
  const getPreviewHtml = () => {
    if (!htmlContent) return '';
    // Limit to first 1000 characters of HTML. Cutting can leave a half-open tag/attribute, so the result
    // is sanitized again (DOMPurify re-parses and closes it safely) rather than trusted as-is.
    const truncated = htmlContent.substring(0, 1000) + (htmlContent.length > 1000 ? '...' : '');
    return DOMPurify.sanitize(truncated, {
      ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'b', 'i', 'u', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'span', 'div', 'a'],
      ALLOWED_ATTR: ['href', 'target', 'rel', 'class', 'style'],
    });
  };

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
            {/* Document Preview */}
            <div className="w-full max-h-48 overflow-hidden bg-white p-3 text-gray-900">
              <div
                className="prose prose-sm max-w-none overflow-hidden [&_*]:text-gray-800"
                dangerouslySetInnerHTML={{ __html: getPreviewHtml() }}
              />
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
              <FileText className="text-brand-600 flex-shrink-0" size={20} />
              <span className="text-sm flex-1 break-words text-gray-800">
                {filename}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Fullscreen Modal */}
      {showFullscreen && htmlContent && (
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

          {/* Document Content */}
          <div
            className="flex-1 overflow-auto p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="max-w-4xl mx-auto bg-white rounded-lg p-8 min-h-full text-gray-900">
              <div
                className="prose prose-lg max-w-none [&_*]:text-gray-800"
                dangerouslySetInnerHTML={{ __html: htmlContent }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
