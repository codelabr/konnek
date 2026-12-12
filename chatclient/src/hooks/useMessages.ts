import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { messageApi } from '../api/messageApi';
import { websocketService } from '../services/websocketService';
import { useChatStore } from '../store/chatStore';
import type { Message, SendMessageRequest } from '../types';
import { useMemo, useCallback, useEffect } from 'react';

const EMPTY_MESSAGES: Message[] = [];

export function useMessages(roomId: number) {
  const queryClient = useQueryClient();
  const setMessages = useChatStore((state) => state.setMessages);
  const prependMessages = useChatStore((state) => state.prependMessages);
  const appendMessages = useChatStore((state) => state.appendMessages);
  const setPagination = useChatStore((state) => state.setPagination);
  const resetToLatest = useChatStore((state) => state.resetToLatest);
  const isMessageLoaded = useChatStore((state) => state.isMessageLoaded);
  const messagesFromStore = useChatStore((state) => state.messages[roomId]);
  const paginationFromStore = useChatStore((state) => state.pagination[roomId]);

  const messages = useMemo(() => messagesFromStore || EMPTY_MESSAGES, [messagesFromStore]);

  const pagination = useMemo(
    () =>
      paginationFromStore || {
        nextCursor: null,
        hasMore: false,
        isLoadingMore: false,
        initialLoadComplete: false,
        prevCursor: null,
        hasNewer: false,
        isLoadingNewer: false,
        isViewingHistory: false,
        anchorMessageId: null,
      },
    [paginationFromStore]
  );

  // Initial load with cursor pagination
  const { isLoading, refetch } = useQuery({
    queryKey: ['messages', roomId],
    queryFn: async () => {
      if (!roomId) return [];

      // Use cursor-based pagination for initial load
      const response = await messageApi.getMessagesWithCursor(roomId, null, 30);

      setMessages(roomId, response.content);
      setPagination(roomId, {
        nextCursor: response.nextCursor,
        hasMore: response.hasMore,
        isLoadingMore: false,
        initialLoadComplete: true,
        prevCursor: null,
        hasNewer: false,
        isLoadingNewer: false,
        isViewingHistory: false,
        anchorMessageId: null,
      });

      return response.content;
    },
    enabled: !!roomId && roomId > 0,
  });

  // Messages broadcast while the socket was down are not replayed: after a reconnect, fetch the latest page
  // and merge it into the open room. When more were missed than one page holds, show the latest page instead.
  useEffect(() => {
    if (!roomId || roomId <= 0) return;
    let cancelled = false;
    const stop = websocketService.onReconnect(async () => {
      const store = useChatStore.getState();
      const current = store.pagination[roomId];
      // Not loaded yet (the initial query covers it) or showing an older window (loadNewer covers it)
      if (!current?.initialLoadComplete || current.isViewingHistory) return;
      try {
        const response = await messageApi.getMessagesWithCursor(roomId, null, 30);
        if (cancelled) return;
        if (!useChatStore.getState().mergeLatestMessages(roomId, response.content, response.hasMore)) {
          useChatStore.getState().setMessages(roomId, response.content);
          useChatStore.getState().setPagination(roomId, {
            nextCursor: response.nextCursor,
            hasMore: response.hasMore,
          });
        }
      } catch (error) {
        console.error('Failed to catch up on messages after reconnect:', error);
      }
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, [roomId]);

  // Load more (older) messages
  const loadMore = useCallback(async () => {
    if (!roomId || pagination.isLoadingMore || !pagination.hasMore) {
      return;
    }

    setPagination(roomId, { isLoadingMore: true });

    try {
      const response = await messageApi.getMessagesWithCursor(
        roomId,
        pagination.nextCursor,
        30
      );

      // Prepend older messages to the beginning
      prependMessages(roomId, response.content);

      setPagination(roomId, {
        nextCursor: response.nextCursor,
        hasMore: response.hasMore,
        isLoadingMore: false,
      });
    } catch (error) {
      console.error('Failed to load more messages:', error);
      setPagination(roomId, { isLoadingMore: false });
    }
  }, [roomId, pagination.nextCursor, pagination.hasMore, pagination.isLoadingMore, prependMessages, setPagination]);

  // Load newer messages (when viewing history)
  const loadNewer = useCallback(async () => {
    if (!roomId || pagination.isLoadingNewer || !pagination.hasNewer || !pagination.prevCursor) {
      return;
    }

    setPagination(roomId, { isLoadingNewer: true });

    try {
      // Load messages newer than the prevCursor
      const response = await messageApi.getMessagesWithCursor(
        roomId,
        null, // Start from latest
        30
      );

      // For simplicity, if we're close to latest, just reload from latest
      // This ensures we get the most recent messages
      const currentMessages = messagesFromStore || [];
      const newestLoadedId = currentMessages.length > 0
        ? Math.max(...currentMessages.map(m => m.id))
        : 0;

      // Check if the newest message in response is newer than what we have
      const responseNewestId = response.content.length > 0
        ? Math.max(...response.content.map(m => m.id))
        : 0;

      if (responseNewestId > newestLoadedId) {
        // Append newer messages
        appendMessages(roomId, response.content);
      }

      // If we've caught up to latest
      if (!response.hasMore || response.content.length === 0) {
        setPagination(roomId, {
          isLoadingNewer: false,
          hasNewer: false,
          isViewingHistory: false,
          prevCursor: null,
          anchorMessageId: null,
        });
      } else {
        setPagination(roomId, { isLoadingNewer: false });
      }
    } catch (error) {
      console.error('Failed to load newer messages:', error);
      setPagination(roomId, { isLoadingNewer: false });
    }
  }, [roomId, pagination.isLoadingNewer, pagination.hasNewer, pagination.prevCursor, messagesFromStore, appendMessages, setPagination]);

  // Jump to a specific message (for pinned messages, search results, etc.)
  const jumpToMessage = useCallback(async (messageId: number): Promise<boolean> => {
    if (!roomId) return false;

    // Check if message is already loaded
    if (isMessageLoaded(roomId, messageId)) {
      return true; // Message is loaded, caller can scroll to it
    }

    // Message not loaded - fetch messages around it
    try {
      const messagesAround = await messageApi.getMessagesAroundId(roomId, messageId, 25);

      if (messagesAround.length === 0) {
        return false; // Message not found
      }

      // Sort messages by ID (ascending = oldest first)
      const sortedMessages = messagesAround.sort((a, b) => a.id - b.id);

      // Find the oldest and newest message IDs for pagination cursors
      const oldestId = sortedMessages[0].id;
      const newestId = sortedMessages[sortedMessages.length - 1].id;

      // Replace current messages with the new window
      setMessages(roomId, sortedMessages);

      // Set up bi-directional pagination
      setPagination(roomId, {
        nextCursor: oldestId, // For loading older messages
        hasMore: true, // Assume there are older messages
        isLoadingMore: false,
        initialLoadComplete: true,
        prevCursor: newestId, // For loading newer messages
        hasNewer: true, // We're viewing history, so there are newer messages
        isLoadingNewer: false,
        isViewingHistory: true,
        anchorMessageId: messageId,
      });

      return true;
    } catch (error) {
      console.error('Failed to load messages around ID:', error);
      return false;
    }
  }, [roomId, isMessageLoaded, setMessages, setPagination]);

  // Return to latest messages
  const returnToLatest = useCallback(async () => {
    if (!roomId) return;

    // Reset and refetch from latest
    resetToLatest(roomId);
    await refetch();
  }, [roomId, resetToLatest, refetch]);

  const sendMessageMutation = useMutation({
    mutationFn: (request: SendMessageRequest) => messageApi.sendMessage(request),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['messages', roomId] });
    },
  });

  return {
    messages,
    isLoading,
    pagination,
    loadMore,
    loadNewer,
    jumpToMessage,
    returnToLatest,
    isMessageLoaded: (messageId: number) => isMessageLoaded(roomId, messageId),
    sendMessage: sendMessageMutation.mutate,
    refetch,
  };
}
