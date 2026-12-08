import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { useSearchStore } from '../../store/searchStore';
import { useChatStore } from '../../store/chatStore';
import { useUIStore } from '../../store/uiStore';
import { searchApi } from '../../api/searchApi';
import { mentionsToPlainText } from '../../utils/mentions';
import { sanitizeHighlightHtml } from '../../utils/sanitize';
import type { MessageSearchItem } from '../../types';

export function MessagesTabContent() {
  const { t } = useTranslation();
  const query = useSearchStore((state) => state.query);
  const results = useSearchStore((state) => state.results);
  const isLoading = useSearchStore((state) => state.isLoading);
  const messageItems = useSearchStore((state) => state.messageItems);
  const messageOffset = useSearchStore((state) => state.messageOffset);
  const isLoadingMoreMessages = useSearchStore((state) => state.isLoadingMoreMessages);
  const appendMessages = useSearchStore((state) => state.appendMessages);
  const setLoadingMoreMessages = useSearchStore((state) => state.setLoadingMoreMessages);

  const setActiveRoom = useChatStore((state) => state.setActiveRoom);
  const setTargetMessageId = useChatStore((state) => state.setTargetMessageId);
  const setActiveNavTab = useUIStore((state) => state.setActiveNavTab);

  const hasMore = results?.messages?.hasMore ?? false;

  const handleLoadMore = useCallback(async () => {
    if (isLoadingMoreMessages || !hasMore) return;

    setLoadingMoreMessages(true);
    try {
      const response = await searchApi.loadMoreMessages(query, messageOffset, 20);
      if (response.messages?.items) {
        appendMessages(response.messages.items, response.messages.hasMore);
      }
    } catch (error) {
      console.error('Failed to load more messages:', error);
    } finally {
      setLoadingMoreMessages(false);
    }
  }, [query, messageOffset, isLoadingMoreMessages, hasMore, appendMessages, setLoadingMoreMessages]);

  const handleMessageClick = (message: MessageSearchItem) => {
    // Keep search open so user can continue browsing results
    setActiveRoom(message.roomId);
    setTargetMessageId(message.id);
    setActiveNavTab('chat');
  };

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } else if (diffDays === 1) {
      return t('common.yesterday');
    } else if (diffDays < 7) {
      return date.toLocaleDateString([], { weekday: 'short' });
    } else {
      return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-6 h-6 text-brand-500 animate-spin" />
      </div>
    );
  }

  if (!results || messageItems.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
        <p className="text-sm text-gray-500">{t('search.noMessagesFound')}</p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="divide-y divide-gray-100">
        {messageItems.map((message) => (
          <button
            key={message.id}
            onClick={() => handleMessageClick(message)}
            className="w-full flex items-start gap-3 px-4 py-3 hover:bg-gray-50 transition-colors text-left"
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-sm font-medium text-gray-800 truncate">
                  {message.senderName}
                </span>
                <span className="text-xs text-gray-400 flex-shrink-0">
                  {formatTimestamp(message.timestamp)}
                </span>
              </div>
              <p
                className="text-sm text-gray-600 line-clamp-2 [&>mark]:bg-yellow-200 [&>mark]:px-0.5 [&>mark]:rounded"
                dangerouslySetInnerHTML={{ __html: sanitizeHighlightHtml(mentionsToPlainText(message.snippet)) }}
              />
              <p className="text-xs text-gray-400 mt-1 truncate">
                {t('search.inRoom', { room: message.roomName })}
              </p>
            </div>
          </button>
        ))}
      </div>

      {/* Load More Button */}
      {hasMore && (
        <div className="p-4 border-t border-gray-100">
          <button
            onClick={handleLoadMore}
            disabled={isLoadingMoreMessages}
            className="w-full py-2 px-4 text-sm font-medium text-brand-600 bg-brand-50 hover:bg-brand-100 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {isLoadingMoreMessages ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {t('common.loading')}
              </>
            ) : (
              t('search.loadMore')
            )}
          </button>
        </div>
      )}

      {/* Results count */}
      <div className="px-4 py-2 text-xs text-gray-400 text-center border-t border-gray-100">
        {t('search.showingOfTotal', {
          showing: messageItems.length,
          total: results.messages?.total || 0,
        })}
      </div>
    </div>
  );
}
