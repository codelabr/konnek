import { MessageBubble } from '../../components/chat/MessageBubble';
import { SystemMessage } from '../../components/chat/SystemMessage';
import { CallSystemMessage } from '../../components/chat/CallSystemMessage';
import { DateSeparator } from '../../components/chat/DateSeparator';
import type { Message, RoomType, User } from '../../types';

interface ChatMessageRowsProps {
  messages: Message[];
  currentUser: User | null;
  roomType: RoomType;
  highlightedMessageId: number | null;
  /** Ref callback for each row (`data-message-id` element), used for scrolling and read tracking */
  onMessageRef: (messageId: number, element: HTMLDivElement | null) => void;
}

/**
 * The rows of the message list: date separators, grouping/avatars and the right renderer per
 * message type. Not virtualized on purpose (scroll anchoring and read tracking need real DOM).
 */
export function ChatMessageRows({ messages, currentUser, roomType, highlightedMessageId, onMessageRef }: ChatMessageRowsProps) {
  return (
    <>
      {messages.map((message, index) => {
        const prevMessage = index > 0 ? messages[index - 1] : null;
        const isSent = currentUser && message.sender.id === currentUser.id;
        const isSystemMessage = message.type === 'SYSTEM';
        const isCallMessage = message.type === 'CALL';

        // Check if we need a date separator
        const messageDate = new Date(message.timestamp);
        const prevMessageDate = prevMessage ? new Date(prevMessage.timestamp) : null;
        const showDateSeparator = !prevMessageDate ||
          messageDate.toDateString() !== prevMessageDate.toDateString();

        // For regular messages, check grouping (exclude system and call messages)
        const isGrouped = !isSystemMessage && !isCallMessage && !!(
          prevMessage &&
          prevMessage.sender.id === message.sender.id &&
          prevMessage.type !== 'SYSTEM' &&
          prevMessage.type !== 'CALL' &&
          !showDateSeparator
        );
        const showAvatar = !isSent && !isGrouped && !isSystemMessage && !isCallMessage;

        return (
          <div
            key={message.id}
            data-message-id={message.id}
            ref={(el) => onMessageRef(message.id, el)}
            className={
              highlightedMessageId === message.id
                ? 'bg-brand-100 rounded-lg transition-all duration-2000'
                : ''
            }
          >
            {showDateSeparator && <DateSeparator date={messageDate} />}
            {isSystemMessage ? (
              <SystemMessage message={message} />
            ) : isCallMessage ? (
              <CallSystemMessage message={message} />
            ) : (
              <MessageBubble
                message={message}
                isSent={!!isSent}
                showAvatar={showAvatar}
                isGrouped={isGrouped}
                roomType={roomType}
                isNewest={index === messages.length - 1}
              />
            )}
          </div>
        );
      })}
    </>
  );
}
