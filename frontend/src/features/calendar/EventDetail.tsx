import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';

import { BigButton } from '../../components/ui/BigButton';
import { ConfirmScreen } from '../../components/ui/ConfirmScreen';
import { ErrorMessage, Loading, Notice } from '../../components/ui/Page';
import { StepScreen } from '../../components/ui/StepScreen';
import { api } from '../../lib/api';
import { addDays, capitalize, formatLong, todayISO } from '../../lib/dates';
import { useEvents, useRefresh } from '../../lib/queries';
import type { AgendaEvent } from '../../lib/types';
import { DayGrid } from './DayGrid';
import { eventWhen } from './EventList';

type View =
  | { kind: 'detail' }
  | { kind: 'move' }
  | { kind: 'confirmMove'; date: string }
  | { kind: 'confirmCancel' }
  | { kind: 'confirmDelete' };

/** One activity: move, cancel, recover, add to the phone calendar, delete (SPEC §5.3). */
export function EventDetail() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  // Events are loaded for a wide window so old or far ones also open.
  const events = useEvents(addDays(todayISO(), -60), addDays(todayISO(), 365));
  const event = events.data?.find((e) => String(e.id) === id);

  if (events.isLoading) return <Loading label={t('common.loading')} />;
  if (!event) {
    return (
      <StepScreen stepKey="missing" title={t('agenda.notFound')} onBack={() => navigate('/agenda')}>
        <p className="text-lg">{t('agenda.notFoundText')}</p>
      </StepScreen>
    );
  }
  return <Detail event={event} />;
}

function Detail({ event }: { event: AgendaEvent }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const refresh = useRefresh();
  const [view, setView] = useState<View>({ kind: 'detail' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>, message: string | null) {
    setBusy(true);
    setError(false);
    try {
      await action();
      await refresh('events');
      setDone(message);
      setView({ kind: 'detail' });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const back = () => navigate(-1);

  if (view.kind === 'move') {
    return (
      <StepScreen
        stepKey="move"
        title={t('eventDetail.moveQuestion')}
        description={t('eventDetail.moveHelp')}
        onBack={() => setView({ kind: 'detail' })}
      >
        <DayGrid
          label={t('eventDetail.moveQuestion')}
          days={15}
          exclude={event.date}
          onSelect={(date) => setView({ kind: 'confirmMove', date })}
        />
      </StepScreen>
    );
  }

  if (view.kind === 'confirmMove') {
    return (
      <ConfirmScreen
        title={t('eventDetail.confirmMoveTitle')}
        message={t('eventDetail.confirmMoveText', {
          title: event.title,
          date: formatLong(view.date),
        })}
        confirmLabel={t('eventDetail.confirmMoveYes')}
        cancelLabel={t('eventDetail.confirmMoveNo')}
        busy={busy}
        onCancel={() => setView({ kind: 'detail' })}
        onConfirm={() =>
          void run(
            () => api(`/events/${event.id}`, 'PATCH', { date: view.date }),
            t('eventDetail.moved', { date: formatLong(view.date) }),
          )
        }
      />
    );
  }

  if (view.kind === 'confirmCancel') {
    return (
      <ConfirmScreen
        title={t('eventDetail.confirmCancelTitle')}
        message={t('eventDetail.confirmCancelText', { title: event.title })}
        confirmLabel={t('eventDetail.confirmCancelYes')}
        cancelLabel={t('eventDetail.confirmCancelNo')}
        busy={busy}
        onCancel={() => setView({ kind: 'detail' })}
        onConfirm={() =>
          void run(
            () => api(`/events/${event.id}`, 'PATCH', { status: 'cancelled' }),
            t('eventDetail.cancelled'),
          )
        }
      />
    );
  }

  if (view.kind === 'confirmDelete') {
    return (
      <ConfirmScreen
        title={t('eventDetail.confirmDeleteTitle')}
        message={t('eventDetail.confirmDeleteText', { title: event.title })}
        confirmLabel={t('eventDetail.confirmDeleteYes')}
        cancelLabel={t('eventDetail.confirmDeleteNo')}
        busy={busy}
        onCancel={() => setView({ kind: 'detail' })}
        onConfirm={async () => {
          setBusy(true);
          try {
            await api(`/events/${event.id}`, 'DELETE');
            await refresh('events');
            back();
          } catch {
            setError(true);
            setBusy(false);
            setView({ kind: 'detail' });
          }
        }}
      />
    );
  }

  const cancelled = event.status === 'cancelled';
  return (
    <StepScreen
      stepKey={`event-${event.id}-${event.status}-${event.date}`}
      title={event.title}
      onBack={back}
      footer={
        cancelled ? (
          <BigButton
            variant="primary"
            icon="undo"
            disabled={busy}
            onClick={() =>
              void run(
                () => api(`/events/${event.id}`, 'PATCH', { status: 'confirmed' }),
                t('eventDetail.recovered'),
              )
            }
          >
            {t('eventDetail.recover')}
          </BigButton>
        ) : (
          <>
            <BigButton variant="primary" icon="move" onClick={() => setView({ kind: 'move' })}>
              {t('eventDetail.move')}
            </BigButton>
            <BigButton
              variant="secondary"
              icon="x"
              onClick={() => setView({ kind: 'confirmCancel' })}
            >
              {t('eventDetail.cancel')}
            </BigButton>
          </>
        )
      }
    >
      {done && <Notice tone="success">{done}</Notice>}
      {cancelled && <Notice>{t('eventDetail.isCancelled')}</Notice>}
      <dl className="flex flex-col gap-2 text-lg">
        <dt className="font-bold">{t('eventForm.dayLabel')}</dt>
        <dd className={cancelled ? 'line-through' : ''}>{capitalize(formatLong(event.date))}</dd>
        <dt className="font-bold">{t('eventForm.timeLabel')}</dt>
        <dd>{eventWhen(t, event)}</dd>
        <dt className="font-bold">{t('eventForm.typeLabel')}</dt>
        <dd>{t(`eventType.${event.event_type}`)}</dd>
      </dl>
      <a
        href={`/api/v1/events/${event.id}/ics`}
        download={`actividad-${event.id}.ics`}
        className="flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 border-primary bg-surface px-4 py-3 text-lg font-bold text-primary"
      >
        <span aria-hidden="true">📅</span>
        {t('eventDetail.addToPhone')}
      </a>
      <BigButton variant="danger" icon="trash" onClick={() => setView({ kind: 'confirmDelete' })}>
        {t('eventDetail.delete')}
      </BigButton>
      {error && <ErrorMessage>{t('errors.generic')}</ErrorMessage>}
    </StepScreen>
  );
}
