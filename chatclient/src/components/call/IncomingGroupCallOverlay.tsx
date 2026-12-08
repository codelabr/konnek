import { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { Phone, PhoneOff, Video, X, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { GroupCallEvent } from '../../types/groupCall';
import { Portal } from '../common/Portal';
import { useChatStore } from '../../store/chatStore';
import { getApiBaseUrl } from '../../api/axiosConfig';

interface IncomingGroupCallOverlayProps {
  event: GroupCallEvent;
  isVisible: boolean;
  isJoining?: boolean;
  onJoin: () => void;
  onDecline: () => void;
}

export function IncomingGroupCallOverlay({
  event,
  isVisible,
  isJoining = false,
  onJoin,
  onDecline,
}: IncomingGroupCallOverlayProps) {
  const { t } = useTranslation();
  const [isAnimating, setIsAnimating] = useState(false);
  const rooms = useChatStore((state) => state.rooms);
  const room = rooms.find((r) => r.id === event.roomId);

  // Pulse animation
  useEffect(() => {
    if (!isVisible) return;

    const interval = setInterval(() => {
      setIsAnimating((prev) => !prev);
    }, 1500);

    return () => clearInterval(interval);
  }, [isVisible]);

  if (!isVisible) return null;

  const isVideoCall = event.callType === 'VIDEO';
  const starterName = event.startedBy?.displayName || event.startedBy?.username || 'Someone';
  const roomName = room?.name || 'Group';

  // Helper to get full avatar URL
  const getFullAvatarUrl = (url?: string) => {
    if (!url || !url.trim()) return undefined;
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    const baseUrl = getApiBaseUrl();
    return `${baseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  // Determine which avatar to show: room > caller > none
  const avatarUrl = getFullAvatarUrl(room?.avatarUrl) || getFullAvatarUrl(event.startedBy?.avatarUrl);

  return (
    <Portal>
      {/* Corner floating card */}
      <div className="fixed bottom-6 right-6 z-50 animate-slide-in-up">
        <div className="bg-gray-900/95 backdrop-blur-md rounded-2xl shadow-2xl border border-brand-500/50 w-[340px] overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-gray-400 uppercase tracking-wide">
                {isVideoCall
                  ? t('groupCall.incomingVideo', 'Group Video Call')
                  : t('groupCall.incomingAudio', 'Group Voice Call')}
              </span>
            </div>
            <button
              onClick={onDecline}
              disabled={isJoining}
              className="p-1 rounded-md hover:bg-white/10 text-gray-500 hover:text-gray-300 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Room info */}
          <div className="px-4 pb-4">
            <div className="flex items-center gap-4">
              {/* Group/Caller avatar with pulse */}
              <div className="relative flex-shrink-0 w-14 h-14">
                {/* Pulse ring - slightly larger than avatar, centered */}
                <div
                  className={clsx(
                    'absolute inset-0 rounded-full',
                    isAnimating
                      ? 'ring-4 ring-brand-500/40'
                      : 'ring-2 ring-brand-500/20',
                    'transition-all duration-500',
                    'scale-110'
                  )}
                />
                {/* Avatar image or fallback */}
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={roomName}
                    className="w-14 h-14 rounded-full object-cover relative z-10 ring-2 ring-brand-500"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-brand-600 flex items-center justify-center text-white relative z-10 ring-2 ring-brand-500">
                    <Users className="w-6 h-6" />
                  </div>
                )}
                {/* Call type badge */}
                <div className="absolute -bottom-1 -right-1 p-1.5 rounded-full z-20 shadow-lg bg-brand-500">
                  {isVideoCall ? (
                    <Video className="w-3 h-3 text-white" />
                  ) : (
                    <Phone className="w-3 h-3 text-white" />
                  )}
                </div>
              </div>

              {/* Room name and starter info */}
              <div className="flex-1 min-w-0">
                <h3 className="text-white font-semibold text-lg truncate">
                  {roomName}
                </h3>
                <p className="text-gray-400 text-sm flex items-center gap-1.5">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-500" />
                  </span>
                  {event.invitedBy
                    ? t('groupCall.invitedBy', '{{name}} invited you to the call', { name: starterName })
                    : t('groupCall.startedBy', '{{name}} started a call', { name: starterName })}
                </p>
              </div>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex border-t border-gray-700/50">
            {/* Decline button */}
            <button
              onClick={onDecline}
              disabled={isJoining}
              className={clsx(
                'flex-1 flex items-center justify-center gap-2 py-3.5',
                'text-red-400 hover:bg-red-500/10 transition-colors',
                'border-r border-gray-700/50',
                isJoining && 'opacity-50 cursor-not-allowed'
              )}
            >
              <PhoneOff className="w-5 h-5" />
              <span className="font-medium">{t('groupCall.decline', 'Decline')}</span>
            </button>

            {/* Join button */}
            <button
              onClick={onJoin}
              disabled={isJoining}
              className={clsx(
                'flex-1 flex items-center justify-center gap-2 py-3.5',
                'text-brand-400 hover:bg-brand-500/10',
                'transition-colors',
                isJoining && 'opacity-75'
              )}
            >
              {isJoining ? (
                <>
                  <div className="w-5 h-5 border-2 border-brand-400 border-t-transparent rounded-full animate-spin" />
                  <span className="font-medium">{t('groupCall.joining', 'Joining...')}</span>
                </>
              ) : (
                <>
                  {isVideoCall ? <Video className="w-5 h-5" /> : <Phone className="w-5 h-5" />}
                  <span className="font-medium">{t('groupCall.join', 'Join')}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes slide-in-up {
          from {
            transform: translateY(100%);
            opacity: 0;
          }
          to {
            transform: translateY(0);
            opacity: 1;
          }
        }

        .animate-slide-in-up {
          animation: slide-in-up 0.3s ease-out;
        }
      `}</style>
    </Portal>
  );
}
