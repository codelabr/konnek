import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, X, EyeOff, AlertCircle } from 'lucide-react';
import { DraggableDialog } from '../common/DraggableDialog';
import { pollApi } from '../../api/pollApi';
import type { Poll } from '../../types';

interface EditPollDialogProps {
  open: boolean;
  onClose: () => void;
  poll: Poll;
  onPollUpdated: (updatedPoll: Poll) => void;
}

const MAX_OPTIONS = 5;
const MIN_OPTIONS = 2;

export function EditPollDialog({ open, onClose, poll, onPollUpdated }: EditPollDialogProps) {
  const { t } = useTranslation();
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>([]);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasVotes = poll.totalVotes > 0;

  // Initialize form with poll data when dialog opens
  useEffect(() => {
    if (open && poll) {
      setQuestion(poll.question);
      setOptions(poll.options.map(opt => opt.text));
      setIsAnonymous(poll.isAnonymous);
      setError(null);
    }
  }, [open, poll]);

  const handleAddOption = () => {
    if (options.length < MAX_OPTIONS && !hasVotes) {
      setOptions([...options, '']);
    }
  };

  const handleRemoveOption = (index: number) => {
    if (options.length > MIN_OPTIONS && !hasVotes) {
      setOptions(options.filter((_, i) => i !== index));
    }
  };

  const handleOptionChange = (index: number, value: string) => {
    if (hasVotes) return;
    const newOptions = [...options];
    newOptions[index] = value;
    setOptions(newOptions);
  };

  const handleSubmit = async () => {
    // Validate
    if (!question.trim()) {
      setError(t('poll.errorQuestionRequired'));
      return;
    }

    if (!hasVotes) {
      const validOptions = options.filter((opt) => opt.trim());
      if (validOptions.length < MIN_OPTIONS) {
        setError(t('poll.errorMinOptions', { count: MIN_OPTIONS }));
        return;
      }
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const updateData: { question?: string; options?: string[]; isAnonymous?: boolean } = {
        question: question.trim(),
      };

      // Only include options and anonymity if no votes yet
      if (!hasVotes) {
        updateData.options = options.filter((opt) => opt.trim());
        updateData.isAnonymous = isAnonymous;
      }

      const updatedPoll = await pollApi.updatePoll(poll.id, updateData);
      onPollUpdated(updatedPoll);
      onClose();
    } catch (err) {
      console.error('Failed to update poll:', err);
      setError(t('poll.errorUpdateFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setError(null);
    onClose();
  };

  const canSubmit = question.trim() && (hasVotes || options.filter((opt) => opt.trim()).length >= MIN_OPTIONS);

  return (
    <DraggableDialog
      open={open}
      onClose={handleClose}
      title={t('poll.editPoll')}
      width="max-w-lg"
      footer={
        <>
          <button
            onClick={handleClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-md transition-colors"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={handleSubmit}
            disabled={!canSubmit || isSubmitting}
            className="px-4 py-2 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? t('common.saving') : t('common.save')}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Error message */}
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Warning if poll has votes */}
        {hasVotes && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-700 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{t('poll.editLimitedWarning')}</span>
          </div>
        )}

        {/* Question input */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            {t('poll.question')}
          </label>
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t('poll.questionPlaceholder')}
            className="w-full px-3 py-2 bg-gray-100 border border-transparent rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white text-sm"
            maxLength={500}
          />
        </div>

        {/* Options */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            {t('poll.options')}
          </label>
          <div className="space-y-2">
            {options.map((option, index) => (
              <div key={index} className="flex items-center gap-2">
                <input
                  type="text"
                  value={option}
                  onChange={(e) => handleOptionChange(index, e.target.value)}
                  placeholder={t('poll.optionPlaceholder', { number: index + 1 })}
                  className={`flex-1 px-3 py-2 bg-gray-100 border border-transparent rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white text-sm ${
                    hasVotes ? 'cursor-not-allowed' : ''
                  }`}
                  maxLength={200}
                  disabled={hasVotes}
                />
                {options.length > MIN_OPTIONS && !hasVotes && (
                  <button
                    onClick={() => handleRemoveOption(index)}
                    className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {options.length < MAX_OPTIONS && !hasVotes && (
            <button
              onClick={handleAddOption}
              className="mt-2 flex items-center gap-1.5 text-sm text-brand-600 hover:text-brand-700 transition-colors"
            >
              <Plus className="w-4 h-4" />
              {t('poll.addOption')}
            </button>
          )}
          <p className="mt-1 text-xs text-gray-500">
            {t('poll.maxOptions', { max: MAX_OPTIONS })}
          </p>
        </div>

        {/* Divider */}
        <div className="border-t border-gray-200" />

        {/* Anonymous voting toggle */}
        <div className="flex items-start gap-3">
          <button
            onClick={() => !hasVotes && setIsAnonymous(!isAnonymous)}
            disabled={hasVotes}
            className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${
              isAnonymous ? 'bg-brand-600' : 'bg-gray-300'
            } ${hasVotes ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                isAnonymous ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
          <div>
            <div className="flex items-center gap-1.5 text-sm font-medium text-gray-700">
              <EyeOff className="w-4 h-4" />
              {t('poll.anonymousVoting')}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              {t('poll.anonymousDescription')}
            </p>
          </div>
        </div>
      </div>
    </DraggableDialog>
  );
}
