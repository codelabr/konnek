import i18n from '../i18n';
import { usePendingMessagesStore } from '../store/pendingMessagesStore';
import { useToastStore } from '../store/toastStore';
import { getMaxMessageLength, getMaxRoomMembers } from './serverSettings';

/** Payload of an ERROR frame on /user/queue/errors (a failed /app/message.send). */
export interface MessageSendError {
  clientMessageId: string | null;
  roomId: number | null;
  status: number;
  code: string;
  message: string;
}

const KNOWN_CODES = new Set([
  'MESSAGE_TOO_LONG',
  'INVALID_MESSAGE_CONTENT',
  'MESSAGE_CONTENT_TOO_LARGE',
  'ROOM_MEMBER_LIMIT',
  'ROOM_LIMIT_REACHED',
  'FILE_TOO_LARGE',
]);

/** Translated text for a known error code; otherwise the server's own message. */
export function describeSendError(code: string | undefined, serverMessage: string | undefined): string {
  if (code && KNOWN_CODES.has(code)) {
    return i18n.t(`sendErrors.${code}`, { max: code === 'ROOM_MEMBER_LIMIT' ? getMaxRoomMembers() : getMaxMessageLength() });
  }
  return serverMessage || i18n.t('sendErrors.generic');
}

/**
 * A message tracked by the pending store is marked failed with the reason (client errors are not retried);
 * anything else is reported as a toast.
 */
export function handleMessageSendError(error: MessageSendError): void {
  const reason = describeSendError(error.code, error.message);
  const pending = usePendingMessagesStore.getState();
  if (error.clientMessageId && pending.messages.has(error.clientMessageId)) {
    const retryable = !(error.status >= 400 && error.status < 500);
    pending.markAsFailed(error.clientMessageId, reason, retryable);
    return;
  }
  useToastStore.getState().addToast({ type: 'error', message: reason });
}
