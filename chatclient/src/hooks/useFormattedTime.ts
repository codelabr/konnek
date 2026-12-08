import { useMemo } from 'react';
import { format } from 'date-fns';
import { useSettingsStore } from '../store/settingsStore';

/**
 * Returns the time format pattern based on user settings
 */
export function useTimeFormatPattern(): { short: string; full: string } {
  const timeFormat = useSettingsStore((state) => state.local.timeFormat);

  return useMemo(() => {
    if (timeFormat === '12h') {
      return {
        short: 'h:mm a', // 2:30 PM
        full: 'PPP h:mm a', // March 17, 2024 2:30 PM
      };
    }
    return {
      short: 'HH:mm', // 14:30
      full: 'PPP HH:mm', // March 17, 2024 14:30
    };
  }, [timeFormat]);
}

/**
 * Hook to format a timestamp according to user's time format preference
 */
export function useFormattedTime(timestamp: string | Date): string {
  const { short } = useTimeFormatPattern();

  return useMemo(() => {
    const date = typeof timestamp === 'string' ? new Date(timestamp) : timestamp;
    return format(date, short);
  }, [timestamp, short]);
}
