import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Presentation, X, Download, Maximize2, ChevronLeft, ChevronRight } from 'lucide-react';
import axios from 'axios';
import { mediaApi } from '../../api/mediaApi';
import { useSettingsStore } from '../../store/settingsStore';
import { shouldAutoDownload } from '../../utils/autoDownloadUtils';

interface PowerPointMessageProps {
  mediaId: number;
  filename: string;
  isSent: boolean;
}

interface SlideContent {
  slideNumber: number;
  texts: string[];
}

export const PowerPointMessage: React.FC<PowerPointMessageProps> = ({
  mediaId,
  filename,
  isSent,
}) => {
  const { t } = useTranslation();
  const [slides, setSlides] = useState<SlideContent[]>([]);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [error, setError] = useState(false);
  const [showFullscreen, setShowFullscreen] = useState(false);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [manualLoadRequested, setManualLoadRequested] = useState(false);

  const autoDownloadMedia = useSettingsStore((state) => state.synced?.autoDownloadMedia ?? 'ALWAYS');
  const shouldLoad = shouldAutoDownload(autoDownloadMedia) || manualLoadRequested;
  const isLoading = shouldLoad && !blobUrl && !error;

  // Extract text content from slide XML
  const extractTextFromSlideXml = useCallback((xml: string): string[] => {
    const texts: string[] = [];

    // Also look for paragraph breaks
    const parts = xml.split(/<a:p[^>]*>/);

    for (const part of parts) {
      const partTexts = part.match(/<a:t>([^<]*)<\/a:t>/g);
      if (partTexts) {
        const paragraphText = partTexts
          .map(t => t.replace(/<\/?a:t>/g, ''))
          .join('');
        if (paragraphText.trim()) {
          texts.push(paragraphText.trim());
        }
      }
    }

    return texts;
  }, []);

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
          type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
        });
        url = URL.createObjectURL(blob);

        // Parse PowerPoint file
        // jszip is loaded on demand, only when a PowerPoint preview is rendered
        const { default: JSZip } = await import('jszip');
        const zip = await JSZip.loadAsync(response.data);
        const slideContents: SlideContent[] = [];

        // Find all slide XML files
        const slideFiles = Object.keys(zip.files)
          .filter(name => name.match(/ppt\/slides\/slide\d+\.xml$/))
          .sort((a, b) => {
            const numA = parseInt(a.match(/slide(\d+)/)?.[1] || '0');
            const numB = parseInt(b.match(/slide(\d+)/)?.[1] || '0');
            return numA - numB;
          });

        for (let i = 0; i < slideFiles.length; i++) {
          const slideFile = zip.files[slideFiles[i]];
          if (slideFile) {
            const content = await slideFile.async('text');
            const texts = extractTextFromSlideXml(content);
            slideContents.push({
              slideNumber: i + 1,
              texts,
            });
          }
        }

        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        setSlides(slideContents);
        setBlobUrl(url);
      } catch (err) {
        if (cancelled) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        console.error('Failed to fetch/parse PowerPoint:', err);
        // Keep the file downloadable even when the preview fails
        if (url) setBlobUrl(url);
        setError(true);
      }
    };
    load();

    return () => {
      cancelled = true;
    };
  }, [shouldLoad, mediaId, blobUrl, error, extractTextFromSlideXml]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [blobUrl]);

  const handleManualLoad = () => {
    setManualLoadRequested(true);
  };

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

  const nextSlide = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentSlide < slides.length - 1) {
      setCurrentSlide(currentSlide + 1);
    }
  };

  const prevSlide = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentSlide > 0) {
      setCurrentSlide(currentSlide - 1);
    }
  };

  if (error) {
    return (
      <div
        className={
          'flex items-center gap-3 p-3 w-full rounded-lg ' +
          (isSent ? 'bg-white/50 ring-1 ring-brand-200' : 'bg-gray-100')
        }
      >
        <Presentation className="text-orange-500" size={32} />
        <div className="flex-1">
          <div className="text-gray-800">
            {t('media.powerpointUnavailable')}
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
        <div className="w-full h-36 flex flex-col items-center justify-center gap-2">
          <Presentation className="text-orange-500" size={32} />
          <span className="text-sm font-medium text-gray-800">{filename}</span>
          <span className={`text-xs ${isSent ? 'text-brand-600' : 'text-gray-500'}`}>
            {t('media.tapToLoad')}
          </span>
        </div>
      </div>
    );
  }

  const currentSlideContent = slides[currentSlide];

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
          <div className="w-full h-36 flex items-center justify-center">
            <div className="w-8 h-8 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="relative group">
            {/* Slide Preview */}
            <div className="w-full h-36 overflow-hidden bg-white p-3 text-gray-900">
              {currentSlideContent && currentSlideContent.texts.length > 0 ? (
                <div className="text-sm space-y-1">
                  {currentSlideContent.texts.slice(0, 4).map((text, index) => (
                    <p
                      key={index}
                      className={
                        index === 0
                          ? 'font-semibold text-gray-900 truncate'
                          : 'text-gray-700 truncate text-xs'
                      }
                    >
                      {text}
                    </p>
                  ))}
                  {currentSlideContent.texts.length > 4 && (
                    <p className="text-gray-400 text-xs">...</p>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-center h-full text-gray-400 text-sm">
                  Slide {currentSlide + 1}
                </div>
              )}
            </div>

            {/* Slide counter */}
            <div className="absolute bottom-12 right-2 bg-black/50 text-white text-xs px-2 py-1 rounded">
              {currentSlide + 1} / {slides.length}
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
              <Presentation className="text-orange-500 flex-shrink-0" size={20} />
              <span className="text-sm flex-1 break-words text-gray-800">
                {filename}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Fullscreen Modal */}
      {showFullscreen && slides.length > 0 && (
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

          {/* Slide Content */}
          <div
            className="flex-1 flex items-center justify-center p-4"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Previous button */}
            <button
              className={
                'p-3 rounded-full bg-white/10 hover:bg-white/20 text-white mr-4 ' +
                (currentSlide === 0 ? 'opacity-30 cursor-not-allowed' : '')
              }
              onClick={prevSlide}
              disabled={currentSlide === 0}
            >
              <ChevronLeft size={24} />
            </button>

            {/* Slide */}
            <div className="flex-1 max-w-4xl bg-white rounded-lg p-8 min-h-[60vh] max-h-[80vh] overflow-auto text-gray-900">
              <div className="text-sm text-gray-500 mb-4">
                Slide {currentSlide + 1} of {slides.length}
              </div>
              {currentSlideContent && currentSlideContent.texts.length > 0 ? (
                <div className="space-y-3">
                  {currentSlideContent.texts.map((text, index) => (
                    <p
                      key={index}
                      className={
                        index === 0
                          ? 'text-2xl font-bold text-gray-900'
                          : 'text-lg text-gray-800'
                      }
                    >
                      {text}
                    </p>
                  ))}
                </div>
              ) : (
                <div className="flex items-center justify-center h-full text-gray-400">
                  No text content on this slide
                </div>
              )}
            </div>

            {/* Next button */}
            <button
              className={
                'p-3 rounded-full bg-white/10 hover:bg-white/20 text-white ml-4 ' +
                (currentSlide === slides.length - 1 ? 'opacity-30 cursor-not-allowed' : '')
              }
              onClick={nextSlide}
              disabled={currentSlide === slides.length - 1}
            >
              <ChevronRight size={24} />
            </button>
          </div>

          {/* Slide Thumbnails */}
          <div className="flex justify-center gap-2 p-4 bg-black/50 overflow-x-auto">
            {slides.map((_slide, index) => (
              <button
                key={index}
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentSlide(index);
                }}
                className={
                  'w-16 h-12 rounded border-2 flex items-center justify-center text-xs ' +
                  (currentSlide === index
                    ? 'border-orange-500 bg-white text-gray-900'
                    : 'border-gray-600 bg-gray-800 text-gray-400 hover:border-gray-400')
                }
              >
                {index + 1}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
};
