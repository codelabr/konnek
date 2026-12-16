import { useEffect, useRef, useState } from 'react';
import { websocketService } from '../services/websocketService';
import { useChatStore } from '../store/chatStore';
import { usePendingMessagesStore } from '../store/pendingMessagesStore';
import { useAuthStore } from '../store/authStore';
import { useCallStore } from '../store/callStore';
import { useGroupCallStore } from '../store/groupCallStore';
import type { Message, TypingIndicator, Reaction, Poll, LastMessage, CallData, User } from '../types';
import type { CallEvent } from '../types/call';
import type { GroupCallEvent, GroupCallInvitation } from '../types/groupCall';
import type { RoomSummaryUpdatedEvent } from '../types/summary';

interface WebSocketMessage {
  type: string;
  timestamp: string;
  data: unknown;
}

export function useWebSocket() {
  const isConnectedRef = useRef(false);
  const subscribedRoomsRef = useRef<Set<number>>(new Set());
  const callSubscribedRef = useRef(false);
  const rooms = useChatStore((state) => state.rooms);
  const [isConnected, setIsConnected] = useState(false);
  const user = useAuthStore((state) => state.user);

  useEffect(() => {
    if (isConnectedRef.current) return;

    const connect = async () => {
      try {
        await websocketService.connect();
        isConnectedRef.current = true;
      } catch {
        // WebSocket connection failed silently
      }
    };

    // Listen for connection state changes
    const unsubscribe = websocketService.onConnectionChange((connected) => {
      setIsConnected(connected);
      if (connected) {
        // An incoming call may have rung while the socket was down
        useCallStore.getState().checkIncomingCall();
      } else {
        // Clear subscribed rooms on disconnect so they get re-subscribed on reconnect
        subscribedRoomsRef.current.clear();
      }
    });

    connect();

    return () => {
      unsubscribe();
      websocketService.disconnect();
      isConnectedRef.current = false;
      subscribedRoomsRef.current.clear();
    };
  }, []);

  // Subscribe to room topics when rooms change or connection is established
  useEffect(() => {
    if (!isConnected) return;

    rooms.forEach((room) => {
      if (!subscribedRoomsRef.current.has(room.id)) {
        // Subscribe to room messages
        const messagesDestination = `/topic/room.${room.id}`;
        websocketService.subscribe(messagesDestination, (wsMessage: WebSocketMessage) => {
          // Debug: log all incoming WebSocket messages
          // console.log('WebSocket message received:', { type: wsMessage.type, data: wsMessage.data });

          if (wsMessage.type === 'MESSAGE_NEW' && wsMessage.data) {
            const message = wsMessage.data as Message;
            useChatStore.getState().addMessage(room.id, message);
            if (message.clientMessageId) {
              usePendingMessagesStore.getState().confirmSent(message.clientMessageId);
            }

            // Dispatch custom event for desktop notifications
            window.dispatchEvent(new CustomEvent('new-message', {
              detail: { message, roomId: room.id }
            }));

            // Skip updating lastMessage and unread count for system messages
            if (message.type !== 'SYSTEM') {
              // Update room's lastMessage for sidebar preview
              const lastMessage: LastMessage = {
                content: message.content?.text || null,
                sender: message.sender.displayName,
                senderId: message.sender.id,
                type: message.type,
                timestamp: message.timestamp,
              };

              // For CALL messages, extract call data from content
              if (message.type === 'CALL' && message.content) {
                const content = message.content as unknown as CallData;
                lastMessage.callData = {
                  callId: content.callId,
                  callType: content.callType,
                  status: content.status,
                  durationSeconds: content.durationSeconds,
                  callerId: content.callerId,
                  callerName: content.callerName,
                };
              }

              useChatStore.getState().updateRoomLastMessage(room.id, lastMessage);

              // Only increment unread for messages from other users in non-active rooms
              // CALL messages don't increment unread — users are already notified via call UI
              const currentUser = useAuthStore.getState().user;
              if (message.type !== 'CALL' &&
                  useChatStore.getState().activeRoomId !== room.id &&
                  currentUser && message.sender.id !== currentUser.id) {
                useChatStore.getState().incrementUnread(room.id);
              }
            }
          } else if (
            (wsMessage.type === 'REACTION_ADDED' ||
             wsMessage.type === 'REACTION_REMOVED' ||
             wsMessage.type === 'REACTION_UPDATED') &&
            wsMessage.data
          ) {
            const { messageId, reactions } = wsMessage.data as { messageId: number; reactions: Reaction[] };
            // console.log('WebSocket received reaction update:', { type: wsMessage.type, messageId, reactions });
            useChatStore.getState().updateMessageReactions(room.id, messageId, reactions);
          } else if (wsMessage.type === 'READ_WATERMARK' && wsMessage.data) {
            // A member has read everything in this room up to lastReadMessageId
            const watermark = wsMessage.data as { roomId: number; userId: number; lastReadMessageId: number };
            useChatStore.getState().applyReadWatermark(room.id, watermark.userId, watermark.lastReadMessageId);

            // If the current user is the reader (from another tab/device), sync unread count
            const currentUser = useAuthStore.getState().user;
            if (currentUser && currentUser.id === watermark.userId) {
              useChatStore.getState().resetUnread(room.id);
            }
          } else if (wsMessage.type === 'MESSAGE_UPDATED' && wsMessage.data) {
            const updatedMessage = wsMessage.data as Message;
            useChatStore.getState().updateMessage(room.id, updatedMessage.id, {
              content: updatedMessage.content,
              isEdited: updatedMessage.isEdited,
              updatedAt: updatedMessage.updatedAt,
              media: updatedMessage.media,
            });
          } else if (wsMessage.type === 'MESSAGE_PINNED' && wsMessage.data) {
            const pinnedMessage = wsMessage.data as Message;
            useChatStore.getState().updateMessagePin(
              room.id,
              pinnedMessage.id,
              true,
              pinnedMessage.pinnedAt,
              pinnedMessage.pinnedBy
            );
            useChatStore.getState().addPinnedMessage(room.id, pinnedMessage);
          } else if (wsMessage.type === 'MESSAGE_UNPINNED' && wsMessage.data) {
            const { messageId } = wsMessage.data as { messageId: number };
            useChatStore.getState().updateMessagePin(room.id, messageId, false);
            useChatStore.getState().removePinnedMessage(room.id, messageId);
          } else if (wsMessage.type === 'MESSAGE_DELETED' && wsMessage.data) {
            const { messageId, newLastMessage } = wsMessage.data as {
              messageId: number;
              newLastMessage?: {
                content: string | null;
                sender: string;
                senderId: number;
                type: string;
                timestamp: string;
              };
            };
            // console.log('WebSocket received MESSAGE_DELETED:', { roomId: room.id, messageId, newLastMessage });

            // Check if the deleted message was from another user (potentially unread)
            const currentUser = useAuthStore.getState().user;
            const deletedMessage = useChatStore.getState().getMessageById(room.id, messageId);
            const wasFromOtherUser = deletedMessage && currentUser && deletedMessage.sender.id !== currentUser.id;

            useChatStore.getState().deleteMessage(room.id, messageId);

            // Decrement unread count if the deleted message was from another user
            if (wasFromOtherUser) {
              useChatStore.getState().decrementUnread(room.id);
            }

            // Update the room's lastMessage if a new one is provided
            if (newLastMessage) {
              const lastMessage: LastMessage = {
                content: newLastMessage.content,
                sender: newLastMessage.sender,
                senderId: newLastMessage.senderId,
                type: newLastMessage.type as LastMessage['type'],
                timestamp: newLastMessage.timestamp,
              };
              useChatStore.getState().updateRoomLastMessage(room.id, lastMessage);
            }
          } else if (
            wsMessage.type === 'POLL_CREATED' ||
            wsMessage.type === 'POLL_VOTED' ||
            wsMessage.type === 'POLL_UPDATED' ||
            wsMessage.type === 'POLL_CLOSED'
          ) {
            const pollData = wsMessage.data as Poll;
            window.dispatchEvent(new CustomEvent('poll-updated', { detail: pollData }));
          } else if (wsMessage.type === 'POLL_DELETED' && wsMessage.data) {
            const { pollId, messageId } = wsMessage.data as { pollId: number; messageId: number };
            // console.log('WebSocket received POLL_DELETED:', { roomId: room.id, pollId, messageId });

            // Delete the poll message from the store (same as MESSAGE_DELETED)
            if (messageId) {
              useChatStore.getState().deleteMessage(room.id, messageId);
            }

            // Also dispatch event for any components that need to know (e.g., to show "Poll deleted" state)
            window.dispatchEvent(new CustomEvent('poll-deleted', { detail: { pollId, messageId } }));
          } else if (wsMessage.type === 'USER_PROFILE_UPDATED' && wsMessage.data) {
            const profileUpdate = wsMessage.data as {
              userId: number;
              displayName?: string;
              avatarUrl?: string;
              avatarPositionX?: number;
              avatarPositionY?: number;
              avatarZoom?: number;
              coverPhotoUrl?: string;
              coverPositionY?: number;
            };
            // console.log('WebSocket received USER_PROFILE_UPDATED:', profileUpdate);
            useChatStore.getState().updateUserProfile(profileUpdate.userId, {
              displayName: profileUpdate.displayName,
              avatarUrl: profileUpdate.avatarUrl,
              avatarPositionX: profileUpdate.avatarPositionX,
              avatarPositionY: profileUpdate.avatarPositionY,
              avatarZoom: profileUpdate.avatarZoom,
              coverPhotoUrl: profileUpdate.coverPhotoUrl,
              coverPositionY: profileUpdate.coverPositionY,
            });
          } else if (wsMessage.type === 'ROOM_UPDATED' && wsMessage.data) {
            // Handle room updates (e.g., members added/removed, name/avatar changed)
            const roomUpdate = wsMessage.data as {
              id: number;
              name?: string;
              avatarUrl?: string;
              participants?: User[];
            };
            // console.log('WebSocket received ROOM_UPDATED:', roomUpdate);
            useChatStore.getState().updateRoom(room.id, {
              name: roomUpdate.name,
              avatarUrl: roomUpdate.avatarUrl,
              participants: roomUpdate.participants,
            });
          } else if (wsMessage.type === 'ROOM_SUMMARY_UPDATED' && wsMessage.data) {
            // A summary was added, went stale or the room's switch changed; the payload has no summary text
            const event = wsMessage.data as RoomSummaryUpdatedEvent;
            if (typeof event.summariesDisabled === 'boolean') {
              useChatStore.getState().updateRoom(room.id, { summariesDisabled: event.summariesDisabled });
            }
            window.dispatchEvent(new CustomEvent('room-summary-updated', { detail: { ...event, roomId: room.id } }));
          } else if (wsMessage.type === 'ROOM_DELETED' && wsMessage.data) {
            // Handle room deletion (e.g., group deleted by creator)
            const { roomId } = wsMessage.data as { roomId: number };
            // console.log('WebSocket received ROOM_DELETED:', { roomId });

            // If the deleted room is currently active, clear active room
            if (useChatStore.getState().activeRoomId === roomId) {
              useChatStore.getState().setActiveRoom(null);
            }

            // Remove the room from the store
            useChatStore.getState().removeRoom(roomId);
          }
        });

        // Subscribe to room typing indicators
        const typingDestination = `/topic/room.${room.id}.typing`;
        websocketService.subscribe(typingDestination, (wsMessage: WebSocketMessage) => {
          if (wsMessage.type === 'TYPING_INDICATOR' && wsMessage.data) {
            const typingData = wsMessage.data as { userId: number; username: string; isTyping: boolean };
            const indicator: TypingIndicator = {
              roomId: room.id,
              userId: typingData.userId,
              username: typingData.username,
              isTyping: typingData.isTyping,
            };
            useChatStore.getState().setTyping(indicator);
          }
        });

        subscribedRoomsRef.current.add(room.id);
      }
    });
  }, [rooms, isConnected]);

  // Subscribe to user-specific call events
  useEffect(() => {
    if (!isConnected || !user || callSubscribedRef.current) return;

    // Subscribe to call events for the current user
    // Spring resolves /user/queue/calls to /user/{sessionId}/queue/calls based on authenticated session
    const callDestination = `/user/queue/calls`;
    websocketService.subscribe(callDestination, (wsMessage: WebSocketMessage) => {
      if (wsMessage.type === 'CALL_EVENT' && wsMessage.data) {
        const callEvent = wsMessage.data as CallEvent;
        useCallStore.getState().handleCallEvent(callEvent);
      } else if (wsMessage.type === 'SIP_CALL_EVENT' && wsMessage.data) {
        // SIP call event - refresh unified call history
        const { eventType } = wsMessage.data as { eventType: string };
        // console.log('SIP call event received:', eventType);

        // Refresh unified call history when a SIP call ends
        if (eventType === 'CALL_ENDED') {
          useCallStore.getState().loadUnifiedCallHistory(true);
        }
      }
    });

    // Subscribe to group call events for the current user
    const groupCallDestination = `/user/queue/group-calls`;
    websocketService.subscribe(groupCallDestination, (wsMessage: WebSocketMessage) => {
      if (wsMessage.type === 'GROUP_CALL_EVENT' && wsMessage.data) {
        const groupCallEvent = wsMessage.data as GroupCallEvent;
        useGroupCallStore.getState().handleGroupCallEvent(groupCallEvent);
      }
    });

    // Invitations to a running group call (sent as a plain payload, not a WebSocketMessage)
    websocketService.subscribe<GroupCallInvitation>('/user/queue/group-call-invitations', (invitation) => {
      if (invitation?.callId) {
        useGroupCallStore.getState().handleGroupCallInvitation(invitation);
      }
    });

    callSubscribedRef.current = true;

    return () => {
      callSubscribedRef.current = false;
    };
  }, [isConnected, user]);

  return {
    sendMessage: (destination: string, body: unknown) => {
      websocketService.send(destination, body);
    },
    subscribe: <T = unknown>(destination: string, callback: (message: T) => void) => {
      websocketService.subscribe(destination, callback);
    },
  };
}
