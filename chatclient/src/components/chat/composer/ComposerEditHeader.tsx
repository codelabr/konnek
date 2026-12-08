import React from 'react';
import { useTranslation } from 'react-i18next';
import { X, Pencil, Check } from 'lucide-react';

interface ComposerEditHeaderProps {
  originalText?: string;
  onSave: () => void;
  onCancel: () => void;
}

/** Banner shown above the input while a message is being edited. */
export const ComposerEditHeader: React.FC<ComposerEditHeaderProps> = ({ originalText, onSave, onCancel }) => {
  const { t } = useTranslation();

  return (
    <div className="mx-3 mt-2 p-2 bg-amber-50 rounded border-l-3 border-amber-400">
      <div className="flex items-center gap-2">
        <Pencil className="w-4 h-4 text-amber-600 flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="text-xs font-medium text-amber-700">
            {t('message.editingMessage')}
          </div>
          {originalText && (
            <p className="text-sm text-amber-600 italic line-clamp-1 whitespace-pre-wrap">
              {originalText}
            </p>
          )}
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            onClick={onSave}
            className="p-1.5 hover:bg-amber-100 rounded transition-colors"
            aria-label={t('common.save')}
            title={t('common.save')}
          >
            <Check className="w-4 h-4 text-amber-600" />
          </button>
          <button
            onClick={onCancel}
            className="p-1.5 hover:bg-amber-100 rounded transition-colors"
            aria-label={t('common.cancel')}
            title={t('common.cancel')}
          >
            <X className="w-4 h-4 text-amber-600" />
          </button>
        </div>
      </div>
    </div>
  );
};
