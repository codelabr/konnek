import { useTranslation } from 'react-i18next';
import { Upload } from 'lucide-react';

interface DropZoneOverlayProps {
  isVisible: boolean;
}

export function DropZoneOverlay({ isVisible }: DropZoneOverlayProps) {
  const { t } = useTranslation();

  if (!isVisible) return null;

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-brand-500/10 backdrop-blur-[2px] transition-opacity duration-200">
      <div className="flex flex-col items-center gap-4 p-8 rounded-2xl border-2 border-dashed border-brand-400 bg-white/80 shadow-lg">
        <div className="w-16 h-16 rounded-full bg-brand-100 flex items-center justify-center">
          <Upload className="w-8 h-8 text-brand-600" />
        </div>
        <div className="text-center">
          <p className="text-lg font-semibold text-gray-800">
            {t('composer.dropFilesHere')}
          </p>
          <p className="text-sm text-gray-500 mt-1">
            {t('composer.dropFilesHint')}
          </p>
        </div>
      </div>
    </div>
  );
}
