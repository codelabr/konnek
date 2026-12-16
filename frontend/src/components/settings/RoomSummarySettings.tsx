import type { ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Delete24Regular, Warning24Regular } from '@fluentui/react-icons';
import { settingsService } from '@/services/settingsService';
import { useToast } from '@/components/common/ToastContextValue';
import { getServerErrorMessage } from '@/utils/apiError';
import { AUDIT_LOG_KEY } from '@/hooks/useAuditLog';
import type { SummaryLanguage } from '@/types';

const SUMMARY_LANGUAGES: { value: SummaryLanguage; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
  { value: 'vi', label: 'Tiếng Việt' },
];

interface RoomSummarySettingsProps {
  enabled: boolean;
  language: SummaryLanguage;
  /** An LLM endpoint is configured on the server; without one the switch stays off */
  llmConfigured: boolean;
  onLanguageChange: (language: SummaryLanguage) => void;
  /** Renders one of the summary number fields of the server settings form */
  renderNumber: (field: string) => ReactNode;
  /** The on/off switch of the parent form */
  toggle: ReactNode;
}

/**
 * "Room summaries" section of Server Configuration. The fields are part of the server settings form and are saved
 * with it; "Delete all summaries" acts at once.
 */
export default function RoomSummarySettings({
  enabled,
  language,
  llmConfigured,
  onLanguageChange,
  renderNumber,
  toggle,
}: RoomSummarySettingsProps) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const purge = useMutation({
    mutationFn: settingsService.deleteAllSummaries,
    onSuccess: ({ segmentsDeleted }) => {
      queryClient.invalidateQueries({ queryKey: AUDIT_LOG_KEY });
      showToast('success', `Deleted ${segmentsDeleted.toLocaleString()} summaries`);
    },
    onError: (err) => showToast('error', getServerErrorMessage(err) || 'Could not delete the summaries'),
  });

  const handlePurge = () => {
    if (
      confirm(
        'Delete every room summary? This cannot be undone. Rooms are not summarized again from the start: new summaries cover messages sent from now on.'
      )
    ) {
      purge.mutate();
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-lg">
      <div className="px-6 py-4 border-b border-gray-200">
        <h3 className="text-sm font-semibold text-gray-900">Room Summaries</h3>
      </div>
      <div className="p-6 space-y-5">
        {!llmConfigured && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <Warning24Regular className="w-5 h-5 shrink-0" />
            <span>
              LLM not configured. Set <code className="font-mono">LLM_BASE_URL</code> on the backend (see Integration
              Settings) to turn summaries on.
            </span>
          </div>
        )}

        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="font-medium text-sm text-gray-900">Enable Room Summaries</div>
            <div className="text-xs text-gray-600 mt-0.5">
              A local LLM summarizes rooms in the background. Members choose in their own settings whether they see
              summaries; group creators and admins can turn them off for a room. Turning this off stops new
              summaries and hides existing ones.
            </div>
          </div>
          {toggle}
        </div>

        <div className={enabled ? 'space-y-5' : 'space-y-5 opacity-60'}>
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3">Schedule</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {renderNumber('summaryIntervalMinutes')}
              {renderNumber('summaryMinNewMessages')}
              {renderNumber('summaryMaxMessagesPerSegment')}
              {renderNumber('summaryMaxRoomsPerRun')}
              <div>
                <label htmlFor="summaryLanguage" className="block text-sm font-medium text-gray-900 mb-2">
                  Summary Language
                </label>
                <select
                  id="summaryLanguage"
                  value={language}
                  onChange={(e) => onLanguageChange(e.target.value as SummaryLanguage)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-white text-gray-900"
                >
                  {SUMMARY_LANGUAGES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-gray-500">
                  Every summary is written in this language, whatever the language of the conversation.
                </p>
              </div>
              {renderNumber('summaryRetentionDays')}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3">"Summarize now" limits</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {renderNumber('summaryManualPerHour')}
              {renderNumber('summaryManualPerDay')}
              {renderNumber('summaryRoomCooldownMinutes')}
              {renderNumber('summaryManualMinNewMessages')}
              {renderNumber('summaryMaxQueuedManual')}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-gray-200 pt-4">
          <div>
            <div className="font-medium text-sm text-gray-900">Delete All Summaries</div>
            <div className="text-xs text-gray-600 mt-0.5">
              Removes every stored summary at once. Applies immediately; it is not part of Save Changes.
            </div>
          </div>
          <button
            type="button"
            onClick={handlePurge}
            disabled={purge.isPending}
            className="px-3 py-1.5 text-sm font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 transition-colors flex items-center gap-2 disabled:opacity-50 shrink-0"
          >
            <Delete24Regular className="w-4 h-4" />
            {purge.isPending ? 'Deleting...' : 'Delete All'}
          </button>
        </div>
      </div>
    </div>
  );
}
