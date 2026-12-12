import { useTranslation } from 'react-i18next';

import { digitsToCents, formatCents } from '../../lib/money';
import { BigButton } from './BigButton';

interface Props {
  value: string;
  onChange: (value: string) => void;
  label: string;
}

const MAX_WHOLE_DIGITS = 6;

/** Own big number pad for amounts (no native keyboard, no pickers). */
export function NumberPad({ value, onChange, label }: Props) {
  const { t } = useTranslation();

  function press(key: string) {
    if (key === 'del') {
      onChange(value.slice(0, -1));
      return;
    }
    if (key === ',') {
      if (!value.includes(',')) onChange((value || '0') + ',');
      return;
    }
    const [whole, decimals] = value.split(',');
    if (decimals !== undefined && decimals.length >= 2) return;
    if (decimals === undefined && whole.length >= MAX_WHOLE_DIGITS) return;
    if (value === '0') {
      onChange(key);
      return;
    }
    onChange(value + key);
  }

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'del'];

  return (
    <div className="flex flex-col gap-4">
      <output
        aria-live="polite"
        aria-label={label}
        className="rounded-2xl border-2 border-border bg-surface p-4 text-center text-4xl font-bold"
      >
        {formatCents(digitsToCents(value))}
      </output>
      <div role="group" aria-label={t('numberPad.label')} className="grid grid-cols-3 gap-4">
        {keys.map((key) => (
          <BigButton
            key={key}
            onClick={() => press(key)}
            aria-label={
              key === 'del' ? t('numberPad.delete') : key === ',' ? t('numberPad.comma') : key
            }
            align="center"
            size="large"
          >
            {key === 'del' ? '⌫' : key}
          </BigButton>
        ))}
      </div>
    </div>
  );
}
