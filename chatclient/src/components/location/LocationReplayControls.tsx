import { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Play, Pause, SkipBack, SkipForward, RotateCcw } from 'lucide-react';

interface LocationPoint {
  latitude: number;
  longitude: number;
  recordedAt: string;
}

interface LocationReplayControlsProps {
  points: LocationPoint[];
  currentIndex: number;
  onIndexChange: (index: number) => void;
  isPlaying: boolean;
  onPlayPause: () => void;
  playbackSpeed: number;
  onSpeedChange: (speed: number) => void;
}

export function LocationReplayControls({
  points,
  currentIndex,
  onIndexChange,
  isPlaying,
  onPlayPause,
  playbackSpeed,
  onSpeedChange,
}: LocationReplayControlsProps) {
  const { t } = useTranslation();
  const sliderRef = useRef<HTMLInputElement>(null);

  const formatTime = useCallback((dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }, []);

  const handleSliderChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    onIndexChange(parseInt(e.target.value, 10));
  }, [onIndexChange]);

  const handleStepBack = useCallback(() => {
    if (currentIndex > 0) {
      onIndexChange(currentIndex - 1);
    }
  }, [currentIndex, onIndexChange]);

  const handleStepForward = useCallback(() => {
    if (currentIndex < points.length - 1) {
      onIndexChange(currentIndex + 1);
    }
  }, [currentIndex, points.length, onIndexChange]);

  const handleReset = useCallback(() => {
    onIndexChange(0);
  }, [onIndexChange]);

  const speedOptions = [0.5, 1, 2, 4];

  if (points.length < 2) {
    return null;
  }

  const startTime = points[0]?.recordedAt ? formatTime(points[0].recordedAt) : '';
  const endTime = points[points.length - 1]?.recordedAt
    ? formatTime(points[points.length - 1].recordedAt)
    : '';
  const currentTime = points[currentIndex]?.recordedAt
    ? formatTime(points[currentIndex].recordedAt)
    : '';

  // Calculate progress percentage
  const progress = ((currentIndex / (points.length - 1)) * 100).toFixed(1);

  return (
    <div className="bg-white rounded-lg shadow-lg p-3 space-y-3">
      {/* Time display */}
      <div className="flex items-center justify-between text-xs text-gray-500">
        <span>{startTime}</span>
        <span className="font-medium text-gray-800">{currentTime}</span>
        <span>{endTime}</span>
      </div>

      {/* Progress slider */}
      <div className="relative">
        <input
          ref={sliderRef}
          type="range"
          min={0}
          max={points.length - 1}
          value={currentIndex}
          onChange={handleSliderChange}
          className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer slider-thumb"
          style={{
            background: `linear-gradient(to right, #1f52d6 0%, #1f52d6 ${progress}%, #e5e7eb ${progress}%, #e5e7eb 100%)`,
          }}
        />
        <style>{`
          .slider-thumb::-webkit-slider-thumb {
            appearance: none;
            height: 16px;
            width: 16px;
            border-radius: 50%;
            background: #1f52d6;
            cursor: pointer;
            border: 2px solid white;
            box-shadow: 0 2px 4px rgba(0,0,0,0.2);
          }
          .slider-thumb::-moz-range-thumb {
            height: 16px;
            width: 16px;
            border-radius: 50%;
            background: #1f52d6;
            cursor: pointer;
            border: 2px solid white;
            box-shadow: 0 2px 4px rgba(0,0,0,0.2);
          }
        `}</style>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between">
        {/* Playback controls */}
        <div className="flex items-center gap-1">
          <button
            onClick={handleReset}
            className="p-2 rounded-lg hover:bg-gray-100 text-gray-600 transition-colors"
            title={t('location.replay.reset')}
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            onClick={handleStepBack}
            disabled={currentIndex === 0}
            className="p-2 rounded-lg hover:bg-gray-100 text-gray-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title={t('location.replay.stepBack')}
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            onClick={onPlayPause}
            className="p-2 rounded-full bg-brand-500 text-white hover:bg-brand-600 transition-colors"
            title={isPlaying ? t('location.replay.pause') : t('location.replay.play')}
          >
            {isPlaying ? (
              <Pause className="w-5 h-5" />
            ) : (
              <Play className="w-5 h-5 ml-0.5" />
            )}
          </button>
          <button
            onClick={handleStepForward}
            disabled={currentIndex === points.length - 1}
            className="p-2 rounded-lg hover:bg-gray-100 text-gray-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title={t('location.replay.stepForward')}
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        {/* Speed selector */}
        <div className="flex items-center gap-1">
          <span className="text-xs text-gray-500 mr-1">{t('location.replay.speed')}:</span>
          {speedOptions.map((speed) => (
            <button
              key={speed}
              onClick={() => onSpeedChange(speed)}
              className={`px-2 py-1 text-xs font-medium rounded transition-colors ${
                playbackSpeed === speed
                  ? 'bg-brand-100 text-brand-700'
                  : 'text-gray-500 hover:bg-gray-100'
              }`}
            >
              {speed}x
            </button>
          ))}
        </div>
      </div>

      {/* Points counter */}
      <div className="text-center text-xs text-gray-400">
        {t('location.replay.pointsProgress', {
          current: currentIndex + 1,
          total: points.length,
        })}
      </div>
    </div>
  );
}
