import { useTranslation } from 'react-i18next';

import { ChoiceList } from '../../components/ui/ChoiceList';
import { addDays, capitalize, formatShort, todayISO } from '../../lib/dates';

/** Big buttons for today and the next days (no calendar widget). */
export function DayGrid({
  label,
  selected,
  onSelect,
  days = 8,
  exclude,
}: {
  label: string;
  selected?: string | null;
  onSelect: (iso: string) => void;
  days?: number;
  exclude?: string;
}) {
  const { t } = useTranslation();
  const today = todayISO();
  const options = Array.from({ length: days }, (_, i) => addDays(today, i))
    .filter((day) => day !== exclude)
    .map((day) => ({
      value: day,
      label:
        day === today
          ? t('agenda.todayShort')
          : day === addDays(today, 1)
            ? t('agenda.tomorrowShort')
            : capitalize(formatShort(day)),
    }));
  return (
    <ChoiceList
      label={label}
      layout="grid"
      options={options}
      selected={selected}
      onSelect={onSelect}
    />
  );
}
