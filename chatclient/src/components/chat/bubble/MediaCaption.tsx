import { useTranslation } from 'react-i18next';
import { CaptionContent } from '../CaptionContent';
import { ReadReceipt } from './ReadReceipt';
import type { Message } from '../../../types';

interface MediaCaptionProps {
  message: Message;
  isSent: boolean;
  timestamp: string;
  fontSizeClass: string;
  currentUserId: number | undefined;
  onMentionClick: (userId: number) => void;
}

/**
 * Time + read receipt of an image / gallery / video bubble: overlaid on the media when there is
 * no caption, otherwise under the caption.
 */
export function MediaCaption({ message, isSent, timestamp, fontSizeClass, currentUserId, onMentionClick }: MediaCaptionProps) {
  const { t } = useTranslation();

  return (
    <>
      {/* Timestamp overlay for media without caption */}
      {!message.content?.text && (
        <div className="absolute bottom-2 right-2 bg-black/50 text-white text-xs px-2 py-0.5 rounded-full flex items-center gap-1">
          <span>{timestamp}{message.isEdited && ` (${t('message.edited')})`}</span>
          {isSent && <ReadReceipt message={message} isSent={isSent} currentUserId={currentUserId} />}
        </div>
      )}
      {/* Caption with timestamp */}
      {message.content?.text && (
        <div className="p-3 pt-2">
          <CaptionContent
            text={message.content.text}
            isSent={isSent}
            onMentionClick={onMentionClick}
            className={fontSizeClass}
          />
          <div className={'flex items-center justify-end gap-1 mt-2 text-xs ' +
            (isSent ? 'text-gray-500' : 'text-gray-400')}>
            <span className="opacity-70">{timestamp}{message.isEdited && ` (${t('message.edited')})`}</span>
            {isSent && <ReadReceipt message={message} isSent={isSent} currentUserId={currentUserId} />}
          </div>
        </div>
      )}
    </>
  );
}
