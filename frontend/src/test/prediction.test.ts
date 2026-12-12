/** Every prediction reason becomes a clear sentence with its texts in es.json (SPEC §4). */
import { describe, expect, it } from 'vitest';

import i18n from '../i18n';
import { reasonText, readingWhen } from '../features/tomorrow/predictionText';
import { RISK_LEVELS, type FactorCode, type PredictionReason } from '../lib/types';

const t = i18n.t.bind(i18n);
const FACTORS: FactorCode[] = [
  'temp_rise',
  'temp_drop',
  'heat',
  'pressure_drop',
  'intense_activity',
];

/** i18next returns the key itself when a text is missing. */
function expectTranslated(text: string) {
  expect(text).not.toMatch(/prediction\.|checkin\./);
  expect(text).not.toMatch(/\{\{|\}\}/);
}

describe('prediction texts', () => {
  it('explains a factor the user is sensitive to, with the counts', () => {
    const text = reasonText(t, {
      code: 'factor_sensitive',
      params: { factor: 'temp_rise', value: 8, hits: 6, total: 8, other_hits: 9, other_total: 50 },
    });
    expect(text).toBe(
      'Mañana sube 8 °C. Cuando sube así, sueles tener más fatiga (el 75 % de las veces).',
    );
  });

  it('has texts for every factor and every reason', () => {
    const reasons: PredictionReason[] = [
      { code: 'checkin_today', params: { fatigue: 3 } },
      { code: 'checkin_minimal', params: {} },
      { code: 'no_today_data', params: {} },
      {
        code: 'wearable_today',
        params: { at: new Date().toISOString(), estimate: 4.9, band: 'medium' },
      },
    ];
    for (const factor of FACTORS) {
      reasons.push(
        {
          code: 'factor_sensitive',
          params: { factor, value: 7, hits: 6, total: 8, other_hits: 9, other_total: 50 },
        },
        { code: 'factor_no_effect', params: { factor, value: 7 } },
        { code: 'factor_unknown', params: { factor, value: 7 } },
      );
      expectTranslated(t(`prediction.factorLabel.${factor}`));
    }
    for (const reason of reasons) expectTranslated(reasonText(t, reason));
    for (const level of RISK_LEVELS) {
      expectTranslated(t(`prediction.level.${level}`));
      expectTranslated(t(`prediction.levelShort.${level}`));
      expectTranslated(t(`prediction.band.${level}`));
    }
  });

  it('uses the check-in label and a decimal comma', () => {
    expect(reasonText(t, { code: 'checkin_today', params: { fatigue: 3 } })).toBe(
      'Hoy has marcado fatiga «Mucha».',
    );
    const now = new Date();
    const text = reasonText(t, {
      code: 'wearable_today',
      params: { at: now.toISOString(), estimate: 4.9, band: 'medium' },
    });
    expect(text).toBe('Tu pulsera hoy: fatiga moderada (4,9 de 10).');
  });

  it('says "ayer" for a reading from yesterday', () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    expect(readingWhen(t, yesterday.toISOString())).toMatch(/^ayer a las \d\d:\d\d$/);
  });
});
