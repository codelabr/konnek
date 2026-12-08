import { useState, useRef, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Phone, ChevronDown, PhoneCall, Smartphone, Loader2 } from 'lucide-react';
import { clsx } from 'clsx';
import { useSipStore } from '../../store/sipStore';
import { Tooltip } from '../common/Tooltip';

interface CallButtonDropdownProps {
  onDirectCall: () => void;
  isDisabled: boolean;
  isInitiating: boolean;
  tooltipText: string;
  hasOtherUserPhone?: boolean;
  otherUserPhoneNumber?: string;
  otherUserDisplayName?: string;
}

export function CallButtonDropdown({
  onDirectCall,
  isDisabled,
  isInitiating,
  tooltipText,
  hasOtherUserPhone,
  otherUserPhoneNumber,
  otherUserDisplayName: _otherUserDisplayName,
}: CallButtonDropdownProps) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // SIP state
  const hasSipAccess = useSipStore((state) => state.hasSipAccess);
  const openSipCallDialog = useSipStore((state) => state.openSipCallDialog);
  const sipConnectionStatus = useSipStore((state) => state.connectionStatus);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Close on escape
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
    }

    return () => {
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  // Handle button click
  const handleButtonClick = useCallback(() => {
    // If user doesn't have SIP access, just make a direct call
    if (!hasSipAccess) {
      if (!isDisabled) {
        onDirectCall();
      }
      return;
    }

    // Toggle dropdown
    setIsOpen(!isOpen);
  }, [hasSipAccess, isDisabled, onDirectCall, isOpen]);

  // Handle direct call option
  const handleDirectCall = useCallback(() => {
    setIsOpen(false);
    if (!isDisabled) {
      onDirectCall();
    }
  }, [isDisabled, onDirectCall]);

  // Handle phone call option
  const handlePhoneCall = useCallback(() => {
    setIsOpen(false);
    openSipCallDialog();
  }, [openSipCallDialog]);

  // If no SIP access, render simple button
  if (!hasSipAccess) {
    return (
      <Tooltip text={tooltipText} position="bottom">
        <button
          onClick={onDirectCall}
          disabled={isDisabled}
          className={clsx(
            'p-2 rounded-md transition-colors',
            isDisabled ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-100'
          )}
        >
          {isInitiating ? (
            <Loader2 className="w-5 h-5 text-gray-600 animate-spin" />
          ) : (
            <Phone className="w-5 h-5 text-gray-600" />
          )}
        </button>
      </Tooltip>
    );
  }

  const isSipConnected = sipConnectionStatus === 'connected';

  return (
    <div ref={dropdownRef} className="relative">
      {/* Main button with dropdown indicator */}
      <Tooltip text={tooltipText} position="bottom">
        <button
          onClick={handleButtonClick}
          disabled={isDisabled && !hasSipAccess}
          className={clsx(
            'flex items-center gap-0.5 p-2 pr-1 rounded-md transition-colors',
            isDisabled && !hasSipAccess ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-100',
            isOpen && 'bg-gray-100'
          )}
        >
          {isInitiating ? (
            <Loader2 className="w-5 h-5 text-gray-600 animate-spin" />
          ) : (
            <Phone className="w-5 h-5 text-gray-600" />
          )}
          <ChevronDown className={clsx(
            'w-3.5 h-3.5 text-gray-400 transition-transform',
            isOpen && 'rotate-180'
          )} />
        </button>
      </Tooltip>

      {/* Dropdown menu */}
      {isOpen && (
        <div className="absolute right-0 top-full mt-1 w-56 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-50">
          {/* Direct call option */}
          <button
            onClick={handleDirectCall}
            disabled={isDisabled}
            className={clsx(
              'w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors',
              isDisabled
                ? 'text-gray-400 cursor-not-allowed'
                : 'text-gray-700 hover:bg-gray-50'
            )}
          >
            <PhoneCall className="w-5 h-5 text-brand-600" />
            <div className="flex-1 min-w-0">
              <p className="font-medium text-sm">{t('call.directCall', 'Direct call')}</p>
              <p className="text-xs text-gray-500">{t('call.directCallDesc', 'Call via app')}</p>
            </div>
          </button>

          {/* Divider */}
          <div className="border-t border-gray-100 my-1" />

          {/* Phone call option */}
          {hasOtherUserPhone && otherUserPhoneNumber ? (
            <button
              onClick={handlePhoneCall}
              disabled={!isSipConnected}
              className={clsx(
                'w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors',
                !isSipConnected
                  ? 'text-gray-400 cursor-not-allowed'
                  : 'text-gray-700 hover:bg-gray-50'
              )}
            >
              <Smartphone className="w-5 h-5 text-orange-600" />
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm">{t('call.callPhone', 'Call phone')}</p>
                <p className="text-xs text-gray-500 truncate">
                  {otherUserPhoneNumber}
                </p>
              </div>
            </button>
          ) : (
            <Tooltip
              text={t('call.noPhoneNumber', 'User has no phone number')}
              position="left"
            >
              <div className="w-full flex items-center gap-3 px-4 py-2.5 text-gray-400 cursor-not-allowed">
                <Smartphone className="w-5 h-5" />
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm">{t('call.callPhone', 'Call phone')}</p>
                  <p className="text-xs">{t('call.noPhoneSet', 'No phone number')}</p>
                </div>
              </div>
            </Tooltip>
          )}

          {/* Open dial pad option */}
          <button
            onClick={() => {
              setIsOpen(false);
              openSipCallDialog();
            }}
            disabled={!isSipConnected}
            className={clsx(
              'w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors',
              !isSipConnected
                ? 'text-gray-400 cursor-not-allowed'
                : 'text-gray-700 hover:bg-gray-50'
            )}
          >
            <Phone className="w-5 h-5 text-orange-600" />
            <div className="flex-1 min-w-0">
              <p className="font-medium text-sm">{t('sip.dialOther', 'Dial other number')}</p>
              <p className="text-xs text-gray-500">{t('sip.openDialpad', 'Open dial pad')}</p>
            </div>
          </button>

          {/* Connection status warning */}
          {!isSipConnected && (
            <div className="px-4 py-2 text-xs text-yellow-700 bg-yellow-50 border-t border-yellow-100">
              {sipConnectionStatus === 'connecting'
                ? t('sip.connecting', 'Connecting to phone service...')
                : t('sip.notConnected', 'Phone service not connected')}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
