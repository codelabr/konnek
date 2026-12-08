import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { FileText, X, Download, Maximize2 } from 'lucide-react';
import axios from 'axios';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { mediaApi } from '../../api/mediaApi';
import { useSettingsStore } from '../../store/settingsStore';
import { shouldAutoDownload } from '../../utils/autoDownloadUtils';

type PdfjsModule = typeof import('pdfjs-dist/build/pdf.mjs');

// pdf.js (~630 KB) is loaded on demand, the first time a PDF preview is rendered
let pdfjsPromise: Promise<PdfjsModule> | null = null;
function loadPdfjs(): Promise<PdfjsModule> {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist/build/pdf.mjs')
      .then((pdfjsLib) => {
        // Bundled pdf.js worker (same version as the library, served from our origin — no third-party CDN code)
        pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
        return pdfjsLib;
      })
      .catch((err: unknown) => {
        pdfjsPromise = null;
        throw err;
      });
  }
  return pdfjsPromise;
}

interface PdfMessageProps {
  mediaId: number;
  filename: string;
  isSent: boolean;
}

export const PdfMessage: React.FC<PdfMessageProps> = ({
  mediaId,
  filename,
  isSent,
}) => {
  const { t } = useTranslation();
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [showFullscreen, setShowFullscreen] = useState(false);
  const [manualLoadRequested, setManualLoadRequested] = useState(false);

  const autoDownloadMedia = useSettingsStore((state) => state.synced?.autoDownloadMedia ?? 'ALWAYS');
  const shouldLoad = shouldAutoDownload(autoDownloadMedia) || manualLoadRequested;
  const isLoading = shouldLoad && !pdfUrl && !error;

  useEffect(() => {
    if (!shouldLoad || !mediaId || pdfUrl || error) return;

    let cancelled = false;
    const load = async () => {
      let url: string | null = null;
      try {
        const response = await axios.get(mediaApi.getMediaUrl(mediaId), {
          withCredentials: true,
          responseType: 'arraybuffer',
        });

        // Blob URL for fullscreen iframe viewing
        const blob = new Blob([response.data], { type: 'application/pdf' });
        url = URL.createObjectURL(blob);

        // Render first page thumbnail using pdf.js
        let dataUrl: string | null = null;
        try {
          const pdfjsLib = await loadPdfjs();
          const pdf = await pdfjsLib.getDocument({ data: response.data }).promise;
          const page = await pdf.getPage(1);

          // Calculate scale to fit the preview area (full width, 192px height)
          const previewHeight = 192;
          const viewport = page.getViewport({ scale: 1 });
          const scale = previewHeight / viewport.height;
          const scaledViewport = page.getViewport({ scale });

          // Create an offscreen canvas for rendering
          const canvas = document.createElement('canvas');
          const context = canvas.getContext('2d');

          if (context) {
            canvas.width = scaledViewport.width;
            canvas.height = scaledViewport.height;

            await page.render({
              canvasContext: context,
              viewport: scaledViewport,
            }).promise;

            dataUrl = canvas.toDataURL('image/png');
          }
        } catch (pdfError) {
          // Fall back to the placeholder if pdf.js fails
          console.error('Failed to render PDF thumbnail:', pdfError);
        }

        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        if (dataUrl) setThumbnailUrl(dataUrl);
        setPdfUrl(url);
      } catch (err) {
        if (cancelled) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        console.error('Failed to fetch PDF:', err);
        // Keep the file downloadable even when the preview fails
        if (url) setPdfUrl(url);
        setError(true);
      }
    };
    load();

    return () => {
      cancelled = true;
    };
  }, [shouldLoad, mediaId, pdfUrl, error]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (pdfUrl) {
        URL.revokeObjectURL(pdfUrl);
      }
    };
  }, [pdfUrl]);

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!pdfUrl) return;

    const link = document.createElement('a');
    link.href = pdfUrl;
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
        <FileText className="text-red-500" size={32} />
        <div className="flex-1">
          <div className="text-gray-800">
            {t('media.pdfUnavailable')}
          </div>
        </div>
      </div>
    );
  }

  // Show placeholder when auto-download is disabled and not manually requested
  if (!shouldLoad && !pdfUrl) {
    return (
      <div
        className={`w-full cursor-pointer rounded-lg overflow-hidden transition-colors ${
          isSent ? 'bg-white/50 ring-1 ring-brand-200 hover:bg-white/70' : 'bg-gray-100 hover:bg-gray-200'
        }`}
        onClick={handleManualLoad}
      >
        <div className="w-full h-48 flex flex-col items-center justify-center gap-2">
          <FileText className="text-red-500" size={32} />
          <span className="text-sm font-medium text-gray-800">{filename}</span>
          <span className={`text-xs ${isSent ? 'text-brand-600' : 'text-gray-500'}`}>
            {t('media.tapToLoad')}
          </span>
        </div>
      </div>
    );
  }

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
          <div className="w-full h-48 flex items-center justify-center">
            <div className="w-8 h-8 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="relative group">
            {/* PDF Thumbnail Preview */}
            <div className="w-full h-48 overflow-hidden bg-white flex items-center justify-center">
              {thumbnailUrl ? (
                <img
                  src={thumbnailUrl}
                  alt={`${filename} preview`}
                  className="h-full w-auto object-contain"
                />
              ) : (
                // Fallback if thumbnail generation failed
                <div className="flex flex-col items-center justify-center text-gray-400">
                  <FileText size={48} />
                  <span className="text-sm mt-2">PDF Preview</span>
                </div>
              )}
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
              <FileText className="text-red-500 flex-shrink-0" size={20} />
              <span className="text-sm flex-1 break-words text-gray-800">
                {filename}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Fullscreen Modal */}
      {showFullscreen && pdfUrl && (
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

          {/* PDF Viewer (iframe for native viewing experience) */}
          <div
            className="flex-1 p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <iframe
              src={pdfUrl}
              className="w-full h-full rounded-lg bg-white"
              title={filename}
            />
          </div>
        </div>
      )}
    </>
  );
};
