import { useState } from 'react';
import { Save24Regular, ArrowReset24Regular } from '@fluentui/react-icons';
import { useServerSettings } from '@/hooks/useSettings';
import { useToast } from '@/components/common/ToastContextValue';
import { getServerErrorMessage } from '@/utils/apiError';
import type { ServerSettings, SummaryLanguage } from '@/types';
import RoomSummarySettings from './RoomSummarySettings';

type NumberField =
  | 'maxFileUploadSizeMB'
  | 'maxMessageLength'
  | 'maxRoomMembers'
  | 'maxRoomsPerUser'
  | 'messageRetentionDays'
  | 'messageEditTimeLimitMinutes'
  | 'messageWithdrawTimeLimitMinutes'
  | 'inactiveThresholdDays'
  | SummaryNumberField;

type SummaryNumberField =
  | 'summaryIntervalMinutes'
  | 'summaryMinNewMessages'
  | 'summaryMaxMessagesPerSegment'
  | 'summaryMaxRoomsPerRun'
  | 'summaryRetentionDays'
  | 'summaryManualPerHour'
  | 'summaryManualPerDay'
  | 'summaryRoomCooldownMinutes'
  | 'summaryManualMinNewMessages'
  | 'summaryMaxQueuedManual';

interface NumberFieldSpec {
  label: string;
  min: number;
  max: number;
  /** Optional fields may be left empty */
  optional?: boolean;
  hint?: string;
}

const MAX_UPLOAD_SETTING_MB = 1024;

// Same ranges as the server-side validation in ServerSettingsDTO
const NUMBER_FIELDS: Record<NumberField, NumberFieldSpec> = {
  maxFileUploadSizeMB: {
    label: 'Max File Upload Size (MB)',
    min: 1,
    max: MAX_UPLOAD_SETTING_MB,
    hint: 'Applies to chat files, voice messages, avatars and cover photos.',
  },
  maxMessageLength: { label: 'Max Message Length (characters)', min: 1, max: 20000 },
  maxRoomMembers: { label: 'Max Room Members', min: 2, max: 100000 },
  maxRoomsPerUser: {
    label: 'Max Groups & Channels Per User',
    min: 1,
    max: 100000,
    hint: 'Groups and channels a user can create. Archived or deleted ones and direct messages do not count.',
  },
  messageRetentionDays: {
    label: 'Message Retention (days)',
    min: 0,
    max: 36500,
    optional: true,
    hint: 'Messages older than this are deleted daily. 0 or empty keeps messages forever.',
  },
  messageEditTimeLimitMinutes: { label: 'Edit Time Limit (minutes)', min: 1, max: 10080 },
  messageWithdrawTimeLimitMinutes: {
    label: 'Delete-for-Everyone Time Limit (minutes)',
    min: 1,
    max: 10080,
  },
  inactiveThresholdDays: {
    label: 'Inactive Threshold (days)',
    min: 1,
    max: 3650,
    hint: 'A group or channel with no message for this many days counts as inactive.',
  },
  summaryIntervalMinutes: {
    label: 'Summary Interval (minutes)',
    min: 5,
    max: 1440,
    hint: 'A room is summarized at most this often, when it has enough new messages.',
  },
  summaryMinNewMessages: {
    label: 'Min New Messages',
    min: 1,
    max: 1000,
    hint: 'New messages a room needs before a scheduled summary runs.',
  },
  summaryMaxMessagesPerSegment: {
    label: 'Max Messages per Summary',
    min: 20,
    max: 1000,
    hint: 'A longer backlog is split into several summaries.',
  },
  summaryMaxRoomsPerRun: {
    label: 'Max Rooms per Run',
    min: 1,
    max: 1000,
    hint: 'Rooms queued per minute at most; protects the LLM from bursts.',
  },
  summaryRetentionDays: {
    label: 'Summary Retention (days)',
    min: 1,
    max: 3650,
    hint: 'Summaries are deleted daily after this many days, and never outlive the messages they describe.',
  },
  summaryManualPerHour: {
    label: 'Per User per Hour',
    min: 0,
    max: 100,
    hint: '0 hides the "Summarize now" button.',
  },
  summaryManualPerDay: { label: 'Per User per Day', min: 0, max: 100 },
  summaryRoomCooldownMinutes: {
    label: 'Room Cooldown (minutes)',
    min: 0,
    max: 120,
    hint: 'Time after a summary before anyone can summarize the same room again.',
  },
  summaryManualMinNewMessages: {
    label: 'Min New Messages',
    min: 1,
    max: 1000,
    hint: 'With fewer new messages the room is reported as up to date and no request is used.',
  },
  summaryMaxQueuedManual: {
    label: 'Max Waiting Requests',
    min: 1,
    max: 500,
    hint: 'Across the server; above this, "Summarize now" asks users to try again shortly.',
  },
};

const DEFAULT_SUMMARY_LANGUAGE: SummaryLanguage = 'en';

interface FormState {
  serverName: string;
  numbers: Record<NumberField, string>;
  autoArchiveInactiveRooms: boolean;
  summaryEnabled: boolean;
  summaryLanguage: SummaryLanguage;
}

/** Highest upload size that can take effect: the server's multipart limit, within the setting's own range. */
function uploadCapMB(settings: ServerSettings | null | undefined): number {
  const cap = settings?.uploadSizeCapMB;
  return cap && cap > 0 ? Math.min(cap, MAX_UPLOAD_SETTING_MB) : MAX_UPLOAD_SETTING_MB;
}

function toForm(settings: ServerSettings): FormState {
  const numbers = {} as Record<NumberField, string>;
  (Object.keys(NUMBER_FIELDS) as NumberField[]).forEach((field) => {
    const value = settings[field];
    numbers[field] = value === null || value === undefined ? '' : String(value);
  });
  return {
    serverName: settings.serverName ?? '',
    numbers,
    autoArchiveInactiveRooms: settings.autoArchiveInactiveRooms,
    summaryEnabled: settings.summaryEnabled ?? false,
    summaryLanguage: settings.summaryLanguage ?? DEFAULT_SUMMARY_LANGUAGE,
  };
}

function validate(form: FormState, maxUploadMB: number): Partial<Record<NumberField | 'serverName', string>> {
  const errors: Partial<Record<NumberField | 'serverName', string>> = {};
  if (!form.serverName.trim()) {
    errors.serverName = 'Server name is required';
  } else if (form.serverName.length > 255) {
    errors.serverName = 'At most 255 characters';
  }
  (Object.entries(NUMBER_FIELDS) as [NumberField, NumberFieldSpec][]).forEach(([field, spec]) => {
    const raw = form.numbers[field].trim();
    if (raw === '') {
      if (!spec.optional) errors[field] = 'Required';
      return;
    }
    if (!/^\d+$/.test(raw)) {
      errors[field] = 'Enter a whole number';
      return;
    }
    const value = Number(raw);
    const max = field === 'maxFileUploadSizeMB' ? maxUploadMB : spec.max;
    if (value < spec.min || value > max) {
      errors[field] = `Must be between ${spec.min} and ${max.toLocaleString()}`;
    }
  });
  if (!errors.summaryManualPerHour && !errors.summaryManualPerDay
      && Number(form.numbers.summaryManualPerDay) < Number(form.numbers.summaryManualPerHour)) {
    errors.summaryManualPerDay = 'Must be at least the hourly limit';
  }
  return errors;
}

/** Only called when validate() found no errors, so every required number parses. */
function toSettings(form: FormState): ServerSettings {
  const num = (field: NumberField) => Number(form.numbers[field].trim());
  const retention = form.numbers.messageRetentionDays.trim();
  return {
    serverName: form.serverName.trim(),
    maxFileUploadSizeMB: num('maxFileUploadSizeMB'),
    maxMessageLength: num('maxMessageLength'),
    maxRoomMembers: num('maxRoomMembers'),
    maxRoomsPerUser: num('maxRoomsPerUser'),
    messageRetentionDays: retention === '' ? 0 : Number(retention),
    messageEditTimeLimitMinutes: num('messageEditTimeLimitMinutes'),
    messageWithdrawTimeLimitMinutes: num('messageWithdrawTimeLimitMinutes'),
    autoArchiveInactiveRooms: form.autoArchiveInactiveRooms,
    inactiveThresholdDays: num('inactiveThresholdDays'),
    summaryEnabled: form.summaryEnabled,
    summaryLanguage: form.summaryLanguage,
    summaryIntervalMinutes: num('summaryIntervalMinutes'),
    summaryMinNewMessages: num('summaryMinNewMessages'),
    summaryMaxMessagesPerSegment: num('summaryMaxMessagesPerSegment'),
    summaryMaxRoomsPerRun: num('summaryMaxRoomsPerRun'),
    summaryRetentionDays: num('summaryRetentionDays'),
    summaryManualPerHour: num('summaryManualPerHour'),
    summaryManualPerDay: num('summaryManualPerDay'),
    summaryRoomCooldownMinutes: num('summaryRoomCooldownMinutes'),
    summaryManualMinNewMessages: num('summaryManualMinNewMessages'),
    summaryMaxQueuedManual: num('summaryMaxQueuedManual'),
  };
}

const inputClass =
  'w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-white text-gray-900';

function Toggle({
  checked,
  onChange,
  label,
  disabled,
  title,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      disabled={disabled}
      title={title}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? 'bg-blue-600' : 'bg-gray-300'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export default function ServerConfiguration() {
  const { showToast } = useToast();
  const { data: settings, isLoading, error, update } = useServerSettings();
  const [form, setForm] = useState<FormState | null>(null);
  const [loadedFrom, setLoadedFrom] = useState<ServerSettings | null>(null);
  const [hasChanges, setHasChanges] = useState(false);

  // (Re)initialise the form when fresh settings arrive and nothing is being edited
  if (settings && settings !== loadedFrom && !hasChanges) {
    setLoadedFrom(settings);
    setForm(toForm(settings));
  }

  const maxUploadMB = uploadCapMB(settings);
  const llmConfigured = settings?.llmConfigured ?? false;
  const errors = form ? validate(form, maxUploadMB) : {};
  const hasErrors = Object.keys(errors).length > 0;

  const edit = (patch: Partial<FormState>) => {
    if (!form) return;
    setForm({ ...form, ...patch });
    setHasChanges(true);
  };

  const editNumber = (field: NumberField, value: string) => {
    if (!form) return;
    edit({ numbers: { ...form.numbers, [field]: value } });
  };

  const handleSave = () => {
    if (!form || hasErrors) return;
    update.mutate(toSettings(form), {
      onSuccess: (updated) => {
        setHasChanges(false);
        setLoadedFrom(updated);
        setForm(toForm(updated));
        showToast('success', 'Server settings saved');
      },
      onError: (err) => {
        showToast('error', getServerErrorMessage(err) || 'Failed to save server settings');
      },
    });
  };

  const handleReset = () => {
    if (settings) {
      setForm(toForm(settings));
      setHasChanges(false);
    }
  };

  if (error && !settings) {
    return (
      <div className="p-6 text-sm text-red-700">
        Could not load the server settings. {getServerErrorMessage(error) || 'Check that the backend is running and try again.'}
      </div>
    );
  }

  if (isLoading || !form) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-64 bg-gray-100 rounded-lg"></div>
          <div className="h-64 bg-gray-100 rounded-lg"></div>
        </div>
      </div>
    );
  }

  const effectiveUploadHint = () => {
    const raw = Number(form.numbers.maxFileUploadSizeMB.trim());
    const cap = settings?.uploadSizeCapMB;
    const capText = cap && cap > 0 ? `${cap.toLocaleString()} MB` : 'unlimited';
    const effective = Number.isFinite(raw) && raw > 0 && cap && cap > 0 ? Math.min(raw, cap) : raw;
    return `Effective limit: ${effective.toLocaleString()} MB (server upload limit: ${capText}). ${NUMBER_FIELDS.maxFileUploadSizeMB.hint}`;
  };

  const renderNumber = (field: NumberField) => {
    const spec = NUMBER_FIELDS[field];
    const fieldError = errors[field];
    const max = field === 'maxFileUploadSizeMB' ? maxUploadMB : spec.max;
    const hint = field === 'maxFileUploadSizeMB' ? effectiveUploadHint() : spec.hint;
    return (
      <div key={field}>
        <label htmlFor={field} className="block text-sm font-medium text-gray-900 mb-2">
          {spec.label}
        </label>
        <input
          id={field}
          type="number"
          inputMode="numeric"
          min={spec.min}
          max={max}
          step={1}
          value={form.numbers[field]}
          placeholder={spec.optional ? 'Keep forever' : undefined}
          onChange={(e) => editNumber(field, e.target.value)}
          aria-invalid={fieldError ? true : undefined}
          className={`${inputClass} ${fieldError ? 'border-red-400' : 'border-gray-200'}`}
        />
        {fieldError ? (
          <p className="mt-1 text-xs text-red-600">{fieldError}</p>
        ) : (
          hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Server Configuration</h2>
          <p className="text-sm text-gray-600 mt-1">
            Limits enforced by the chat server. Changes need no restart: open chat clients receive them at once,
            and every server node enforces them within 30 seconds.
          </p>
        </div>
        {hasChanges && (
          <div className="flex gap-2 shrink-0">
            <button
              onClick={handleReset}
              disabled={update.isPending}
              className="px-3 py-1.5 text-sm font-medium text-gray-700 hover:text-gray-900 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              <ArrowReset24Regular className="w-4 h-4" />
              Reset
            </button>
            <button
              onClick={handleSave}
              disabled={update.isPending || hasErrors}
              title={hasErrors ? 'Fix the highlighted fields first' : undefined}
              className="px-3 py-1.5 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              <Save24Regular className="w-4 h-4" />
              {update.isPending ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        )}
      </div>

      {/* Basic Settings */}
      <div className="bg-white border border-gray-200 rounded-lg">
        <div className="px-6 py-4 border-b border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900">Basic Settings</h3>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label htmlFor="serverName" className="block text-sm font-medium text-gray-700 mb-2">
              Server Name
            </label>
            <input
              id="serverName"
              type="text"
              value={form.serverName}
              onChange={(e) => edit({ serverName: e.target.value })}
              className={`${inputClass} ${errors.serverName ? 'border-red-400' : 'border-gray-300'}`}
            />
            {errors.serverName ? (
              <p className="mt-1 text-xs text-red-600">{errors.serverName}</p>
            ) : (
              <p className="mt-1 text-xs text-gray-500">
                Product name shown in the browser tab and the admin sidebar of both apps, and in chat notifications.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Message & Upload Limits */}
      <div className="bg-white border border-gray-200 rounded-lg">
        <div className="px-6 py-4 border-b border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900">Messages & Uploads</h3>
        </div>
        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {renderNumber('maxFileUploadSizeMB')}
          {renderNumber('maxMessageLength')}
          {renderNumber('messageEditTimeLimitMinutes')}
          {renderNumber('messageWithdrawTimeLimitMinutes')}
          {renderNumber('messageRetentionDays')}
        </div>
      </div>

      {/* Room Settings */}
      <div className="bg-white border border-gray-200 rounded-lg">
        <div className="px-6 py-4 border-b border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900">Rooms</h3>
        </div>
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {renderNumber('maxRoomMembers')}
            {renderNumber('maxRoomsPerUser')}
            {renderNumber('inactiveThresholdDays')}
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="font-medium text-sm text-gray-900">Auto-Archive Inactive Rooms</div>
                <div className="text-xs text-gray-600 mt-0.5">
                  A daily job (03:30 UTC) archives groups and channels that reached the inactive threshold.
                  Direct conversations are never archived.
                </div>
              </div>
              <Toggle
                label="Auto-archive inactive rooms"
                checked={form.autoArchiveInactiveRooms}
                onChange={() => edit({ autoArchiveInactiveRooms: !form.autoArchiveInactiveRooms })}
              />
            </div>
          </div>
        </div>
      </div>

      <RoomSummarySettings
        enabled={form.summaryEnabled}
        language={form.summaryLanguage}
        llmConfigured={llmConfigured}
        onLanguageChange={(summaryLanguage) => edit({ summaryLanguage })}
        renderNumber={(field) => renderNumber(field as NumberField)}
        toggle={
          <Toggle
            label="Enable room summaries"
            checked={form.summaryEnabled}
            // Turning off always works; turning on needs an LLM
            disabled={!llmConfigured && !form.summaryEnabled}
            title={!llmConfigured && !form.summaryEnabled ? 'LLM not configured' : undefined}
            onChange={() => edit({ summaryEnabled: !form.summaryEnabled })}
          />
        }
      />
    </div>
  );
}
