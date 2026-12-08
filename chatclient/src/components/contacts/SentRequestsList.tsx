import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Send, UserPlus } from 'lucide-react';
import { useUIStore } from '../../store/uiStore';
import { useFriendStore } from '../../store/friendStore';
import { Avatar } from '../common/Avatar';
import { DraggableDialog } from '../common/DraggableDialog';
import { friendApi } from '../../api/friendApi';
import type { Friend } from '../../types/friend';

export function SentRequestsList() {
  const { t } = useTranslation();
  const sentRequests = useFriendStore((state) => state.sentRequests);
  const removeSentRequest = useFriendStore((state) => state.removeSentRequest);
  const openModalWithOrigin = useUIStore((state) => state.openModalWithOrigin);
  const [confirmWithdraw, setConfirmWithdraw] = useState<Friend | null>(null);
  const [withdrawing, setWithdrawing] = useState<number | null>(null);

  const handleAddFriend = (e: React.MouseEvent) => {
    openModalWithOrigin('addFriend', e);
  };

  const handleWithdraw = async () => {
    if (!confirmWithdraw) return;

    setWithdrawing(confirmWithdraw.id);
    try {
      await friendApi.withdrawFriendRequest(confirmWithdraw.id);
      removeSentRequest(confirmWithdraw.id);
      setConfirmWithdraw(null);
    } catch (error) {
      console.error('Failed to withdraw friend request:', error);
    } finally {
      setWithdrawing(null);
    }
  };

  const formatDate = (dateString: string | undefined) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-4 py-4 border-b border-gray-200">
        <h2 className="text-lg font-semibold text-gray-800">
          {t('contacts.sentRequests')}
        </h2>
      </div>

      {/* Sent Requests List */}
      <div className="flex-1 overflow-y-auto">
        {sentRequests.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-6">
            {/* Empty state illustration */}
            <div className="w-24 h-24 mb-4 rounded-full bg-brand-50 flex items-center justify-center">
              <Send className="w-12 h-12 text-brand-300" />
            </div>
            <h3 className="text-lg font-medium text-gray-800 mb-2">
              {t('contacts.noSentRequests')}
            </h3>
            <p className="text-sm text-gray-500 mb-6 max-w-xs">
              {t('contacts.noSentRequestsDescription')}
            </p>
            <button
              onClick={handleAddFriend}
              className="flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-lg transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              {t('contacts.addFriend')}
            </button>
          </div>
        ) : (
          sentRequests.map((request) => (
            <div
              key={request.id}
              className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors"
            >
              <Avatar
                src={request.friend.avatarUrl}
                alt={request.friend.displayName || request.friend.username || ''}
                size="md"
                positionX={request.friend.avatarPositionX}
                positionY={request.friend.avatarPositionY}
                zoom={request.friend.avatarZoom}
              />

              <div className="flex-1 min-w-0">
                <p className="font-medium text-gray-800 truncate">
                  {request.friend.displayName || request.friend.username}
                </p>
                <p className="text-sm text-gray-500">
                  {t('contacts.sentOn')} {formatDate(request.createdAt)}
                </p>
                {request.requestMessage && (
                  <p className="text-sm text-gray-500 mt-1.5 line-clamp-2 bg-gray-50 rounded-lg px-3 py-2 border border-gray-100">
                    "{request.requestMessage}"
                  </p>
                )}
              </div>

              <button
                onClick={() => setConfirmWithdraw(request)}
                disabled={withdrawing === request.id}
                className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
              >
                <X className="w-4 h-4" />
                {t('contacts.withdraw')}
              </button>
            </div>
          ))
        )}
      </div>

      {/* Confirmation Dialog */}
      <DraggableDialog
        open={confirmWithdraw !== null}
        onClose={() => setConfirmWithdraw(null)}
        title={t('contacts.withdraw')}
        width="max-w-sm"
        footer={
          <>
            <button
              onClick={() => setConfirmWithdraw(null)}
              className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            >
              {t('common.cancel')}
            </button>
            <button
              onClick={handleWithdraw}
              disabled={withdrawing !== null}
              className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors disabled:opacity-50"
            >
              {withdrawing !== null ? t('common.loading') : t('common.confirm')}
            </button>
          </>
        }
      >
        <p className="text-gray-600">
          {t('contacts.confirmWithdraw')}
        </p>
      </DraggableDialog>
    </div>
  );
}
