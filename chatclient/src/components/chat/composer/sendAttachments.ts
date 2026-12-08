import type { Dispatch, SetStateAction } from 'react';
import { websocketService } from '../../../services/websocketService';
import { mediaApi } from '../../../api/mediaApi';
import { compressImage } from '../../../utils/imageCompression';
import type { QuoteData } from '../../../store/chatStore';
import type { ImageQuality, MessageContent } from '../../../types';
import type { AttachedFile } from './types';
import { newClientMessageId } from '../../../store/pendingMessagesStore';

/** Copies the quoted message (and its media fields, when present) into a message's `quote`. */
export function buildQuoteContent(quoteData: QuoteData): MessageContent['quote'] {
  return {
    text: quoteData.text,
    messageId: quoteData.messageId,
    senderId: quoteData.senderId,
    senderName: quoteData.senderName,
    // Include media fields if present
    ...(quoteData.mediaType && { mediaType: quoteData.mediaType }),
    ...(quoteData.thumbnailUrl && { thumbnailUrl: quoteData.thumbnailUrl }),
    ...(quoteData.filename && { filename: quoteData.filename }),
    ...(quoteData.mimeType && { mimeType: quoteData.mimeType }),
    ...(quoteData.duration !== undefined && { duration: quoteData.duration }),
    ...(quoteData.location && { location: quoteData.location }),
    ...(quoteData.galleryCount && { galleryCount: quoteData.galleryCount }),
  };
}

interface UploadAndSendParams {
  roomId: number;
  imageFiles: AttachedFile[];
  otherFiles: AttachedFile[];
  imageQuality: ImageQuality;
  message: string;
  setAttachedFiles: Dispatch<SetStateAction<AttachedFile[]>>;
}

/**
 * Uploads the attached files and sends one message per upload (several images become one
 * IMAGE_GALLERY). Throws on the first failed upload; the caller marks the files as failed.
 */
export async function uploadAndSendAttachments({
  roomId,
  imageFiles,
  otherFiles,
  imageQuality,
  message,
  setAttachedFiles,
}: UploadAndSendParams): Promise<void> {
  // Handle multiple images as IMAGE_GALLERY
  if (imageFiles.length > 1) {
    const uploadedImages: { mediaId: number; filename: string }[] = [];

    for (const attachedFile of imageFiles) {
      // Update progress
      setAttachedFiles((prev) =>
        prev.map((f) =>
          f.id === attachedFile.id ? { ...f, uploadProgress: 0 } : f
        )
      );

      // Compress if standard quality selected
      let fileToUpload = attachedFile.file;
      if (imageQuality === 'standard') {
        try {
          fileToUpload = await compressImage(attachedFile.file);
        } catch {
          // Fall back to original if compression fails
        }
      }

      const uploadResult = await mediaApi.uploadFile(
        fileToUpload,
        roomId,
        (progress) => {
          setAttachedFiles((prev) =>
            prev.map((f) =>
              f.id === attachedFile.id ? { ...f, uploadProgress: progress } : f
            )
          );
        }
      );

      uploadedImages.push({
        mediaId: uploadResult.mediaId,
        filename: attachedFile.file.name,
      });
    }

    // Send as IMAGE_GALLERY message
    websocketService.send('/app/message.send', {
      clientMessageId: newClientMessageId(),
      roomId,
      type: 'IMAGE_GALLERY',
      content: {
        images: uploadedImages,
        quality: imageQuality,
        text: message.trim() || undefined,
      },
    });
  } else if (imageFiles.length === 1) {
    // Single image - send as IMAGE type
    const attachedFile = imageFiles[0];
    setAttachedFiles((prev) =>
      prev.map((f) =>
        f.id === attachedFile.id ? { ...f, uploadProgress: 0 } : f
      )
    );

    // Compress if standard quality selected
    let fileToUpload = attachedFile.file;
    if (imageQuality === 'standard') {
      try {
        fileToUpload = await compressImage(attachedFile.file);
      } catch {
        // Fall back to original if compression fails
      }
    }

    const uploadResult = await mediaApi.uploadFile(
      fileToUpload,
      roomId,
      (progress) => {
        setAttachedFiles((prev) =>
          prev.map((f) =>
            f.id === attachedFile.id ? { ...f, uploadProgress: progress } : f
          )
        );
      }
    );

    websocketService.send('/app/message.send', {
      clientMessageId: newClientMessageId(),
      roomId,
      type: 'IMAGE',
      content: {
        mediaId: uploadResult.mediaId,
        filename: attachedFile.file.name,
        size: fileToUpload.size,
        mimeType: fileToUpload.type,
        text: message.trim() || undefined,
      },
    });
  }

  // Upload and send other files (video, audio, generic files)
  for (const attachedFile of otherFiles) {
    setAttachedFiles((prev) =>
      prev.map((f) =>
        f.id === attachedFile.id ? { ...f, uploadProgress: 0 } : f
      )
    );

    const uploadResult = await mediaApi.uploadFile(
      attachedFile.file,
      roomId,
      (progress) => {
        setAttachedFiles((prev) =>
          prev.map((f) =>
            f.id === attachedFile.id ? { ...f, uploadProgress: progress } : f
          )
        );
      }
    );

    let messageType: 'VIDEO' | 'AUDIO' | 'FILE' = 'FILE';
    if (attachedFile.type === 'video') {
      messageType = 'VIDEO';
    } else if (attachedFile.type === 'audio') {
      messageType = 'AUDIO';
    }

    websocketService.send('/app/message.send', {
      clientMessageId: newClientMessageId(),
      roomId,
      type: messageType,
      content: {
        mediaId: uploadResult.mediaId,
        filename: attachedFile.file.name,
        size: attachedFile.file.size,
        mimeType: attachedFile.file.type,
        text: imageFiles.length === 0 ? message.trim() || undefined : undefined,
      },
    });
  }
}
