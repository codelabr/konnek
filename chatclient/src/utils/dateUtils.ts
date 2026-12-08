import { format, isToday, isYesterday, isThisWeek, isThisYear } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';

/**
 * Get time format pattern based on preference
 */
function getTimePattern(timeFormat: '12h' | '24h'): string {
  return timeFormat === '12h' ? 'h:mm a' : 'HH:mm';
}

/**
 * Format a lastSeen timestamp into a human-readable string
 *
 * Examples:
 * - Today: "Last seen today at 3:45 PM"
 * - Yesterday: "Last seen yesterday at 10:30 AM"
 * - This week: "Last seen Monday at 2:15 PM"
 * - This year: "Last seen Jan 5 at 9:00 AM"
 * - Older: "Last seen Dec 28, 2024"
 */
export function formatLastSeen(
  lastSeen: string | undefined | null,
  language: string,
  t: (key: string, options?: Record<string, unknown>) => string,
  timeFormat: '12h' | '24h' = '24h'
): string {
  if (!lastSeen) {
    return t('status.offline');
  }

  try {
    const date = new Date(lastSeen);
    const locale = language === 'vi' ? vi : enUS;
    const timePattern = getTimePattern(timeFormat);

    if (isToday(date)) {
      const time = format(date, timePattern, { locale }); // e.g., "3:45 PM" or "15:45"
      return t('status.lastSeenTodayAt', { time });
    }

    if (isYesterday(date)) {
      const time = format(date, timePattern, { locale });
      return t('status.lastSeenYesterdayAt', { time });
    }

    if (isThisWeek(date)) {
      const day = format(date, 'EEEE', { locale }); // e.g., "Monday"
      const time = format(date, timePattern, { locale });
      return t('status.lastSeenDayAt', { day, time });
    }

    if (isThisYear(date)) {
      const dateStr = format(date, 'MMM d', { locale }); // e.g., "Jan 5"
      const time = format(date, timePattern, { locale });
      return t('status.lastSeenDateAt', { date: dateStr, time });
    }

    // Older than this year
    const dateStr = format(date, 'MMM d, yyyy', { locale }); // e.g., "Dec 28, 2024"
    return t('status.lastSeenDate', { date: dateStr });
  } catch {
    return t('status.offline');
  }
}

/**
 * Get status display info (text and color) for a user
 */
export function getStatusDisplay(
  status: 'ONLINE' | 'OFFLINE' | 'AWAY' | undefined,
  lastSeen: string | undefined | null,
  language: string,
  t: (key: string, options?: Record<string, unknown>) => string,
  timeFormat: '12h' | '24h' = '24h'
): { text: string; dotColor: string; textColor: string } {
  switch (status) {
    case 'ONLINE':
      return {
        text: t('status.online'),
        dotColor: 'bg-green-500',
        textColor: 'text-green-600',
      };
    case 'AWAY':
      return {
        text: t('status.away'),
        dotColor: 'bg-yellow-500',
        textColor: 'text-yellow-600',
      };
    case 'OFFLINE':
    default:
      return {
        text: formatLastSeen(lastSeen, language, t, timeFormat),
        dotColor: 'bg-gray-400',
        textColor: 'text-gray-500',
      };
  }
}
