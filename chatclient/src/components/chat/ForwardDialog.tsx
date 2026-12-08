import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, Users, Hash, User, Loader2, CornerUpRight, Send } from 'lucide-react';
import { DraggableDialog } from '../common/DraggableDialog';
import { Avatar } from '../common/Avatar';
import { websocketService } from '../../services/websocketService';
import { forwardApi } from '../../api/forwardApi';
import { roomApi } from '../../api/roomApi';
import { useChatStore } from '../../store/chatStore';
import type { ForwardTarget } from '../../types';
import type { Message } from '../../types/message';
import { newClientMessageId } from '../../store/pendingMessagesStore';
import { useSettingsStore } from '../../store/settingsStore';
import { maxMessageLengthOf, messageLength } from '../../utils/serverSettings';

interface ForwardDialogProps {
  open: boolean;
  onClose: () => void;
  message: Message | null;
}

const PAGE_SIZE = 20;

type TargetFilter = '' | 'CHANNEL' | 'GROUP' | 'DIRECT' | 'CONTACT';

const FILTER_OPTIONS: { value: TargetFilter; labelKey: string; fallback: string }[] = [
  { value: '', labelKey: 'forward.filterAll', fallback: 'All' },
  { value: 'CHANNEL', labelKey: 'forward.filterChannels', fallback: 'Channels' },
  { value: 'GROUP', labelKey: 'forward.filterGroups', fallback: 'Groups' },
  { value: 'DIRECT', labelKey: 'forward.filterDirect', fallback: 'Direct' },
  { value: 'CONTACT', labelKey: 'forward.filterContacts', fallback: 'Contacts' },
];

/**
 * Get display text for message preview
 */
function getMessagePreviewText(message: Message | null, t: (key: string, defaultValue: string) => string): string {
  if (!message) return '';
  if (message.type === 'TEXT' && message.content?.text) return message.content.text;
  if (message.content?.text) return message.content.text;
  switch (message.type) {
    case 'IMAGE': return t('forward.previewImage', 'Image');
    case 'IMAGE_GALLERY': return t('forward.previewGallery', 'Image gallery');
    case 'VIDEO': return t('forward.previewVideo', 'Video');
    case 'AUDIO': return t('forward.previewAudio', 'Voice message');
    case 'FILE': return t('forward.previewFile', 'File');
    case 'LOCATION':
    case 'LIVE_LOCATION': return t('forward.previewLocation', 'Location');
    default: return t('forward.previewMessage', 'Message');
  }
}

export function ForwardDialog({ open, onClose, message }: ForwardDialogProps) {
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<TargetFilter>('');
  const [selectedTarget, setSelectedTarget] = useState<ForwardTarget | null>(null);
  const [personalMessage, setPersonalMessage] = useState('');
  const maxMessageLength = useSettingsStore((state) => maxMessageLengthOf(state.clientSettings));
  const [isSending, setIsSending] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [targets, setTargets] = useState<ForwardTarget[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);

  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const personalMessageRef = useRef('');

  // Keep ref in sync so handleSend always reads the latest value (avoids stale closure)
  personalMessageRef.current = personalMessage;

  const activeRoomId = useChatStore((state) => state.activeRoomId);
  const previewText = getMessagePreviewText(message, t);

  // Debounce search query
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 300);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [searchQuery]);

  // Fetch targets when dialog opens or debounced query changes
  const fetchTargets = useCallback(async (query: string, filterValue: TargetFilter, currentOffset: number, append: boolean = false) => {
    if (currentOffset === 0) {
      setIsLoading(true);
    } else {
      setIsLoadingMore(true);
    }

    try {
      const response = await forwardApi.getForwardTargets({
        query: query || undefined,
        filter: filterValue || undefined,
        limit: PAGE_SIZE,
        offset: currentOffset,
      });

      if (append) {
        setTargets((prev) => [...prev, ...response.items]);
      } else {
        setTargets(response.items);
      }
      setHasMore(response.hasMore);
      setOffset(currentOffset + response.items.length);
    } catch (error) {
      console.error('Failed to fetch forward targets:', error);
    } finally {
      setIsLoading(false);
      setIsLoadingMore(false);
    }
  }, []);

  // Reset and fetch when dialog opens
  useEffect(() => {
    if (open) {
      setSearchQuery('');
      setDebouncedQuery('');
      setActiveFilter('');
      setSelectedTarget(null);
      setPersonalMessage('');
      setIsSending(false);
      setTargets([]);
      setHasMore(false);
      setOffset(0);
      fetchTargets('', '', 0);
    }
  }, [open, fetchTargets]);

  // Refetch when debounced query or filter changes
  useEffect(() => {
    if (open) {
      setOffset(0);
      setSelectedTarget(null);
      fetchTargets(debouncedQuery, activeFilter, 0);
    }
  }, [debouncedQuery, activeFilter, open, fetchTargets]);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 80) + 'px';
    }
  }, [personalMessage]);

  // Handle load more
  const handleLoadMore = () => {
    if (!isLoadingMore && hasMore) {
      fetchTargets(debouncedQuery, activeFilter, offset, true);
    }
  };

  // Get icon for target based on type
  const getTargetIcon = (target: ForwardTarget) => {
    if (target.type === 'CONTACT') {
      return <User className="w-4 h-4 text-gray-400" />;
    }
    switch (target.roomType) {
      case 'GROUP':
        return <Users className="w-4 h-4 text-gray-400" />;
      case 'CHANNEL':
        return <Hash className="w-4 h-4 text-gray-400" />;
      default:
        return <Users className="w-4 h-4 text-gray-400" />;
    }
  };

  // Handle target selection
  const handleTargetSelect = (target: ForwardTarget) => {
    setSelectedTarget(target);
  };

  // Handle send/forward
  const handleSend = async () => {
    if (!selectedTarget || !message || isSending) return;

    setIsSending(true);

    try {
      let roomId = selectedTarget.id;

      // If target is a contact without existing DIRECT room, create one first
      if (selectedTarget.type === 'CONTACT' && !selectedTarget.id && selectedTarget.contactUserId) {
        const newRoom = await roomApi.createDirectRoom(selectedTarget.contactUserId);
        roomId = newRoom.id;
      }

      if (!roomId) {
        console.error('No room ID available');
        return;
      }

      // Build content with forwarding metadata
      const trimmedPersonalMessage = personalMessageRef.current.trim();
      const contentToSend = {
        ...message.content,
        // Add personal message if provided
        ...(trimmedPersonalMessage ? { personalMessage: trimmedPersonalMessage } : {}),
        forwarded: {
          originalMessageId: message.id,
          originalSenderId: message.sender.id,
          originalSenderName: message.sender.displayName,
          originalRoomId: activeRoomId || message.roomId,
          originalTimestamp: message.timestamp,
        },
      };

      websocketService.send('/app/message.send', {
        clientMessageId: newClientMessageId(),
        roomId,
        type: message.type,
        content: contentToSend,
        ...(message.media?.id ? { mediaId: message.media.id } : {}),
      });

      onClose();
    } catch (error) {
      console.error('Failed to forward message:', error);
    } finally {
      setIsSending(false);
    }
  };

  // Generate unique key for target
  const getTargetKey = (target: ForwardTarget) => {
    if (target.type === 'CONTACT') {
      return `contact-${target.contactUserId}`;
    }
    return `room-${target.id}`;
  };

  // Check if target is selected
  const isTargetSelected = (target: ForwardTarget) => {
    if (!selectedTarget) return false;
    if (target.type === 'CONTACT' && selectedTarget.type === 'CONTACT') {
      return target.contactUserId === selectedTarget.contactUserId;
    }
    return target.id === selectedTarget.id && target.type === selectedTarget.type;
  };

  // Handle Ctrl+Enter to send
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <DraggableDialog
      open={open}
      onClose={onClose}
      title={t('forward.title')}
      width="max-w-md"
      minWidth="min-w-[440px]"
      height="h-[680px] max-h-[80vh]"
      footer={
        <>
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={handleSend}
            disabled={!selectedTarget || isSending}
            className="px-4 py-2 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 disabled:bg-gray-300 disabled:cursor-not-allowed rounded-lg transition-colors flex items-center gap-2"
          >
            {isSending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            {isSending ? t('common.sending') : t('forward.send')}
          </button>
        </>
      }
    >
      <div className="flex flex-col h-full overflow-hidden -my-4 -mx-6">
        {/* Message preview - fixed height */}
        <div className="flex-shrink-0 px-6 pt-4 pb-3">
          <div className="p-3 bg-gray-50 rounded-lg border border-gray-200">
            <div className="flex items-center gap-1.5 mb-1">
              <CornerUpRight className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
              <span className="text-xs font-medium text-gray-500">{t('forward.preview')}</span>
            </div>
            <p className="text-sm text-gray-700 line-clamp-2">
              {previewText}
            </p>
          </div>
        </div>

        {/* Search input - fixed height */}
        <div className="flex-shrink-0 px-6 pb-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('forward.searchPlaceholder')}
              className="w-full pl-10 pr-4 py-2 bg-gray-100 border border-transparent rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white text-sm"
            />
          </div>
        </div>

        {/* Filter chips */}
        <div className="flex-shrink-0 px-6 pb-3 flex gap-1.5 overflow-x-auto">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setActiveFilter(opt.value)}
              className={`px-3 py-1 text-xs font-medium rounded-full whitespace-nowrap transition-colors ${
                activeFilter === opt.value
                  ? 'bg-brand-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {t(opt.labelKey, opt.fallback)}
            </button>
          ))}
        </div>

        {/* Separator */}
        <div className="flex-shrink-0 border-t border-gray-200" />

        {/* Target list - scrollable */}
        <div className="flex-1 overflow-y-auto px-4 min-h-0">
          {isLoading ? (
            <div className="py-8 flex justify-center">
              <Loader2 className="w-6 h-6 text-gray-400 animate-spin" />
            </div>
          ) : targets.length === 0 ? (
            <div className="py-8 text-center text-gray-500 text-sm">
              {t('forward.noResults')}
            </div>
          ) : (
            <div className="space-y-1 pt-3 pb-2">
              {targets.map((target) => (
                <button
                  key={getTargetKey(target)}
                  onClick={() => handleTargetSelect(target)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                    isTargetSelected(target)
                      ? 'bg-brand-50 border border-brand-200'
                      : 'hover:bg-gray-100'
                  }`}
                >
                  {target.type === 'CONTACT' ? (
                    <Avatar
                      src={target.avatarUrl}
                      alt={target.name || ''}
                      size="sm"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center">
                      {getTargetIcon(target)}
                    </div>
                  )}
                  <div className="flex-1 min-w-0 text-left">
                    <div className="font-medium text-gray-800 text-sm truncate">
                      {target.name}
                    </div>
                    {target.type === 'ROOM' && target.participantCount && (
                      <div className="text-xs text-gray-500">
                        {target.participantCount} {t('room.participants')}
                      </div>
                    )}
                    {target.type === 'CONTACT' && (
                      <div className="text-xs text-gray-500">
                        {t('forward.contact')}
                      </div>
                    )}
                  </div>
                  {isTargetSelected(target) && (
                    <div className="w-5 h-5 rounded-full bg-brand-600 flex items-center justify-center">
                      <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                  )}
                </button>
              ))}

              {/* Load More button */}
              {hasMore && (
                <div className="pt-2">
                  <button
                    onClick={handleLoadMore}
                    disabled={isLoadingMore}
                    className="w-full py-2 text-sm font-medium text-brand-600 hover:bg-brand-50 rounded-lg transition-colors disabled:opacity-50"
                  >
                    {isLoadingMore ? (
                      <span className="flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        {t('common.loading')}
                      </span>
                    ) : (
                      t('forward.loadMore')
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Separator */}
        <div className="flex-shrink-0 border-t border-gray-200" />

        {/* Personal message input - pinned at bottom */}
        <div className="flex-shrink-0 px-6 pt-3 pb-0">
          <textarea
            ref={textareaRef}
            value={personalMessage}
            onChange={(e) => setPersonalMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            maxLength={maxMessageLength}
            placeholder={t('forward.addMessage', 'Add a message...')}
            rows={1}
            className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent focus:bg-white placeholder-gray-400 transition-colors"
            style={{ maxHeight: 80 }}
          />
          <p className="mt-0.5 text-[11px] text-gray-400 text-right">
            {messageLength(personalMessage) >= maxMessageLength - Math.min(200, Math.ceil(maxMessageLength * 0.1))
              ? t('composer.charactersLeft', { count: Math.max(0, maxMessageLength - messageLength(personalMessage)) })
              : t('forward.sendHint', 'Ctrl+Enter to send')}
          </p>
        </div>
      </div>
    </DraggableDialog>
  );
}
