import { CheckCheck } from 'lucide-react';
import type { Message } from '../../../types';
import { isReadByOthers } from './bubbleUtils';

interface ReadReceiptProps {
  message: Message;
  isSent: boolean;
  currentUserId: number | undefined;
}

/** Double check next to a sent message's time: brand blue once someone else has read it, gray before. */
export function ReadReceipt({ message, isSent, currentUserId }: ReadReceiptProps) {
  if (!isSent) return null;

  const readByOthers = isReadByOthers(message, currentUserId);

  if (readByOthers) {
    // Read: brand blue checks
    return (
      <span className="ml-1 inline-flex items-center">
        <CheckCheck className="w-4 h-4 text-brand-500" />
      </span>
    );
  }

  // Sent but not read: gray checks
  return (
    <span className="ml-1 inline-flex items-center">
      <CheckCheck className="w-4 h-4 text-gray-400" />
    </span>
  );
}
