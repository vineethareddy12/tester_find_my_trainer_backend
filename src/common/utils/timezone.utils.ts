import { DayOfWeek } from '@prisma/client';

export function isValidIanaTimeZone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function getTimeZoneShortLabel(timeZone: string, referenceDate = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'short',
    }).formatToParts(referenceDate);
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value;
    return tzPart || timeZone;
  } catch {
    return timeZone;
  }
}

const DAY_INDEX_TO_ENUM: DayOfWeek[] = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

export function getDayOfWeekFromUtcDateStr(dateStr: string): DayOfWeek {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
  return DAY_INDEX_TO_ENUM[utcDate.getUTCDay()];
}

export function formatUtcDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function parseUtcDateOnly(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
}

export function parseTimeToMinutes(hhmm: string): number {
  const [hours, minutes] = hhmm.split(':').map(Number);
  return hours * 60 + minutes;
}

export function minutesToHHmm(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * Converts a local wall-clock date ("YYYY-MM-DD") and time ("HH:mm") in the given
 * IANA timezone into an exact UTC Date instant using iterative Intl offset resolution.
 */
export function localDateTimeToUtc(dateStr: string, timeStr: string, timeZone: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hour, minute] = timeStr.split(':').map(Number);
  const targetAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);

  let guessMs = targetAsUtcMs;
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  for (let i = 0; i < 3; i += 1) {
    const parts = formatter.formatToParts(new Date(guessMs));
    const lookup = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    const renderedHour = lookup.hour === '24' ? 0 : Number(lookup.hour);
    const renderedMs = Date.UTC(
      Number(lookup.year),
      Number(lookup.month) - 1,
      Number(lookup.day),
      renderedHour,
      Number(lookup.minute),
      Number(lookup.second),
      0,
    );
    const diff = targetAsUtcMs - renderedMs;
    if (diff === 0) break;
    guessMs += diff;
  }

  return new Date(guessMs);
}
