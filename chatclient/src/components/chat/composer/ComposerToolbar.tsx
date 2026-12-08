import React, { lazy, Suspense, type ChangeEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Paperclip,
  Image as ImageIcon,
  Camera,
  MapPin,
  Smile,
  MoreHorizontal,
  BarChart3,
} from 'lucide-react';
import { AudioRecorder } from '../AudioRecorder';
import { Tooltip } from '../../common/Tooltip';

// Rarely-used heavy panel loads on demand: emoji-mart (+ dataset)
const EmojiPickerPanel = lazy(() =>
  import('../EmojiPickerPanel').then((m) => ({ default: m.EmojiPickerPanel })),
);

interface ComposerToolbarProps {
  isEditing: boolean;
  showEmojiPicker: boolean;
  onToggleEmojiPicker: () => void;
  onEmojiSelect: (emoji: { native: string }) => void;
  emojiI18n: object;
  imageInputRef: RefObject<HTMLInputElement | null>;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onFileSelect: (event: ChangeEvent<HTMLInputElement>, inputType: 'image' | 'file') => void;
  onAudioSend: (audioBlob: Blob, duration: number) => void;
  onAudioCancel: () => void;
  showMoreMenu: boolean;
  onToggleMoreMenu: () => void;
  canCreatePoll: boolean;
  onCreatePoll: () => void;
  onOpenCamera: () => void;
  onOpenLocation: () => void;
}

/** Action buttons row above the text input: emoji, attachments, voice recorder and the "more" menu. */
export const ComposerToolbar: React.FC<ComposerToolbarProps> = ({
  isEditing,
  showEmojiPicker,
  onToggleEmojiPicker,
  onEmojiSelect,
  emojiI18n,
  imageInputRef,
  fileInputRef,
  onFileSelect,
  onAudioSend,
  onAudioCancel,
  showMoreMenu,
  onToggleMoreMenu,
  canCreatePoll,
  onCreatePoll,
  onOpenCamera,
  onOpenLocation,
}) => {
  const { t } = useTranslation();

  return (
    <div className="flex items-center gap-1 px-4 py-2">
      {/* Emoji picker button */}
      <div className="relative emoji-picker-container flex items-center">
        <Tooltip text={t('composer.addEmoji')} align="start">
          <button
            onClick={onToggleEmojiPicker}
            className="p-2 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-700 transition-colors"
          >
            <Smile size={20} />
          </button>
        </Tooltip>

        {showEmojiPicker && (
          <div className="absolute bottom-full mb-2 left-0 z-50 rounded-lg shadow-lg border border-gray-200 overflow-hidden">
            <Suspense fallback={<div className="w-[352px] h-[435px] bg-white flex items-center justify-center"><div className="w-6 h-6 border-2 border-gray-300 border-t-transparent rounded-full animate-spin" /></div>}>
              <EmojiPickerPanel onEmojiSelect={onEmojiSelect} i18n={emojiI18n} />
            </Suspense>
          </div>
        )}
      </div>

      {/* Attachment buttons - hidden when editing */}
      {!isEditing && (
        <>
          {/* Image attachment button */}
          <Tooltip text={t('composer.attachImage')}>
            <button
              onClick={() => imageInputRef.current?.click()}
              className="p-2 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-700 transition-colors"
            >
              <ImageIcon size={20} />
            </button>
          </Tooltip>
          <input
            ref={imageInputRef}
            type="file"
            multiple
            accept="image/*"
            onChange={(e) => onFileSelect(e, 'image')}
            className="hidden"
            data-testid="image-input"
          />

          {/* File attachment button */}
          <Tooltip text={t('composer.attachFile')}>
            <button
              onClick={() => fileInputRef.current?.click()}
              aria-label={t('composer.attachFile')}
              className="p-2 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-700 transition-colors"
            >
              <Paperclip size={20} />
            </button>
          </Tooltip>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={(e) => onFileSelect(e, 'file')}
            className="hidden"
            data-testid="file-input"
          />

          {/* Audio recorder */}
          <AudioRecorder onSend={onAudioSend} onCancel={onAudioCancel} />

          {/* Separator */}
          <div className="h-6 w-px bg-gray-200 mx-1" />
        </>
      )}

      {/* More button with dropdown */}
      {!isEditing && (
        <div className="relative more-menu-container flex items-center">
          <Tooltip text={t('composer.moreOptions')}>
            <button
              onClick={onToggleMoreMenu}
              className="p-2 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-700 transition-colors"
            >
              <MoreHorizontal size={20} />
            </button>
          </Tooltip>
          {showMoreMenu && (
            <div className="absolute bottom-full mb-2 left-0 bg-white border border-gray-200 rounded-lg shadow-lg py-1 z-10 min-w-[160px]">
              {canCreatePoll && (
                <button
                  onClick={onCreatePoll}
                  className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                >
                  <BarChart3 size={18} />
                  <span>{t('poll.createPoll')}</span>
                </button>
              )}
              <button
                onClick={onOpenCamera}
                className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
              >
                <Camera size={18} />
                <span>{t('composer.camera')}</span>
              </button>
              <button
                onClick={onOpenLocation}
                className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
              >
                <MapPin size={18} />
                <span>{t('composer.location')}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
