import { useCallback } from 'react';
import { Volume2, VolumeX, Volume1, Play } from 'lucide-react';
import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import { DeviceDropdown } from './DeviceDropdown';
import type { MediaDeviceInfo } from '../../hooks/useMediaDevices';

interface SpeakerDropdownProps {
  isOpen: boolean;
  onClose: () => void;
  devices: MediaDeviceInfo[];
  selectedDeviceId: string | null;
  onSelectDevice: (deviceId: string) => void;
  volume: number;
  onVolumeChange: (volume: number) => void;
  isMuted: boolean;
  onMuteToggle: (muted: boolean) => void;
  onTestSpeaker: (deviceId?: string) => Promise<void>;
  isTestingAudio: boolean;
  triggerRef?: React.RefObject<HTMLElement | null>;
}

export function SpeakerDropdown({
  isOpen,
  onClose,
  devices,
  selectedDeviceId,
  onSelectDevice,
  volume,
  onVolumeChange,
  isMuted,
  onMuteToggle,
  onTestSpeaker,
  isTestingAudio,
  triggerRef,
}: SpeakerDropdownProps) {
  const { t } = useTranslation();

  // Get volume icon based on level
  const VolumeIcon = isMuted || volume === 0 ? VolumeX : volume < 50 ? Volume1 : Volume2;

  // Handle volume slider change
  const handleVolumeChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const newVolume = parseInt(e.target.value, 10);
    onVolumeChange(newVolume);
    if (newVolume > 0 && isMuted) {
      onMuteToggle(false);
    }
  }, [onVolumeChange, isMuted, onMuteToggle]);

  // Handle test speaker
  const handleTestSpeaker = useCallback(() => {
    onTestSpeaker(selectedDeviceId || undefined);
  }, [onTestSpeaker, selectedDeviceId]);

  const displayVolume = isMuted ? 0 : volume;

  return (
    <DeviceDropdown
      isOpen={isOpen}
      onClose={onClose}
      title={t('call.devices.speaker', 'Speaker')}
      icon={<Volume2 className="w-4 h-4" />}
      devices={devices}
      selectedDeviceId={selectedDeviceId}
      onSelectDevice={onSelectDevice}
      triggerRef={triggerRef}
    >
      {/* Volume Control */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs text-gray-400">
            {t('call.devices.volume', 'Volume')}
          </span>
          <span className="text-xs text-gray-500 tabular-nums">{displayVolume}%</span>
        </div>

        {/* Volume slider with mute button */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => onMuteToggle(!isMuted)}
            className={clsx(
              'p-1.5 rounded-md transition-colors',
              isMuted
                ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30'
                : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white'
            )}
          >
            <VolumeIcon className="w-4 h-4" />
          </button>

          <div className="flex-1 relative">
            <input
              type="range"
              min="0"
              max="100"
              value={displayVolume}
              onChange={handleVolumeChange}
              className="w-full h-2 bg-gray-700/50 rounded-full appearance-none cursor-pointer
                       [&::-webkit-slider-thumb]:appearance-none
                       [&::-webkit-slider-thumb]:w-4
                       [&::-webkit-slider-thumb]:h-4
                       [&::-webkit-slider-thumb]:rounded-full
                       [&::-webkit-slider-thumb]:bg-white
                       [&::-webkit-slider-thumb]:cursor-pointer
                       [&::-webkit-slider-thumb]:shadow-lg
                       [&::-webkit-slider-thumb]:border-2
                       [&::-webkit-slider-thumb]:border-gray-900
                       [&::-moz-range-thumb]:w-4
                       [&::-moz-range-thumb]:h-4
                       [&::-moz-range-thumb]:rounded-full
                       [&::-moz-range-thumb]:bg-white
                       [&::-moz-range-thumb]:border-2
                       [&::-moz-range-thumb]:border-gray-900
                       [&::-moz-range-thumb]:cursor-pointer"
              style={{
                background: `linear-gradient(to right, #3b82f6 0%, #3b82f6 ${displayVolume}%, rgba(55, 65, 81, 0.5) ${displayVolume}%, rgba(55, 65, 81, 0.5) 100%)`,
              }}
            />
          </div>
        </div>

        {/* Test Button */}
        <button
          onClick={handleTestSpeaker}
          disabled={isTestingAudio}
          className={clsx(
            'w-full px-4 py-2 text-sm rounded-lg flex items-center justify-center gap-2 transition-colors',
            isTestingAudio
              ? 'bg-blue-500/20 text-blue-400'
              : 'bg-white/5 hover:bg-white/10 text-gray-300'
          )}
        >
          <Play className={clsx('w-4 h-4', isTestingAudio && 'animate-pulse')} />
          {isTestingAudio
            ? t('call.devices.playingTestSound', 'Playing...')
            : t('call.devices.testSpeaker', 'Test speaker')
          }
        </button>
      </div>
    </DeviceDropdown>
  );
}
