import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { BigButton } from '../../components/ui/BigButton';
import type { IconName } from '../../components/ui/Icon';
import type { AgendaEvent, EventType } from '../../lib/types';

export const EVENT_ICON: Record<EventType, IconName> = {
  class: 'text',
  meetup: 'heart',
  medical: 'info',
  therapy: 'sprout',
  other: 'calendar',
};

/** "1 hora y media"; durations outside the list are shown in minutes. */
export function durationText(t: TFunction, minutes: number): string {
  return t(`eventForm.duration.${minutes}`, { defaultValue: `${minutes} min` });
}

export function eventWhen(t: TFunction, event: AgendaEvent): string {
  if (!event.start_time) return t('agenda.allDay');
  return event.duration_min
    ? t('agenda.timeWithDuration', {
        time: event.start_time,
        duration: durationText(t, event.duration_min),
      })
    : event.start_time;
}

/** List of events as big buttons. Cancelled ones say so in words, not only with style. */
export function EventList({ events }: { events: AgendaEvent[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <ul className="flex flex-col gap-4">
      {events.map((event) => {
        const cancelled = event.status === 'cancelled';
        return (
          <li key={event.id}>
            <BigButton
              icon={EVENT_ICON[event.event_type]}
              hint={`${eventWhen(t, event)} · ${t(`eventType.${event.event_type}`)}${
                cancelled ? ` · ${t('agenda.cancelled')}` : ''
              }`}
              onClick={() => navigate(`/agenda/${event.id}`)}
              className={cancelled ? 'border-dashed' : ''}
            >
              <span className={cancelled ? 'line-through' : ''}>{event.title}</span>
            </BigButton>
          </li>
        );
      })}
    </ul>
  );
}
