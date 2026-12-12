import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { BigButton } from '../../components/ui/BigButton';
import { ChoiceList } from '../../components/ui/ChoiceList';
import { ErrorMessage } from '../../components/ui/Page';
import { StepScreen } from '../../components/ui/StepScreen';
import { TextField } from '../../components/ui/TextField';
import { api } from '../../lib/api';
import { capitalize, formatLong } from '../../lib/dates';
import { useRefresh } from '../../lib/queries';
import { EVENT_TYPES, type EventType } from '../../lib/types';
import { DayGrid } from './DayGrid';
import { durationText, EVENT_ICON } from './EventList';

type Step = 'title' | 'type' | 'day' | 'period' | 'hour' | 'duration' | 'summary';
type Period = 'morning' | 'afternoon' | 'evening' | 'allDay';

const PERIOD_HOURS: Record<Exclude<Period, 'allDay'>, [number, number]> = {
  morning: [6, 13],
  afternoon: [14, 19],
  evening: [20, 23],
};
const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240];

function hoursOf(period: Exclude<Period, 'allDay'>): string[] {
  const [from, to] = PERIOD_HOURS[period];
  const list: string[] = [];
  for (let h = from; h <= to; h += 1) {
    list.push(`${String(h).padStart(2, '0')}:00`, `${String(h).padStart(2, '0')}:30`);
  }
  return list;
}

/** «Añadir actividad»: one choice per screen (SPEC §5.3). */
export function EventForm() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const refresh = useRefresh();
  const [params] = useSearchParams();
  const presetDate = params.get('date');

  const [step, setStep] = useState<Step>('title');
  const [title, setTitle] = useState('');
  const [type, setType] = useState<EventType | null>(null);
  const [date, setDate] = useState<string | null>(presetDate);
  const [period, setPeriod] = useState<Period | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const order: Step[] = ['title', 'type', 'day', 'period', 'hour', 'duration', 'summary'];
  const go = (target: Step) => setStep(target);
  const back = () => {
    if (step === 'title') navigate(-1);
    else if (step === 'summary' && period === 'allDay') go('period');
    else go(order[order.indexOf(step) - 1]);
  };
  const exit = () => navigate(-1);

  async function save() {
    setBusy(true);
    setError(false);
    try {
      await api('/events', 'POST', {
        title: title.trim(),
        event_type: type,
        date,
        start_time: period === 'allDay' ? null : time,
        duration_min: period === 'allDay' ? null : duration,
      });
      await refresh('events');
      exit();
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  const common = { onBack: back };

  if (step === 'title') {
    return (
      <StepScreen
        stepKey="title"
        title={t('eventForm.titleQuestion')}
        {...common}
        footer={
          <BigButton variant="primary" disabled={!title.trim()} onClick={() => go('type')}>
            {t('common.continue')}
          </BigButton>
        }
      >
        <TextField
          label={t('eventForm.titleLabel')}
          value={title}
          onChange={setTitle}
          maxLength={120}
          autoFocus
          enterKeyHint="next"
          onKeyDown={(event) => {
            if (event.key === 'Enter' && title.trim()) go('type');
          }}
        />
      </StepScreen>
    );
  }

  if (step === 'type') {
    return (
      <StepScreen stepKey="type" title={t('eventForm.typeQuestion')} {...common}>
        <ChoiceList
          label={t('eventForm.typeQuestion')}
          selected={type}
          options={EVENT_TYPES.map((value) => ({
            value,
            label: t(`eventType.${value}`),
            icon: EVENT_ICON[value],
          }))}
          onSelect={(value) => {
            setType(value);
            go(date ? 'period' : 'day');
          }}
        />
      </StepScreen>
    );
  }

  if (step === 'day') {
    return (
      <StepScreen stepKey="day" title={t('eventForm.dayQuestion')} {...common}>
        <DayGrid
          label={t('eventForm.dayQuestion')}
          selected={date}
          onSelect={(value) => {
            setDate(value);
            go('period');
          }}
        />
      </StepScreen>
    );
  }

  if (step === 'period') {
    return (
      <StepScreen stepKey="period" title={t('eventForm.periodQuestion')} {...common}>
        <ChoiceList
          label={t('eventForm.periodQuestion')}
          selected={period}
          options={(['morning', 'afternoon', 'evening', 'allDay'] as Period[]).map((value) => ({
            value,
            label: t(`eventForm.period.${value}`),
          }))}
          onSelect={(value) => {
            setPeriod(value);
            go(value === 'allDay' ? 'summary' : 'hour');
          }}
        />
      </StepScreen>
    );
  }

  if (step === 'hour' && period && period !== 'allDay') {
    return (
      <StepScreen stepKey={`hour-${period}`} title={t('eventForm.hourQuestion')} {...common}>
        <ChoiceList
          label={t('eventForm.hourQuestion')}
          layout="grid"
          selected={time}
          options={hoursOf(period).map((value) => ({ value, label: value }))}
          onSelect={(value) => {
            setTime(value);
            go('duration');
          }}
        />
      </StepScreen>
    );
  }

  if (step === 'duration') {
    return (
      <StepScreen stepKey="duration" title={t('eventForm.durationQuestion')} {...common}>
        <ChoiceList
          label={t('eventForm.durationQuestion')}
          layout="grid"
          selected={duration}
          options={DURATIONS.map((value) => ({ value, label: durationText(t, value) }))}
          onSelect={(value) => {
            setDuration(value);
            go('summary');
          }}
        />
      </StepScreen>
    );
  }

  const when =
    period === 'allDay'
      ? t('agenda.allDay')
      : t('agenda.timeWithDuration', { time, duration: durationText(t, duration ?? 0) });
  return (
    <StepScreen
      stepKey="summary"
      title={t('eventForm.summaryTitle')}
      {...common}
      footer={
        <BigButton variant="primary" icon="check" disabled={busy} onClick={() => void save()}>
          {t('eventForm.save')}
        </BigButton>
      }
    >
      <ul className="flex flex-col gap-4">
        <li>
          <BigButton hint={title} onClick={() => go('title')}>
            {t('eventForm.titleLabel')}
          </BigButton>
        </li>
        <li>
          <BigButton hint={type ? t(`eventType.${type}`) : ''} onClick={() => go('type')}>
            {t('eventForm.typeLabel')}
          </BigButton>
        </li>
        <li>
          <BigButton hint={date ? capitalize(formatLong(date)) : ''} onClick={() => go('day')}>
            {t('eventForm.dayLabel')}
          </BigButton>
        </li>
        <li>
          <BigButton hint={when} onClick={() => go('period')}>
            {t('eventForm.timeLabel')}
          </BigButton>
        </li>
      </ul>
      {error && <ErrorMessage>{t('errors.generic')}</ErrorMessage>}
    </StepScreen>
  );
}
