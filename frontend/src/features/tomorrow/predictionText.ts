import type { TFunction } from 'i18next';

import { addDays, toISODate, todayISO } from '../../lib/dates';
import type { Prediction, PredictionReason, WearableReading } from '../../lib/types';

/**
 * We only show a risk level when something supports it: data from today (wristband or
 * check-in) or a factor tomorrow that the user is sensitive to. Otherwise "low" would be
 * a guess.
 */
export function hasEstimate(p: Prediction): boolean {
  return p.has_today_data || p.reasons.some((r) => r.code === 'factor_sensitive');
}

const timeFormat = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });

/** "hoy a las 08:21" / "ayer a las 21:43" for a wristband reading. */
export function readingWhen(t: TFunction, at: string): string {
  const date = new Date(at);
  const time = timeFormat.format(date);
  const day = toISODate(date);
  if (day === todayISO()) return t('wearable.when.today', { time });
  if (day === addDays(todayISO(), -1)) return t('wearable.when.yesterday', { time });
  return time;
}

/** 6 of 8 -> 75 (whole percent). */
export function percentOf(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

export function readingText(t: TFunction, reading: WearableReading, key: string): string {
  return t(key, {
    band: t(`prediction.band.${reading.band}`),
    estimate: reading.estimate.toLocaleString('es-ES', { maximumFractionDigits: 1 }),
    when: readingWhen(t, reading.at),
  });
}

/** One sentence per reason, in clear, associative language (CLAUDE.md §5). */
export function reasonText(t: TFunction, reason: PredictionReason): string {
  switch (reason.code) {
    case 'wearable_today':
      return readingText(t, reason.params, 'prediction.reason.wearable_today');
    case 'checkin_today':
      return t('prediction.reason.checkin_today', {
        label: t(`checkin.q.fatigue.options.${reason.params.fatigue}`),
      });
    case 'checkin_minimal':
      return t('prediction.reason.checkin_minimal');
    case 'no_today_data':
      return t('prediction.reason.no_today_data');
    case 'factor_sensitive': {
      const { factor, value, hits, total } = reason.params;
      const fact = t(`prediction.fact.${factor}`, { value });
      return `${fact} ${t(`prediction.pattern.${factor}`, { percent: percentOf(hits, total) })}`;
    }
    case 'factor_no_effect':
    case 'factor_unknown': {
      const { factor, value } = reason.params;
      const fact = t(`prediction.fact.${factor}`, { value });
      const tail = reason.code === 'factor_no_effect' ? 'noEffect' : 'unknown';
      return `${fact} ${t(`prediction.reason.${tail}`)}`;
    }
  }
}
