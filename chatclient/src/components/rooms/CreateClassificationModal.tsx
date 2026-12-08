import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Tag } from 'lucide-react';
import { DraggableDialog } from '../common/DraggableDialog';
import { useClassificationStore } from '../../store/classificationStore';
import { useToastStore } from '../../store/toastStore';
import { getErrorMessage } from '../../utils/apiError';

// Predefined color palette
const COLOR_PALETTE = [
  '#6366F1', // Indigo (default)
  '#8B5CF6', // Violet
  '#EC4899', // Pink
  '#EF4444', // Red
  '#F97316', // Orange
  '#EAB308', // Yellow
  '#22C55E', // Green
  '#14B8A6', // Teal
  '#06B6D4', // Cyan
  '#3B82F6', // Blue
  '#6B7280', // Gray
  '#1F2937', // Dark gray
];

interface CreateClassificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (classificationId: number) => void;
}

export function CreateClassificationModal({
  isOpen,
  onClose,
  onCreated,
}: CreateClassificationModalProps) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLOR_PALETTE[0]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const createClassification = useClassificationStore((state) => state.createClassification);
  const addToast = useToastStore((state) => state.addToast);

  // Reset form and focus input when modal opens
  useEffect(() => {
    if (isOpen) {
      setName('');
      setColor(COLOR_PALETTE[0]);
      setError(null);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError(t('classification.errorNameRequired'));
      return;
    }

    if (trimmedName.length > 50) {
      setError(t('classification.errorNameTooLong'));
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const classification = await createClassification(trimmedName, color);
      addToast({ type: 'success', message: t('classification.created', { name: trimmedName }) });
      onCreated?.(classification.id);
      onClose();
    } catch (err) {
      const message = getErrorMessage(err) || t('common.error');
      if (message.includes('already exists')) {
        setError(t('classification.errorNameExists'));
      } else {
        setError(message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const headerContent = (
    <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-brand-100 flex items-center justify-center">
          <Tag className="w-5 h-5 text-brand-600" />
        </div>
        <h2 className="text-lg font-semibold text-gray-900 select-none">
          {t('classification.createTitle')}
        </h2>
      </div>
      <button
        onClick={onClose}
        className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
      >
        <X className="w-5 h-5 text-gray-500" />
      </button>
    </div>
  );

  const footerContent = (
    <>
      <button
        type="button"
        onClick={onClose}
        className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
        disabled={isSubmitting}
      >
        {t('common.cancel')}
      </button>
      <button
        type="submit"
        form="create-classification-form"
        disabled={isSubmitting || !name.trim()}
        className="px-4 py-2 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isSubmitting ? t('common.creating') : t('common.create')}
      </button>
    </>
  );

  return (
    <DraggableDialog
      open={isOpen}
      onClose={onClose}
      renderHeader={headerContent}
      width="max-w-md"
      footer={footerContent}
    >
      <form id="create-classification-form" onSubmit={handleSubmit} className="space-y-6">
        {/* Name input */}
        <div>
          <label htmlFor="classification-name" className="block text-sm font-medium text-gray-700 mb-2">
            {t('classification.name')}
          </label>
          <input
            ref={inputRef}
            id="classification-name"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            placeholder={t('classification.namePlaceholder')}
            className={`w-full px-4 py-2.5 border rounded-lg focus:outline-none focus:ring-2 transition-colors ${
              error
                ? 'border-red-300 focus:ring-red-500 focus:border-red-500'
                : 'border-gray-300 focus:ring-brand-500 focus:border-brand-500'
            }`}
            maxLength={50}
            disabled={isSubmitting}
          />
          {error && (
            <p className="mt-2 text-sm text-red-600">{error}</p>
          )}
        </div>

        {/* Color picker */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            {t('classification.color')}
          </label>
          <div className="flex flex-wrap gap-2">
            {COLOR_PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`w-8 h-8 rounded-full transition-all ${
                  color === c
                    ? 'ring-2 ring-offset-2 ring-brand-500 scale-110'
                    : 'hover:scale-105'
                }`}
                style={{ backgroundColor: c }}
                disabled={isSubmitting}
              />
            ))}
          </div>
        </div>

        {/* Preview */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            {t('classification.preview')}
          </label>
          <div className="flex items-center gap-2 p-3 bg-gray-50 rounded-lg">
            <div
              className="w-3 h-3 rounded-full flex-shrink-0"
              style={{ backgroundColor: color }}
            />
            <span className="text-sm text-gray-700">
              {name.trim() || t('classification.namePlaceholder')}
            </span>
          </div>
        </div>
      </form>
    </DraggableDialog>
  );
}
