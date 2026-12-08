import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { Tooltip } from '../../common/Tooltip';
import type { Message, User } from '../../../types';

interface ReactionBadgesProps {
  message: Message;
  isSent: boolean;
  currentUser: User | null;
  currentUserReaction: string | null;
  onRemoveReaction: () => void;
  onShowDetails: () => void;
}

/** Reaction summary pinned under a bubble (top 3 emojis, total count, remove button). Render only when the message has reactions. */
export function ReactionBadges({
  message,
  isSent,
  currentUser,
  currentUserReaction,
  onRemoveReaction,
  onShowDetails,
}: ReactionBadgesProps) {
  const { t } = useTranslation();
  const reactions = message.reactions ?? [];

  return (
    <div
      className={'absolute flex items-center gap-1 z-10 ' + (isSent ? 'left-2' : 'right-2')}
      style={{ bottom: '-18px' }}
    >
      {/* Reaction emojis - clickable if user has that reaction */}
      <div className="flex items-center bg-white border border-gray-300 rounded-full px-1.5 py-0.5 shadow-sm">
        <div className="flex -space-x-1">
          {reactions.slice(0, 3).map((reaction, index) => {
            // Use loose equality to handle string/number ID mismatch

            const isUserReaction = currentUser ? reaction.users.some(u => u.id == currentUser.id) : false;
            const buttonElement = (
              <button
                key={reaction.emoji}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  // console.log('Reaction clicked:', reaction.emoji, 'isUserReaction:', isUserReaction);
                  if (isUserReaction) {
                    onRemoveReaction();
                  } else {
                    onShowDetails();
                  }
                }}
                className={`inline-flex items-center justify-center w-6 h-6 text-sm rounded-full border transition-all cursor-pointer ${
                  isUserReaction
                    ? 'bg-brand-100 border-brand-300 ring-1 ring-brand-400 hover:bg-brand-200'
                    : 'bg-white border-gray-200 hover:bg-gray-100'
                }`}
                style={{ zIndex: 3 - index, pointerEvents: 'auto' }}
              >
                {reaction.emoji}
              </button>
            );
            return isUserReaction ? (
              <Tooltip key={reaction.emoji} text={t('reactions.clickToRemove')} position="top">
                {buttonElement}
              </Tooltip>
            ) : (
              buttonElement
            );
          })}
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onShowDetails();
          }}
          className="ml-1.5 text-xs text-gray-700 font-medium hover:text-gray-900 cursor-pointer"
        >
          {reactions.reduce((sum, r) => sum + r.count, 0)}
        </button>
      </div>

      {/* X button to remove reaction - only shown when user has reacted */}
      {currentUserReaction && (
        <Tooltip text={t('reactions.removeReaction')} position="top">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              // console.log('X button clicked, removing reaction');
              onRemoveReaction();
            }}
            className="flex items-center justify-center w-6 h-6 bg-white border border-gray-300 rounded-full shadow-sm hover:bg-red-50 hover:border-red-300 hover:text-red-500 transition-colors cursor-pointer"
            style={{ pointerEvents: 'auto' }}
          >
            <X className="w-3 h-3" />
          </button>
        </Tooltip>
      )}
    </div>
  );
}
