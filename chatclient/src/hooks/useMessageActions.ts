import { useCallback, useMemo, type Dispatch, type SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import { messageApi } from '../api/messageApi';
import { mediaApi } from '../api/mediaApi';
import { useChatStore } from '../store/chatStore';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';
import { useSettingsStore } from '../store/settingsStore';
import { getServerErrorCode } from '../utils/apiError';
import type { Message } from '../types';

interface UseMessageActionsParams {
  message: Message;
  senderDisplayName: string;
  setShowActionBar: Dispatch<SetStateAction<boolean>>;
  setQuoteShaking: Dispatch<SetStateAction<boolean>>;
}

/** Action handlers for a single chat message (react, quote, forward, copy, pin, delete, edit). */
export function useMessageActions({
  message,
  senderDisplayName,
  setShowActionBar,
  setQuoteShaking,
}: UseMessageActionsParams) {
  const { t } = useTranslation();
  const currentUser = useAuthStore((state) => state.user);
  const setQuoteData = useChatStore((state) => state.setQuoteData);
  const setTargetMessageId = useChatStore((state) => state.setTargetMessageId);
  const getMessageById = useChatStore((state) => state.getMessageById);
  const setEditingMessage = useChatStore((state) => state.setEditingMessage);

  // Find the current user's reaction on this message (if any)
  // Using loose equality (==) to handle potential string/number type mismatch in IDs
  const currentUserReaction = useMemo(() => {
    if (!currentUser || !message.reactions) return null;
    for (const reaction of message.reactions) {
       
      if (reaction.users.some(u => u.id == currentUser.id)) {
        return reaction.emoji;
      }
    }
    return null;
  }, [currentUser, message.reactions]);

  const handleReact = useCallback(async (emoji: string) => {
    setShowActionBar(false);

    if (!currentUser) {
      // console.warn('handleReact: No current user');
      return;
    }

    const currentReactions = message.reactions || [];

    // Get current user's reaction at call time using loose equality
    let userCurrentReaction: string | null = null;
    for (const reaction of currentReactions) {
       
      if (reaction.users.some(u => u.id == currentUser.id)) {
        userCurrentReaction = reaction.emoji;
        break;
      }
    }

    // Optimistic update based on single-reaction logic
    let updatedReactions;
    if (userCurrentReaction === emoji) {
      // Toggle off - remove user's reaction
      updatedReactions = currentReactions
        .map(r => {
          if (r.emoji === emoji) {
             
            const filteredUsers = r.users.filter(u => u.id != currentUser.id);
            return filteredUsers.length > 0
              ? { ...r, users: filteredUsers, count: filteredUsers.length }
              : null;
          }
          return r;
        })
        .filter((r): r is NonNullable<typeof r> => r !== null);
    } else if (userCurrentReaction) {
      // Replace - remove from old emoji, add to new emoji
      updatedReactions = currentReactions
        .map(r => {
          if (r.emoji === userCurrentReaction) {
            // Remove from old reaction
             
            const filteredUsers = r.users.filter(u => u.id != currentUser.id);
            return filteredUsers.length > 0
              ? { ...r, users: filteredUsers, count: filteredUsers.length }
              : null;
          }
          if (r.emoji === emoji) {
            // Add to new reaction
            return { ...r, users: [...r.users, currentUser], count: r.count + 1 };
          }
          return r;
        })
        .filter((r): r is NonNullable<typeof r> => r !== null);

      // If new emoji doesn't exist yet, add it
      if (!currentReactions.some(r => r.emoji === emoji)) {
        updatedReactions.push({ emoji, users: [currentUser], count: 1 });
      }
    } else {
      // Add new reaction
      const existingReaction = currentReactions.find(r => r.emoji === emoji);
      if (existingReaction) {
        updatedReactions = currentReactions.map(r =>
          r.emoji === emoji
            ? { ...r, users: [...r.users, currentUser], count: r.count + 1 }
            : r
        );
      } else {
        updatedReactions = [
          ...currentReactions,
          { emoji, users: [currentUser], count: 1 }
        ];
      }
    }

    useChatStore.getState().updateMessageReactions(message.roomId, message.id, updatedReactions);

    try {
      await messageApi.addReaction(message.id, emoji);
    } catch (error) {
      console.error('Failed to add reaction:', error);
      useChatStore.getState().updateMessageReactions(message.roomId, message.id, currentReactions);
    }
  }, [currentUser, message.reactions, message.roomId, message.id, setShowActionBar]);

  // Handle removing the current user's reaction
  const handleRemoveReaction = useCallback(async () => {
    // console.log('handleRemoveReaction called');
    // console.log('currentUser:', currentUser);
    // console.log('message.reactions:', message.reactions);

    if (!currentUser) {
      // console.warn('handleRemoveReaction: No current user');
      return;
    }

    const reactions = message.reactions || [];

    // Find user's reaction using loose equality for ID comparison (handles string/number mismatch)
    let userReactionEmoji: string | null = null;
    for (const reaction of reactions) {
      // console.log('Checking reaction:', reaction.emoji, 'users:', reaction.users.map(u => u.id), 'currentUser.id:', currentUser.id);
       
      if (reaction.users.some(u => u.id == currentUser.id)) {
        userReactionEmoji = reaction.emoji;
        break;
      }
    }

    // console.log('Found userReactionEmoji:', userReactionEmoji);

    if (!userReactionEmoji) {
      // console.warn('handleRemoveReaction: User has no reaction on this message');
      return;
    }

    // Optimistic update - remove user's reaction
    const updatedReactions = reactions
      .map(r => {
        if (r.emoji === userReactionEmoji) {
           
          const filteredUsers = r.users.filter(u => u.id != currentUser.id);
          return filteredUsers.length > 0
            ? { ...r, users: filteredUsers, count: filteredUsers.length }
            : null;
        }
        return r;
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    // console.log('Optimistic update - updatedReactions:', updatedReactions);
    useChatStore.getState().updateMessageReactions(message.roomId, message.id, updatedReactions);

    try {
      // console.log('Calling API to remove reaction for messageId:', message.id);
      await messageApi.removeReaction(message.id);
      // console.log('API call successful');
    } catch (error) {
      console.error('Failed to remove reaction:', error);
      // Revert on error
      useChatStore.getState().updateMessageReactions(message.roomId, message.id, reactions);
    }
  }, [currentUser, message.reactions, message.roomId, message.id]);

  // Get message text for copy/quote/forward
  const getMessageText = useCallback(() => {
    if (message.type === 'TEXT' && message.content?.text) {
      return message.content.text;
    }
    // For media messages with caption
    if (message.content?.text) {
      return message.content.text;
    }
    return '';
  }, [message]);

  // Handle quote action
  const handleQuote = useCallback(() => {
    const text = getMessageText();
    const quoteData: Parameters<typeof setQuoteData>[0] = {
      text: text || '',
      messageId: message.id,
      senderId: message.sender.id,
      senderName: senderDisplayName,
    };

    // Add media-specific information based on message type
    switch (message.type) {
      case 'IMAGE': {
        const mediaId = message.media?.id || message.content?.mediaId;
        if (mediaId) {
          quoteData.mediaType = 'IMAGE';
          quoteData.thumbnailUrl = mediaApi.getMediaUrl(mediaId);
        }
        break;
      }
      case 'VIDEO': {
        const mediaId = message.media?.id || message.content?.mediaId;
        if (mediaId) {
          quoteData.mediaType = 'VIDEO';
          quoteData.filename = message.content?.filename;
        }
        break;
      }
      case 'IMAGE_GALLERY': {
        const images = message.content?.images;
        if (images && images.length > 0) {
          quoteData.mediaType = 'IMAGE_GALLERY';
          quoteData.thumbnailUrl = mediaApi.getMediaUrl(images[0].mediaId);
          quoteData.galleryCount = images.length;
        }
        break;
      }
      case 'AUDIO': {
        const mediaId = message.media?.id || message.content?.mediaId;
        if (mediaId) {
          quoteData.mediaType = 'AUDIO';
          quoteData.duration = message.content?.duration;
        }
        break;
      }
      case 'FILE': {
        const mediaId = message.media?.id || message.content?.mediaId;
        if (mediaId) {
          quoteData.mediaType = 'FILE';
          quoteData.filename = message.content?.filename || message.media?.filename;
          quoteData.mimeType = message.content?.mimeType || message.media?.mimeType;
        }
        break;
      }
      case 'LOCATION':
      case 'LIVE_LOCATION': {
        const location = message.content?.location;
        if (location) {
          quoteData.mediaType = 'LOCATION';
          quoteData.location = {
            latitude: location.latitude,
            longitude: location.longitude,
          };
        }
        break;
      }
    }

    setQuoteData(quoteData);
    setShowActionBar(false);
  }, [getMessageText, message, setQuoteData, senderDisplayName, setShowActionBar]);

  // Handle clicking on a quoted message to jump to original
  const handleQuoteClick = useCallback(() => {
    const quoteMessageId = message.content?.quote?.messageId;
    if (!quoteMessageId) return;

    // Check if message exists in current loaded messages (same room only)
    const originalMessage = getMessageById(message.roomId, quoteMessageId);

    if (originalMessage) {
      // Message found - scroll to it and highlight
      setTargetMessageId(quoteMessageId);
    } else {
      // Message not found - trigger shake animation
      setQuoteShaking(true);
      setTimeout(() => setQuoteShaking(false), 500);
    }
  }, [message.content?.quote?.messageId, message.roomId, getMessageById, setTargetMessageId, setQuoteShaking]);

  // Handle forward action - will be passed up to parent via context or event
  const handleForward = useCallback(() => {
    // Dispatch custom event with full message object for forwarding metadata
    const event = new CustomEvent('message-forward', {
      detail: { message },
    });
    window.dispatchEvent(event);
    setShowActionBar(false);
  }, [message, setShowActionBar]);

  // Handle copy action
  const handleCopy = useCallback(() => {
    const text = getMessageText();
    if (text) {
      navigator.clipboard.writeText(text);
    }
    setShowActionBar(false);
  }, [getMessageText, setShowActionBar]);

  const handlePin = async () => {
    setShowActionBar(false);
    try {
      if (message.isPinned) {
        await messageApi.unpinMessage(message.id);
        useChatStore.getState().updateMessagePin(message.roomId, message.id, false);
        useChatStore.getState().removePinnedMessage(message.roomId, message.id);
      } else {
        await messageApi.pinMessage(message.id);
        useChatStore.getState().updateMessagePin(message.roomId, message.id, true, new Date().toISOString(), currentUser ?? undefined);
        useChatStore.getState().addPinnedMessage(message.roomId, { ...message, isPinned: true });
      }
    } catch (error) {
      console.error("Failed to toggle pin:", error);
    }
  };

  // Handle delete for me
  const handleDeleteForMe = useCallback(async () => {
    setShowActionBar(false);

    // Store message data for potential undo
    const messageIndex = useChatStore.getState().getMessageIndex(message.roomId, message.id);
    const messageToRestore = { ...message };

    // Optimistically remove message from UI
    useChatStore.getState().deleteMessage(message.roomId, message.id);

    // Track if undo was clicked
    let undoClicked = false;

    // Show toast with undo option
    useToastStore.getState().addToast({
      message: t('message.deleted'),
      type: 'info',
      action: {
        label: t('common.undo'),
        onClick: () => {
          undoClicked = true;
          // Restore message on undo
          useChatStore.getState().restoreMessage(message.roomId, messageToRestore, messageIndex);
        },
      },
      duration: 5000,
    });

    // Wait for toast duration then send delete request if not undone
    setTimeout(async () => {
      if (!undoClicked) {
        try {
          await messageApi.deleteMessage(String(message.id), 'FOR_ME');
        } catch (error) {
          console.error('Failed to delete message for me:', error);
          // Restore message on error
          useChatStore.getState().restoreMessage(message.roomId, messageToRestore, messageIndex);
          useToastStore.getState().addToast({
            message: t('message.deleteError'),
            type: 'error',
            duration: 3000,
          });
        }
      }
    }, 5500);
  }, [message, t, setShowActionBar]);

  // Handle delete for everyone
  const handleDeleteForEveryone = useCallback(async () => {
    setShowActionBar(false);

    // Store message data for potential undo
    const messageIndex = useChatStore.getState().getMessageIndex(message.roomId, message.id);
    const messageToRestore = { ...message };

    // Optimistically remove message from UI
    useChatStore.getState().deleteMessage(message.roomId, message.id);

    // Track if undo was clicked
    let undoClicked = false;

    // Show toast with undo option
    useToastStore.getState().addToast({
      message: t('message.deletedForEveryone'),
      type: 'info',
      action: {
        label: t('common.undo'),
        onClick: () => {
          undoClicked = true;
          // Restore message on undo
          useChatStore.getState().restoreMessage(message.roomId, messageToRestore, messageIndex);
        },
      },
      duration: 5000,
    });

    // Wait for toast duration then send delete request if not undone
    setTimeout(async () => {
      if (!undoClicked) {
        try {
          await messageApi.deleteMessage(String(message.id), 'FOR_EVERYONE');
        } catch (error) {
          console.error('Failed to delete message for everyone:', error);
          // Restore message on error
          useChatStore.getState().restoreMessage(message.roomId, messageToRestore, messageIndex);
          useToastStore.getState().addToast({
            // The time limit can pass while the undo toast is showing
            message: getServerErrorCode(error) === 'WITHDRAW_TIME_LIMIT_PASSED'
              ? t('message.withdrawExpired', { minutes: useSettingsStore.getState().getMessageWithdrawTimeLimitMinutes() })
              : t('message.deleteError'),
            type: 'error',
            duration: 3000,
          });
        }
      }
    }, 5500); // Slightly longer than toast duration to ensure it's dismissed
  }, [message, t, setShowActionBar]);

  // Handle edit message
  const handleEdit = useCallback(() => {
    setShowActionBar(false);
    setEditingMessage(message);
  }, [message, setEditingMessage, setShowActionBar]);

  return {
    currentUserReaction,
    handleReact,
    handleRemoveReaction,
    handleQuote,
    handleQuoteClick,
    handleForward,
    handleCopy,
    handlePin,
    handleDeleteForMe,
    handleDeleteForEveryone,
    handleEdit,
  };
}
