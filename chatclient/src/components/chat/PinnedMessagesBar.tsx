import { useMemo, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Pin } from 'lucide-react';
import { useChatStore } from '../../store/chatStore';
import { PinnedMessageItem } from './PinnedMessageItem';
import { messageApi } from '../../api/messageApi';

interface PinnedMessagesBarProps {
  roomId: number;
  onMessageClick: (messageId: number) => void;
}

export function PinnedMessagesBar({ roomId, onMessageClick }: PinnedMessagesBarProps) {
  const { t } = useTranslation();
  const pinnedMessagesMap = useChatStore((state) => state.pinnedMessages);
  const expanded = useChatStore((state) => state.pinnedMessagesExpanded);
  const toggleExpanded = useChatStore((state) => state.togglePinnedExpanded);
  const setExpanded = useChatStore((state) => state.setPinnedExpanded);
  const removePinnedMessage = useChatStore((state) => state.removePinnedMessage);
  const containerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const pinnedMessages = useMemo(() => pinnedMessagesMap[roomId] || [], [pinnedMessagesMap, roomId]);

  // Click outside to collapse
  useEffect(() => {
    if (!expanded) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setExpanded(false);
      }
    };

    // Delay adding listener to avoid immediate collapse
    const timeoutId = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
    }, 0);

    return () => {
      clearTimeout(timeoutId);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [expanded, setExpanded]);

  if (pinnedMessages.length === 0) return null;

  const handleUnpin = async (messageId: number) => {
    try {
      await messageApi.unpinMessage(messageId);
      removePinnedMessage(roomId, messageId);
    } catch (error) {
      console.error('Failed to unpin message:', error);
    }
  };

  const handleMessageClick = (messageId: number) => {
    onMessageClick(messageId);
    setExpanded(false);
  };

  return (
    <div
      ref={containerRef}
      className={`relative z-20 bg-white ring-1 ring-gray-200 rounded-xl overflow-hidden transition-shadow duration-300 ${
        expanded ? 'shadow-lg' : 'shadow-md'
      }`}
    >
      {/* Header */}
      <div
        onClick={toggleExpanded}
        className={`px-4 py-2.5 flex items-center justify-between cursor-pointer border-b transition-all duration-300 ease-out ${
          expanded
            ? 'bg-gray-50 border-gray-200 hover:bg-gray-100'
            : 'bg-white border-transparent hover:bg-gray-50'
        }`}
      >
        <div className="flex items-center gap-2">
          <Pin className="w-4 h-4 text-amber-500" />
          <span className="text-sm font-medium text-gray-700">
            {expanded ? t('room.pinnedMessages') : t('room.messagesPinned', { count: pinnedMessages.length })}
          </span>
          {expanded && (
            <span className="text-xs text-gray-400">({pinnedMessages.length})</span>
          )}
        </div>
        <ChevronDown
          className={`w-5 h-5 text-gray-400 transition-transform duration-300 ease-out ${
            expanded ? 'rotate-180' : 'rotate-0'
          }`}
        />
      </div>

      {/* Expandable List - Using CSS Grid for smooth GPU-accelerated animation */}
      <div
        ref={listRef}
        className="grid transition-[grid-template-rows] duration-300 ease-out"
        style={{
          gridTemplateRows: expanded ? '1fr' : '0fr',
        }}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="max-h-60 overflow-y-auto divide-y divide-gray-100">
            {pinnedMessages.map((message) => (
              <PinnedMessageItem
                key={message.id}
                message={message}
                onClick={() => handleMessageClick(message.id)}
                onUnpin={() => handleUnpin(message.id)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
