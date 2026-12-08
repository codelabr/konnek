import { useTranslation } from 'react-i18next';
import { DraggableDialog } from '../common/DraggableDialog';
import type { Reaction } from '../../types';

interface ReactionDetailsModalProps {
  reactions: Reaction[];
  onClose: () => void;
}

export function ReactionDetailsModal({ reactions, onClose }: ReactionDetailsModalProps) {
  const { t } = useTranslation();

  return (
    <DraggableDialog
      open={true}
      onClose={onClose}
      title={t('modal.reactions.title')}
      width="max-w-md"
      height="max-h-96"
      noPadding
    >
      <div className="overflow-y-auto max-h-80">
        {reactions.map((reaction, index) => (
          <div key={index} className="px-6 py-4 border-b last:border-b-0">
            <div className="flex items-center gap-3 mb-2">
              <span className="text-2xl">{reaction.emoji}</span>
              <span className="text-sm text-gray-600">{t('modal.reactions.count', { count: reaction.count })}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {reaction.users.map((user, userIndex) => (
                <div key={userIndex} className="flex items-center gap-2 bg-gray-100 rounded-full px-3 py-1">
                  <div className="w-6 h-6 rounded-full bg-brand-500 flex items-center justify-center text-white text-xs">
                    {user.displayName?.charAt(0) || user.username?.charAt(0) || 'U'}
                  </div>
                  <span className="text-sm">{user.displayName || user.username}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </DraggableDialog>
  );
}
