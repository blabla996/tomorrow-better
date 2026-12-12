import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { capitalize, formatMonthShort, todayISO } from '../../lib/dates';
import { BigButton } from './BigButton';
import { ChoiceList } from './ChoiceList';

interface Props {
  onPick: (isoDate: string) => void;
  /** How many years back can be chosen (default 5). */
  yearsBack?: number;
  allowFuture?: boolean;
}

/**
 * Accessible date picker in 3 steps (year → month → day) with big buttons.
 * A 7-column calendar would make the targets smaller than 3.5rem on a phone.
 */
export function DatePicker({ onPick, yearsBack = 5, allowFuture = false }: Props) {
  const { t } = useTranslation();
  const today = todayISO();
  const currentYear = Number(today.slice(0, 4));
  const [year, setYear] = useState<number | null>(null);
  const [month, setMonth] = useState<number | null>(null);

  const isAfterToday = (y: number, m: number, d: number) =>
    !allowFuture && `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` > today;

  if (year === null) {
    const years = Array.from({ length: yearsBack + 1 }, (_, i) => currentYear - i);
    if (allowFuture) years.unshift(currentYear + 1);
    return (
      <ChoiceList
        label={t('datePicker.year')}
        layout="grid"
        options={years.map((y) => ({ value: y, label: String(y) }))}
        onSelect={setYear}
      />
    );
  }

  if (month === null) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-lg font-bold">{t('datePicker.monthOf', { year })}</p>
        <div role="group" aria-label={t('datePicker.month')} className="grid grid-cols-3 gap-4">
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
            <BigButton
              key={m}
              disabled={isAfterToday(year, m, 1)}
              onClick={() => setMonth(m)}
              align="center"
            >
              {capitalize(formatMonthShort(`${year}-${String(m).padStart(2, '0')}`))}
            </BigButton>
          ))}
        </div>
        <BigButton variant="secondary" onClick={() => setYear(null)}>
          {t('datePicker.changeYear')}
        </BigButton>
      </div>
    );
  }

  const daysInMonth = new Date(year, month, 0).getDate();
  return (
    <div className="flex flex-col gap-4">
      <p className="text-lg font-bold">
        {capitalize(formatMonthShort(`${year}-${String(month).padStart(2, '0')}`))} {year}
      </p>
      <div role="group" aria-label={t('datePicker.day')} className="grid grid-cols-4 gap-4">
        {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => (
          <BigButton
            key={d}
            disabled={isAfterToday(year, month, d)}
            onClick={() =>
              onPick(`${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
            }
            align="center"
            className="px-0"
          >
            {d}
          </BigButton>
        ))}
      </div>
      <BigButton variant="secondary" onClick={() => setMonth(null)}>
        {t('datePicker.changeMonth')}
      </BigButton>
    </div>
  );
}
