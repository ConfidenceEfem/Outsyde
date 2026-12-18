const TZ = 'Africa/Lagos';

const dayParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** "YYYY-MM-DD" for the given instant, in Nigerian time (WAT, UTC+1) */
export function lagosDayKey(date: Date): string {
  const p = Object.fromEntries(dayParts.formatToParts(date).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

function keyToUtc(key: string): Date {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDays(key: string, n: number): string {
  const d = keyToUtc(key);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 0 = Sunday ... 6 = Saturday */
export function weekday(key: string): number {
  return keyToUtc(key).getUTCDay();
}

/** The nightlife weekend: Friday to Sunday. Returns the current or next one. */
export function weekendRange(todayKey: string): { start: string; end: string } {
  const dow = weekday(todayKey);
  const start = dow === 5 || dow === 6 || dow === 0 ? todayKey : addDays(todayKey, 5 - dow);
  const end = dow === 0 ? todayKey : addDays(todayKey, (7 - dow) % 7);
  return { start, end };
}

const stubFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

function parts(iso: string) {
  const p = Object.fromEntries(stubFmt.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return p as Record<string, string>;
}

export function formatStubDate(iso: string): string {
  const p = parts(iso);
  const time = p.minute === '00' ? `${p.hour} ${p.dayPeriod?.toUpperCase()}` : `${p.hour}:${p.minute} ${p.dayPeriod?.toUpperCase()}`;
  return `${p.weekday}, ${p.day} ${p.month}, ${time}`;
}

export function stampParts(iso: string): { day: string; month: string } {
  const p = parts(iso);
  return { day: p.day ?? '', month: p.month ?? '' };
}