/** Local calendar days as 'YYYY-MM-DD' strings, formatted in Spanish. */

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayISO(): string {
  return toISODate(new Date());
}

/** Parse 'YYYY-MM-DD' as a local date at noon (avoids timezone edge cases). */
export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDays(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function daysBetween(fromISO: string, toISO: string): number {
  return Math.round((parseISODate(toISO).getTime() - parseISODate(fromISO).getTime()) / 86_400_000);
}

const longFormat = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const shortFormat = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric' });
const fullFormat = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const monthFormat = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' });
const monthShortFormat = new Intl.DateTimeFormat('es-ES', { month: 'short' });

/** "domingo, 13 de diciembre" */
export function formatLong(iso: string): string {
  return longFormat.format(parseISODate(iso));
}

/** "dom 13" */
export function formatShort(iso: string): string {
  return shortFormat.format(parseISODate(iso));
}

/** "13 de diciembre de 2026" */
export function formatFull(iso: string): string {
  return fullFormat.format(parseISODate(iso));
}

/** '2026-12' -> "diciembre de 2026" */
export function formatMonth(yearMonth: string): string {
  return monthFormat.format(parseISODate(`${yearMonth}-01`));
}

/** '2026-12' -> "dic" */
export function formatMonthShort(yearMonth: string): string {
  return monthShortFormat.format(parseISODate(`${yearMonth}-01`));
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
