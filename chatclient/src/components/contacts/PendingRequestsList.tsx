import { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, X, Inbox, Loader2 } from 'lucide-react';
import { useFriendStore } from '../../store/friendStore';
import { useUIStore } from '../../store/uiStore';
import { Avatar } from '../common/Avatar';
import { friendApi } from '../../api/friendApi';
import type { Friend } from '../../types/friend';

export function PendingRequestsList() {
  const { t } = useTranslation();
  const pendingRequests = useFriendStore((state) => state.pendingRequests);
  const removePendingRequest = useFriendStore((state) => state.removePendingRequest);
  const addFriend = useFriendStore((state) => state.addFriend);
  const setViewProfileUserId = useUIStore((state) => state.setViewProfileUserId);
  const [processing, setProcessing] = useState<number | null>(null);

  const handleViewProfile = useCallback((userId: number, e: React.MouseEvent) => {
    setViewProfileUserId(userId, e);
  }, [setViewProfileUserId]);

  const handleAccept = async (request: Friend) => {
    setProcessing(request.id);
    try {
      const acceptedFriend = await friendApi.acceptFriendRequest(request.id);
      removePendingRequest(request.id);
      addFriend(acceptedFriend);
    } catch (error) {
      console.error('Failed to accept friend request:', error);
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async (request: Friend) => {
    setProcessing(request.id);
    try {
      await friendApi.rejectFriendRequest(request.id);
      removePendingRequest(request.id);
    } catch (error) {
      console.error('Failed to reject friend request:', error);
    } finally {
      setProcessing(null);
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
          {t('contacts.pendingRequests')}
        </h2>
      </div>

      {/* Pending Requests List */}
      <div className="flex-1 overflow-y-auto">
        {pendingRequests.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-6">
            {/* Empty state illustration */}
            <div className="w-24 h-24 mb-4 rounded-full bg-amber-50 flex items-center justify-center">
              <Inbox className="w-12 h-12 text-amber-300" />
            </div>
            <h3 className="text-lg font-medium text-gray-800 mb-2">
              {t('contacts.noPendingRequests')}
            </h3>
            <p className="text-sm text-gray-500 max-w-xs">
              {t('contacts.noPendingRequestsDescription')}
            </p>
          </div>
        ) : (
          pendingRequests.map((request) => {
            // For pending requests, the requester is in the 'user' field
            const requester = request.user;
            return (
              <div
                key={request.id}
                className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors"
              >
                {/* Clickable area - opens profile */}
                <div
                  onClick={(e) => handleViewProfile(requester.id, e)}
                  className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
                >
                  <Avatar
                    src={requester.avatarUrl}
                    alt={requester.displayName || requester.username || ''}
                    size="md"
                    positionX={requester.avatarPositionX}
                    positionY={requester.avatarPositionY}
                    zoom={requester.avatarZoom}
                  />

                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-gray-800 truncate hover:text-brand-600 transition-colors">
                      {requester.displayName || requester.username}
                    </p>
                    <p className="text-sm text-gray-500">
                      {t('contacts.receivedFrom')} @{requester.username} - {formatDate(request.createdAt)}
                    </p>
                    {request.requestMessage && (
                      <p className="text-sm text-gray-600 mt-1.5 line-clamp-2 bg-brand-50/50 rounded-lg px-3 py-2 border border-brand-100">
                        "{request.requestMessage}"
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {/* Accept Button */}
                  <button
                    onClick={() => handleAccept(request)}
                    disabled={processing === request.id}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {processing === request.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Check className="w-4 h-4" />
                    )}
                    {t('contacts.accept')}
                  </button>

                  {/* Reject Button */}
                  <button
                    onClick={() => handleReject(request)}
                    disabled={processing === request.id}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <X className="w-4 h-4" />
                    {t('contacts.reject')}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
