import { useTranslation } from 'react-i18next';
import { Quote } from 'lucide-react';
import { MessageContent } from '../MessageContent';
import { CaptionContent } from '../CaptionContent';
import { QuoteThumbnail } from '../QuoteThumbnail';
import { AnimatedEmoji } from '../AnimatedEmoji';
import { ReadReceipt } from './ReadReceipt';
import type { Message } from '../../../types';

interface TextMessageBodyProps {
  message: Message;
  /** `message.content.text`, already checked to be non-empty */
  text: string;
  isSent: boolean;
  timestamp: string;
  fontSizeClass: string;
  showLinkPreviews: boolean;
  isEmojiOnly: boolean;
  isSingleAnimatedEmoji: boolean;
  isNewest: boolean;
  quoteShaking: boolean;
  currentUserId: number | undefined;
  onQuoteClick: () => void;
  onMentionClick: (userId: number) => void;
}

/** Content of a TEXT bubble: optional quote block, the text (or one big animated emoji) and, for emoji-only messages, the inline time. */
export function TextMessageBody({
  message,
  text,
  isSent,
  timestamp,
  fontSizeClass,
  showLinkPreviews,
  isEmojiOnly,
  isSingleAnimatedEmoji,
  isNewest,
  quoteShaking,
  currentUserId,
  onQuoteClick,
  onMentionClick,
}: TextMessageBodyProps) {
  const { t } = useTranslation();

  return (
    <div className={isEmojiOnly ? '' : 'pb-5'}>
      {/* Quote block if present */}
      {message.content.quote && (
        <div
          onClick={message.content.quote.messageId ? onQuoteClick : undefined}
          className={`mb-2 p-2 rounded border-l-3 transition-colors ${
            isSent
              ? 'bg-white/50 border-brand-300 hover:bg-white/70'
              : 'bg-gray-100 border-gray-300 hover:bg-gray-200/70'
          } ${message.content.quote.messageId ? 'cursor-pointer' : ''} ${
            quoteShaking ? 'animate-shake' : ''
          }`}
        >
          <div className="flex items-start gap-2">
            {/* Media thumbnail if present */}
            {message.content.quote.mediaType && (
              <QuoteThumbnail
                mediaType={message.content.quote.mediaType}
                thumbnailUrl={message.content.quote.thumbnailUrl}
                filename={message.content.quote.filename}
                mimeType={message.content.quote.mimeType}
                duration={message.content.quote.duration}
                location={message.content.quote.location}
                galleryCount={message.content.quote.galleryCount}
              />
            )}
            {/* Quote icon only if no media */}
            {!message.content.quote.mediaType && (
              <Quote className="w-3 h-3 flex-shrink-0 mt-0.5 text-gray-400" />
            )}
            <div className="flex-1 min-w-0">
              {message.content.quote.senderName && (
                <div className="text-xs font-medium mb-0.5 text-gray-600">
                  {message.content.quote.senderName}
                </div>
              )}
              {message.content.quote.text && (
                <CaptionContent
                  text={message.content.quote.text}
                  isSent={isSent}
                  onMentionClick={onMentionClick}
                  className="text-sm italic line-clamp-2 text-gray-500"
                />
              )}
            </div>
          </div>
        </div>
      )}
      {/* Single animated emoji */}
      {isSingleAnimatedEmoji ? (
        <div className="flex justify-center">
          <AnimatedEmoji
            emoji={text}
            isNewest={isNewest}
            messageId={message.id}
          />
        </div>
      ) : (
        <MessageContent
          text={text}
          isSent={isSent}
          onMentionClick={onMentionClick}
          fontSizeClass={fontSizeClass}
          showLinkPreviews={showLinkPreviews}
        />
      )}
      {/* Inline timestamp for emoji-only messages */}
      {isEmojiOnly && (
        <div className={'flex items-center justify-end gap-1 mt-1 text-xs ' +
          (isSent ? 'text-gray-500' : 'text-gray-400')}>
          <span className="opacity-70">
            {timestamp}
            {message.isEdited && (
              <span className="ml-1 italic">({t('message.edited')})</span>
            )}
          </span>
          {isSent && <ReadReceipt message={message} isSent={isSent} currentUserId={currentUserId} />}
        </div>
      )}
    </div>
  );
}
