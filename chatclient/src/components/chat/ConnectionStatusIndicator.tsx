import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { WifiOff, RefreshCw, AlertTriangle } from 'lucide-react';
import { useConnection } from '../../hooks/useConnection';
import { usePendingMessagesStore } from '../../store/pendingMessagesStore';

interface ConnectionStatusIndicatorProps {
  roomId: number;
}

export const ConnectionStatusIndicator: React.FC<ConnectionStatusIndicatorProps> = ({ roomId }) => {
  const { t } = useTranslation();
  const { status, isConnected, isReconnecting, reconnect } = useConnection();

  // Select the messages Map directly (stable reference)
  const messages = usePendingMessagesStore((state) => state.messages);
  const retryAllFailed = usePendingMessagesStore((state) => state.retryAllFailed);

  // Failed messages: retryable ones (timeouts) can be sent again; rejected ones (4xx) carry the server's reason
  const { retryableCount, rejectedReason } = useMemo(() => {
    let count = 0;
    let reason: string | undefined;
    messages.forEach((msg) => {
      if (msg.roomId !== roomId || msg.status !== 'failed') return;
      if (msg.retryable === false) {
        reason = msg.failureReason ?? reason;
      } else {
        count++;
      }
    });
    return { retryableCount: count, rejectedReason: reason };
  }, [messages, roomId]);

  const handleDismissRejected = () => {
    const store = usePendingMessagesStore.getState();
    store.getFailedMessages(roomId)
      .filter((m) => m.retryable === false)
      .forEach((m) => store.removeMessage(m.id));
  };

  const handleReconnect = async () => {
    await reconnect();
  };

  const handleRetryFailed = () => {
    retryAllFailed(roomId);
  };

  if (isConnected && rejectedReason && retryableCount === 0) {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 bg-red-50 border-t border-red-200">
        <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0" />
        <span className="text-sm text-red-600 flex-1">{rejectedReason}</span>
        <button
          onClick={handleDismissRejected}
          className="text-sm font-medium text-red-600 hover:text-red-700 hover:underline"
        >
          {t('common.close')}
        </button>
      </div>
    );
  }

  // Show failed messages indicator (takes priority when connected but has failures)
  if (isConnected && retryableCount > 0) {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 bg-red-50 border-t border-red-200">
        <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0" />
        <span className="text-sm text-red-600 flex-1">
          {t('connection.retryFailed')}
        </span>
        <button
          onClick={handleRetryFailed}
          className="text-sm font-medium text-red-600 hover:text-red-700 hover:underline"
        >
          {t('connection.retry')}
        </button>
      </div>
    );
  }

  // Show offline indicator
  if (status === 'offline') {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-100 border-t border-gray-200">
        <WifiOff className="w-4 h-4 text-gray-500 flex-shrink-0" />
        <span className="text-sm text-gray-600 flex-1">
          {t('connection.offline')}
        </span>
        <span className="text-xs text-gray-400">
          {t('connection.messageWillBeSent')}
        </span>
      </div>
    );
  }

  // Show reconnecting indicator
  if (isReconnecting) {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 border-t border-amber-200">
        <RefreshCw className="w-4 h-4 text-amber-500 flex-shrink-0 animate-spin" />
        <span className="text-sm text-amber-600 flex-1">
          {t('connection.reconnecting')}
        </span>
        <button
          onClick={handleReconnect}
          className="text-sm font-medium text-amber-600 hover:text-amber-700 hover:underline"
        >
          {t('connection.reconnect')}
        </button>
      </div>
    );
  }

  // Show unstable connection indicator
  if (status === 'unstable') {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 bg-yellow-50 border-t border-yellow-200">
        <AlertTriangle className="w-4 h-4 text-yellow-500 flex-shrink-0" />
        <span className="text-sm text-yellow-600 flex-1">
          {t('connection.unstable')}
        </span>
      </div>
    );
  }

  // Connected and no issues - don't show anything
  return null;
};
