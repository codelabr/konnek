import { useState, useCallback, type ChangeEvent } from 'react';
import { validateFileSize } from '../../../utils/fileValidation';
import { useToastStore } from '../../../store/toastStore';
import { getAttachedFileType } from './composerUtils';
import type { AttachedFile } from './types';

/** Attachment list of the message composer and the ways files get added to / removed from it. */
export function useComposerAttachments(focusInput: () => void) {
  const [attachedFiles, setAttachedFiles] = useState<AttachedFile[]>([]);

  // Handle pasted files from clipboard
  const handlePasteFiles = useCallback((files: File[]) => {
    for (const file of files) {
      const sizeCheck = validateFileSize(file);
      if (!sizeCheck.valid) {
        useToastStore.getState().addToast({ type: 'error', message: sizeCheck.error! });
        continue;
      }
      const fileId = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

      // Determine file type
      const fileType = getAttachedFileType(file);

      // Create preview for images and videos
      let preview: string | undefined;
      if (fileType === 'image' || fileType === 'video') {
        try {
          preview = URL.createObjectURL(file);
        } catch {
          // Error creating preview silently
        }
      }

      setAttachedFiles((prev) => [
        ...prev,
        {
          id: fileId,
          file,
          preview,
          type: fileType,
        },
      ]);
    }

    // Focus input after adding files
    focusInput();
  }, [focusInput]);

  // Attach files handed over by the chat page (drag & drop / global paste)
  const attachExternalFiles = useCallback((files: File[]) => {
    for (const file of files) {
      const sizeCheck = validateFileSize(file);
      if (!sizeCheck.valid) {
        useToastStore.getState().addToast({ type: 'error', message: sizeCheck.error! });
        continue;
      }
      const fileId = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

      const fileType = getAttachedFileType(file);

      // Create preview for images and videos
      let preview: string | undefined;
      if (fileType === 'image' || fileType === 'video') {
        try {
          preview = URL.createObjectURL(file);
        } catch {
          // Preview is optional; the file is still attached without it
        }
      }

      setAttachedFiles((prev) => [
        ...prev,
        { id: fileId, file, preview, type: fileType },
      ]);
    }
  }, []);

  const handleFileSelect = async (
    event: ChangeEvent<HTMLInputElement>,
    _inputType: 'image' | 'file'
  ) => {
    const files = event.target.files;
    if (!files) return;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const sizeCheck = validateFileSize(file);
      if (!sizeCheck.valid) {
        useToastStore.getState().addToast({ type: 'error', message: sizeCheck.error! });
        continue;
      }
      const fileId = Date.now().toString() + '-' + Math.random().toString();
      let preview: string | undefined;

      // Determine actual file type
      const fileType = getAttachedFileType(file);

      // Generate preview for images
      if (fileType === 'image') {
        try {
          preview = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target?.result as string);
            reader.readAsDataURL(file);
          });
        } catch {
          // Error reading image preview silently
        }
      }

      // Videos preview from an object URL of the file itself
      if (fileType === 'video') {
        try {
          preview = URL.createObjectURL(file);
        } catch {
          // Error creating video preview silently
        }
      }

      setAttachedFiles((prev) => [
        ...prev,
        {
          id: fileId,
          file,
          preview,
          type: fileType,
        },
      ]);
    }

    // Reset input
    event.target.value = '';

    // Focus input after file selection
    focusInput();
  };

  const removeFile = (fileId: string) => {
    setAttachedFiles((prev) => prev.filter((f) => f.id !== fileId));
    // Focus input after file removal
    focusInput();
  };

  const handleCameraCapture = async (blob: Blob, type: 'photo' | 'video', mirror?: boolean) => {
    const fileId = Date.now().toString() + '-' + Math.random().toString();
    const extension = type === 'photo' ? 'jpg' : 'webm';
    const mimeType = type === 'photo' ? 'image/jpeg' : 'video/webm';

    // For videos with mirror flag, encode it in the filename so it can be used during playback
    // Format: camera-video-{timestamp}-mirrored.webm or camera-video-{timestamp}.webm
    const mirrorSuffix = type === 'video' && mirror ? '-mirrored' : '';
    const file = new File([blob], `camera-${type}-${Date.now()}${mirrorSuffix}.${extension}`, { type: mimeType });

    let preview: string | undefined;
    try {
      preview = URL.createObjectURL(blob);
    } catch {
      // Error creating preview silently
    }

    setAttachedFiles((prev) => [
      ...prev,
      {
        id: fileId,
        file,
        preview,
        type: type === 'photo' ? 'image' : 'video',
      },
    ]);

    // Focus input after camera capture
    focusInput();
  };

  return {
    attachedFiles,
    setAttachedFiles,
    handlePasteFiles,
    attachExternalFiles,
    handleFileSelect,
    removeFile,
    handleCameraCapture,
  };
}
