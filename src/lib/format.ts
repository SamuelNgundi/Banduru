/** Shared money + date formatting. All money is stored in integer KES cents. */

const kes = new Intl.NumberFormat('en-KE', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatMoney(cents: number): string {
  return `KSh ${kes.format(cents / 100)}`;
}

export function formatMoneyShort(cents: number): string {
  return formatMoney(cents);
}

function parts(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone,
  }).formatToParts(new Date(iso));
}

function part(iso: string, timeZone: string, type: Intl.DateTimeFormatPartTypes) {
  return parts(iso, timeZone).find((item) => item.type === type)?.value ?? '';
}

/** "Dec 11–13, 2026" when the range sits inside one month, otherwise "Jan 22 – Jan 24, 2027". */
export function formatDateRange(startIso: string, endIso: string, timeZone: string): string {
  const startMonth = part(startIso, timeZone, 'month');
  const endMonth = part(endIso, timeZone, 'month');
  const startDay = part(startIso, timeZone, 'day');
  const endDay = part(endIso, timeZone, 'day');
  const startYear = part(startIso, timeZone, 'year');
  const endYear = part(endIso, timeZone, 'year');

  if (startMonth === endMonth && startYear === endYear) {
    return `${startMonth} ${startDay}–${endDay}, ${startYear}`;
  }
  if (startYear === endYear) {
    return `${startMonth} ${startDay} – ${endMonth} ${endDay}, ${startYear}`;
  }
  return `${startMonth} ${startDay}, ${startYear} – ${endMonth} ${endDay}, ${endYear}`;
}

export function formatDateLong(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone,
  }).format(new Date(iso));
}

export function formatTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }).format(new Date(iso));
}

export function formatDateTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
    timeZoneName: 'short',
  }).format(new Date(iso));
}

/** Value for <input type="datetime-local"> in the venue's timezone. */
export function toDateTimeLocal(iso: string, timeZone: string): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  });
  const map: Record<string, string> = {};
  for (const item of formatter.formatToParts(new Date(iso))) {
    map[item.type] = item.value;
  }
  return `${map.year}-${map.month}-${map.day}T${map.hour === '24' ? '00' : map.hour}:${map.minute}`;
}

/**
 * Convert a datetime-local value (venue wall clock) into an ISO instant.
 * Uses the browser's offset for that wall-clock time and keeps the stored
 * instant unambiguous.
 */
export function fromDateTimeLocal(value: string): string {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString();
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}
