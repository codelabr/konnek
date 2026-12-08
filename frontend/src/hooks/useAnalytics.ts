import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { analyticsService, type DateRange } from '@/services/analyticsService';
import { localDayStartIso } from '@/utils/dates';

const ANALYTICS_KEY = ['analytics'] as const;

export type AnalyticsPreset = '7days' | '30days' | '90days';

const PRESET_DAYS: Record<AnalyticsPreset, number> = {
  '7days': 7,
  '30days': 30,
  '90days': 90,
};

const MINUTE_MS = 60_000;

function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

/**
 * The last N days up to now, with "now" rounded down to the minute: computed once when the preset is
 * selected, so every tab and the KPI cards share one query key (and cache entry) for the selection.
 */
export function presetRange(preset: AnalyticsPreset, now: number = Date.now()): DateRange {
  const to = new Date(Math.floor(now / MINUTE_MS) * MINUTE_MS);
  const from = new Date(to);
  from.setDate(from.getDate() - PRESET_DAYS[preset]);
  return { from: from.toISOString(), to: to.toISOString(), tz: browserTimeZone() };
}

/** Whole local days from `fromDay` to `toDay` (inclusive, `YYYY-MM-DD`); null while incomplete or inverted. */
export function customRange(fromDay: string, toDay: string): DateRange | null {
  const from = fromDay ? localDayStartIso(fromDay) : undefined;
  const to = toDay ? localDayStartIso(toDay, 1) : undefined;
  if (!from || !to || from >= to) {
    return null;
  }
  return { from, to, tz: browserTimeZone() };
}

// A range covers whole minutes, so its data is not refetched when switching back to a tab within a minute
const ANALYTICS_STALE_TIME_MS = 60_000;

export const analyticsQueries = {
  overview: (range: DateRange) =>
    queryOptions({
      queryKey: [...ANALYTICS_KEY, 'overview', range],
      queryFn: () => analyticsService.getOverview(range),
      staleTime: ANALYTICS_STALE_TIME_MS,
    }),
  users: (range: DateRange) =>
    queryOptions({
      queryKey: [...ANALYTICS_KEY, 'users', range],
      queryFn: () => analyticsService.getUserAnalytics(range),
      staleTime: ANALYTICS_STALE_TIME_MS,
    }),
  messages: (range: DateRange) =>
    queryOptions({
      queryKey: [...ANALYTICS_KEY, 'messages', range],
      queryFn: () => analyticsService.getMessageAnalytics(range),
      staleTime: ANALYTICS_STALE_TIME_MS,
    }),
  rooms: (range: DateRange) =>
    queryOptions({
      queryKey: [...ANALYTICS_KEY, 'rooms', range],
      queryFn: () => analyticsService.getRoomAnalytics(range),
      staleTime: ANALYTICS_STALE_TIME_MS,
    }),
  media: (range: DateRange) =>
    queryOptions({
      queryKey: [...ANALYTICS_KEY, 'media', range],
      queryFn: () => analyticsService.getMediaAnalytics(range),
      staleTime: ANALYTICS_STALE_TIME_MS,
    }),
};

// A range change keeps showing the previous range's data until the new one arrives
export const useAnalyticsOverview = (range: DateRange) =>
  useQuery({ ...analyticsQueries.overview(range), placeholderData: keepPreviousData });
export const useUserAnalytics = (range: DateRange) =>
  useQuery({ ...analyticsQueries.users(range), placeholderData: keepPreviousData });
export const useMessageAnalytics = (range: DateRange) =>
  useQuery({ ...analyticsQueries.messages(range), placeholderData: keepPreviousData });
export const useRoomAnalytics = (range: DateRange) =>
  useQuery({ ...analyticsQueries.rooms(range), placeholderData: keepPreviousData });
export const useMediaAnalytics = (range: DateRange) =>
  useQuery({ ...analyticsQueries.media(range), placeholderData: keepPreviousData });

/** `YYYY-MM-DD` (a local day from the API) → short label, without the UTC shift of `new Date('YYYY-MM-DD')`. */
export function formatLocalDay(day: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) {
  const [year, month, date] = day.split('-').map(Number);
  if (!year || !month || !date) return day;
  return new Date(year, month - 1, date).toLocaleDateString(undefined, options);
}
