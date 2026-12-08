import { useTranslation } from 'react-i18next';
import { AudioMessage } from '../AudioMessage';
import { FileMessage } from '../FileMessage';
import { PdfMessage } from '../PdfMessage';
import { MarkdownMessage } from '../MarkdownMessage';
import { WordMessage } from '../WordMessage';
import { ExcelMessage } from '../ExcelMessage';
import { PowerPointMessage } from '../PowerPointMessage';
import { CaptionContent } from '../CaptionContent';
import { ReadReceipt } from './ReadReceipt';
import type { Message } from '../../../types';

interface FileMessageBodyProps {
  message: Message;
  isSent: boolean;
  timestamp: string;
  fontSizeClass: string;
  currentUserId: number | undefined;
  onMentionClick: (userId: number) => void;
}

/** Content of a FILE bubble: audio player, inline document preview or a generic file card. */
export function FileMessageBody({ message, isSent, timestamp, fontSizeClass, currentUserId, onMentionClick }: FileMessageBodyProps) {
  const { t } = useTranslation();

  const filename = message.content?.filename || message.media?.filename || 'file';
  const mimeType = message.content?.mimeType || message.media?.mimeType || 'application/octet-stream';
  const mediaId = message.media?.id || message.content?.mediaId;
  const ext = filename.split('.').pop()?.toLowerCase() || '';

  // Audio files (mp3, wav, ogg, etc.)
  if (mimeType.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a', 'wma'].includes(ext)) {
    return (
      <div className="p-3">
        <AudioMessage
          mediaId={mediaId}
          duration={message.content?.duration || 0}
          mimeType={mimeType}
          isSent={isSent}
        />
        {message.content?.text && (
          <CaptionContent
            text={message.content.text}
            isSent={isSent}
            onMentionClick={onMentionClick}
            className={`${fontSizeClass} mt-2`}
          />
        )}
      </div>
    );
  }

  // Helper for document timestamp
  const renderDocTimestamp = () => (
    <div className={'flex items-center justify-end gap-1 text-xs mt-1 ' +
      (isSent ? 'text-gray-500' : 'text-gray-400')}>
      <span className="opacity-70">{timestamp}{message.isEdited && ` (${t('message.edited')})`}</span>
      {isSent && <ReadReceipt message={message} isSent={isSent} currentUserId={currentUserId} />}
    </div>
  );

  // PDF files
  if (mimeType === 'application/pdf' || ext === 'pdf') {
    return (
      <div className="w-full">
        <PdfMessage
          mediaId={mediaId}
          filename={filename}
          isSent={isSent}
        />
        <div className="px-3 pb-2">
          {message.content?.text && (
            <CaptionContent
              text={message.content.text}
              isSent={isSent}
              onMentionClick={onMentionClick}
              className={`${fontSizeClass} mb-1`}
            />
          )}
          {renderDocTimestamp()}
        </div>
      </div>
    );
  }

  // Markdown files
  if (mimeType === 'text/markdown' || ext === 'md' || ext === 'markdown') {
    return (
      <div className="w-full">
        <MarkdownMessage
          mediaId={mediaId}
          filename={filename}
          isSent={isSent}
        />
        <div className="px-3 pb-2">
          {message.content?.text && (
            <CaptionContent
              text={message.content.text}
              isSent={isSent}
              onMentionClick={onMentionClick}
              className={`${fontSizeClass} mb-1`}
            />
          )}
          {renderDocTimestamp()}
        </div>
      </div>
    );
  }

  // Word documents (.docx)
  if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || ext === 'docx') {
    return (
      <div className="w-full">
        <WordMessage
          mediaId={mediaId}
          filename={filename}
          isSent={isSent}
        />
        <div className="px-3 pb-2">
          {message.content?.text && (
            <CaptionContent
              text={message.content.text}
              isSent={isSent}
              onMentionClick={onMentionClick}
              className={`${fontSizeClass} mb-1`}
            />
          )}
          {renderDocTimestamp()}
        </div>
      </div>
    );
  }

  // Excel spreadsheets (.xlsx, .xls)
  if (mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      mimeType === 'application/vnd.ms-excel' ||
      ext === 'xlsx' || ext === 'xls') {
    return (
      <div className="w-full">
        <ExcelMessage
          mediaId={mediaId}
          filename={filename}
          isSent={isSent}
        />
        <div className="px-3 pb-2">
          {message.content?.text && (
            <CaptionContent
              text={message.content.text}
              isSent={isSent}
              onMentionClick={onMentionClick}
              className={`${fontSizeClass} mb-1`}
            />
          )}
          {renderDocTimestamp()}
        </div>
      </div>
    );
  }

  // PowerPoint presentations (.pptx, .ppt)
  if (mimeType === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
      mimeType === 'application/vnd.ms-powerpoint' ||
      ext === 'pptx' || ext === 'ppt') {
    return (
      <div className="w-full">
        <PowerPointMessage
          mediaId={mediaId}
          filename={filename}
          isSent={isSent}
        />
        <div className="px-3 pb-2">
          {message.content?.text && (
            <CaptionContent
              text={message.content.text}
              isSent={isSent}
              onMentionClick={onMentionClick}
              className={`${fontSizeClass} mb-1`}
            />
          )}
          {renderDocTimestamp()}
        </div>
      </div>
    );
  }

  // Default file display
  return (
    <div className="p-3">
      <FileMessage
        mediaId={mediaId}
        filename={filename}
        size={message.content?.size || message.media?.size || 0}
        mimeType={mimeType}
        isSent={isSent}
      />
      {message.content?.text && (
        <CaptionContent
          text={message.content.text}
          isSent={isSent}
          onMentionClick={onMentionClick}
          className={`${fontSizeClass} mt-2`}
        />
      )}
    </div>
  );
}
