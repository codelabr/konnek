import { useEffect, useRef, useCallback } from 'react';
import { useAuthStore } from '../store/authStore';
import { useNicknameStore } from '../store/nicknameStore';
import { useClassificationStore } from '../store/classificationStore';
import { useChatStore } from '../store/chatStore';
import { useFriendStore } from '../store/friendStore';
import { websocketService } from '../services/websocketService';
import { friendApi } from '../api/friendApi';
import type { Classification } from '../types/classification';
import type { Friend } from '../types/friend';
import type { MessageType } from '../types';

// User-specific queue for notifications
const NOTIFICATIONS_DESTINATION = '/user/queue/notifications';

interface NotificationMessage {
  type: string;
  timestamp: string;
  data: unknown;
}

/**
 * Hook to manage all user-specific notifications via WebSocket.
 * Handles:
 * - NICKNAME_UPDATED: Nickname changes for friends
 * - CLASSIFICATION_UPDATED: Classification created/updated/deleted
 * - ROOM_CREATED: New room created (user was added as participant)
 * - ROOM_SETTINGS_UPDATED: Room settings changes (pin, classify, unread, delete)
 * - FRIEND_REQUEST_SENT: New friend request received/sent
 * - FRIEND_REQUEST_ACCEPTED: Friend request accepted
 * - FRIEND_REQUEST_REJECTED: Friend request rejected
 * - FRIEND_REQUEST_WITHDRAWN: Friend request cancelled
 * - FRIEND_REMOVED: Friendship removed
 */
export function useUserNotifications() {
  const user = useAuthStore((state) => state.user);
  const initializeFromFriends = useNicknameStore((state) => state.initializeFromFriends);
  const setNickname = useNicknameStore((state) => state.setNickname);
  const clearNicknames = useNicknameStore((state) => state.clear);

  const addClassification = useClassificationStore((state) => state.addClassification);
  const updateClassificationLocal = useClassificationStore((state) => state.updateClassificationLocal);
  const removeClassification = useClassificationStore((state) => state.removeClassification);

  const addRoom = useChatStore((state) => state.addRoom);
  const updateRoom = useChatStore((state) => state.updateRoom);
  const removeRoom = useChatStore((state) => state.removeRoom);

  const setFriends = useFriendStore((state) => state.setFriends);
  const setPendingRequests = useFriendStore((state) => state.setPendingRequests);
  const setSentRequests = useFriendStore((state) => state.setSentRequests);
  const addFriend = useFriendStore((state) => state.addFriend);
  const removeFriend = useFriendStore((state) => state.removeFriend);
  const removeFriendByUserId = useFriendStore((state) => state.removeFriendByUserId);
  const addPendingRequest = useFriendStore((state) => state.addPendingRequest);
  const removePendingRequest = useFriendStore((state) => state.removePendingRequest);
  const addSentRequest = useFriendStore((state) => state.addSentRequest);
  const removeSentRequest = useFriendStore((state) => state.removeSentRequest);

  const isSubscribedRef = useRef(false);
  const hasInitializedRef = useRef(false);
  const hasInitializedFriendsRef = useRef(false);

  // Handle all notification types
  const handleNotification = useCallback(
    (message: NotificationMessage) => {
      // console.log('[useUserNotifications] Notification received:', {
      //   type: message.type,
      //   timestamp: message.timestamp,
      //   currentUserId: user?.id,
      //   data: message.data
      // });

      switch (message.type) {
        case 'NICKNAME_UPDATED': {
          const { friendId, nickname } = message.data as { friendId: number; nickname: string | null };
          setNickname(friendId, nickname);
          break;
        }

        case 'CLASSIFICATION_UPDATED': {
          const { action, classification } = message.data as {
            action: 'CLASSIFICATION_CREATED' | 'CLASSIFICATION_UPDATED' | 'CLASSIFICATION_DELETED' | 'CLASSIFICATIONS_REORDERED';
            classification: Classification | Classification[] | { id: number };
          };

          if (action === 'CLASSIFICATION_CREATED') {
            addClassification(classification as Classification);
          } else if (action === 'CLASSIFICATION_UPDATED') {
            updateClassificationLocal(classification as Classification);
          } else if (action === 'CLASSIFICATION_DELETED') {
            removeClassification((classification as { id: number }).id);
          } else if (action === 'CLASSIFICATIONS_REORDERED') {
            // For reorder, we receive the full list
            useClassificationStore.getState().setClassifications(classification as Classification[]);
          }
          break;
        }

        case 'ROOM_CREATED': {
          // New room created - add to room list
          const room = message.data as import('../types').Room;
          // console.log('[useUserNotifications] ROOM_CREATED:', room);
          addRoom(room);
          break;
        }

        case 'ROOM_SETTINGS_UPDATED': {
          const { roomId, settings } = message.data as {
            roomId: number;
            settings: {
              isPinned?: boolean;
              pinnedAt?: string;
              classification?: Classification | null;
              isManuallyUnread?: boolean;
              isDeleted?: boolean;
              historyDeletedAtMessageId?: number;
            };
          };

          if (settings.isDeleted) {
            removeRoom(roomId);
          } else {
            // Check if history was cleared (historyDeletedAtMessageId is set to a value)
            // Only clear if the current lastMessage is at or before the historyDeletedAtMessageId
            // This prevents incorrectly clearing messages that arrived after history was cleared
            if (settings.historyDeletedAtMessageId) {
              const room = useChatStore.getState().rooms.find(r => r.id === roomId);
              const lastMessageId = room?.lastMessage?.id;

              // Clear if: no lastMessage, or lastMessage is at/before the deletion point
              if (!lastMessageId || lastMessageId <= settings.historyDeletedAtMessageId) {
                useChatStore.getState().updateRoomLastMessage(roomId, undefined);
                useChatStore.getState().setMessages(roomId, []);
                useChatStore.getState().setPinnedMessages(roomId, []);
              }
            }

            updateRoom(roomId, {
              isPinned: settings.isPinned,
              pinnedAt: settings.pinnedAt,
              classification: settings.classification ?? undefined,
              isManuallyUnread: settings.isManuallyUnread,
            });
          }
          break;
        }

        case 'FRIEND_REQUEST_SENT': {
          const friendship = message.data as Friend;
          // console.log('[useUserNotifications] FRIEND_REQUEST_SENT:', {
          //   friendshipId: friendship.id,
          //   requestedBy: friendship.requestedBy,
          //   currentUserId: user?.id,
          //   amIRequester: user?.id === friendship.requestedBy,
          //   userId: friendship.user?.id,
          //   friendId: friendship.friend?.id
          // });
          // If I'm the requester, add to sent requests
          // If I'm the target, add to pending requests
          if (user && friendship.requestedBy === user.id) {
            // console.log('[useUserNotifications] Adding to SENT requests');
            addSentRequest(friendship);
          } else {
            // console.log('[useUserNotifications] Adding to PENDING requests');
            addPendingRequest(friendship);
          }
          break;
        }

        case 'FRIEND_REQUEST_ACCEPTED': {
          const friendship = message.data as Friend;
          // Move from pending/sent to friends
          removePendingRequest(friendship.id);
          removeSentRequest(friendship.id);
          addFriend(friendship);
          break;
        }

        case 'FRIEND_REQUEST_REJECTED': {
          const friendship = message.data as Friend;
          // Remove from sent requests (for requester) or pending (shouldn't happen but just in case)
          removeSentRequest(friendship.id);
          removePendingRequest(friendship.id);
          break;
        }

        case 'FRIEND_REQUEST_WITHDRAWN': {
          const friendship = message.data as Friend;
          // Remove from sent requests (for requester) or pending requests (for target)
          removeSentRequest(friendship.id);
          removePendingRequest(friendship.id);
          break;
        }

        case 'FRIEND_REMOVED': {
          const friendship = message.data as Friend;
          // The broadcast carries the deleted record's friendship ID, but the
          // recipient's local record ID may differ (two Friend rows can exist
          // when nicknames are set). Match by the OTHER user's ID instead.
          const currentUserId = user?.id;
          const otherUserId = currentUserId && friendship.user.id === currentUserId
            ? friendship.friend.id
            : friendship.user.id;
          removeFriendByUserId(otherUserId);
          break;
        }

        case 'MESSAGE_DELETED_FOR_ME': {
          const { roomId, messageId, newLastMessage } = message.data as {
            roomId: number;
            messageId: number;
            newLastMessage?: {
              id: number;
              content: string | null;
              sender: string;
              senderId: number;
              type: MessageType;
              timestamp: string;
            } | null;
          };

          // Remove the message from the local store
          useChatStore.getState().deleteMessage(roomId, messageId);

          // Update room's lastMessage with the authoritative server value
          if (newLastMessage !== undefined) {
            if (newLastMessage === null) {
              useChatStore.getState().updateRoomLastMessage(roomId, undefined);
            } else {
              useChatStore.getState().updateRoomLastMessage(roomId, {
                id: newLastMessage.id,
                content: newLastMessage.content,
                sender: newLastMessage.sender,
                senderId: newLastMessage.senderId,
                type: newLastMessage.type,
                timestamp: newLastMessage.timestamp,
              });
            }
          }
          break;
        }

        case 'USER_SETTINGS_UPDATED': {
          // Another user's settings changed - trigger call eligibility refresh
          // This happens when someone we're chatting with changes their "allowStrangersToCall" setting
          useChatStore.getState().triggerCallEligibilityRefresh();
          break;
        }
      }
    },
    [setNickname, addClassification, updateClassificationLocal, removeClassification, addRoom, updateRoom, removeRoom, user, addFriend, removeFriend, addPendingRequest, removePendingRequest, addSentRequest, removeSentRequest, removeFriendByUserId]
  );

  // Initialize nicknames when user logs in
  useEffect(() => {
    if (!user) {
      clearNicknames();
      hasInitializedRef.current = false;
      return;
    }

    if (!hasInitializedRef.current) {
      initializeFromFriends();
      hasInitializedRef.current = true;
    }
  }, [user, initializeFromFriends, clearNicknames]);

  // Initialize friends store when user logs in
  useEffect(() => {
    if (!user) {
      hasInitializedFriendsRef.current = false;
      return;
    }

    if (!hasInitializedFriendsRef.current) {
      hasInitializedFriendsRef.current = true;
      // Load all friend data in parallel
      Promise.all([
        friendApi.getFriends(),
        friendApi.getPendingRequests(),
        friendApi.getSentRequests(),
      ]).then(([friends, pending, sent]) => {
        setFriends(friends);
        setPendingRequests(pending);
        setSentRequests(sent);
      }).catch((error) => {
        console.error('Failed to initialize friends:', error);
      });
    }
  }, [user, setFriends, setPendingRequests, setSentRequests]);

  // Subscribe to WebSocket for real-time updates
  useEffect(() => {
    // console.log('[useUserNotifications] Effect running:', {
    //   userId: user?.id,
    //   username: user?.username,
    //   isSubscribed: isSubscribedRef.current,
    //   wsConnected: websocketService.getConnectionStatus()
    // });

    if (!user) {
      // console.log('[useUserNotifications] No user, skipping subscription');
      return;
    }

    if (isSubscribedRef.current) {
      // console.log('[useUserNotifications] Already subscribed, skipping');
      return;
    }

    const subscribeToNotifications = () => {
      // console.log(`[useUserNotifications] Subscribing to ${NOTIFICATIONS_DESTINATION} for user:`, {
      //   userId: user.id,
      //   username: user.username
      // });
      websocketService.subscribe(NOTIFICATIONS_DESTINATION, handleNotification);
      isSubscribedRef.current = true;
      // console.log('[useUserNotifications] Subscription complete');
    };

    // Wait for WebSocket connection
    const unsubscribe = websocketService.onConnectionChange((connected) => {
      // console.log(`[useUserNotifications] WebSocket connection changed:`, {
      //   connected,
      //   userId: user?.id,
      //   username: user?.username,
      //   isSubscribed: isSubscribedRef.current
      // });
      if (connected && !isSubscribedRef.current) {
        subscribeToNotifications();
      }
    });

    return () => {
      // console.log('[useUserNotifications] Cleanup: unsubscribing');
      unsubscribe();
      if (isSubscribedRef.current) {
        websocketService.unsubscribe(NOTIFICATIONS_DESTINATION);
        isSubscribedRef.current = false;
      }
    };
  }, [user, handleNotification]);
}
