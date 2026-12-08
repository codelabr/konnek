import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { UserPlus, Loader2, Send } from 'lucide-react';
import { DraggableDialog } from '../common/DraggableDialog';

interface FriendRequestDialogProps {
  isOpen: boolean;
  displayName: string;
  onClose: () => void;
  onSend: (message: string) => Promise<void>;
}

const MAX_MESSAGE_LENGTH = 250;

export function FriendRequestDialog({
  isOpen,
  displayName,
  onClose,
  onSend,
}: FriendRequestDialogProps) {
  const { t, i18n } = useTranslation();
  const [message, setMessage] = useState('');
  const [isSending, setIsSending] = useState(false);

  // Set default message based on language
  useEffect(() => {
    if (isOpen) {
      const defaultMessage = i18n.language === 'vi'
        ? 'Xin chào! Tôi muốn kết bạn với bạn.'
        : "Hi! I'd like to connect with you.";
      setMessage(defaultMessage);
    }
  }, [isOpen, i18n.language]);

  const handleSend = useCallback(async () => {
    if (isSending) return;

    setIsSending(true);
    try {
      await onSend(message.trim());
      onClose();
    } catch (error) {
      console.error('Failed to send friend request:', error);
    } finally {
      setIsSending(false);
    }
  }, [message, onSend, onClose, isSending]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && e.ctrlKey) {
      e.preventDefault();
      handleSend();
    }
  }, [handleSend]);

  const remainingChars = MAX_MESSAGE_LENGTH - message.length;
  const isOverLimit = remainingChars < 0;

  return (
    <DraggableDialog
      open={isOpen}
      onClose={onClose}
      title={t('friends.addMessageFor', { name: displayName })}
      width="max-w-sm"
      minWidth="min-w-[320px]"
      renderFooter={
        <div className="flex items-center justify-between px-5 py-3.5 bg-gradient-to-t from-gray-50 to-gray-50/80 border-t border-gray-100">
          <button
            onClick={onClose}
            disabled={isSending}
            className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-all duration-150 disabled:opacity-50"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={handleSend}
            disabled={isSending || isOverLimit}
            className="group relative flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-brand-600 to-brand-500 hover:from-brand-500 hover:to-brand-600 rounded-xl shadow-md shadow-brand-200 hover:shadow-lg hover:shadow-brand-300 active:scale-[0.98] transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none disabled:hover:shadow-none disabled:active:scale-100"
          >
            {isSending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            )}
            <span>{t('friends.sendRequest')}</span>
          </button>
        </div>
      }
    >
      <div onKeyDown={handleKeyDown}>
        {/* Icon and subtitle */}
        <div className="flex items-center gap-3 mb-4">
          <div className="flex items-center justify-center w-10 h-10 rounded-full bg-brand-50">
            <UserPlus className="w-5 h-5 text-brand-600" />
          </div>
          <p className="text-sm text-gray-500">
            {t('friends.messageHint')}
          </p>
        </div>

        {/* Message textarea */}
        <div className="relative">
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={t('friends.messagePlaceholder')}
            maxLength={MAX_MESSAGE_LENGTH + 10}
            rows={3}
            autoFocus
            className={`w-full px-4 py-3 text-sm border-2 rounded-xl resize-none focus:outline-none transition-all duration-200 ${
              isOverLimit
                ? 'border-red-300 focus:border-red-400 bg-red-50/30'
                : 'border-gray-200 focus:border-brand-400 hover:border-gray-300 bg-white'
            }`}
          />

          {/* Character counter */}
          <div className="flex justify-end mt-2">
            <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
              isOverLimit
                ? 'text-red-600 bg-red-50'
                : remainingChars <= 20
                  ? 'text-amber-600 bg-amber-50'
                  : 'text-gray-400'
            }`}>
              {message.length}/{MAX_MESSAGE_LENGTH}
            </span>
          </div>
        </div>

        {/* Keyboard hint */}
        <p className="mt-3 text-xs text-gray-400 text-center">
          {t('friends.sendHint')}
        </p>
      </div>
    </DraggableDialog>
  );
}
