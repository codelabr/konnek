import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { getIntlLocale } from '../../i18n';

interface DateSeparatorProps {
  date: Date;
}

export function DateSeparator({ date }: DateSeparatorProps) {
  const { t, i18n } = useTranslation();

  const label = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const messageDate = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate()
    );

    if (messageDate.getTime() === today.getTime()) {
      return t('dateSeparator.today');
    }

    if (messageDate.getTime() === yesterday.getTime()) {
      return t('dateSeparator.yesterday');
    }

    // Format as localized date
    return date.toLocaleDateString(getIntlLocale(i18n.language), {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }, [date, t, i18n.language]);

  return (
    <div className="flex items-center gap-3 my-4 select-none">
      <div className="flex-1 h-px bg-gray-200" />
      <span className="text-xs text-gray-500 bg-gray-100 border border-gray-200 px-3 py-1 rounded-full whitespace-nowrap">
        {label}
      </span>
      <div className="flex-1 h-px bg-gray-200" />
    </div>
  );
}
