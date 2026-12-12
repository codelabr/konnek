import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Room, Message, TypingIndicator, Reaction, RoomType, LastMessage, User } from '../types';

export interface PaginationState {
  nextCursor: number | null;
  hasMore: boolean;
  isLoadingMore: boolean;
  initialLoadComplete: boolean;
  // Bi-directional pagination for viewing historical messages
  prevCursor: number | null;  // Cursor for loading newer messages
  hasNewer: boolean;          // Whether there are newer messages to load
  isLoadingNewer: boolean;    // Loading state for newer messages
  isViewingHistory: boolean;  // Whether user jumped to historical messages
  anchorMessageId: number | null; // The message ID user jumped to
}

export interface QuoteData {
  text: string;
  messageId?: number;
  senderId?: number;
  senderName?: string;
  // Media support for quoted messages
  mediaType?: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'FILE' | 'IMAGE_GALLERY' | 'LOCATION';
  thumbnailUrl?: string;
  filename?: string;
  mimeType?: string;
  duration?: number;
  location?: { latitude: number; longitude: number };
  galleryCount?: number;
}

interface ChatState {
  rooms: Room[];
  activeRoomId: number | null;
  messages: Record<number, Message[]>;
  pagination: Record<number, PaginationState>;
  typingUsers: Record<number, TypingIndicator[]>;
  unreadCounts: Record<number, number>;
  pinnedMessages: Record<number, Message[]>;
  pinnedMessagesExpanded: boolean;
  collapsedGroups: Record<RoomType, boolean>;
  targetMessageId: number | null;
  quoteData: QuoteData | null;
  editingMessage: Message | null;
  callEligibilityRefreshKey: number;

  setRooms: (rooms: Room[]) => void;
  addRoom: (room: Room) => void;
  removeRoom: (roomId: number) => void;
  updateRoom: (roomId: number, updates: Partial<Room>) => void;
  updateRoomLastMessage: (roomId: number, lastMessage: LastMessage | undefined) => void;
  setActiveRoom: (roomId: number | null) => void;

  setMessages: (roomId: number, messages: Message[]) => void;
  addMessage: (roomId: number, message: Message) => void;
  prependMessages: (roomId: number, messages: Message[]) => void;
  appendMessages: (roomId: number, messages: Message[]) => void;
  /**
   * Merges the latest page from the server into a loaded room: messages already shown are replaced by the
   * server's copy (edits, reactions), newer ones are appended. Returns false when the page does not reach
   * back to the newest loaded message (more were missed than one page holds), leaving the room unchanged.
   */
  mergeLatestMessages: (roomId: number, latest: Message[], hasMore: boolean) => boolean;

  setPagination: (roomId: number, pagination: Partial<PaginationState>) => void;
  getPagination: (roomId: number) => PaginationState;
  resetToLatest: (roomId: number) => void;
  isMessageLoaded: (roomId: number, messageId: number) => boolean;

  updateMessageReactions: (roomId: number, messageId: number, reactions: Reaction[]) => void;
  /** Marks every message up to lastReadMessageId (not sent by the reader) as read by userId */
  applyReadWatermark: (roomId: number, userId: number, lastReadMessageId: number) => void;

  setTyping: (indicator: TypingIndicator) => void;
  removeTyping: (roomId: number, userId: number) => void;

  incrementUnread: (roomId: number) => void;
  decrementUnread: (roomId: number) => void;
  resetUnread: (roomId: number) => void;

  setPinnedMessages: (roomId: number, messages: Message[]) => void;
  addPinnedMessage: (roomId: number, message: Message) => void;
  removePinnedMessage: (roomId: number, messageId: number) => void;
  togglePinnedExpanded: () => void;
  setPinnedExpanded: (expanded: boolean) => void;
  updateMessagePin: (roomId: number, messageId: number, isPinned: boolean, pinnedAt?: string, pinnedBy?: User) => void;

  toggleGroupCollapsed: (type: RoomType) => void;

  setTargetMessageId: (messageId: number | null) => void;

  setQuoteData: (quote: QuoteData | null) => void;
  clearQuote: () => void;

  setEditingMessage: (message: Message | null) => void;
  clearEditingMessage: () => void;
  updateMessage: (roomId: number, messageId: number, updates: Partial<Message>) => void;

  deleteMessage: (roomId: number, messageId: number) => void;
  restoreMessage: (roomId: number, message: Message, index: number) => void;

  triggerCallEligibilityRefresh: () => void;

  updateUserProfile: (userId: number, updates: {
    displayName?: string;
    avatarUrl?: string;
    avatarPositionX?: number;
    avatarPositionY?: number;
    avatarZoom?: number;
    coverPhotoUrl?: string;
    coverPositionY?: number;
  }) => void;

  getActiveRoom: () => Room | null;
  getMessages: (roomId: number) => Message[];
  getMessageById: (roomId: number, messageId: number) => Message | undefined;
  getMessageIndex: (roomId: number, messageId: number) => number;
}

export const useChatStore = create<ChatState>()(
  persist(
    (set, get) => ({
      rooms: [],
      activeRoomId: null,
      messages: {},
      pagination: {},
      typingUsers: {},
      unreadCounts: {},
      pinnedMessages: {},
      pinnedMessagesExpanded: false,
      collapsedGroups: {
        DIRECT: false,
        GROUP: false,
        CHANNEL: false,
      },
      targetMessageId: null,
      quoteData: null,
      editingMessage: null,
      callEligibilityRefreshKey: 0,

      setRooms: (rooms) => set({ rooms }),

      addRoom: (room) => set((state) => {
        // Check if room already exists
        const existingIndex = state.rooms.findIndex((r) => r.id === room.id);
        if (existingIndex >= 0) {
          // Room exists - move it to top and update it
          const updatedRooms = [...state.rooms];
          updatedRooms.splice(existingIndex, 1);
          return { rooms: [room, ...updatedRooms] };
        }
        // New room - add to top
        return { rooms: [room, ...state.rooms] };
      }),

      removeRoom: (roomId) => set((state) => {
        // Clean up all room-related data
        const { [roomId]: _messages, ...remainingMessages } = state.messages;
        const { [roomId]: _pagination, ...remainingPagination } = state.pagination;
        const { [roomId]: _typing, ...remainingTyping } = state.typingUsers;
        const { [roomId]: _unread, ...remainingUnread } = state.unreadCounts;
        const { [roomId]: _pinned, ...remainingPinned } = state.pinnedMessages;

        return {
          rooms: state.rooms.filter((r) => r.id !== roomId),
          messages: remainingMessages,
          pagination: remainingPagination,
          typingUsers: remainingTyping,
          unreadCounts: remainingUnread,
          pinnedMessages: remainingPinned,
          // Clear active room if it was the removed room
          activeRoomId: state.activeRoomId === roomId ? null : state.activeRoomId,
        };
      }),

      updateRoom: (roomId, updates) => set((state) => ({
        rooms: state.rooms.map(r => r.id === roomId ? { ...r, ...updates } : r),
      })),

      updateRoomLastMessage: (roomId, lastMessage) => set((state) => {
        // Update the room's lastMessage
        const updatedRooms = state.rooms.map(r =>
          r.id === roomId ? { ...r, lastMessage } : r
        );

        // Sort rooms by last activity (most recent first) within each type group
        // The Sidebar component handles grouping, so we just need to update the room
        // and the existing sort logic in Sidebar will handle re-ordering
        return { rooms: updatedRooms };
      }),

      setActiveRoom: (roomId) => set({ activeRoomId: roomId }),

      setMessages: (roomId, messages) => set((state) => ({
        messages: { ...state.messages, [roomId]: messages },
      })),

      addMessage: (roomId, message) => set((state) => {
        const existing = state.messages[roomId] || [];
        // A message already fetched (e.g. by the catch-up after a reconnect) is replaced, not duplicated
        const updated = existing.some(m => m.id === message.id)
          ? existing.map(m => (m.id === message.id ? message : m))
          : [...existing, message];
        return {
          messages: { ...state.messages, [roomId]: updated },
        };
      }),

      prependMessages: (roomId, messages) => set((state) => {
        const existing = state.messages[roomId] || [];
        return {
          messages: { ...state.messages, [roomId]: [...messages, ...existing] },
        };
      }),

      appendMessages: (roomId, messages) => set((state) => {
        const existing = state.messages[roomId] || [];
        // Filter out duplicates
        const existingIds = new Set(existing.map(m => m.id));
        const newMessages = messages.filter(m => !existingIds.has(m.id));
        return {
          messages: { ...state.messages, [roomId]: [...existing, ...newMessages] },
        };
      }),

      mergeLatestMessages: (roomId, latest, hasMore) => {
        const existing = get().messages[roomId] || [];
        if (latest.length === 0) return true;
        const newestLoadedId = existing.reduce((max, m) => Math.max(max, m.id), 0);
        const oldestFetchedId = latest.reduce((min, m) => Math.min(min, m.id), Infinity);
        if (hasMore && oldestFetchedId > newestLoadedId) return false;

        const fetched = new Map(latest.map(m => [m.id, m]));
        const existingIds = new Set(existing.map(m => m.id));
        const merged = [
          ...existing.map(m => fetched.get(m.id) ?? m),
          ...latest.filter(m => !existingIds.has(m.id)).sort((a, b) => a.id - b.id),
        ];
        set((state) => ({ messages: { ...state.messages, [roomId]: merged } }));
        return true;
      },

      setPagination: (roomId, pagination) => set((state) => {
        const existing = state.pagination[roomId] || {
          nextCursor: null,
          hasMore: false,
          isLoadingMore: false,
          initialLoadComplete: false,
          prevCursor: null,
          hasNewer: false,
          isLoadingNewer: false,
          isViewingHistory: false,
          anchorMessageId: null,
        };
        return {
          pagination: {
            ...state.pagination,
            [roomId]: { ...existing, ...pagination },
          },
        };
      }),

      getPagination: (roomId) => {
        const state = get();
        return state.pagination[roomId] || {
          nextCursor: null,
          hasMore: false,
          isLoadingMore: false,
          initialLoadComplete: false,
          prevCursor: null,
          hasNewer: false,
          isLoadingNewer: false,
          isViewingHistory: false,
          anchorMessageId: null,
        };
      },

      resetToLatest: (roomId) => set((state) => ({
        messages: { ...state.messages, [roomId]: [] },
        pagination: {
          ...state.pagination,
          [roomId]: {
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
        },
      })),

      isMessageLoaded: (roomId, messageId) => {
        const state = get();
        const messages = state.messages[roomId] || [];
        return messages.some(m => m.id === messageId);
      },

      updateMessageReactions: (roomId, messageId, reactions) => set((state) => ({
        messages: {
          ...state.messages,
          [roomId]: (state.messages[roomId] || []).map(m =>
            m.id === messageId ? { ...m, reactions } : m
          ),
        },
      })),

      applyReadWatermark: (roomId, userId, lastReadMessageId) => set((state) => {
        const roomMessages = state.messages[roomId];
        if (!roomMessages) return state;
        let changed = false;
        const updated = roomMessages.map((m) => {
          if (m.id > lastReadMessageId || m.sender?.id === userId || m.readBy?.includes(userId)) {
            return m;
          }
          changed = true;
          return { ...m, readBy: [...(m.readBy ?? []), userId], readCount: (m.readCount ?? 0) + 1 };
        });
        return changed ? { messages: { ...state.messages, [roomId]: updated } } : state;
      }),

      setTyping: (indicator) => set((state) => {
        const roomTyping = state.typingUsers[indicator.roomId] || [];
        const filtered = roomTyping.filter(t => t.userId !== indicator.userId);

        if (indicator.isTyping) {
          return {
            typingUsers: {
              ...state.typingUsers,
              [indicator.roomId]: [...filtered, indicator],
            },
          };
        }

        return {
          typingUsers: {
            ...state.typingUsers,
            [indicator.roomId]: filtered,
          },
        };
      }),

      removeTyping: (roomId, userId) => set((state) => ({
        typingUsers: {
          ...state.typingUsers,
          [roomId]: (state.typingUsers[roomId] || []).filter(t => t.userId !== userId),
        },
      })),

      incrementUnread: (roomId) => set((state) => {
        // The room's count comes from the server (room list) and is kept in step by every change below
        const currentCount = state.rooms.find(r => r.id === roomId)?.unreadCount ?? state.unreadCounts[roomId] ?? 0;
        const newCount = currentCount + 1;
        return {
          unreadCounts: {
            ...state.unreadCounts,
            [roomId]: newCount,
          },
          // Also update the room's unreadCount for UI consistency
          rooms: state.rooms.map(r =>
            r.id === roomId ? { ...r, unreadCount: newCount } : r
          ),
        };
      }),

      decrementUnread: (roomId) => set((state) => {
        // The room's count comes from the server (room list) and is kept in step by every change below
        const currentCount = state.rooms.find(r => r.id === roomId)?.unreadCount ?? state.unreadCounts[roomId] ?? 0;
        const newCount = Math.max(0, currentCount - 1); // Don't go below 0
        return {
          unreadCounts: {
            ...state.unreadCounts,
            [roomId]: newCount,
          },
          // Also update the room's unreadCount for UI consistency
          rooms: state.rooms.map(r =>
            r.id === roomId ? { ...r, unreadCount: newCount } : r
          ),
        };
      }),

      resetUnread: (roomId) => set((state) => ({
        unreadCounts: {
          ...state.unreadCounts,
          [roomId]: 0,
        },
        // Also update the room's unreadCount and clear isManuallyUnread for UI consistency
        rooms: state.rooms.map(r =>
          r.id === roomId ? { ...r, unreadCount: 0, isManuallyUnread: false } : r
        ),
      })),

      setPinnedMessages: (roomId, messages) => set((state) => ({
        pinnedMessages: { ...state.pinnedMessages, [roomId]: messages },
      })),

      addPinnedMessage: (roomId, message) => set((state) => {
        const existing = state.pinnedMessages[roomId] || [];
        // Prevent duplicates - check if message already exists
        if (existing.some(m => m.id === message.id)) {
          return state; // Already exists, no change
        }
        return {
          pinnedMessages: { ...state.pinnedMessages, [roomId]: [message, ...existing] },
        };
      }),

      removePinnedMessage: (roomId, messageId) => set((state) => ({
        pinnedMessages: {
          ...state.pinnedMessages,
          [roomId]: (state.pinnedMessages[roomId] || []).filter(m => m.id !== messageId),
        },
      })),

      togglePinnedExpanded: () => set((state) => ({
        pinnedMessagesExpanded: !state.pinnedMessagesExpanded,
      })),

      setPinnedExpanded: (expanded) => set({
        pinnedMessagesExpanded: expanded,
      }),

      updateMessagePin: (roomId, messageId, isPinned, pinnedAt, pinnedBy) => set((state) => ({
        messages: {
          ...state.messages,
          [roomId]: (state.messages[roomId] || []).map(m =>
            m.id === messageId ? { ...m, isPinned, pinnedAt, pinnedBy } : m
          ),
        },
      })),

      toggleGroupCollapsed: (type) => set((state) => ({
        collapsedGroups: {
          ...state.collapsedGroups,
          [type]: !state.collapsedGroups[type],
        },
      })),

      setTargetMessageId: (messageId) => set({ targetMessageId: messageId }),

      setQuoteData: (quote) => set({ quoteData: quote }),
      clearQuote: () => set({ quoteData: null }),

      setEditingMessage: (message) => set({ editingMessage: message }),
      clearEditingMessage: () => set({ editingMessage: null }),

      updateMessage: (roomId, messageId, updates) => set((state) => ({
        messages: {
          ...state.messages,
          [roomId]: (state.messages[roomId] || []).map(m =>
            m.id === messageId ? { ...m, ...updates } : m
          ),
        },
      })),

      deleteMessage: (roomId, messageId) => set((state) => {
        const filtered = (state.messages[roomId] || []).filter(m => m.id !== messageId);
        const room = state.rooms.find(r => r.id === roomId);
        const wasLastMessage = room?.lastMessage?.id === messageId;

        let updatedRooms = state.rooms;
        if (wasLastMessage) {
          // Messages are sorted oldest-first, so the last element is the newest
          const newest = filtered.length > 0 ? filtered[filtered.length - 1] : null;
          const newLastMessage = newest
            ? {
                id: newest.id,
                content: newest.content?.personalMessage || newest.content?.text || null,
                sender: newest.sender.displayName,
                senderId: newest.sender.id,
                type: newest.type,
                timestamp: newest.timestamp,
              }
            : undefined;
          updatedRooms = state.rooms.map(r =>
            r.id === roomId ? { ...r, lastMessage: newLastMessage } : r
          );
        }

        return {
          messages: { ...state.messages, [roomId]: filtered },
          rooms: updatedRooms,
        };
      }),

      restoreMessage: (roomId, message, index) => set((state) => {
        const existing = state.messages[roomId] || [];
        const newMessages = [...existing];
        // Insert at the original position, clamped to array bounds
        const insertIndex = Math.min(index, newMessages.length);
        newMessages.splice(insertIndex, 0, message);

        // Recalculate lastMessage — the restored message may be the newest
        const newest = newMessages.length > 0 ? newMessages[newMessages.length - 1] : null;
        const newLastMessage = newest
          ? {
              id: newest.id,
              content: newest.content?.personalMessage || newest.content?.text || null,
              sender: newest.sender.displayName,
              senderId: newest.sender.id,
              type: newest.type,
              timestamp: newest.timestamp,
            }
          : undefined;
        const updatedRooms = state.rooms.map(r =>
          r.id === roomId ? { ...r, lastMessage: newLastMessage } : r
        );

        return {
          messages: { ...state.messages, [roomId]: newMessages },
          rooms: updatedRooms,
        };
      }),

      updateUserProfile: (userId, updates) => set((state) => {
        // Update user in room participants
        const updatedRooms = state.rooms.map(room => {
          // Update participants
          const updatedParticipants = room.participants.map(p =>
            p.id === userId ? { ...p, ...updates } : p
          );

          // Update createdBy if it's this user
          const updatedCreatedBy = room.createdBy.id === userId
            ? { ...room.createdBy, ...updates }
            : room.createdBy;

          // For DIRECT rooms, update room avatar if the other participant updated their avatar
          let roomAvatarUrl = room.avatarUrl;
          if (room.type === 'DIRECT' && updates.avatarUrl) {
            // In DIRECT rooms, the room avatar is typically the other person's avatar
            const otherParticipant = room.participants.find(p => p.id === userId);
            if (otherParticipant) {
              roomAvatarUrl = updates.avatarUrl;
            }
          }

          return {
            ...room,
            participants: updatedParticipants,
            createdBy: updatedCreatedBy,
            avatarUrl: roomAvatarUrl,
          };
        });

        // Update sender in messages across all rooms
        const updatedMessages: Record<number, Message[]> = {};
        for (const [roomIdStr, roomMessages] of Object.entries(state.messages)) {
          const roomId = parseInt(roomIdStr, 10);
          updatedMessages[roomId] = roomMessages.map(msg => {
            if (msg.sender.id === userId) {
              return {
                ...msg,
                sender: { ...msg.sender, ...updates },
              };
            }
            return msg;
          });
        }

        // Update sender in pinned messages
        const updatedPinnedMessages: Record<number, Message[]> = {};
        for (const [roomIdStr, pinnedMsgs] of Object.entries(state.pinnedMessages)) {
          const roomId = parseInt(roomIdStr, 10);
          updatedPinnedMessages[roomId] = pinnedMsgs.map(msg => {
            if (msg.sender.id === userId) {
              return {
                ...msg,
                sender: { ...msg.sender, ...updates },
              };
            }
            return msg;
          });
        }

        return {
          rooms: updatedRooms,
          messages: updatedMessages,
          pinnedMessages: updatedPinnedMessages,
        };
      }),

      getActiveRoom: () => {
        const { rooms, activeRoomId } = get();
        return rooms.find(r => r.id === activeRoomId) || null;
      },

      getMessages: (roomId) => {
        return get().messages[roomId] || [];
      },

      getMessageById: (roomId, messageId) => {
        const messages = get().messages[roomId] || [];
        return messages.find(m => m.id === messageId);
      },

      getMessageIndex: (roomId, messageId) => {
        const messages = get().messages[roomId] || [];
        return messages.findIndex(m => m.id === messageId);
      },

      triggerCallEligibilityRefresh: () => set((state) => ({
        callEligibilityRefreshKey: state.callEligibilityRefreshKey + 1,
      })),
    }),
    {
      name: 'chat-storage',
      partialize: (state) => ({ collapsedGroups: state.collapsedGroups }),
    }
  )
);
