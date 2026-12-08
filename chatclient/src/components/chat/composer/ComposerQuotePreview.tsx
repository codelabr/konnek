import React from 'react';
import { useTranslation } from 'react-i18next';
import { X, Quote } from 'lucide-react';
import { QuoteThumbnail } from '../QuoteThumbnail';
import { CaptionContent } from '../CaptionContent';
import type { QuoteData } from '../../../store/chatStore';

interface ComposerQuotePreviewProps {
  quoteData: QuoteData;
  onClear: () => void;
}

/** Quote bubble shown above the input while replying to a message. */
export const ComposerQuotePreview: React.FC<ComposerQuotePreviewProps> = ({ quoteData, onClear }) => {
  const { t } = useTranslation();

  return (
    <div className="mx-3 mt-2 p-2 bg-gray-100 rounded border-l-3 border-gray-400">
      <div className="flex items-start gap-2">
        {/* Media thumbnail if present */}
        {quoteData.mediaType && (
          <QuoteThumbnail
            mediaType={quoteData.mediaType}
            thumbnailUrl={quoteData.thumbnailUrl}
            filename={quoteData.filename}
            mimeType={quoteData.mimeType}
            duration={quoteData.duration}
            location={quoteData.location}
            galleryCount={quoteData.galleryCount}
          />
        )}
        {/* Quote icon only if no media */}
        {!quoteData.mediaType && (
          <Quote className="w-3.5 h-3.5 text-gray-400 flex-shrink-0 mt-0.5" />
        )}
        <div className="flex-1 min-w-0">
          {quoteData.senderName && (
            <div className="text-xs font-medium text-gray-600 mb-0.5">
              {quoteData.senderName}
            </div>
          )}
          {quoteData.text && (
            <CaptionContent
              text={quoteData.text}
              isSent={false}
              className="text-sm text-gray-500 italic line-clamp-2"
            />
          )}
        </div>
        <button
          onClick={onClear}
          className="p-0.5 hover:bg-gray-200 rounded transition-colors flex-shrink-0"
          aria-label={t('common.removeQuote', 'Remove quote')}
        >
          <X className="w-3.5 h-3.5 text-gray-400" />
        </button>
      </div>
    </div>
  );
};
