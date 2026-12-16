import React, { useState, useRef, useEffect, useCallback, useImperativeHandle, lazy, Suspense, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { websocketService } from '../../services/websocketService';
import { useChatStore } from '../../store/chatStore';
import { useSettingsStore } from '../../store/settingsStore';
import { mediaApi } from '../../api/mediaApi';
import { validateFileSize } from '../../utils/fileValidation';
import { useToastStore } from '../../store/toastStore';
import { maxMessageLengthOf, messageLength } from '../../utils/serverSettings';
import { getServerErrorCode, getServerErrorMessage } from '../../utils/apiError';
import { messageApi } from '../../api/messageApi';
import { ImageGalleryPreview } from './ImageGalleryPreview';
import { CreatePollDialog } from './CreatePollDialog';
import { MentionInput, type MentionInputRef } from './MentionInput';
import { CameraPanel } from '../camera';
import type { LocationShareType, LiveDuration } from '../location/LocationShareModal';
import { locationApi } from '../../api/locationApi';
import { useLiveLocation } from '../../contexts/liveLocationContextValue';
import { ConnectionStatusIndicator } from './ConnectionStatusIndicator';
import type { ImageQuality, MessageContent } from '../../types';
import { useComposerAttachments } from './composer/useComposerAttachments';
import { buildEmojiI18n } from './composer/composerUtils';
import { buildQuoteContent, uploadAndSendAttachments } from './composer/sendAttachments';
import { ComposerToolbar } from './composer/ComposerToolbar';
import { ComposerEditHeader } from './composer/ComposerEditHeader';
import { ComposerQuotePreview } from './composer/ComposerQuotePreview';
import { AttachedFilesPreview } from './composer/AttachedFilesPreview';
import { newClientMessageId } from '../../store/pendingMessagesStore';

// Rarely-used heavy panel loads on demand: the leaflet location picker
// (the emoji-mart picker is lazy-loaded by ComposerToolbar)
const LocationShareModal = lazy(() =>
  import('../location/LocationShareModal').then((m) => ({ default: m.LocationShareModal })),
);

/** Lets the chat page hand over files/text that were dropped or pasted outside the composer. */
export interface MessageComposerHandle {
  addDroppedFiles: (files: File[]) => void;
  handleExternalPaste: (files: File[], text: string) => void;
}

interface MessageComposerProps {
  roomId: number;
  ref?: Ref<MessageComposerHandle>;
}

export const MessageComposer: React.FC<MessageComposerProps> = ({
  roomId,
  ref,
}) => {
  const { t } = useTranslation();

  const emojiI18n = buildEmojiI18n(t);
  const [message, setMessage] = useState('');
  const maxMessageLength = useSettingsStore((state) => maxMessageLengthOf(state.clientSettings));
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showCreatePollDialog, setShowCreatePollDialog] = useState(false);
  const [showCameraPanel, setShowCameraPanel] = useState(false);
  const [showLocationModal, setShowLocationModal] = useState(false);
  // Initialize imageQuality from settings - convert UPPERCASE to lowercase for component state
  const imageSendQualityFromSettings = useSettingsStore((state) => state.synced?.imageSendQuality ?? 'STANDARD');
  const [imageQuality, setImageQuality] = useState<ImageQuality>(
    imageSendQualityFromSettings === 'ORIGINAL' ? 'original' : 'standard'
  );
  const [isUploading, setIsUploading] = useState(false);

  const mentionInputRef = useRef<MentionInputRef>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const handleSendRef = useRef<() => void>(() => {});

  const [isTyping, setIsTyping] = useState(false);
  const [showFocusHighlight, setShowFocusHighlight] = useState(false);
  const typingTimeoutRef = useRef<number | null>(null);
  const lastTypingSentRef = useRef(0);

  // Focus input with visual feedback
  const focusInput = useCallback(() => {
    mentionInputRef.current?.focus();
    // Trigger visual highlight
    setShowFocusHighlight(true);
    setTimeout(() => setShowFocusHighlight(false), 600);
  }, []);

  const {
    attachedFiles,
    setAttachedFiles,
    handlePasteFiles,
    attachExternalFiles,
    handleFileSelect,
    removeFile,
    handleCameraCapture,
  } = useComposerAttachments(focusInput);

  const getActiveRoom = useChatStore((state) => state.getActiveRoom);
  const activeRoom = getActiveRoom();
  const quoteData = useChatStore((state) => state.quoteData);
  const clearQuote = useChatStore((state) => state.clearQuote);
  const editingMessage = useChatStore((state) => state.editingMessage);
  const clearEditingMessage = useChatStore((state) => state.clearEditingMessage);
  const updateMessage = useChatStore((state) => state.updateMessage);
  const { startTracking } = useLiveLocation();
  const enterKeySends = useSettingsStore((state) => state.synced?.enterKeySends ?? true);
  const showTypingIndicator = useSettingsStore((state) => state.synced?.showTypingIndicator ?? true);
  const emoticonConversion = useSettingsStore((state) => state.synced?.emoticonConversion ?? true);

  // Send typing stop when component unmounts
  useEffect(() => {
    return () => {
      if (isTyping && showTypingIndicator) {
        websocketService.send('/app/typing.stop', { roomId });
      }
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
    };
  }, [roomId, isTyping, showTypingIndicator]);

  // Entering edit mode pre-fills the input with the message content (adjusting state during render)
  const [prevEditingMessage, setPrevEditingMessage] = useState(editingMessage);
  if (prevEditingMessage !== editingMessage) {
    setPrevEditingMessage(editingMessage);
    if (editingMessage) {
      setMessage(editingMessage.content?.text || '');
    }
  }

  // An edit started in another room is discarded together with its text
  const isEditingInOtherRoom = !!editingMessage && editingMessage.roomId !== roomId;
  if (isEditingInOtherRoom && message !== '') {
    setMessage('');
  }

  useEffect(() => {
    if (!editingMessage) return;
    const timeout = setTimeout(() => {
      mentionInputRef.current?.focus();
    }, 100);
    return () => clearTimeout(timeout);
  }, [editingMessage]);

  useEffect(() => {
    if (isEditingInOtherRoom) {
      clearEditingMessage();
    }
  }, [isEditingInOtherRoom, clearEditingMessage]);

  // Handle message text change from MentionInput
  const handleTextChange = useCallback((value: string) => {
    setMessage(value);

    // Send typing indicator (only if setting is enabled)
    if (showTypingIndicator) {
      const now = Date.now();
      // Send typing.start on first keystroke, and re-send every 4s during
      // continuous typing so receivers' safety timeouts stay refreshed
      if (value.trim() && (!isTyping || now - lastTypingSentRef.current >= 4000)) {
        if (!isTyping) setIsTyping(true);
        lastTypingSentRef.current = now;
        websocketService.send('/app/typing.start', { roomId });
      }

      // Reset typing timeout
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }

      // Stop typing after 3 seconds of inactivity
      typingTimeoutRef.current = window.setTimeout(() => {
        if (isTyping) {
          setIsTyping(false);
          websocketService.send('/app/typing.stop', { roomId });
        }
      }, 3000);

      // Stop typing if message is cleared
      if (!value.trim() && isTyping) {
        setIsTyping(false);
        websocketService.send('/app/typing.stop', { roomId });
        if (typingTimeoutRef.current) {
          clearTimeout(typingTimeoutRef.current);
        }
      }
    }
  }, [isTyping, roomId, showTypingIndicator]);

  // Handle keyboard events from MentionInput
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    // Handle cancel edit mode with Escape
    if (e.key === 'Escape' && editingMessage) {
      e.preventDefault();
      clearEditingMessage();
      setMessage('');
      return;
    }

    // Handle send message based on enterKeySends setting
    if (e.key === 'Enter') {
      if (enterKeySends) {
        // Enter sends, Shift+Enter creates new line
        if (!e.shiftKey) {
          e.preventDefault();
          handleSendRef.current();
        }
      } else {
        // Enter creates new line, Ctrl/Cmd+Enter sends
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          handleSendRef.current();
        }
      }
    }

    // Handle quality selection shortcuts (Ctrl+1 for Original, Ctrl+2 for Standard)
    const hasImages = attachedFiles.some((f) => f.type === 'image');
    if (hasImages && (e.ctrlKey || e.metaKey)) {
      if (e.key === '1') {
        e.preventDefault();
        setImageQuality('original');
      } else if (e.key === '2') {
        e.preventDefault();
        setImageQuality('standard');
      }
    }
  }, [attachedFiles, editingMessage, clearEditingMessage, enterKeySends]);

  // Track previous quoteData to detect when quote is added or removed
  const prevQuoteDataRef = useRef(quoteData);

  // Focus input when a quote is added or removed
  useEffect(() => {
    const prevQuoteData = prevQuoteDataRef.current;
    prevQuoteDataRef.current = quoteData;

    // If quoteData changed (added or removed), focus the input
    const quoteAdded = !prevQuoteData && quoteData;
    const quoteRemoved = prevQuoteData && !quoteData;

    if (quoteAdded || quoteRemoved) {
      // Brief delay to let the animation settle
      setTimeout(() => {
        focusInput();
      }, 100);
    }
  }, [quoteData, focusInput]);

  useImperativeHandle(ref, () => ({
    addDroppedFiles: (files) => {
      attachExternalFiles(files);
      focusInput();
    },
    handleExternalPaste: (files, text) => {
      if (files.length > 0) {
        attachExternalFiles(files);
      }

      if (text) {
        // Insert pasted text once the input has focus
        mentionInputRef.current?.focus();
        setTimeout(() => {
          mentionInputRef.current?.insertText(text);
        }, 10);
      } else {
        focusInput();
      }

      // Trigger focus highlight animation
      setShowFocusHighlight(true);
      setTimeout(() => setShowFocusHighlight(false), 600);
    },
  }), [attachExternalFiles, focusInput]);

  const textLength = messageLength(message.trim());
  const isTooLong = textLength > maxMessageLength;
  // The counter appears in the last 10% of the limit (at most the last 200 characters)
  const showLengthCounter = textLength >= maxMessageLength - Math.min(200, Math.ceil(maxMessageLength * 0.1));
  const canSend = (textLength > 0 || attachedFiles.length > 0) && !isTooLong;

  const handleSend = async () => {
    // The server refuses text (message, caption or edit) over the limit
    if (isTooLong) {
      useToastStore.getState().addToast({
        type: 'error',
        message: t('sendErrors.MESSAGE_TOO_LONG', { max: maxMessageLength }),
      });
      return;
    }

    // Handle edit mode
    if (editingMessage) {
      const newContent = message.trim();
      // Allow empty content (for messages with attachments, user might want to remove text)
      try {
        // Optimistically update the message in the store
        updateMessage(editingMessage.roomId, editingMessage.id, {
          content: { ...editingMessage.content, text: newContent },
          isEdited: true,
        });

        // Send edit request to server
        await messageApi.editMessage(String(editingMessage.id), newContent);

        // Clear edit mode
        clearEditingMessage();
        setMessage('');
      } catch (error) {
        // Revert optimistic update
        updateMessage(editingMessage.roomId, editingMessage.id, {
          content: editingMessage.content,
          isEdited: editingMessage.isEdited,
        });
        useToastStore.getState().addToast({
          type: 'error',
          message: getServerErrorCode(error) === 'EDIT_TIME_LIMIT_PASSED'
            ? t('message.editExpired', { minutes: useSettingsStore.getState().getMessageEditTimeLimitMinutes() })
            : getServerErrorMessage(error) ?? t('sendErrors.generic'),
        });
      }
      return;
    }

    if (!canSend || isUploading) return;

    // Stop typing indicator (only if setting is enabled)
    if (isTyping && showTypingIndicator) {
      setIsTyping(false);
      websocketService.send('/app/typing.stop', { roomId });
    }

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    // Send text message via WebSocket
    if (message.trim() && attachedFiles.length === 0) {
      const content: MessageContent = { text: message.trim() };

      // Include quote data if present
      if (quoteData) {
        content.quote = buildQuoteContent(quoteData);
      }

      websocketService.send('/app/message.send', {
        clientMessageId: newClientMessageId(),
        roomId,
        type: 'TEXT',
        content,
      });

      // Clear quote after sending
      if (quoteData) {
        clearQuote();
      }
    }

    // Separate images from other files
    const imageFiles = attachedFiles.filter((f) => f.type === 'image');
    const otherFiles = attachedFiles.filter((f) => f.type !== 'image');

    setIsUploading(true);

    try {
      await uploadAndSendAttachments({
        roomId,
        imageFiles,
        otherFiles,
        imageQuality,
        message,
        setAttachedFiles,
      });
    } catch {
      setAttachedFiles((prev) =>
        prev.map((f) =>
          f.uploadProgress !== undefined
            ? { ...f, uploadError: 'Upload failed', uploadProgress: undefined }
            : f
        )
      );
      setIsUploading(false);
      return;
    }

    // Reset state
    setMessage('');
    setAttachedFiles([]);
    setShowEmojiPicker(false);
    setImageQuality('standard');
    setIsUploading(false);

    // Clear and focus the mention input after React re-renders with isUploading=false
    // Using setTimeout to defer until after the state update completes,
    // otherwise the input is still disabled when focus() is called
    setTimeout(() => {
      mentionInputRef.current?.clear();
      mentionInputRef.current?.focus();
    }, 0);
  };

  // Keep handleSendRef updated with latest handleSend
  useEffect(() => {
    handleSendRef.current = handleSend;
  });

  const handleEmojiSelect = (emoji: { native: string }) => {
    // Insert emoji at cursor position using MentionInput
    mentionInputRef.current?.insertText(emoji.native);
    setShowEmojiPicker(false);
    mentionInputRef.current?.focus();
  };

  const handleAudioSend = async (audioBlob: Blob, duration: number) => {
    try {
      const sizeCheck = validateFileSize(audioBlob);
      if (!sizeCheck.valid) {
        useToastStore.getState().addToast({ type: 'error', message: sizeCheck.error! });
        return;
      }
      // Upload audio blob to server
      const uploadResult = await mediaApi.uploadFile(audioBlob, roomId);

      // Send message via WebSocket with mediaId
      websocketService.send('/app/message.send', {
        clientMessageId: newClientMessageId(),
        roomId,
        type: 'AUDIO',
        content: {
          mediaId: uploadResult.mediaId,
          duration,
          mimeType: audioBlob.type,
          filename: uploadResult.filename,
        },
      });
    } catch {
      // Failed to send audio message silently
    }
  };

  const handleAudioCancel = () => {
    // Audio recording cancelled - AudioRecorder handles its own state
  };

  const handleLocationShare = useCallback(async (
    type: LocationShareType,
    latitude: number,
    longitude: number,
    duration?: LiveDuration
  ) => {
    try {
      if (type === 'current') {
        await locationApi.shareCurrentLocation({
          roomId,
          latitude,
          longitude,
        });
      } else {
        const message = await locationApi.startLiveLocation({
          roomId,
          latitude,
          longitude,
          durationMinutes: duration || 15,
        });

        // Start tracking the live location
        const locationData = message.content?.location;
        if (locationData?.locationShareId) {
          startTracking(locationData.locationShareId);
        }
      }
    } catch {
      // Failed to share location silently
    }
  }, [roomId, startTracking]);

  // Close menus when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showMoreMenu && !(event.target as Element).closest('.more-menu-container')) {
        setShowMoreMenu(false);
      }
      if (showEmojiPicker && !(event.target as Element).closest('.emoji-picker-container')) {
        setShowEmojiPicker(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showMoreMenu, showEmojiPicker]);

  return (
    <div className="flex flex-col border-t border-gray-200 bg-white">
      {/* Connection Status Indicator */}
      <ConnectionStatusIndicator roomId={roomId} />

      {/* Action Buttons Row */}
      <ComposerToolbar
        isEditing={!!editingMessage}
        showEmojiPicker={showEmojiPicker}
        onToggleEmojiPicker={() => setShowEmojiPicker(!showEmojiPicker)}
        onEmojiSelect={handleEmojiSelect}
        emojiI18n={emojiI18n}
        imageInputRef={imageInputRef}
        fileInputRef={fileInputRef}
        onFileSelect={handleFileSelect}
        onAudioSend={handleAudioSend}
        onAudioCancel={handleAudioCancel}
        showMoreMenu={showMoreMenu}
        onToggleMoreMenu={() => setShowMoreMenu(!showMoreMenu)}
        canCreatePoll={!!activeRoom && activeRoom.type !== 'DIRECT'}
        onCreatePoll={() => {
          setShowMoreMenu(false);
          setShowCreatePollDialog(true);
        }}
        onOpenCamera={() => {
          setShowMoreMenu(false);
          setShowCameraPanel(true);
        }}
        onOpenLocation={() => {
          setShowMoreMenu(false);
          setShowLocationModal(true);
        }}
      />

      {/* Text Input Row */}
      <div className={`relative flex-1 border-t transition-all duration-300 ${
        showFocusHighlight
          ? 'border-brand-400 bg-brand-50/30'
          : editingMessage
          ? 'border-amber-400 bg-amber-50/30'
          : 'border-gray-200'
      }`}>
        {/* Edit mode header */}
        {editingMessage && (
          <ComposerEditHeader
            originalText={editingMessage.content?.text}
            onSave={() => handleSend()}
            onCancel={() => {
              clearEditingMessage();
              setMessage('');
            }}
          />
        )}

        {/* Quote bubble */}
        {quoteData && !editingMessage && (
          <ComposerQuotePreview quoteData={quoteData} onClear={clearQuote} />
        )}

        {/* Image gallery preview */}
        {attachedFiles.filter((f) => f.type === 'image').length > 0 && (
          <ImageGalleryPreview
            images={attachedFiles
              .filter((f) => f.type === 'image' && f.preview)
              .map((f) => ({
                id: f.id,
                file: f.file,
                preview: f.preview!,
                uploadProgress: f.uploadProgress,
              }))}
            quality={imageQuality}
            onQualityChange={setImageQuality}
            onRemove={removeFile}
            onFocusRequest={focusInput}
            disabled={isUploading}
          />
        )}

        {/* Non-image file preview section */}
        {attachedFiles.filter((f) => f.type !== 'image').length > 0 && (
          <AttachedFilesPreview
            files={attachedFiles.filter((f) => f.type !== 'image')}
            isUploading={isUploading}
            onRemove={removeFile}
          />
        )}

        <MentionInput
          ref={mentionInputRef}
          value={message}
          onChange={handleTextChange}
          onKeyDown={handleKeyDown}
          onPasteFiles={handlePasteFiles}
          placeholder={enterKeySends ? t('chat.typeMessage') : t('chat.typeMessageCtrlEnter')}
          participants={activeRoom?.participants || []}
          disabled={isUploading}
          emoticonConversion={emoticonConversion}
        />
        {showLengthCounter && (
          <div
            className={`px-3 pb-1 text-right text-xs ${isTooLong ? 'text-red-600' : 'text-gray-400'}`}
            aria-live="polite"
          >
            {isTooLong
              ? t('composer.tooLong', { count: textLength - maxMessageLength, max: maxMessageLength })
              : t('composer.charactersLeft', { count: maxMessageLength - textLength })}
          </div>
        )}
      </div>

      {/* Create Poll Dialog */}
      <CreatePollDialog
        open={showCreatePollDialog}
        onClose={() => setShowCreatePollDialog(false)}
        roomId={roomId}
      />

      {/* Camera Panel */}
      <CameraPanel
        isOpen={showCameraPanel}
        onCapture={handleCameraCapture}
        onClose={() => setShowCameraPanel(false)}
      />

      {/* Location Share Modal */}
      {/* Mounted only while open: the modal pulls in leaflet, which is a lazy chunk */}
      {showLocationModal && (
        <Suspense fallback={null}>
          <LocationShareModal
            isOpen={showLocationModal}
            onClose={() => setShowLocationModal(false)}
            onShare={handleLocationShare}
          />
        </Suspense>
      )}
    </div>
  );
};