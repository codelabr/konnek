/** `YYYY-MM-DD` from a date input → UTC ISO instant of local midnight, `dayOffset` days later */
export function localDayStartIso(date: string, dayOffset = 0): string | undefined {
  const [year, month, day] = date.split('-').map(Number);
  if (!year || !month || !day) return undefined;
  return new Date(year, month - 1, day + dayOffset).toISOString();
}
