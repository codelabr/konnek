import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import type { Message } from '../../types';

interface PinnedMessageItemProps {
  message: Message;
  onClick: () => void;
  onUnpin: () => void;
}

export function PinnedMessageItem({ message, onClick, onUnpin }: PinnedMessageItemProps) {
  const { t } = useTranslation();
  const [isHovered, setIsHovered] = useState(false);

  const handleUnpin = (e: React.MouseEvent) => {
    e.stopPropagation();
    onUnpin();
  };

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={
        'flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors duration-150 group ' +
        (isHovered ? 'bg-brand-50 border-l-2 border-l-brand-500' : 'border-l-2 border-l-transparent')
      }
    >
      <Avatar
        src={message.sender.avatarUrl}
        alt={message.sender.displayName}
        size="sm"
      />
      <div className="flex-1 min-w-0">
        <div className="text-xs font-semibold text-gray-700 mb-0.5">{message.sender.displayName}</div>
        <div className="text-sm text-gray-600 truncate leading-tight">
          {message.content?.text || t('message.mediaMessage')}
        </div>
      </div>
      <button
        onClick={handleUnpin}
        className={`p-1.5 rounded-full transition-all duration-150 ${isHovered ? 'opacity-100 bg-gray-200 hover:bg-gray-300' : 'opacity-0 group-hover:opacity-100'}`}
      >
        <X className="w-3.5 h-3.5 text-gray-500" />
      </button>
    </div>
  );
}
