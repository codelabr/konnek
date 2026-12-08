import { useRef, useEffect, forwardRef, useImperativeHandle } from 'react';
import { createPortal } from 'react-dom';
import { clsx } from 'clsx';
import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useDropdownPosition } from '../../hooks/useDropdownPosition';
import { usePortalContainer } from '../../contexts/portalContainerContextValue';
import type { MediaDeviceInfo } from '../../hooks/useMediaDevices';

interface DeviceDropdownProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  icon: React.ReactNode;
  devices: MediaDeviceInfo[];
  selectedDeviceId: string | null;
  onSelectDevice: (deviceId: string) => void;
  children?: React.ReactNode;
  className?: string;
  triggerRef?: React.RefObject<HTMLElement | null>;
}

export interface DeviceDropdownHandle {
  triggerRef: React.RefObject<HTMLDivElement | null>;
}

export const DeviceDropdown = forwardRef<DeviceDropdownHandle, DeviceDropdownProps>(
  function DeviceDropdown(
    {
      isOpen,
      onClose,
      title,
      icon,
      devices,
      selectedDeviceId,
      onSelectDevice,
      children,
      className,
      triggerRef: externalTriggerRef,
    },
    ref
  ) {
    const { t } = useTranslation();
    const dropdownRef = useRef<HTMLDivElement>(null);
    const internalTriggerRef = useRef<HTMLDivElement>(null);
    const portalContainer = usePortalContainer();

    // Use external trigger ref if provided, otherwise use internal
    const triggerRef = externalTriggerRef || internalTriggerRef;

    // Expose triggerRef to parent
    useImperativeHandle(ref, () => ({
      triggerRef: internalTriggerRef,
    }));

    // Smart positioning - pass dropdownRef to measure actual height
    const { position, placement, arrowOffset } = useDropdownPosition({
      isOpen,
      triggerRef,
      dropdownRef,
      dropdownWidth: 320,
      dropdownHeight: 380, // Fallback estimate
      preferredPlacement: 'top',
      offset: 8,
    });

    // Close on click outside
    useEffect(() => {
      if (!isOpen) return;

      const handleClickOutside = (event: MouseEvent) => {
        const target = event.target as Node;
        const triggerElement = externalTriggerRef?.current || internalTriggerRef.current;
        if (
          dropdownRef.current &&
          !dropdownRef.current.contains(target) &&
          triggerElement &&
          !triggerElement.contains(target)
        ) {
          onClose();
        }
      };

      // Delay adding listener to avoid immediate close
      const timeoutId = setTimeout(() => {
        document.addEventListener('mousedown', handleClickOutside);
      }, 0);

      return () => {
        clearTimeout(timeoutId);
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }, [isOpen, onClose, externalTriggerRef]);

    // Close on Escape key
    useEffect(() => {
      if (!isOpen) return;

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          onClose();
        }
      };

      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    // Internal trigger element (only used when no external trigger ref is provided)
    const internalTrigger = !externalTriggerRef ? (
      <div ref={internalTriggerRef} className="absolute right-0 top-0 bottom-0 w-6 pointer-events-none" />
    ) : null;

    if (!isOpen) {
      return internalTrigger;
    }

    const dropdown = (
      <div
        ref={dropdownRef}
        className={clsx(
          'fixed z-[9999]',
          'bg-gray-800/95 backdrop-blur-md rounded-xl shadow-2xl',
          'border border-gray-700/50',
          'w-[320px] max-h-[380px] overflow-hidden',
          'flex flex-col',
          placement === 'top' ? 'animate-slide-in-up' : 'animate-slide-in-down',
          className
        )}
        style={{
          top: position.top,
          left: position.left,
        }}
      >
        {/* Pointer/Arrow - positioned based on dropdown shift */}
        <div
          className={clsx(
            'absolute w-3 h-3 rotate-45',
            'bg-gray-800/95 border-gray-700/50',
            placement === 'top'
              ? '-bottom-1.5 border-r border-b'
              : '-top-1.5 border-l border-t'
          )}
          style={{
            left: `calc(50% + ${arrowOffset}px)`,
            transform: 'translateX(-50%) rotate(45deg)',
          }}
        />

        {/* Header */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-gray-700/50 flex-shrink-0">
          <span className="text-gray-400">{icon}</span>
          <span className="text-white font-medium text-sm">{title}</span>
        </div>

        {/* Device list */}
        <div className="py-1.5 overflow-y-auto flex-shrink-0 max-h-[200px]">
          {devices.length === 0 ? (
            <div className="px-4 py-3 text-gray-500 text-sm text-center">
              {t('call.devices.noDevices', 'No devices found')}
            </div>
          ) : (
            devices.map((device) => {
              const isSelected = selectedDeviceId === device.deviceId;
              return (
                <button
                  key={device.deviceId}
                  onClick={() => onSelectDevice(device.deviceId)}
                  className={clsx(
                    'w-full px-4 py-2.5 text-left text-sm flex items-center gap-3',
                    'transition-colors',
                    isSelected
                      ? 'bg-blue-500/10 text-blue-400'
                      : 'text-gray-300 hover:bg-white/5'
                  )}
                >
                  <span className="w-5 h-5 flex-shrink-0 flex items-center justify-center">
                    {isSelected && <Check className="w-4 h-4 text-blue-400" />}
                  </span>
                  <span className="truncate flex-1">
                    {device.label || t('call.devices.defaultDevice', 'Default')}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Additional content */}
        {children && (
          <div className="border-t border-gray-700/50 px-4 py-3 flex-shrink-0">
            {children}
          </div>
        )}
      </div>
    );

    return (
      <>
        {internalTrigger}
        {createPortal(dropdown, portalContainer)}
      </>
    );
  }
);

// Add CSS animations
const styleSheet = document.createElement('style');
styleSheet.textContent = `
  @keyframes slide-in-up {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes slide-in-down {
    from {
      opacity: 0;
      transform: translateY(-8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .animate-slide-in-up {
    animation: slide-in-up 0.15s ease-out;
  }

  .animate-slide-in-down {
    animation: slide-in-down 0.15s ease-out;
  }
`;
if (!document.querySelector('#device-dropdown-styles')) {
  styleSheet.id = 'device-dropdown-styles';
  document.head.appendChild(styleSheet);
}
