import { useTranslation } from 'react-i18next';
import { RotateCcw, Send, FlipHorizontal2 } from 'lucide-react';
import { Tooltip } from '../common/Tooltip';

interface MediaPreviewProps {
  type: 'photo' | 'video';
  src: string;
  mirror: boolean;
  onMirrorChange: (mirror: boolean) => void;
  onRetake: () => void;
  onSend: () => void;
  disabled?: boolean;
}

export function MediaPreview({
  type,
  src,
  mirror,
  onMirrorChange,
  onRetake,
  onSend,
  disabled = false,
}: MediaPreviewProps) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col h-full">
      {/* Header with mirror toggle */}
      <div className="flex items-center justify-between px-3 py-2 bg-gray-50 border-b border-gray-200">
        <span className="text-sm font-medium text-gray-700">
          {t('camera.preview')}
        </span>
        <Tooltip text={t('camera.mirror')} position="bottom" align="end">
          <button
            onClick={() => onMirrorChange(!mirror)}
            disabled={disabled}
            className={`p-1.5 rounded transition-colors ${
              disabled
                ? 'text-gray-300 cursor-not-allowed'
                : mirror
                  ? 'text-brand-500 hover:bg-brand-50'
                  : 'text-gray-500 hover:bg-gray-200'
            }`}
          >
            <FlipHorizontal2 className="w-4 h-4" />
          </button>
        </Tooltip>
      </div>

      {/* Preview area */}
      <div className="flex-1 relative bg-gray-900 overflow-hidden">
        {type === 'photo' ? (
          <img
            src={src}
            alt="Captured preview"
            className="w-full h-full object-contain"
            style={{
              transform: mirror ? 'scaleX(-1)' : 'none',
              transition: 'transform 0.2s ease',
            }}
          />
        ) : (
          <video
            src={src}
            controls
            autoPlay
            loop
            className="w-full h-full object-contain"
            style={{
              transform: mirror ? 'scaleX(-1)' : 'none',
              transition: 'transform 0.2s ease',
            }}
          />
        )}
      </div>

      {/* Action buttons */}
      <div className="flex items-center justify-center gap-4 py-4 bg-gray-50 border-t border-gray-200">
        <button
          onClick={onRetake}
          disabled={disabled}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 bg-white text-gray-700 font-medium transition-colors ${
            disabled
              ? 'opacity-50 cursor-not-allowed'
              : 'hover:bg-gray-50 active:bg-gray-100'
          }`}
        >
          <RotateCcw className="w-4 h-4" />
          <span>{t('camera.retake')}</span>
        </button>

        <button
          onClick={onSend}
          disabled={disabled}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-500 text-white font-medium transition-colors ${
            disabled
              ? 'opacity-50 cursor-not-allowed'
              : 'hover:bg-brand-600 active:bg-brand-700'
          }`}
        >
          <Send className="w-4 h-4" />
          <span>{t('camera.send')}</span>
        </button>
      </div>
    </div>
  );
}
