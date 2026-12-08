import type { AnalyticsOverview, UserAnalytics } from '@/types';
import type { DateRange } from './analyticsService';

type Cell = string | number | null | undefined;

/** Quotes when needed and neutralises spreadsheet formulas (room and user names are user-controlled). */
function csvCell(value: Cell): string {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csvRows(rows: Cell[][]): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

function localDate(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function localDateTime(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${localDate(iso)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Last local day covered by the range (its end is exclusive). */
function lastLocalDay(range: DateRange): string {
  return localDate(new Date(new Date(range.to).getTime() - 1).toISOString());
}

export function analyticsCsvFilename(range: DateRange): string {
  return `konnek-analytics_${localDate(range.from)}_to_${lastLocalDay(range)}.csv`;
}

/** CSV of the current range: overview metrics, daily message counts, top rooms and top users. */
export function buildAnalyticsCsv(range: DateRange, overview: AnalyticsOverview, users: UserAnalytics): string {
  const sections: Cell[][][] = [
    [
      ['Konnek analytics'],
      ['From (local time)', localDateTime(range.from)],
      ['To (local time, exclusive)', localDateTime(range.to)],
      ['Time zone', range.tz],
      ['From (UTC)', range.from],
      ['To (UTC)', range.to],
    ],
    [
      ['Overview'],
      ['Metric', 'Value'],
      ['Total users', overview.totalUsers],
      ['New users', users.newUsers],
      ['Active users (sent a message)', users.activeUsers],
      ['Messages', overview.totalMessages],
      ['Message growth vs previous period (%)', Number(overview.messageGrowth.toFixed(1))],
      ['Active rooms', overview.activeRooms],
      ['Storage used (bytes)', overview.totalStorage],
    ],
    [
      ['Daily messages'],
      ['Date', 'Messages'],
      ...Object.entries(overview.messageTimeline).map(([day, count]): Cell[] => [day, count]),
    ],
    [
      ['Top rooms'],
      ['Rank', 'Room', 'Type', 'Messages'],
      ...overview.topRooms.map((room, index): Cell[] => [
        index + 1,
        room.roomName,
        room.roomType ?? '',
        room.messageCount,
      ]),
    ],
    [
      ['Top users'],
      ['Rank', 'Display name', 'Username', 'Messages'],
      ...users.topContributors.map((user, index): Cell[] => [
        index + 1,
        user.displayName,
        user.username,
        user.messageCount,
      ]),
    ],
  ];
  return sections.map(csvRows).join('\r\n\r\n') + '\r\n';
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  // BOM so spreadsheet apps read the file as UTF-8 (names, the ↔ in direct rooms)
  const blob = new Blob(['﻿', content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
