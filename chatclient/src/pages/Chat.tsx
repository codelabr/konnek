import { useEffect, useCallback, useRef, useState, useMemo, lazy } from 'react';
import { useTranslation } from 'react-i18next';
import { useChatStore } from '../store/chatStore';
import { useSettingsStore } from '../store/settingsStore';
import { useMessages } from '../hooks/useMessages';
import { MessageComposer, type MessageComposerHandle } from '../components/chat/MessageComposer';
import { TypingIndicator } from '../components/chat/TypingIndicator';
import { DropZoneOverlay } from '../components/chat/DropZoneOverlay';
import { EmptyMessageState } from '../components/chat/EmptyMessageState';
import { useAuthStore } from '../store/authStore';
import { useIntersectionObserver } from '../hooks/useIntersectionObserver';
import { PinnedMessagesBar } from '../components/chat/PinnedMessagesBar';
import { WelcomeCarousel } from '../components/layout/WelcomeCarousel';
import { TextSelectionContextMenu } from '../components/chat/TextSelectionContextMenu';
import { MountWhenOpened } from '../components/common/MountWhenOpened';
import { ActiveCallBanner } from '../components/call/ActiveCallBanner';
import { MissedSummaryCard } from '../components/summary/MissedSummaryCard';
import { messageApi } from '../api/messageApi';
import { roomSettingsApi } from '../api/roomSettingsApi';
import { websocketService } from '../services/websocketService';
import { Loader2 } from 'lucide-react';
import { ToastContainer } from '../components/common/Toast';
import type { Message } from '../types/message';
import { useRoomActiveCall } from './chat/useRoomActiveCall';
import { useFileDropZone } from './chat/useFileDropZone';
import { useGlobalPaste } from './chat/useGlobalPaste';
import { ChatMessageRows } from './chat/ChatMessageRows';
import { JumpToLatestButton } from './chat/JumpToLatestButton';
import { newClientMessageId } from '../store/pendingMessagesStore';

const ForwardDialog = lazy(() =>
  import('../components/chat/ForwardDialog').then((m) => ({ default: m.ForwardDialog })),
);

export function Chat() {
  const { t } = useTranslation();
  const activeRoomId = useChatStore((state) => state.activeRoomId);
  const rooms = useChatStore((state) => state.rooms);
  const activeRoom = rooms.find((r) => r.id === activeRoomId);
  const { messages, isLoading, pagination, loadMore, jumpToMessage, returnToLatest } = useMessages(activeRoomId || 0);
  const currentUser = useAuthStore((state) => state.user);
  const sendReadReceipts = useSettingsStore((state) => state.synced?.sendReadReceipts ?? true);
  const messagesRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const topSentinelRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<number | null>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [newMessageCount, setNewMessageCount] = useState(0);
  const [overlayBounds, setOverlayBounds] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
  const [showForwardDialog, setShowForwardDialog] = useState(false);
  const [messageToForward, setMessageToForward] = useState<Message | null>(null);
  const composerRef = useRef<MessageComposerHandle>(null);
  const prevMessagesLengthRef = useRef(0);
  const isLoadingMoreRef = useRef(false);
  const hasInitialScrolledRef = useRef<number | null>(null);
  const isAtBottomRef = useRef(true);
  // Track intent to be at bottom - survives during smooth scroll animations
  // This is separate from isAtBottomRef which tracks actual scroll position
  const shouldBeAtBottomRef = useRef(true);
  const pinnedMessagesExpanded = useChatStore((state) => state.pinnedMessagesExpanded);
  const pinnedMessagesMap = useChatStore((state) => state.pinnedMessages);
  const targetMessageId = useChatStore((state) => state.targetMessageId);
  const setTargetMessageId = useChatStore((state) => state.setTargetMessageId);
  const setQuoteData = useChatStore((state) => state.setQuoteData);

  const { roomActiveCall, handleJoinGroupCall } = useRoomActiveCall(activeRoom);

  // Context menu handlers
  const handleCopy = useCallback((text: string) => {
    navigator.clipboard.writeText(text).catch((err) => {
      console.error('Failed to copy text:', err);
    });
  }, []);

  const handleQuote = useCallback((text: string) => {
    setQuoteData({ text });
  }, [setQuoteData]);

  const handleForward = useCallback((msg: Message) => {
    setMessageToForward(msg);
    setShowForwardDialog(true);
  }, []);

  const handleForwardText = useCallback((text: string) => {
    setMessageToForward({ type: 'TEXT', content: { text } } as unknown as Message);
    setShowForwardDialog(true);
  }, []);

  // Quick send message handler for empty state
  const handleQuickSend = useCallback((text: string) => {
    if (!activeRoomId || !text.trim()) return;

    websocketService.send('/app/message.send', {
      clientMessageId: newClientMessageId(),
      roomId: activeRoomId,
      type: 'TEXT',
      content: { text: text.trim() },
    });
  }, [activeRoomId]);

  const { isDraggingFiles, handleDragEnter, handleDragLeave, handleDragOver, handleDrop } =
    useFileDropZone(composerRef);

  // Global paste handler - captures paste when composer is not focused
  useGlobalPaste({ activeRoom, showForwardDialog, composerRef });

  // Listen for forward events from MessageBubble action bar
  useEffect(() => {
    const handleMessageForward = (event: CustomEvent<{ message: Message }>) => {
      handleForward(event.detail.message);
    };

    window.addEventListener('message-forward', handleMessageForward as EventListener);
    return () => {
      window.removeEventListener('message-forward', handleMessageForward as EventListener);
    };
  }, [handleForward]);

  const hasPinnedMessages = useMemo(() => {
    return activeRoomId ? (pinnedMessagesMap[activeRoomId] || []).length > 0 : false;
  }, [pinnedMessagesMap, activeRoomId]);

  // Calculate overlay bounds when pinned messages expand
  useEffect(() => {
    if (pinnedMessagesExpanded && hasPinnedMessages && scrollContainerRef.current) {
      const updateBounds = () => {
        const rect = scrollContainerRef.current?.getBoundingClientRect();
        if (rect) {
          setOverlayBounds({
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          });
        }
      };
      updateBounds();
      window.addEventListener('resize', updateBounds);
      return () => window.removeEventListener('resize', updateBounds);
    }
  }, [pinnedMessagesExpanded, hasPinnedMessages]);

  // Handle targetMessageId for search result navigation
  useEffect(() => {
    if (!targetMessageId || !activeRoomId) return;

    const scrollToTargetMessage = () => {
      const messageElement = messageRefs.current.get(targetMessageId);
      if (messageElement) {
        messageElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setHighlightedMessageId(targetMessageId);
        setTimeout(() => setHighlightedMessageId(null), 2000);
        setTargetMessageId(null);
      }
    };

    // Check if message is already in the current view
    const isMessageInView = messages.some((m) => m.id === targetMessageId);

    if (isMessageInView) {
      // Message is loaded, scroll to it
      setTimeout(scrollToTargetMessage, 100);
    } else {
      // Message not in view, need to load messages around it
      messageApi
        .getMessagesAroundId(activeRoomId, targetMessageId)
        .then((loadedMessages) => {
          if (loadedMessages.length > 0) {
            // Replace current messages with loaded context
            useChatStore.getState().setMessages(activeRoomId, loadedMessages);
            // Reset pagination state since we're viewing a different part of the history
            useChatStore.getState().setPagination(activeRoomId, {
              hasMore: true,
              initialLoadComplete: true,
              isLoadingMore: false,
            });
            // Scroll to the message after the messages are rendered
            setTimeout(scrollToTargetMessage, 200);
          }
        })
        .catch((error) => {
          console.error('Failed to load message context:', error);
          setTargetMessageId(null);
        });
    }
  }, [targetMessageId, activeRoomId, messages, setTargetMessageId]);

  // Scroll to bottom on initial load
  useEffect(() => {
    // Only scroll once per room when messages are first loaded
    // Also ensure isLoading is false so the messages are actually rendered
    if (
      pagination.initialLoadComplete &&
      !isLoading &&
      messages.length > 0 &&
      !isLoadingMoreRef.current &&
      hasInitialScrolledRef.current !== activeRoomId
    ) {
      // Mark this room as scrolled
      hasInitialScrolledRef.current = activeRoomId;

      // Use setTimeout + requestAnimationFrame to ensure DOM is fully rendered
      // setTimeout(0) ensures we're after React's commit phase
      // requestAnimationFrame ensures we're after the browser's paint
      const scrollToBottom = () => {
        requestAnimationFrame(() => {
          if (messagesEndRef.current) {
            messagesEndRef.current.scrollIntoView({ behavior: 'auto' });
          } else if (scrollContainerRef.current) {
            // Fallback: scroll container to bottom directly
            scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
          }
          setIsAtBottom(true);
          isAtBottomRef.current = true;
          shouldBeAtBottomRef.current = true;
        });
      };

      // First attempt after a short delay
      setTimeout(scrollToBottom, 50);

      // Second attempt with longer delay as fallback for slow renders
      setTimeout(scrollToBottom, 200);
    }
  }, [pagination.initialLoadComplete, isLoading, activeRoomId, messages.length]);

  // Handle new messages
  useEffect(() => {
    const currentLength = messages.length;
    const prevLength = prevMessagesLengthRef.current;

    if (currentLength > prevLength && prevLength > 0) {
      // New message arrived
      if (isAtBottom) {
        // User is at bottom, auto-scroll
        // Set intent to be at bottom - this survives during smooth scroll animation
        // and allows ResizeObserver to re-scroll when images/previews load
        shouldBeAtBottomRef.current = true;
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      } else {
        // User is scrolled up, show jump to latest button
        setNewMessageCount((prev) => prev + (currentLength - prevLength));
        setShowJumpToLatest(true);
      }
    }

    prevMessagesLengthRef.current = currentLength;
  }, [messages.length, isAtBottom]);

  // Reset scroll UI state when room changes (adjusting state during render)
  const [prevActiveRoomId, setPrevActiveRoomId] = useState(activeRoomId);
  if (prevActiveRoomId !== activeRoomId) {
    setPrevActiveRoomId(activeRoomId);
    setIsAtBottom(true);
    setShowJumpToLatest(false);
    setNewMessageCount(0);
  }

  // Reset scroll tracking refs when room changes
  useEffect(() => {
    shouldBeAtBottomRef.current = true;
    prevMessagesLengthRef.current = 0;
    isLoadingMoreRef.current = false;
  }, [activeRoomId]);

  // Clear unread state immediately when entering a room (optimistic update)
  // This makes the UI feel instant while read receipts are still sent in the background
  useEffect(() => {
    if (!activeRoomId) return;

    const chatStore = useChatStore.getState();
    const room = chatStore.rooms.find(r => r.id === activeRoomId);

    // Optimistically clear unread count immediately when room is opened
    if (room && (room.unreadCount ?? 0) > 0) {
      chatStore.resetUnread(activeRoomId);
    }

    // Also clear manual unread flag if set
    if (room?.isManuallyUnread) {
      chatStore.updateRoom(activeRoomId, { isManuallyUnread: false });

      // Clear on the backend
      roomSettingsApi.markAsRead(activeRoomId).catch(() => {
        // Failed to clear manual unread flag silently
      });
    }
  }, [activeRoomId]);

  // Track scroll position
  const handleScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const { scrollTop, scrollHeight, clientHeight } = container;
    const distanceFromBottom = scrollHeight - scrollTop - clientHeight;

    // Consider "at bottom" if within 100px of the bottom
    const atBottom = distanceFromBottom < 100;
    setIsAtBottom(atBottom);
    isAtBottomRef.current = atBottom;

    // Update intent: if user scrolled far from bottom, clear the intent
    // Use a larger threshold (200px) to avoid clearing during smooth scroll bounce
    if (distanceFromBottom > 200) {
      shouldBeAtBottomRef.current = false;
    } else if (atBottom) {
      shouldBeAtBottomRef.current = true;
    }

    if (atBottom) {
      setShowJumpToLatest(false);
      setNewMessageCount(0);
    }
  }, []);

  // Intersection observer for loading more messages
  useEffect(() => {
    const sentinel = topSentinelRef.current;
    const container = scrollContainerRef.current;

    if (!sentinel || !container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (
          entry.isIntersecting &&
          pagination.hasMore &&
          !pagination.isLoadingMore &&
          pagination.initialLoadComplete
        ) {
          // Save scroll position before loading
          const scrollHeightBefore = container.scrollHeight;
          isLoadingMoreRef.current = true;

          loadMore().then(() => {
            // Restore scroll position after loading
            requestAnimationFrame(() => {
              const scrollHeightAfter = container.scrollHeight;
              const scrollDiff = scrollHeightAfter - scrollHeightBefore;
              container.scrollTop += scrollDiff;
              isLoadingMoreRef.current = false;
            });
          });
        }
      },
      {
        root: container,
        rootMargin: '100px 0px 0px 0px',
        threshold: 0,
      }
    );

    observer.observe(sentinel);

    return () => {
      observer.disconnect();
    };
  }, [pagination.hasMore, pagination.isLoadingMore, pagination.initialLoadComplete, loadMore]);

  // ResizeObserver to auto-scroll when content expands (e.g., link previews load, images load)
  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;

    let scrollTimeout: ReturnType<typeof setTimeout> | null = null;

    const resizeObserver = new ResizeObserver(() => {
      // Use shouldBeAtBottomRef instead of isAtBottomRef to handle the case where:
      // 1. User sends a message with an image
      // 2. Smooth scroll to bottom starts
      // 3. During smooth scroll, isAtBottomRef might be false
      // 4. Image loads, content expands, ResizeObserver fires
      // 5. We should still scroll to bottom because the intent was to be at bottom
      if (shouldBeAtBottomRef.current && !isLoadingMoreRef.current) {
        // Debounce: wait for resize events to settle before scrolling
        if (scrollTimeout) {
          clearTimeout(scrollTimeout);
        }
        scrollTimeout = setTimeout(() => {
          requestAnimationFrame(() => {
            messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
          });
        }, 100);
      }
    });

    resizeObserver.observe(container);

    return () => {
      if (scrollTimeout) {
        clearTimeout(scrollTimeout);
      }
      resizeObserver.disconnect();
    };
  }, [activeRoomId]);

  // Note: Don't reset unread immediately on room change
  // Unread count is reset after messages are marked as read (with 1-second delay)

  useEffect(() => {
    if (activeRoomId) {
      messageApi
        .getPinnedMessages(activeRoomId)
        .then((pinned) => {
          useChatStore.getState().setPinnedMessages(activeRoomId, pinned);
        })
        .catch((error) => {
          console.error('Failed to load pinned messages:', error);
        });
    }
  }, [activeRoomId]);

  const handleIntersect = useCallback(
    (entries: IntersectionObserverEntry[]) => {
      // Skip if read receipts are disabled
      if (!sendReadReceipts) {
        return;
      }

      const messageIds: number[] = [];

      entries.forEach((entry) => {
        const messageId = parseInt(entry.target.getAttribute('data-message-id') || '0');
        const message = messages.find((m) => m.id === messageId);

        if (message && currentUser && message.sender.id !== currentUser.id) {
          const alreadyRead = message.readBy?.includes(currentUser.id);
          if (!alreadyRead) {
            messageIds.push(messageId);
          }
        }
      });

      if (messageIds.length > 0 && activeRoomId) {
        messageApi.markAsRead(messageIds)
          .then(() => {
            // Reset unread count after successfully marking messages as read
            useChatStore.getState().resetUnread(activeRoomId);
          })
          .catch(() => {
            // Failed to mark messages as read silently
          });
      }
    },
    [messages, currentUser, activeRoomId, sendReadReceipts]
  );

  // Use 1-second delay before marking messages as read
  const { observe } = useIntersectionObserver({
    onIntersect: handleIntersect,
    threshold: 0.5,
    debounceMs: 1000,
  });

  const handleMessageRef = useCallback(
    (messageId: number, element: HTMLDivElement | null) => {
      if (element) {
        messagesRef.current.set(messageId, element);
        messageRefs.current.set(messageId, element);
        observe(element);
      } else {
        messagesRef.current.delete(messageId);
        messageRefs.current.delete(messageId);
      }
    },
    [observe]
  );

  const scrollToMessage = useCallback(async (messageId: number) => {
    const scrollContainer = scrollContainerRef.current;
    if (!scrollContainer) return;

    // Check if message is already loaded
    const messageElement = messageRefs.current.get(messageId);
    if (messageElement) {
      // Message is loaded - scroll to it directly
      const pinnedBarHeight = 72; // Height of pinned bar + padding
      const elementRect = messageElement.getBoundingClientRect();
      const containerRect = scrollContainer.getBoundingClientRect();
      const elementTopRelativeToContainer = elementRect.top - containerRect.top + scrollContainer.scrollTop;
      const targetScrollTop = elementTopRelativeToContainer - pinnedBarHeight;

      scrollContainer.scrollTo({
        top: targetScrollTop,
        behavior: 'smooth'
      });

      setHighlightedMessageId(messageId);
      setTimeout(() => setHighlightedMessageId(null), 2000);
      return;
    }

    // Message not loaded - jump to it (load messages around it)
    const success = await jumpToMessage(messageId);
    if (success) {
      // Wait for messages to render, then scroll
      setTimeout(() => {
        const newMessageElement = messageRefs.current.get(messageId);
        if (newMessageElement && scrollContainer) {
          const pinnedBarHeight = 72;
          const elementRect = newMessageElement.getBoundingClientRect();
          const containerRect = scrollContainer.getBoundingClientRect();
          const elementTopRelativeToContainer = elementRect.top - containerRect.top + scrollContainer.scrollTop;
          const targetScrollTop = elementTopRelativeToContainer - pinnedBarHeight;

          scrollContainer.scrollTo({
            top: targetScrollTop,
            behavior: 'smooth'
          });

          setHighlightedMessageId(messageId);
          setTimeout(() => setHighlightedMessageId(null), 2000);
        }
      }, 100);
    }
  }, [jumpToMessage]);

  const jumpToLatest = useCallback(async () => {
    // Set intent to be at bottom
    shouldBeAtBottomRef.current = true;

    // If viewing history, reload latest messages
    if (pagination.isViewingHistory) {
      await returnToLatest();
      setShowJumpToLatest(false);
      setNewMessageCount(0);
      // Scroll to bottom after messages load
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
      }, 100);
    } else {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      setShowJumpToLatest(false);
      setNewMessageCount(0);
    }
  }, [pagination.isViewingHistory, returnToLatest]);

  if (!activeRoom) {
    return <WelcomeCarousel />;
  }

  // Keep padding constant - expanded pinned messages overlay on top, don't push messages down
  const messagesPaddingTop = hasPinnedMessages ? 'pt-16' : '';

  return (
    <div
      className="flex-1 flex flex-col bg-gray-50 h-full"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <div className="flex-1 relative overflow-hidden">
        {/* Drop zone overlay */}
        <DropZoneOverlay isVisible={isDraggingFiles} />
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="absolute inset-0 overflow-y-auto select-text"
        >
        <div className="sticky top-0 z-20">
          {/* Active call banner for group rooms - at the very top */}
          {roomActiveCall && activeRoom?.type === 'GROUP' && (
            <ActiveCallBanner
              call={roomActiveCall}
              roomName={activeRoom.name}
              onJoin={handleJoinGroupCall}
            />
          )}
          {/* Pinned messages bar with its own padding */}
          {hasPinnedMessages && (
            <div className="px-4 pt-4">
              <PinnedMessagesBar roomId={activeRoomId!} onMessageClick={scrollToMessage} />
            </div>
          )}
          {/* "You missed N messages" summary card; keyed so it reads the unread count of each room it opens */}
          <MissedSummaryCard key={activeRoom.id} room={activeRoom} />
        </div>

        {/* Overlay to dim message area when pinned messages expanded */}
        {pinnedMessagesExpanded && hasPinnedMessages && overlayBounds && (
          <div
            className="fixed bg-gray-900/15 z-10 transition-opacity duration-200"
            style={{
              top: overlayBounds.top,
              left: overlayBounds.left,
              width: overlayBounds.width,
              height: overlayBounds.height,
            }}
            onClick={() => useChatStore.getState().setPinnedExpanded(false)}
          />
        )}

        <div className="p-4">
          {/* Top sentinel for infinite scroll */}
          <div ref={topSentinelRef} className="h-1" />

          {/* Loading more indicator */}
          {pagination.isLoadingMore && (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
              <span className="ml-2 text-sm text-gray-500">{t('chat.loadingOlderMessages')}</span>
            </div>
          )}

          {isLoading ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-sm text-gray-400">{t('chat.loadingMessages')}</div>
            </div>
          ) : messages.length === 0 && activeRoom ? (
            <EmptyMessageState
              room={activeRoom}
              currentUser={currentUser}
              onSendMessage={handleQuickSend}
            />
          ) : (
            <div ref={messagesContainerRef} className={`space-y-1 ${messagesPaddingTop}`}>
              <ChatMessageRows
                messages={messages}
                currentUser={currentUser}
                roomType={activeRoom.type}
                highlightedMessageId={highlightedMessageId}
                onMessageRef={handleMessageRef}
              />
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        </div>

        {/* Jump to latest button - positioned at bottom center of message area */}
        {(showJumpToLatest || pagination.isViewingHistory) && (
          <JumpToLatestButton
            isViewingHistory={pagination.isViewingHistory}
            newMessageCount={newMessageCount}
            onClick={jumpToLatest}
          />
        )}

        {/* Toast notifications - positioned at bottom center of message area */}
        <ToastContainer />
      </div>
      <div className="relative">
        <TypingIndicator roomId={activeRoomId!} />
        <MessageComposer
          ref={composerRef}
          roomId={activeRoomId!}
        />
      </div>

      {/* Text selection context menu */}
      <TextSelectionContextMenu
        containerRef={scrollContainerRef}
        onCopy={handleCopy}
        onQuote={handleQuote}
        onForward={handleForwardText}
      />

      {/* Forward dialog */}
      <MountWhenOpened open={showForwardDialog}>
        <ForwardDialog
          open={showForwardDialog}
          onClose={() => setShowForwardDialog(false)}
          message={messageToForward}
        />
      </MountWhenOpened>
    </div>
  );
}
