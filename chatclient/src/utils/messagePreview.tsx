import { Image, Mic, Paperclip, MapPin, BarChart3, Phone, Video, PhoneMissed } from 'lucide-react';
import type { LastMessage } from '../types';

interface MessagePreviewResult {
  icon: React.ReactNode | null;
  text: string;
}

/**
 * Formats a message for preview display in the room list sidebar.
 * Returns an icon (for non-text messages) and the display text.
 */
export function formatMessagePreview(
  lastMessage: LastMessage,
  t: (key: string, options?: Record<string, unknown>) => string
): MessagePreviewResult {
  const iconSize = 14;
  const iconClass = 'flex-shrink-0 text-gray-400';

  // If there's text content, use it (possibly with an icon prefix for media messages)
  const textContent = lastMessage.content;

  switch (lastMessage.type) {
    case 'TEXT':
      return {
        icon: null,
        text: textContent || '',
      };

    case 'IMAGE':
    case 'IMAGE_GALLERY':
      return {
        icon: <Image size={iconSize} className={iconClass} />,
        text: textContent || t('messagePreview.photo'),
      };

    case 'AUDIO':
    case 'VIDEO_MESSAGE':
      return {
        icon: <Mic size={iconSize} className={iconClass} />,
        text: textContent || t('messagePreview.voiceMessage'),
      };

    case 'VIDEO':
    case 'FILE':
      return {
        icon: <Paperclip size={iconSize} className={iconClass} />,
        text: textContent || t('messagePreview.sentFile'),
      };

    case 'LOCATION':
    case 'LIVE_LOCATION':
      return {
        icon: <MapPin size={iconSize} className={iconClass} />,
        text: t('messagePreview.sharedLocation'),
      };

    case 'GIF':
      return {
        icon: <Image size={iconSize} className={iconClass} />,
        text: 'GIF',
      };

    case 'POLL':
      return {
        icon: <BarChart3 size={iconSize} className={iconClass} />,
        text: t('messagePreview.createdPoll'),
      };

    case 'SYSTEM':
      return {
        icon: null,
        text: textContent || t('messagePreview.systemMessage'),
      };

    case 'CALL': {
      const callData = lastMessage.callData;
      if (!callData) {
        return {
          icon: <Phone size={iconSize} className={iconClass} />,
          text: t('messagePreview.call'),
        };
      }

      const isVideo = callData.callType === 'VIDEO';
      const CallIcon = isVideo ? Video : Phone;

      // Handle different call statuses
      if (callData.status === 'MISSED' || callData.status === 'DECLINED' || callData.status === 'CANCELLED') {
        return {
          icon: <PhoneMissed size={iconSize} className="flex-shrink-0 text-red-500" />,
          text: t('messagePreview.missedCall'),
        };
      }

      if (callData.status === 'FAILED') {
        return {
          icon: <PhoneMissed size={iconSize} className="flex-shrink-0 text-red-500" />,
          text: t('messagePreview.callFailed'),
        };
      }

      // ENDED - show duration if available
      if (callData.durationSeconds && callData.durationSeconds > 0) {
        const mins = Math.floor(callData.durationSeconds / 60);
        const secs = callData.durationSeconds % 60;
        const durationText = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
        return {
          icon: <CallIcon size={iconSize} className={iconClass} />,
          text: isVideo
            ? t('messagePreview.videoCallWithDuration', { duration: durationText })
            : t('messagePreview.voiceCallWithDuration', { duration: durationText }),
        };
      }

      return {
        icon: <CallIcon size={iconSize} className={iconClass} />,
        text: isVideo ? t('messagePreview.videoCall') : t('messagePreview.voiceCall'),
      };
    }

    default:
      return {
        icon: null,
        text: textContent || '',
      };
  }
}

/**
 * Formats the full preview string including sender name for non-direct rooms.
 */
export function formatRoomPreview(
  lastMessage: LastMessage,
  isDirectRoom: boolean,
  t: (key: string, options?: Record<string, unknown>) => string
): { icon: React.ReactNode | null; text: string } {
  const { icon, text } = formatMessagePreview(lastMessage, t);

  if (isDirectRoom) {
    // Direct rooms: just show the message content (no sender name)
    return { icon, text };
  } else {
    // Group/Channel rooms: show "SenderName: message"
    return {
      icon,
      text: `${lastMessage.sender}: ${text}`,
    };
  }
}
