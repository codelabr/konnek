import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Phone,
  Video,
  VideoOff,
  PhoneMissed,
  PhoneOff,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneForwarded,
  ArrowUpRight,
  ArrowDownLeft,
  Users,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import type { Message } from '../../types';

interface CallSystemMessageProps {
  message: Message;
}

interface CallMessageContent {
  callId?: number;
  sipCallId?: number;
  groupCallId?: number;
  isGroupCall?: boolean;
  callType: 'VIDEO' | 'AUDIO' | 'PHONE';
  callSource?: 'APP' | 'SIP';
  status: 'ENDED' | 'MISSED' | 'DECLINED' | 'CANCELLED' | 'FAILED' | 'NO_ANSWER' | 'BUSY' | 'ERROR';
  direction?: 'OUTBOUND' | 'INBOUND';
  durationSeconds?: number;
  callerId?: number;
  callerName?: string;
  phoneNumber?: string;
  // Group call specific fields
  participants?: string[];
  participantCount?: number;
  startedById?: number;
  startedByName?: string;
}

// Icon result can be a single component or a composite for video calls with direction
interface IconResult {
  primary: React.ComponentType<{ className?: string }>;
  secondary?: React.ComponentType<{ className?: string }>;
  color?: string;
}

export function CallSystemMessage({ message }: CallSystemMessageProps) {
  const { t } = useTranslation();
  const currentUser = useAuthStore((state) => state.user);

  const { icon, text } = useMemo(() => {
    const content = message.content as CallMessageContent;

    // Handle group calls
    if (content.isGroupCall && content.status) {
      const isVideo = content.callType === 'VIDEO';
      const duration = content.durationSeconds ? formatDuration(content.durationSeconds) : null;
      const participants = content.participants || [];

      // Icon for group calls
      const iconResult: IconResult = {
        primary: Users,
        secondary: isVideo ? Video : Phone,
        color: 'text-brand-600',
      };

      // Build participants text (show up to 3 names, then "+N more")
      let participantsText = '';
      if (participants.length > 0) {
        if (participants.length <= 3) {
          participantsText = participants.join(', ');
        } else {
          participantsText = t('call.systemMessage.groupCallParticipantsMore', {
            names: participants.slice(0, 3).join(', '),
            count: participants.length - 3,
            defaultValue: '{{names}} +{{count}} more',
          });
        }
      }

      const callTypeText = isVideo
        ? t('call.groupVideoCall', 'Group video call')
        : t('call.groupAudioCall', 'Group audio call');

      let messageText: string;
      if (duration) {
        messageText = t('call.systemMessage.groupCallEndedWithDuration', {
          type: callTypeText,
          duration,
          participants: participantsText,
          defaultValue: '{{type}} • {{duration}} • {{participants}}',
        });
      } else {
        messageText = t('call.systemMessage.groupCallEnded', {
          type: callTypeText,
          participants: participantsText,
          defaultValue: '{{type}} ended • {{participants}}',
        });
      }

      return { icon: iconResult, text: messageText };
    }

    // 1:1 and SIP calls
    if (content.callType && content.status) {
      // Check if this is a SIP/Phone call
      const isSipCall = content.callSource === 'SIP' || content.callType === 'PHONE';
      const isVideo = content.callType === 'VIDEO';

      // Determine direction - use explicit direction field if available, otherwise infer from callerId
      const isOutgoing = content.direction
        ? content.direction === 'OUTBOUND'
        : (currentUser && content.callerId === currentUser.id);

      // Get call type text (Audio/Video/Phone)
      const callTypeText = isSipCall
        ? t('call.phoneCall', 'Phone call')
        : isVideo
          ? t('call.videoCall', 'Video call')
          : t('call.audioCall', 'Audio call');

      let iconResult: IconResult = { primary: isSipCall ? PhoneForwarded : (isVideo ? Video : Phone) };
      let messageText = '';

      // Normalize status to uppercase for comparison
      const status = content.status.toUpperCase();

      switch (status) {
        case 'ENDED':
        case 'COMPLETED':
          // Successful call - show call type icon with direction indicator
          if (isSipCall) {
            iconResult = {
              primary: PhoneForwarded,
              secondary: isOutgoing ? ArrowUpRight : ArrowDownLeft,
              color: 'text-amber-600',
            };
          } else if (isVideo) {
            // Video call: Video icon + arrow for direction
            iconResult = {
              primary: Video,
              secondary: isOutgoing ? ArrowUpRight : ArrowDownLeft,
              color: 'text-green-600',
            };
          } else {
            // Audio call: Use specific directional phone icons
            iconResult = {
              primary: isOutgoing ? PhoneOutgoing : PhoneIncoming,
              color: 'text-green-600',
            };
          }

          if (content.durationSeconds && content.durationSeconds > 0) {
            const duration = formatDuration(content.durationSeconds);
            messageText = isOutgoing
              ? t('call.systemMessage.outgoingEndedWithDuration', {
                  type: callTypeText,
                  duration,
                  defaultValue: 'Outgoing {{type}} • {{duration}}',
                })
              : t('call.systemMessage.incomingEndedWithDuration', {
                  type: callTypeText,
                  duration,
                  defaultValue: 'Incoming {{type}} • {{duration}}',
                });
          } else {
            messageText = isOutgoing
              ? t('call.systemMessage.outgoingEndedNoDuration', {
                  type: callTypeText,
                  defaultValue: 'Outgoing {{type}} ended',
                })
              : t('call.systemMessage.incomingEndedNoDuration', {
                  type: callTypeText,
                  defaultValue: 'Incoming {{type}} ended',
                });
          }
          break;

        case 'MISSED':
        case 'NO_ANSWER':
          // Missed call - show call type with missed indicator
          if (isSipCall) {
            iconResult = {
              primary: PhoneMissed,
              color: 'text-red-500',
            };
          } else if (isVideo) {
            iconResult = {
              primary: VideoOff,
              color: 'text-red-500',
            };
          } else {
            iconResult = {
              primary: PhoneMissed,
              color: 'text-red-500',
            };
          }

          if (isOutgoing) {
            // Caller's perspective: call was not answered
            messageText = t('call.systemMessage.outgoingNoAnswer', {
              type: callTypeText,
              defaultValue: '{{type}} - No answer',
            });
          } else {
            // Callee's perspective: missed incoming call
            messageText = t('call.systemMessage.missedIncoming', {
              type: callTypeText,
              defaultValue: 'Missed {{type}}',
            });
          }
          break;

        case 'DECLINED':
          if (isSipCall) {
            iconResult = {
              primary: PhoneOff,
              color: 'text-gray-500',
            };
          } else if (isVideo) {
            iconResult = {
              primary: VideoOff,
              color: 'text-gray-500',
            };
          } else {
            iconResult = {
              primary: PhoneOff,
              color: 'text-gray-500',
            };
          }

          if (isOutgoing) {
            // Caller's perspective: call was declined by callee
            messageText = t('call.systemMessage.outgoingDeclined', {
              type: callTypeText,
              defaultValue: '{{type}} declined',
            });
          } else {
            // Callee's perspective: declined the call
            messageText = t('call.systemMessage.incomingDeclined', {
              type: callTypeText,
              defaultValue: 'Declined {{type}}',
            });
          }
          break;

        case 'CANCELLED':
          // Caller cancelled before callee answered
          if (isSipCall) {
            iconResult = {
              primary: PhoneOff,
              color: 'text-orange-500',
            };
          } else if (isVideo) {
            iconResult = {
              primary: VideoOff,
              color: 'text-orange-500',
            };
          } else {
            iconResult = {
              primary: PhoneOff,
              color: 'text-orange-500',
            };
          }

          if (isOutgoing) {
            // Caller's perspective: they cancelled the call
            messageText = t('call.systemMessage.outgoingCancelled', {
              type: callTypeText,
              defaultValue: '{{type}} cancelled',
            });
          } else {
            // Callee's perspective: caller cancelled before they could answer
            messageText = t('call.systemMessage.incomingCancelled', {
              type: callTypeText,
              defaultValue: '{{type}} cancelled',
            });
          }
          break;

        case 'BUSY':
          iconResult = {
            primary: isSipCall ? PhoneForwarded : Phone,
            color: 'text-orange-500',
          };
          messageText = t('call.systemMessage.busyCall', {
            type: callTypeText,
            defaultValue: '{{type}} - Line busy',
          });
          break;

        case 'FAILED':
        case 'ERROR':
          if (isSipCall) {
            iconResult = {
              primary: PhoneOff,
              color: 'text-red-500',
            };
          } else if (isVideo) {
            iconResult = {
              primary: VideoOff,
              color: 'text-red-500',
            };
          } else {
            iconResult = {
              primary: PhoneOff,
              color: 'text-red-500',
            };
          }
          messageText = t('call.systemMessage.failedCall', {
            type: callTypeText,
            defaultValue: '{{type}} failed',
          });
          break;

        default:
          messageText = t('call.systemMessage.callEnded', 'Call ended');
      }

      return { icon: iconResult, text: messageText };
    }

    // Fallback
    return {
      icon: { primary: Phone } as IconResult,
      text: t('call.systemMessage.callEnded', 'Call ended'),
    };
  }, [message.content, t, currentUser]);

  const PrimaryIcon = icon.primary;
  const SecondaryIcon = icon.secondary;
  const iconColor = icon.color || 'text-gray-500';

  return (
    <div className="flex justify-center my-2 select-none">
      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 rounded-full">
        <span className={`relative flex items-center ${iconColor}`}>
          <PrimaryIcon className="w-3.5 h-3.5" />
          {SecondaryIcon && (
            <SecondaryIcon className="w-2 h-2 absolute -bottom-0.5 -right-1" />
          )}
        </span>
        <span className="text-xs text-gray-600">{text}</span>
      </div>
    </div>
  );
}

/**
 * Format duration in human-readable format
 */
function formatDuration(seconds: number): string {
  if (seconds < 60) {
    return `${seconds}s`;
  }
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (secs === 0) {
    return `${mins}m`;
  }
  return `${mins}m ${secs}s`;
}
