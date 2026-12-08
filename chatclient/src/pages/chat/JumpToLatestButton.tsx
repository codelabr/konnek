import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';

interface JumpToLatestButtonProps {
  isViewingHistory: boolean;
  newMessageCount: number;
  onClick: () => void;
}

/** Floating button at the bottom of the message area: back to the latest messages (amber while viewing history). */
export function JumpToLatestButton({ isViewingHistory, newMessageCount, onClick }: JumpToLatestButtonProps) {
  const { t } = useTranslation();

  return (
    <button
      onClick={onClick}
      className={`absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 px-4 py-2 text-white rounded-full shadow-lg transition-colors z-30 ${
        isViewingHistory
          ? 'bg-amber-500 hover:bg-amber-600'
          : 'bg-brand-500 hover:bg-brand-600'
      }`}
    >
      <ChevronDown className="w-4 h-4" />
      {isViewingHistory
        ? t('chat.jumpToLatest')
        : newMessageCount > 0
          ? t('chat.newMessages', { count: newMessageCount })
          : t('chat.jumpToLatest')}
    </button>
  );
}
