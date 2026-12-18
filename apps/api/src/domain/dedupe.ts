const dayFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Lagos',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function lagosDay(date: Date): string {
  const p = Object.fromEntries(dayFormat.formatToParts(date).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Two listings of the same event get the same key, however the title is
 * capitalized or punctuated: title + day (Nigerian time) + venue.
 */
export function makeDedupeKey(input: { title: string; startsAt: Date; venue: string }): string {
  return `${normalize(input.title)}|${lagosDay(input.startsAt)}|${normalize(input.venue)}`;
}