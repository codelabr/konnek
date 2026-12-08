import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Phone,
  Mic,
  MicOff,
  Minus,
  Volume2,
  Loader2,
  AlertCircle,
  UserPlus,
} from 'lucide-react';
import { clsx } from 'clsx';
import { Portal } from '../common/Portal';
import { Avatar } from '../common/Avatar';
import { useSipStore } from '../../store/sipStore';
import { sipService } from '../../services/sipService';
import { formatPhoneNumber } from '../../utils/phoneValidation';

export function SipActiveCallDialog() {
  const { t } = useTranslation();
  const [isMuted, setIsMuted] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [showSaveContact, setShowSaveContact] = useState(false);

  // Store state
  const activeCall = useSipStore((state) => state.activeCall);
  const isCallDialogOpen = useSipStore((state) => state.isCallDialogOpen);
  const setCallDialogOpen = useSipStore((state) => state.setCallDialogOpen);
  const setCallDuration = useSipStore((state) => state.setCallDuration);
  const error = useSipStore((state) => state.error);

  // Duration timer
  const durationTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Start duration timer when call becomes active
  useEffect(() => {
    if (activeCall?.state === 'ACTIVE') {
      durationTimerRef.current = setInterval(() => {
        setCallDuration((activeCall.duration || 0) + 1);
      }, 1000);
    }

    return () => {
      if (durationTimerRef.current) {
        clearInterval(durationTimerRef.current);
      }
    };
  }, [activeCall?.state, activeCall?.duration, setCallDuration]);

  // Format duration
  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Get status text
  const getStatusText = (): string => {
    if (!activeCall) return '';

    switch (activeCall.state) {
      case 'CONNECTING':
        return t('sip.connecting', 'Connecting...');
      case 'RINGING':
        return t('sip.ringing', 'Ringing...');
      case 'ANSWERED':
      case 'ACTIVE':
        return formatDuration(activeCall.duration);
      case 'BUSY':
        return t('sip.busy', 'Line busy');
      case 'DECLINED':
        return t('sip.declined', 'Call declined');
      case 'FAILED':
        return t('sip.failed', 'Call failed');
      case 'ENDED':
        return t('sip.ended', 'Call ended');
      default:
        return '';
    }
  };

  // Handle end call
  const handleEndCall = useCallback(() => {
    sipService.endCall();
  }, []);

  // Handle mute toggle
  const handleMuteToggle = useCallback(() => {
    setIsMuted((prev) => !prev);
    // TODO: Implement actual mute functionality with JsSIP
  }, []);

  // Handle minimize
  const handleMinimize = useCallback(() => {
    setIsMinimized(true);
  }, []);

  // Handle maximize
  const handleMaximize = useCallback(() => {
    setIsMinimized(false);
  }, []);

  // Handle close
  const handleClose = useCallback(() => {
    setCallDialogOpen(false);
    setShowSaveContact(false);
  }, [setCallDialogOpen]);

  // Check if call is in progress (not ended)
  const isCallEnded = activeCall?.state === 'ENDED' ||
    activeCall?.state === 'BUSY' ||
    activeCall?.state === 'DECLINED' ||
    activeCall?.state === 'FAILED';

  const isCallConnecting = activeCall?.state === 'CONNECTING' || activeCall?.state === 'RINGING';

  // Show save contact prompt when a call with an unknown number ends (adjusting state during render)
  const endedWithUnknownNumber = isCallEnded && !!activeCall && !activeCall.contactName;
  const [prevEndedWithUnknownNumber, setPrevEndedWithUnknownNumber] = useState(endedWithUnknownNumber);
  if (prevEndedWithUnknownNumber !== endedWithUnknownNumber) {
    setPrevEndedWithUnknownNumber(endedWithUnknownNumber);
    if (endedWithUnknownNumber) {
      setShowSaveContact(true);
    }
  }

  if (!activeCall || !isCallDialogOpen) return null;

  // Minimized view
  if (isMinimized) {
    return (
      <Portal>
        <div className="fixed bottom-6 right-6 z-50">
          <div className="flex items-center gap-3 px-4 py-3 bg-gray-900 rounded-full shadow-lg">
            {/* Avatar */}
            <Avatar
              src={undefined}
              alt={activeCall.contactName || activeCall.phoneNumber}
              size="sm"
              className="ring-2 ring-white/20"
            />

            {/* Info */}
            <div className="flex flex-col">
              <span className="text-white text-sm font-medium">
                {activeCall.contactName || formatPhoneNumber(activeCall.phoneNumber)}
              </span>
              <span className="text-gray-400 text-xs flex items-center gap-1">
                <Phone className="w-3 h-3" />
                {getStatusText()}
              </span>
            </div>

            {/* Controls */}
            <div className="flex items-center gap-1 ml-2">
              {!isCallEnded && (
                <>
                  <button
                    onClick={handleMuteToggle}
                    className={clsx(
                      'p-2 rounded-full transition-colors',
                      isMuted
                        ? 'bg-red-500 text-white'
                        : 'bg-white/10 text-white hover:bg-white/20'
                    )}
                  >
                    {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={handleEndCall}
                    className="p-2 rounded-full bg-red-500 text-white hover:bg-red-600 transition-colors"
                  >
                    <Phone className="w-4 h-4 transform rotate-135" />
                  </button>
                </>
              )}
              <button
                onClick={handleMaximize}
                className="p-2 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors"
              >
                <Minus className="w-4 h-4 transform rotate-180" />
              </button>
            </div>
          </div>
        </div>
      </Portal>
    );
  }

  return (
    <Portal>
      {/* Backdrop */}
      <div className="fixed inset-0 z-50 flex items-center justify-center">
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

        {/* Dialog */}
        <div className="relative bg-gray-900 rounded-xl shadow-2xl w-[340px] overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-gray-800/80 border-b border-gray-700/50">
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-orange-400" />
              <span className="text-white font-medium text-sm">
                {activeCall.direction === 'OUTBOUND'
                  ? t('sip.outgoingCall', 'Outgoing Call')
                  : t('sip.incomingCall', 'Incoming Call')}
              </span>
            </div>
            <button
              onClick={handleMinimize}
              className="p-1.5 text-gray-400 hover:text-white hover:bg-white/10 rounded transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>

          {/* Content */}
          <div className="flex flex-col items-center py-8 px-6">
            {/* Avatar */}
            <div className="relative mb-4">
              {isCallConnecting && (
                <div className="absolute inset-0 rounded-full bg-orange-500/20 animate-ping" style={{ transform: 'scale(1.2)' }} />
              )}
              <Avatar
                src={undefined}
                alt={activeCall.contactName || activeCall.phoneNumber}
                size="xl"
                className={clsx(
                  'relative z-10',
                  isCallConnecting ? 'ring-4 ring-orange-500/50' : 'ring-4 ring-gray-700'
                )}
              />
            </div>

            {/* Name/Number */}
            <h2 className="text-white text-xl font-medium mb-1">
              {activeCall.contactName || formatPhoneNumber(activeCall.phoneNumber)}
            </h2>
            {activeCall.contactName && (
              <p className="text-gray-400 text-sm mb-2">
                {formatPhoneNumber(activeCall.phoneNumber)}
              </p>
            )}

            {/* Status */}
            <p className="text-gray-400 flex items-center gap-2">
              {isCallConnecting && <Loader2 className="w-4 h-4 animate-spin" />}
              {getStatusText()}
            </p>

            {/* Error message */}
            {error && (
              <div className="flex items-center gap-2 mt-4 px-4 py-2 bg-red-500/20 rounded-lg">
                <AlertCircle className="w-4 h-4 text-red-400" />
                <span className="text-red-300 text-sm">{error}</span>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="flex justify-center gap-4 pb-6 px-6">
            {!isCallEnded ? (
              <>
                <button
                  onClick={handleMuteToggle}
                  className={clsx(
                    'flex flex-col items-center gap-1 p-4 rounded-full transition-colors',
                    isMuted
                      ? 'bg-red-500 text-white'
                      : 'bg-white/10 text-white hover:bg-white/20'
                  )}
                >
                  {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
                </button>
                <button
                  onClick={() => {}}
                  className="flex flex-col items-center gap-1 p-4 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors"
                >
                  <Volume2 className="w-6 h-6" />
                </button>
                <button
                  onClick={handleEndCall}
                  className="flex flex-col items-center gap-1 p-4 rounded-full bg-red-500 text-white hover:bg-red-600 transition-colors"
                >
                  <Phone className="w-6 h-6 transform rotate-135" />
                </button>
              </>
            ) : (
              <div className="flex flex-col items-center gap-4 w-full">
                {/* Save contact prompt */}
                {showSaveContact && (
                  <button
                    onClick={() => {
                      // TODO: Open add contact dialog with phone number pre-filled
                      setShowSaveContact(false);
                    }}
                    className="flex items-center justify-center gap-2 w-full py-3 bg-orange-500/20 hover:bg-orange-500/30 text-orange-400 rounded-lg transition-colors"
                  >
                    <UserPlus className="w-5 h-5" />
                    {t('sip.saveContact', 'Save to Contacts')}
                  </button>
                )}
                <button
                  onClick={handleClose}
                  className="w-full py-3 bg-white/10 hover:bg-white/20 text-white rounded-lg font-medium transition-colors"
                >
                  {t('sip.close', 'Close')}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </Portal>
  );
}
