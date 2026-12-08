import { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { Phone, PhoneOff, Video, X, AlertTriangle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Call } from '../../types/call';
import { Portal } from '../common/Portal';

interface IncomingCallOverlayProps {
  call: Call;
  isVisible: boolean;
  isAccepting?: boolean;
  onAccept: () => void;
  onDecline: () => void;
}

// Corner floating card style incoming call notification (Teams-like)
export function IncomingCallOverlay({
  call,
  isVisible,
  isAccepting = false,
  onAccept,
  onDecline,
}: IncomingCallOverlayProps) {
  const { t } = useTranslation();
  const [isAnimating, setIsAnimating] = useState(false);

  // Pulse animation for the avatar ring
  useEffect(() => {
    if (!isVisible) return;

    const interval = setInterval(() => {
      setIsAnimating((prev) => !prev);
    }, 1500);

    return () => clearInterval(interval);
  }, [isVisible]);

  if (!isVisible) return null;

  const isVideoCall = call.type === 'VIDEO';
  const isStrangerCall = call.isStrangerCall === true;


  return (
    <Portal>
      {/* Corner floating card */}
      <div className="fixed bottom-6 right-6 z-50 animate-slide-in-up">
        <div
          className={clsx(
            'bg-gray-900/95 backdrop-blur-md rounded-2xl shadow-2xl',
            isStrangerCall ? 'border border-amber-500/50' : 'border border-gray-700/50',
            'w-[340px] overflow-hidden'
          )}
        >
          {/* Header with close button */}
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-gray-400 uppercase tracking-wide">
                {isVideoCall
                  ? t('call.incomingVideoCall', 'Video Call')
                  : t('call.incomingAudioCall', 'Voice Call')}
              </span>
              {isStrangerCall && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-xs font-medium">
                  <AlertTriangle className="w-3 h-3" />
                  {t('call.strangerBadge', 'Stranger')}
                </span>
              )}
            </div>
            <button
              onClick={onDecline}
              disabled={isAccepting}
              className="p-1 rounded-md hover:bg-white/10 text-gray-500 hover:text-gray-300 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Caller info */}
          <div className="px-4 pb-4">
            <div className="flex items-center gap-4">
              {/* Animated avatar */}
              <div className="relative flex-shrink-0">
                {/* Pulse ring */}
                <div
                  className={clsx(
                    'absolute inset-0 rounded-full',
                    isAnimating
                      ? `ring-4 ${isStrangerCall ? 'ring-amber-500/30' : 'ring-green-500/30'}`
                      : `ring-2 ${isStrangerCall ? 'ring-amber-500/20' : 'ring-green-500/20'}`,
                    'transition-all duration-500'
                  )}
                  style={{ transform: 'scale(1.15)' }}
                />
                {call.caller.avatarUrl ? (
                  <img
                    src={call.caller.avatarUrl}
                    alt={call.caller.displayName || call.caller.username}
                    className={clsx(
                      'w-14 h-14 rounded-full object-cover relative z-10 ring-2',
                      isStrangerCall ? 'ring-amber-500' : 'ring-green-500'
                    )}
                    onError={(e) => {
                      // Hide the image and show fallback
                      (e.target as HTMLImageElement).style.display = 'none';
                      const fallback = (e.target as HTMLImageElement).nextElementSibling as HTMLElement;
                      if (fallback) fallback.style.display = 'flex';
                    }}
                  />
                ) : null}
                <div
                  className={clsx(
                    'w-14 h-14 rounded-full bg-brand-600 items-center justify-center text-white font-semibold text-xl relative z-10 ring-2',
                    isStrangerCall ? 'ring-amber-500' : 'ring-green-500'
                  )}
                  style={{ display: call.caller.avatarUrl ? 'none' : 'flex' }}
                >
                  {(call.caller.displayName || call.caller.username || '?').charAt(0).toUpperCase()}
                </div>
                {/* Call type badge */}
                <div className={clsx(
                  'absolute -bottom-1 -right-1 p-1.5 rounded-full z-20 shadow-lg',
                  isStrangerCall ? 'bg-amber-500' : 'bg-green-500'
                )}>
                  {isVideoCall ? (
                    <Video className="w-3 h-3 text-white" />
                  ) : (
                    <Phone className="w-3 h-3 text-white" />
                  )}
                </div>
              </div>

              {/* Name and status */}
              <div className="flex-1 min-w-0">
                <h3 className="text-white font-semibold text-lg truncate">
                  {call.caller.displayName || call.caller.username}
                </h3>
                <p className="text-gray-400 text-sm flex items-center gap-1.5">
                  <span className="relative flex h-2 w-2">
                    <span className={clsx(
                      'animate-ping absolute inline-flex h-full w-full rounded-full opacity-75',
                      isStrangerCall ? 'bg-amber-400' : 'bg-green-400'
                    )} />
                    <span className={clsx(
                      'relative inline-flex rounded-full h-2 w-2',
                      isStrangerCall ? 'bg-amber-500' : 'bg-green-500'
                    )} />
                  </span>
                  {t('call.incoming', 'Incoming call...')}
                </p>
                {isStrangerCall && (
                  <p className="text-amber-400/80 text-xs mt-1">
                    {t('call.strangerWarning', 'This caller is not in your contacts')}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex border-t border-gray-700/50">
            {/* Decline button */}
            <button
              onClick={onDecline}
              disabled={isAccepting}
              className={clsx(
                'flex-1 flex items-center justify-center gap-2 py-3.5',
                'text-red-400 hover:bg-red-500/10 transition-colors',
                'border-r border-gray-700/50',
                isAccepting && 'opacity-50 cursor-not-allowed'
              )}
            >
              <PhoneOff className="w-5 h-5" />
              <span className="font-medium">{t('call.decline', 'Decline')}</span>
            </button>

            {/* Accept button */}
            <button
              onClick={onAccept}
              disabled={isAccepting}
              className={clsx(
                'flex-1 flex items-center justify-center gap-2 py-3.5',
                isStrangerCall
                  ? 'text-amber-400 hover:bg-amber-500/10'
                  : 'text-green-400 hover:bg-green-500/10',
                'transition-colors',
                isAccepting && 'opacity-75'
              )}
            >
              {isAccepting ? (
                <>
                  <div className={clsx(
                    'w-5 h-5 border-2 border-t-transparent rounded-full animate-spin',
                    isStrangerCall ? 'border-amber-400' : 'border-green-400'
                  )} />
                  <span className="font-medium">{t('call.accepting', 'Accepting...')}</span>
                </>
              ) : (
                <>
                  {isVideoCall ? <Video className="w-5 h-5" /> : <Phone className="w-5 h-5" />}
                  <span className="font-medium">{t('call.accept', 'Accept')}</span>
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

// Toast-style notification (compact)
interface IncomingCallToastProps {
  call: Call;
  isVisible: boolean;
  onAccept: () => void;
  onDecline: () => void;
}

export function IncomingCallToast({
  call,
  isVisible,
  onAccept,
  onDecline,
}: IncomingCallToastProps) {
  const { t } = useTranslation();

  if (!isVisible) return null;

  const isVideoCall = call.type === 'VIDEO';

  return (
    <Portal>
      <div className="fixed top-4 right-4 z-50 animate-slide-in-right">
        <div className="bg-gray-900 rounded-lg shadow-xl p-4 flex items-center gap-4 min-w-[300px] border border-gray-700">
          {/* Avatar */}
          <div className="relative">
            {call.caller.avatarUrl ? (
              <img
                src={call.caller.avatarUrl}
                alt={call.caller.displayName || call.caller.username}
                className="w-12 h-12 rounded-full object-cover ring-2 ring-green-500"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                  const fallback = (e.target as HTMLImageElement).nextElementSibling as HTMLElement;
                  if (fallback) fallback.style.display = 'flex';
                }}
              />
            ) : null}
            <div
              className="w-12 h-12 rounded-full bg-brand-600 items-center justify-center text-white font-semibold text-lg ring-2 ring-green-500"
              style={{ display: call.caller.avatarUrl ? 'none' : 'flex' }}
            >
              {(call.caller.displayName || call.caller.username || '?').charAt(0).toUpperCase()}
            </div>
            <div className="absolute -bottom-1 -right-1 p-1 bg-green-500 rounded-full">
              {isVideoCall ? (
                <Video className="w-3 h-3 text-white" />
              ) : (
                <Phone className="w-3 h-3 text-white" />
              )}
            </div>
          </div>

          {/* Info */}
          <div className="flex-1">
            <p className="text-white font-medium">
              {call.caller.displayName || call.caller.username}
            </p>
            <p className="text-gray-400 text-sm">
              {isVideoCall
                ? t('call.incomingVideo', 'Incoming video call...')
                : t('call.incomingAudio', 'Incoming call...')}
            </p>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            <button
              onClick={onDecline}
              className="p-2 rounded-full bg-red-500 hover:bg-red-600 text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
            <button
              onClick={onAccept}
              className="p-2 rounded-full bg-green-500 hover:bg-green-600 text-white transition-colors"
            >
              <Phone className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes slide-in-right {
          from {
            transform: translateX(100%);
            opacity: 0;
          }
          to {
            transform: translateX(0);
            opacity: 1;
          }
        }

        .animate-slide-in-right {
          animation: slide-in-right 0.3s ease-out;
        }
      `}</style>
    </Portal>
  );
}
