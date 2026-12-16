import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import type { UserSettings } from '../../api/settingsApi';

type SummaryKey = 'summaryEnabled' | 'summaryDirect' | 'summaryGroup' | 'summaryChannel';
const TYPE_KEYS: { key: Exclude<SummaryKey, 'summaryEnabled'>; labelKey: string }[] = [
  { key: 'summaryDirect', labelKey: 'settings.summaries.direct' },
  { key: 'summaryGroup', labelKey: 'settings.summaries.group' },
  { key: 'summaryChannel', labelKey: 'settings.summaries.channel' },
];

interface SummarySettingsProps {
  settings: UserSettings;
  onChange: (key: SummaryKey, value: boolean) => void;
  renderToggle: (label: string, description: string | null, checked: boolean, onChange: (v: boolean) => void) => React.ReactNode;
}

/** Settings → Summaries: the user's own switch and which types of room it covers. */
export function SummarySettings({ settings, onChange, renderToggle }: SummarySettingsProps) {
  const { t } = useTranslation();
  const allTypes = settings.summaryDirect && settings.summaryGroup && settings.summaryChannel;
  // "Only these rooms" stays selected while the user edits the checkboxes, even if all three end up checked
  const [onlySelected, setOnlySelected] = useState(!allTypes);
  const mode = onlySelected ? 'only' : 'all';
  const noneChecked = !settings.summaryDirect && !settings.summaryGroup && !settings.summaryChannel;

  const chooseAll = () => {
    setOnlySelected(false);
    TYPE_KEYS.forEach(({ key }) => onChange(key, true));
  };

  return (
    <div>
      <h3 className="text-lg font-semibold text-gray-800 mb-4">{t('settings.categories.summaries')}</h3>
      {renderToggle(
        t('settings.summaries.enable'),
        t('settings.summaries.enableDescription'),
        settings.summaryEnabled,
        (v) => onChange('summaryEnabled', v)
      )}

      <fieldset
        disabled={!settings.summaryEnabled}
        className={clsx('py-3 border-b border-gray-100', !settings.summaryEnabled && 'opacity-50')}
      >
        <legend className="text-sm font-medium text-gray-700 mb-2">{t('settings.summaries.rooms')}</legend>
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
            <input
              type="radio"
              name="summary-scope"
              checked={mode === 'all'}
              onChange={chooseAll}
              className="accent-brand-600"
            />
            {t('settings.summaries.roomsAll')}
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
            <input
              type="radio"
              name="summary-scope"
              checked={mode === 'only'}
              onChange={() => setOnlySelected(true)}
              className="accent-brand-600"
            />
            {t('settings.summaries.roomsOnly')}
          </label>
          {mode === 'only' && (
            <div className="pl-6 space-y-2">
              {TYPE_KEYS.map(({ key, labelKey }) => (
                <label key={key} className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings[key]}
                    onChange={(e) => onChange(key, e.target.checked)}
                    className="accent-brand-600"
                  />
                  {t(labelKey)}
                </label>
              ))}
              {noneChecked && settings.summaryEnabled && (
                <p className="text-xs text-amber-600">{t('settings.summaries.chooseOne')}</p>
              )}
            </div>
          )}
        </div>
      </fieldset>

      <p className="text-xs text-gray-500 mt-3">{t('settings.summaries.privacy')}</p>
    </div>
  );
}
