import { useTranslation } from 'react-i18next';
import type { CaptureMode } from './CameraControls';
import { Tooltip } from '../common/Tooltip';

interface CaptureButtonProps {
  mode: CaptureMode;
  isRecording: boolean;
  duration: number;
  maxDuration: number;
  onCapture: () => void;
  onStopRecording: () => void;
  disabled?: boolean;
}

export function CaptureButton({
  mode,
  isRecording,
  duration,
  maxDuration,
  onCapture,
  onStopRecording,
  disabled = false,
}: CaptureButtonProps) {
  const { t } = useTranslation();

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleClick = () => {
    if (mode === 'video' && isRecording) {
      onStopRecording();
    } else {
      onCapture();
    }
  };

  const getTooltipText = () => {
    if (mode === 'photo') return t('camera.capturePhoto');
    return isRecording ? t('camera.stopRecording') : t('camera.startRecording');
  };

  return (
    <div className="flex flex-col items-center gap-2 py-3 bg-gray-50 border-t border-gray-200">
      {/* Capture button */}
      <Tooltip text={getTooltipText()} position="top">
        <button
          onClick={handleClick}
          disabled={disabled}
          className={`relative w-16 h-16 rounded-full flex items-center justify-center transition-all ${
            disabled
              ? 'opacity-50 cursor-not-allowed'
              : 'hover:scale-105 active:scale-95'
          }`}
        >
        {/* Outer ring */}
        <div className="absolute inset-0 rounded-full border-4 border-gray-300" />

        {/* Inner button */}
        {mode === 'photo' ? (
          // Photo mode: white circle
          <div className="w-12 h-12 rounded-full bg-white shadow-md" />
        ) : isRecording ? (
          // Video recording: red square (stop)
          <div className="w-6 h-6 rounded-sm bg-red-500" />
        ) : (
          // Video idle: red circle
          <div className="w-12 h-12 rounded-full bg-red-500" />
        )}

        {/* Recording progress ring */}
        {mode === 'video' && isRecording && (
          <svg
            className="absolute inset-0 w-full h-full -rotate-90"
            viewBox="0 0 64 64"
          >
            <circle
              cx="32"
              cy="32"
              r="29"
              fill="none"
              stroke="#ef4444"
              strokeWidth="4"
              strokeDasharray={`${(duration / maxDuration) * 182} 182`}
              className="transition-all duration-100"
            />
          </svg>
        )}
        </button>
      </Tooltip>

      {/* Timer display */}
      {mode === 'video' && (
        <div className="text-sm text-gray-600 font-mono">
          <span className={isRecording ? 'text-red-500' : ''}>
            {formatTime(duration)}
          </span>
          <span className="text-gray-400"> / {formatTime(maxDuration)}</span>
        </div>
      )}
    </div>
  );
}
