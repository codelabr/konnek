import { useCallback, useRef, useState, type RefObject } from 'react';
import type { MessageComposerHandle } from '../../components/chat/MessageComposer';

/** Drag & drop of files onto the chat area; dropped files are handed to the composer. */
export function useFileDropZone(composerRef: RefObject<MessageComposerHandle | null>) {
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const dragCounterRef = useRef(0);

  // Drag and drop handlers
  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current++;

    // Check if the dragged items contain files
    if (e.dataTransfer.types.includes('Files')) {
      setIsDraggingFiles(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current--;

    // Only hide overlay when truly leaving the container
    if (dragCounterRef.current === 0) {
      setIsDraggingFiles(false);
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDraggingFiles(false);

    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      composerRef.current?.addDroppedFiles(files);
    }
  }, [composerRef]);

  return { isDraggingFiles, handleDragEnter, handleDragLeave, handleDragOver, handleDrop };
}
