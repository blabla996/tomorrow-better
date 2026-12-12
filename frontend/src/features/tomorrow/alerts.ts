import type { TFunction } from 'i18next';

import type { AlertCode } from '../../lib/types';

/** Weather alerts are plain facts, never health predictions (SPEC §3.4). */
export function alertText(t: TFunction, alert: { code: AlertCode; value: number }): string {
  return t(`weather.alert.${alert.code}`, { value: alert.value });
}
