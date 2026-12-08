import { useTranslation } from 'react-i18next';
import { RefreshCw, Zap, ZapOff, Timer, FlipHorizontal2 } from 'lucide-react';
import type { CameraFacing, FlashMode } from '../../hooks/useCamera';
import { Tooltip } from '../common/Tooltip';

export type CaptureMode = 'photo' | 'video';
export type TimerDuration = 0 | 3 | 10;

interface CameraControlsProps {
  // Camera controls
  facing: CameraFacing;
  onSwitchCamera: () => void;
  hasMultipleCameras: boolean;

  // Mode
  mode: CaptureMode;
  onModeChange: (mode: CaptureMode) => void;

  // Flash
  flashMode: FlashMode;
  onFlashChange: (mode: FlashMode) => void;
  flashSupported: boolean;

  // Timer
  timerDuration: TimerDuration;
  onTimerChange: (duration: TimerDuration) => void;

  // Mirror
  mirror: boolean;
  onMirrorChange: (mirror: boolean) => void;

  // State
  disabled?: boolean;
}

export function CameraControls({
  facing,
  onSwitchCamera,
  hasMultipleCameras,
  mode,
  onModeChange,
  flashMode,
  onFlashChange,
  flashSupported,
  timerDuration,
  onTimerChange,
  mirror,
  onMirrorChange,
  disabled = false,
}: CameraControlsProps) {
  const { t } = useTranslation();

  const cycleFlash = () => {
    const modes: FlashMode[] = ['off', 'auto', 'on'];
    const currentIndex = modes.indexOf(flashMode);
    const nextIndex = (currentIndex + 1) % modes.length;
    onFlashChange(modes[nextIndex]);
  };

  const cycleTimer = () => {
    const durations: TimerDuration[] = [0, 3, 10];
    const currentIndex = durations.indexOf(timerDuration);
    const nextIndex = (currentIndex + 1) % durations.length;
    onTimerChange(durations[nextIndex]);
  };

  const getFlashIcon = () => {
    if (flashMode === 'off') {
      return <ZapOff className="w-5 h-5" />;
    }
    return <Zap className="w-5 h-5" />;
  };

  const getFlashLabel = () => {
    switch (flashMode) {
      case 'auto': return 'A';
      case 'on': return '';
      default: return '';
    }
  };

  return (
    <div className="flex items-center justify-between px-3 py-2 bg-gray-50 border-t border-gray-200">
      {/* Camera switch */}
      <Tooltip text={t('camera.switchCamera')} position="top" align="start">
        <button
          onClick={onSwitchCamera}
          disabled={disabled || !hasMultipleCameras}
          className={`p-2 rounded-full transition-colors ${
            disabled || !hasMultipleCameras
              ? 'text-gray-300 cursor-not-allowed'
              : 'text-gray-600 hover:bg-gray-200'
          }`}
        >
          <RefreshCw className={`w-5 h-5 ${facing === 'environment' ? 'rotate-180' : ''}`} />
        </button>
      </Tooltip>

      {/* Mode toggle */}
      <div className="flex items-center bg-gray-200 rounded-full p-0.5">
        <button
          onClick={() => onModeChange('photo')}
          disabled={disabled}
          className={`px-3 py-1 text-xs font-medium rounded-full transition-colors ${
            mode === 'photo'
              ? 'bg-white text-gray-800 shadow-sm'
              : 'text-gray-600 hover:text-gray-800'
          } ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
        >
          {t('camera.photo')}
        </button>
        <button
          onClick={() => onModeChange('video')}
          disabled={disabled}
          className={`px-3 py-1 text-xs font-medium rounded-full transition-colors ${
            mode === 'video'
              ? 'bg-white text-gray-800 shadow-sm'
              : 'text-gray-600 hover:text-gray-800'
          } ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
        >
          {t('camera.video')}
        </button>
      </div>

      {/* Flash control */}
      <Tooltip text={t('camera.flash')} position="top">
        <button
          onClick={cycleFlash}
          disabled={disabled || !flashSupported}
          className={`relative p-2 rounded-full transition-colors ${
            disabled || !flashSupported
              ? 'text-gray-300 cursor-not-allowed'
              : flashMode !== 'off'
                ? 'text-yellow-500 hover:bg-yellow-50'
                : 'text-gray-600 hover:bg-gray-200'
          }`}
        >
          {getFlashIcon()}
          {flashMode === 'auto' && (
            <span className="absolute -top-0.5 -right-0.5 text-[8px] font-bold text-yellow-600">
              {getFlashLabel()}
            </span>
          )}
        </button>
      </Tooltip>

      {/* Timer control */}
      <Tooltip text={t('camera.timer')} position="top">
        <button
          onClick={cycleTimer}
          disabled={disabled}
          className={`relative p-2 rounded-full transition-colors ${
            disabled
              ? 'text-gray-300 cursor-not-allowed'
              : timerDuration > 0
                ? 'text-brand-500 hover:bg-brand-50'
                : 'text-gray-600 hover:bg-gray-200'
          }`}
        >
          <Timer className="w-5 h-5" />
          {timerDuration > 0 && (
            <span className="absolute -top-0.5 -right-0.5 text-[9px] font-bold text-brand-600">
              {timerDuration}
            </span>
          )}
        </button>
      </Tooltip>

      {/* Mirror control */}
      <Tooltip text={t('camera.mirror')} position="top" align="end">
        <button
          onClick={() => onMirrorChange(!mirror)}
          disabled={disabled}
          className={`p-2 rounded-full transition-colors ${
            disabled
              ? 'text-gray-300 cursor-not-allowed'
              : mirror
                ? 'text-brand-500 hover:bg-brand-50'
                : 'text-gray-600 hover:bg-gray-200'
          }`}
        >
          <FlipHorizontal2 className="w-5 h-5" />
        </button>
      </Tooltip>
    </div>
  );
}
