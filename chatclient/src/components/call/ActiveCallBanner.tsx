import { useEffect, useState } from 'react';
import { Phone, Video } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { clsx } from 'clsx';
import type { GroupCall } from '../../types/groupCall';
import { useGroupCallStore } from '../../store/groupCallStore';
import { getApiBaseUrl } from '../../api/axiosConfig';

interface ActiveCallBannerProps {
  call: GroupCall;
  roomName?: string;
  onJoin: () => void;
}

export function ActiveCallBanner({ call, roomName: _roomName, onJoin }: ActiveCallBannerProps) {
  const { t } = useTranslation();
  const [duration, setDuration] = useState('0:00');
  const isJoining = useGroupCallStore((state) => state.isJoining);
  const activeCall = useGroupCallStore((state) => state.activeCall);

  // Don't show banner if user is already in the call
  const isUserInCall = activeCall?.id === call.id;

  // Update call duration
  useEffect(() => {
    if (!call.activeAt && !call.createdAt) return;

    const startTime = new Date(call.activeAt || call.createdAt).getTime();

    const updateDuration = () => {
      const now = Date.now();
      const diff = Math.floor((now - startTime) / 1000);
      const minutes = Math.floor(diff / 60);
      const seconds = diff % 60;
      setDuration(`${minutes}:${seconds.toString().padStart(2, '0')}`);
    };

    updateDuration();
    const interval = setInterval(updateDuration, 1000);
    return () => clearInterval(interval);
  }, [call.activeAt, call.createdAt]);

  if (isUserInCall) return null;

  const isVideoCall = call.type === 'VIDEO';
  const activeParticipants = call.participants?.filter((p) => p.status === 'JOINED') || [];
  const participantCount = activeParticipants.length;

  // Helper to get full avatar URL
  const getFullAvatarUrl = (url?: string) => {
    if (!url || !url.trim()) return undefined;
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    const baseUrl = getApiBaseUrl();
    return `${baseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  // Get first 3 participants for stacked avatars
  const displayParticipants = activeParticipants.slice(0, 3);
  const remainingCount = participantCount > 3 ? participantCount - 3 : 0;

  return (
    <div className="bg-gray-100 border-b border-gray-200 px-4 h-12 flex items-center justify-between overflow-hidden">
      {/* Left: Call info */}
      <div className="flex items-center gap-3">
        {/* Call type icon with pulse */}
        <div className="relative">
          <div className="w-8 h-8 rounded-full bg-brand-100 flex items-center justify-center">
            {isVideoCall ? (
              <Video className="w-4 h-4 text-brand-600" />
            ) : (
              <Phone className="w-4 h-4 text-brand-600" />
            )}
          </div>
          {/* Live indicator */}
          <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500" />
          </span>
        </div>

        {/* Stacked avatars */}
        {participantCount > 0 && (
          <div className="flex -space-x-2">
            {displayParticipants.map((participant, index) => {
              const avatarUrl = getFullAvatarUrl(participant.user.avatarUrl);
              return (
                <div
                  key={participant.id}
                  className="relative"
                  style={{ zIndex: displayParticipants.length - index }}
                >
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={participant.user.displayName || participant.user.username}
                      className="w-7 h-7 rounded-full object-cover ring-2 ring-white"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-gray-300 flex items-center justify-center ring-2 ring-white">
                      <span className="text-xs font-medium text-gray-600">
                        {(participant.user.displayName || participant.user.username || '?')[0].toUpperCase()}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
            {remainingCount > 0 && (
              <div className="w-7 h-7 rounded-full bg-gray-200 flex items-center justify-center ring-2 ring-white">
                <span className="text-xs font-medium text-gray-500">+{remainingCount}</span>
              </div>
            )}
          </div>
        )}

        {/* Call info text */}
        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-gray-900">
              {t('groupCall.callInProgress', 'Call in progress')}
            </span>
            <span className="text-xs text-gray-500">{duration}</span>
          </div>
          {participantCount > 0 && (
            <span className="text-xs text-gray-500">
              {t('groupCall.participantCount', { count: participantCount })}
            </span>
          )}
        </div>
      </div>

      {/* Right: Join button with pulse effect */}
      <div className="relative">
        {/* Pulse rings - only show when not joining */}
        {!isJoining && (
          <>
            <span className="absolute inset-0 rounded-full bg-brand-400 animate-pulse-ring" />
            <span className="absolute inset-0 rounded-full bg-brand-400 animate-pulse-ring animation-delay-500" />
          </>
        )}
        <button
          onClick={onJoin}
          disabled={isJoining}
          className={clsx(
            'relative flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-medium transition-all',
            isJoining
              ? 'bg-brand-400 text-white cursor-not-allowed'
              : 'bg-brand-600 text-white hover:bg-brand-700 hover:shadow-lg hover:scale-105'
          )}
        >
          {isJoining ? (
            <>
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>{t('groupCall.joining', 'Joining...')}</span>
            </>
          ) : (
            <>
              {isVideoCall ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
              <span>{t('groupCall.joinCall', 'Join Call')}</span>
            </>
          )}
        </button>
      </div>

      {/* Keyframe animations */}
      <style>{`
        @keyframes pulse-ring {
          0% {
            transform: scale(1);
            opacity: 0.4;
          }
          100% {
            transform: scale(1.35);
            opacity: 0;
          }
        }
        .animate-pulse-ring {
          animation: pulse-ring 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
        }
        .animation-delay-500 {
          animation-delay: 0.5s;
        }
      `}</style>
    </div>
  );
}
