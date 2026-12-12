import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { BigButton } from '../../components/ui/BigButton';
import { Loading, Page } from '../../components/ui/Page';
import { addDays, capitalize, formatLong, todayISO } from '../../lib/dates';
import { useEvents } from '../../lib/queries';
import { EventList } from './EventList';

const DAYS = 8; // today + 7

/** The app's own agenda: this week, day by day (SPEC §5). */
export function Agenda() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const today = todayISO();
  const events = useEvents(today, addDays(today, DAYS - 1));

  const days = Array.from({ length: DAYS }, (_, i) => addDays(today, i));
  const dayTitle = (day: string, i: number) =>
    i === 0
      ? t('agenda.today', { date: formatLong(day) })
      : i === 1
        ? t('agenda.tomorrow', { date: formatLong(day) })
        : capitalize(formatLong(day));

  return (
    <Page
      title={t('agenda.title')}
      subtitle={t('agenda.subtitle')}
      actions={
        <BigButton variant="primary" icon="plus" onClick={() => navigate('/agenda/nueva')}>
          {t('agenda.add')}
        </BigButton>
      }
    >
      {events.isLoading && <Loading label={t('common.loading')} />}
      {events.data &&
        days.map((day, i) => {
          const list = events.data.filter((e) => e.date === day);
          return (
            <section key={day} aria-labelledby={`day-${day}`} className="flex flex-col gap-3">
              <h2 id={`day-${day}`}>{dayTitle(day, i)}</h2>
              {list.length === 0 ? (
                <p className="text-lg text-text-muted">{t('agenda.nothing')}</p>
              ) : (
                <EventList events={list} />
              )}
            </section>
          );
        })}
    </Page>
  );
}
