import { useEffect, type RefObject } from 'react';
import { useUIStore } from '../../store/uiStore';
import type { MessageComposerHandle } from '../../components/chat/MessageComposer';
import type { Room } from '../../types';

interface UseGlobalPasteParams {
  activeRoom: Room | undefined;
  showForwardDialog: boolean;
  composerRef: RefObject<MessageComposerHandle | null>;
}

/**
 * Pasting while focus is outside any input (and no dialog is open) hands the clipboard's files
 * and text to the composer.
 */
export function useGlobalPaste({ activeRoom, showForwardDialog, composerRef }: UseGlobalPasteParams) {
  // Get modal states from UI store to check if any modal is open
  const showNewChatModal = useUIStore((state) => state.showNewChatModal);
  const showNewGroupModal = useUIStore((state) => state.showNewGroupModal);
  const showFindChannelsModal = useUIStore((state) => state.showFindChannelsModal);
  const showAddFriendModal = useUIStore((state) => state.showAddFriendModal);
  const showUserProfileModal = useUIStore((state) => state.showUserProfileModal);
  const showSettingsModal = useUIStore((state) => state.showSettingsModal);
  const roomInfoModalRoomId = useUIStore((state) => state.roomInfoModalRoomId);
  const viewProfileUserId = useUIStore((state) => state.viewProfileUserId);

  // Global paste handler - captures paste when composer is not focused
  useEffect(() => {
    if (!activeRoom) return;

    const handleGlobalPaste = (e: ClipboardEvent) => {
      // Check if any modal/dialog is open - don't capture paste in that case
      const isAnyModalOpen =
        showNewChatModal ||
        showNewGroupModal ||
        showFindChannelsModal ||
        showAddFriendModal ||
        showUserProfileModal ||
        showSettingsModal ||
        roomInfoModalRoomId !== null ||
        viewProfileUserId !== null ||
        showForwardDialog;

      if (isAnyModalOpen) return;

      // Check if the paste event target is an input, textarea, or contenteditable
      const target = e.target as HTMLElement;
      const isInputElement =
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable ||
        target.closest('[contenteditable="true"]');

      // If already in an input, let the normal paste handling work
      if (isInputElement) return;

      // Extract files from clipboard
      const clipboardData = e.clipboardData;
      if (!clipboardData) return;

      const files: File[] = [];

      // Check for files in clipboard
      if (clipboardData.files && clipboardData.files.length > 0) {
        for (let i = 0; i < clipboardData.files.length; i++) {
          files.push(clipboardData.files[i]);
        }
      }

      // Also check clipboard items for images (e.g., screenshots)
      if (clipboardData.items) {
        for (let i = 0; i < clipboardData.items.length; i++) {
          const item = clipboardData.items[i];
          if (item.kind === 'file') {
            const file = item.getAsFile();
            if (file && !files.some((f) => f.name === file.name && f.size === file.size)) {
              files.push(file);
            }
          }
        }
      }

      // Extract text from clipboard
      const text = clipboardData.getData('text/plain');

      // If we have files or text, capture the paste
      if (files.length > 0 || text) {
        e.preventDefault();
        composerRef.current?.handleExternalPaste(files, text);
      }
    };

    document.addEventListener('paste', handleGlobalPaste);

    return () => {
      document.removeEventListener('paste', handleGlobalPaste);
    };
  }, [
    activeRoom,
    showNewChatModal,
    showNewGroupModal,
    showFindChannelsModal,
    showAddFriendModal,
    showUserProfileModal,
    showSettingsModal,
    roomInfoModalRoomId,
    viewProfileUserId,
    showForwardDialog,
    composerRef,
  ]);
}
