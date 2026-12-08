import { useTranslation } from 'react-i18next';
import { ReadReceipt } from './ReadReceipt';
import type { Message } from '../../../types';

interface ForwardedCommentBubbleProps {
  message: Message;
  /** The personal message the forwarder added */
  comment: string;
  isSent: boolean;
  timestamp: string;
  paddingClass: string;
  fontSizeClass: string;
  currentUserId: number | undefined;
}

/** Dashed bubble under a forwarded message holding the forwarder's comment; it carries the message time. */
export function ForwardedCommentBubble({
  message,
  comment,
  isSent,
  timestamp,
  paddingClass,
  fontSizeClass,
  currentUserId,
}: ForwardedCommentBubbleProps) {
  const { t } = useTranslation();

  return (
    <div
      className={'max-w-md w-fit break-words overflow-hidden shadow-sm border border-dashed mt-0.5 ' +
        paddingClass + ' ' +
        (isSent
          ? 'bg-white border-brand-200 rounded-tl-2xl rounded-tr-sm rounded-bl-2xl rounded-br-md'
          : 'bg-white border-gray-300 rounded-tl-sm rounded-tr-2xl rounded-bl-md rounded-br-2xl')
      }
    >
      <p className={fontSizeClass + ' text-gray-800'}>{comment}</p>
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
    </div>
  );
}
