import { useEffect, useCallback, useState } from 'react';
import { Mic } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DeviceDropdown } from './DeviceDropdown';
import type { MediaDeviceInfo } from '../../hooks/useMediaDevices';

interface MicrophoneDropdownProps {
  isOpen: boolean;
  onClose: () => void;
  devices: MediaDeviceInfo[];
  selectedDeviceId: string | null;
  onSelectDevice: (deviceId: string) => void;
  audioLevel: number;
  startMonitoring: (deviceId?: string) => Promise<void>;
  stopMonitoring: () => void;
  triggerRef?: React.RefObject<HTMLElement | null>;
}

export function MicrophoneDropdown({
  isOpen,
  onClose,
  devices,
  selectedDeviceId,
  onSelectDevice,
  audioLevel,
  startMonitoring,
  stopMonitoring,
  triggerRef,
}: MicrophoneDropdownProps) {
  const { t } = useTranslation();
  const [isTesting, setIsTesting] = useState(false);

  // Closing the dropdown (or losing the device) ends any running test
  const isMonitoringActive = isOpen && !!selectedDeviceId;
  if (!isMonitoringActive && isTesting) {
    setIsTesting(false);
  }

  // Start monitoring when dropdown opens
  useEffect(() => {
    if (isOpen && selectedDeviceId) {
      startMonitoring(selectedDeviceId);
    } else {
      stopMonitoring();
    }

    return () => {
      stopMonitoring();
    };
  }, [isOpen, selectedDeviceId, startMonitoring, stopMonitoring]);

  // Handle device selection
  const handleSelectDevice = useCallback((deviceId: string) => {
    onSelectDevice(deviceId);
    // Restart monitoring with new device
    startMonitoring(deviceId);
  }, [onSelectDevice, startMonitoring]);

  // Handle test button
  const handleTest = useCallback(() => {
    setIsTesting(true);
    if (selectedDeviceId) {
      startMonitoring(selectedDeviceId);
    }
  }, [selectedDeviceId, startMonitoring]);

  // Audio level percentage (boosted for better visibility)
  const levelPercent = Math.min(100, Math.round(audioLevel * 100 * 1.5));

  // Get color based on level
  const getLevelColor = () => {
    if (levelPercent < 40) return 'bg-green-500';
    if (levelPercent < 70) return 'bg-yellow-500';
    return 'bg-red-500';
  };

  return (
    <DeviceDropdown
      isOpen={isOpen}
      onClose={onClose}
      title={t('call.devices.microphone', 'Microphone')}
      icon={<Mic className="w-4 h-4" />}
      devices={devices}
      selectedDeviceId={selectedDeviceId}
      onSelectDevice={handleSelectDevice}
      triggerRef={triggerRef}
    >
      {/* Audio Level Meter */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs text-gray-400">
            {t('call.devices.audioLevel', 'Audio level')}
          </span>
          <span className="text-xs text-gray-500 tabular-nums">{levelPercent}%</span>
        </div>

        {/* Level bar */}
        <div className="relative h-2 bg-gray-700/50 rounded-full overflow-hidden">
          <div
            className={`absolute inset-y-0 left-0 ${getLevelColor()} transition-all duration-75 rounded-full`}
            style={{ width: `${levelPercent}%` }}
          />
          {/* Level segments */}
          <div className="absolute inset-0 flex">
            {[...Array(10)].map((_, i) => (
              <div
                key={i}
                className="flex-1 border-r border-gray-800/50 last:border-r-0"
              />
            ))}
          </div>
        </div>

        {/* Test Button */}
        <button
          onClick={handleTest}
          className="w-full px-4 py-2 bg-white/5 hover:bg-white/10 text-gray-300 text-sm rounded-lg flex items-center justify-center gap-2 transition-colors"
        >
          <Mic className="w-4 h-4" />
          {isTesting
            ? t('call.devices.testingMicrophone', 'Testing...')
            : t('call.devices.testMicrophone', 'Test microphone')
          }
        </button>
      </div>
    </DeviceDropdown>
  );
}
