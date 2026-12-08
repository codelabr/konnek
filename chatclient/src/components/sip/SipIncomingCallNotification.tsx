import { useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Phone, PhoneOff, PhoneIncoming } from 'lucide-react';
import { Portal } from '../common/Portal';
import { Avatar } from '../common/Avatar';
import { useSipStore } from '../../store/sipStore';
import { sipService } from '../../services/sipService';
import { formatPhoneNumber } from '../../utils/phoneValidation';
import { soundUrl } from '../../utils/soundUrl';

export function SipIncomingCallNotification() {
  const { t } = useTranslation();
  const ringtoneRef = useRef<HTMLAudioElement | null>(null);

  // Store state
  const incomingCall = useSipStore((state) => state.incomingCall);

  // Play ringtone when incoming call
  useEffect(() => {
    if (incomingCall) {
      // Create and play ringtone
      ringtoneRef.current = new Audio(soundUrl('ringtone.mp3'));
      ringtoneRef.current.loop = true;
      ringtoneRef.current.play().catch(() => {
        // Ignore autoplay errors
      });
    } else {
      // Stop ringtone
      if (ringtoneRef.current) {
        ringtoneRef.current.pause();
        ringtoneRef.current.currentTime = 0;
        ringtoneRef.current = null;
      }
    }

    return () => {
      if (ringtoneRef.current) {
        ringtoneRef.current.pause();
        ringtoneRef.current.currentTime = 0;
        ringtoneRef.current = null;
      }
    };
  }, [incomingCall]);

  // Handle accept call
  const handleAccept = useCallback(() => {
    sipService.acceptIncomingCall();
  }, []);

  // Handle decline call
  const handleDecline = useCallback(() => {
    sipService.declineIncomingCall();
  }, []);

  if (!incomingCall) return null;

  return (
    <Portal>
      {/* Backdrop with blur */}
      <div className="fixed inset-0 z-[100] flex items-start justify-center pt-20 bg-black/40 backdrop-blur-sm">
        {/* Notification card */}
        <div className="bg-white rounded-2xl shadow-2xl overflow-hidden w-[320px] animate-slide-down">
          {/* Header with accent color */}
          <div className="bg-gradient-to-r from-orange-500 to-orange-600 px-4 py-3 flex items-center gap-2">
            <PhoneIncoming className="w-5 h-5 text-white" />
            <span className="text-white font-medium">
              {t('sip.incomingPhoneCall', 'Incoming Phone Call')}
            </span>
          </div>

          {/* Content */}
          <div className="flex flex-col items-center py-6 px-4">
            {/* Avatar with ring animation */}
            <div className="relative mb-4">
              <div className="absolute inset-0 rounded-full bg-orange-500/30 animate-ping" style={{ transform: 'scale(1.3)' }} />
              <div className="absolute inset-0 rounded-full bg-orange-500/20 animate-pulse" style={{ transform: 'scale(1.15)' }} />
              <Avatar
                src={undefined}
                alt={incomingCall.contactName || incomingCall.phoneNumber}
                size="xl"
                className="relative z-10 ring-4 ring-orange-200"
              />
            </div>

            {/* Caller info */}
            <h3 className="text-lg font-semibold text-neutral-900 mb-1">
              {incomingCall.contactName || formatPhoneNumber(incomingCall.phoneNumber)}
            </h3>
            {incomingCall.contactName && (
              <p className="text-neutral-500 text-sm">
                {formatPhoneNumber(incomingCall.phoneNumber)}
              </p>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex border-t border-neutral-200">
            <button
              onClick={handleDecline}
              className="flex-1 flex items-center justify-center gap-2 py-4 text-red-600 hover:bg-red-50 transition-colors border-r border-neutral-200"
            >
              <PhoneOff className="w-5 h-5" />
              <span className="font-medium">{t('sip.decline', 'Decline')}</span>
            </button>
            <button
              onClick={handleAccept}
              className="flex-1 flex items-center justify-center gap-2 py-4 text-green-600 hover:bg-green-50 transition-colors"
            >
              <Phone className="w-5 h-5" />
              <span className="font-medium">{t('sip.answer', 'Answer')}</span>
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
}
