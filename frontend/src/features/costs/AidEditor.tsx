import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';

import { BigButton } from '../../components/ui/BigButton';
import { ChoiceList } from '../../components/ui/ChoiceList';
import { ConfirmScreen } from '../../components/ui/ConfirmScreen';
import { DatePicker } from '../../components/ui/DatePicker';
import { NumberPad } from '../../components/ui/NumberPad';
import { Card, ErrorMessage, Loading } from '../../components/ui/Page';
import { StepScreen } from '../../components/ui/StepScreen';
import { TextField } from '../../components/ui/TextField';
import { api } from '../../lib/api';
import { capitalize, formatFull } from '../../lib/dates';
import { digitsToCents, formatCents } from '../../lib/money';
import { useAids, useRefresh } from '../../lib/queries';
import {
  AID_STATUSES,
  AID_TYPES,
  AMOUNT_PERIODS,
  type Aid,
  type AidBody,
  type AidType,
} from '../../lib/types';

type Field =
  | 'aid_type'
  | 'title'
  | 'status'
  | 'application_date'
  | 'resolution_date'
  | 'payment_start_date'
  | 'amount_granted_cents'
  | 'amount_period'
  | 'retroactive_amount_cents';

/** Fields asked one by one when creating; the rest are optional in the summary. */
const REQUIRED: Field[] = ['aid_type', 'title', 'status', 'application_date'];

const EMPTY: Partial<AidBody> = {
  resolution_date: null,
  payment_start_date: null,
  amount_granted_cents: null,
  amount_period: null,
  retroactive_amount_cents: null,
};

export function AidEditor() {
  const { t } = useTranslation();
  const { id } = useParams();
  const aids = useAids();
  if (id === undefined) return <Editor existing={null} />;
  if (aids.isLoading) return <Loading label={t('common.loading')} />;
  const aid = aids.data?.find((a) => String(a.id) === id) ?? null;
  return <Editor existing={aid} />;
}

function Editor({ existing }: { existing: Aid | null }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const refresh = useRefresh();
  const [values, setValues] = useState<Partial<AidBody>>(existing ?? EMPTY);
  // New aid: walk the required fields first; existing aid: start in the summary.
  const [field, setField] = useState<Field | null>(existing ? null : 'aid_type');
  const [wizard, setWizard] = useState(!existing);
  const [digits, setDigits] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  function setValue<K extends keyof AidBody>(key: K, value: AidBody[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    if (wizard) {
      const next = REQUIRED[REQUIRED.indexOf(key as Field) + 1];
      if (next) {
        setField(next);
        return;
      }
      setWizard(false);
    }
    setField(null);
  }

  function openField(target: Field) {
    if (target === 'amount_granted_cents' || target === 'retroactive_amount_cents') {
      const current = values[target];
      setDigits(current ? String(current / 100).replace('.', ',') : '');
    }
    setField(target);
  }

  async function save() {
    setBusy(true);
    setError(false);
    try {
      if (existing) await api(`/aid-applications/${existing.id}`, 'PUT', values);
      else await api('/aid-applications', 'POST', values);
      await refresh('aids', 'costs');
      navigate('/gastos');
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  const back = () => {
    if (field === null || (wizard && field === 'aid_type')) navigate('/gastos');
    else if (wizard) setField(REQUIRED[REQUIRED.indexOf(field) - 1]);
    else setField(null);
  };

  if (confirmDelete && existing) {
    return (
      <ConfirmScreen
        title={t('aidEditor.confirmDeleteTitle')}
        message={t('aidEditor.confirmDeleteText', { title: existing.title })}
        confirmLabel={t('aidEditor.confirmDeleteYes')}
        cancelLabel={t('aidEditor.confirmDeleteNo')}
        busy={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setBusy(true);
          try {
            await api(`/aid-applications/${existing.id}`, 'DELETE');
            await refresh('aids', 'costs', 'expenses');
            navigate('/gastos');
          } catch {
            setError(true);
            setBusy(false);
            setConfirmDelete(false);
          }
        }}
      />
    );
  }

  // ── One field per screen ──
  if (field !== null) {
    const title = t(`aidEditor.q.${field}`);
    const progress = wizard
      ? t('checkin.progress', { n: REQUIRED.indexOf(field) + 1, total: REQUIRED.length })
      : undefined;
    const screen = (content: ReactNode, footer?: ReactNode) => (
      <StepScreen
        stepKey={`aid-${field}`}
        title={title}
        progress={progress}
        onBack={back}
        footer={footer}
      >
        {content}
      </StepScreen>
    );

    switch (field) {
      case 'aid_type':
        return screen(
          <ChoiceList<AidType>
            label={title}
            selected={values.aid_type}
            options={AID_TYPES.map((v) => ({ value: v, label: t(`aidType.${v}`) }))}
            onSelect={(v) => {
              if (!values.title) setValues((vals) => ({ ...vals, title: t(`aidType.${v}`) }));
              setValue('aid_type', v);
            }}
          />,
        );
      case 'title':
        return screen(
          <TextField
            label={t('aidEditor.titleLabel')}
            value={values.title ?? ''}
            onChange={(text) => setValues((v) => ({ ...v, title: text }))}
            maxLength={120}
          />,
          <BigButton
            variant="primary"
            disabled={!values.title?.trim()}
            onClick={() => setValue('title', (values.title ?? '').trim())}
          >
            {t('common.continue')}
          </BigButton>,
        );
      case 'status':
        return screen(
          <ChoiceList
            label={title}
            selected={values.status}
            options={AID_STATUSES.map((v) => ({ value: v, label: t(`aidStatus.${v}`) }))}
            onSelect={(v) => setValue('status', v)}
          />,
        );
      case 'application_date':
        return screen(<DatePicker yearsBack={6} onPick={(d) => setValue('application_date', d)} />);
      case 'resolution_date':
      case 'payment_start_date':
        return screen(
          <div className="flex flex-col gap-6">
            <BigButton variant="secondary" onClick={() => setValue(field, null)}>
              {t('aidEditor.notYet')}
            </BigButton>
            <DatePicker yearsBack={6} onPick={(d) => setValue(field, d)} />
          </div>,
        );
      case 'amount_period':
        return screen(
          <ChoiceList
            label={title}
            selected={values.amount_period}
            options={AMOUNT_PERIODS.map((v) => ({ value: v, label: t(`amountPeriod.${v}`) }))}
            onSelect={(v) => setValue('amount_period', v)}
          />,
        );
      case 'amount_granted_cents':
      case 'retroactive_amount_cents':
        return screen(
          <NumberPad value={digits} onChange={setDigits} label={title} />,
          <>
            <BigButton
              variant="primary"
              onClick={() => setValue(field, digitsToCents(digits) || null)}
            >
              {t('common.continue')}
            </BigButton>
            <BigButton variant="secondary" onClick={() => setValue(field, null)}>
              {t('aidEditor.noAmount')}
            </BigButton>
          </>,
        );
    }
  }

  // ── Summary ──
  const date = (iso: string | null | undefined) => (iso ? formatFull(iso) : t('aidEditor.notYet'));
  const money = (cents: number | null | undefined) =>
    cents ? formatCents(cents) : t('aidEditor.noAmount');
  const rows: { field: Field; value: string }[] = [
    { field: 'aid_type', value: values.aid_type ? t(`aidType.${values.aid_type}`) : '' },
    { field: 'title', value: values.title ?? '' },
    { field: 'status', value: values.status ? t(`aidStatus.${values.status}`) : '' },
    { field: 'application_date', value: date(values.application_date) },
    { field: 'resolution_date', value: date(values.resolution_date) },
    { field: 'payment_start_date', value: date(values.payment_start_date) },
    { field: 'amount_granted_cents', value: money(values.amount_granted_cents) },
    {
      field: 'amount_period',
      value: values.amount_period ? t(`amountPeriod.${values.amount_period}`) : '—',
    },
    { field: 'retroactive_amount_cents', value: money(values.retroactive_amount_cents) },
  ];
  const complete = REQUIRED.every((f) => values[f as keyof AidBody]);

  return (
    <StepScreen
      stepKey="aid-summary"
      title={existing ? existing.title : t('aidEditor.newTitle')}
      onBack={back}
      footer={
        <BigButton
          variant="primary"
          icon="check"
          disabled={!complete || busy}
          onClick={() => void save()}
        >
          {t('aidEditor.save')}
        </BigButton>
      }
    >
      {existing && (
        <Card label={t('aidEditor.metricsTitle')}>
          <h2>{t('aidEditor.metricsTitle')}</h2>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-lg min-[22rem]:grid-cols-2">
            <dt>{t('aidEditor.waited')}</dt>
            <dd className="font-bold">
              {t('costs.waitDays', { count: existing.metrics.wait_days })}
            </dd>
            <dt>{t('aidEditor.beforeApplying')}</dt>
            <dd className="font-bold">
              {formatCents(existing.metrics.cost_before_application_cents)}
            </dd>
            <dt>{t('aidEditor.duringWait')}</dt>
            <dd className="font-bold">{formatCents(existing.metrics.cost_during_wait_cents)}</dd>
            <dt>{t('aidEditor.netCost')}</dt>
            <dd className="text-2xl font-bold">{formatCents(existing.metrics.net_cost_cents)}</dd>
          </dl>
          <p className="text-base text-text-muted">
            {t('aidEditor.linked', { count: existing.metrics.linked_expenses })}
            {existing.metrics.is_waiting &&
              ` · ${t('aidEditor.stillWaiting', { date: capitalize(formatFull(existing.metrics.wait_end)) })}`}
          </p>
        </Card>
      )}
      <ul className="flex flex-col gap-4">
        {rows.map((row) => (
          <li key={row.field}>
            <BigButton hint={row.value} onClick={() => openField(row.field)}>
              {t(`aidEditor.label.${row.field}`)}
            </BigButton>
          </li>
        ))}
      </ul>
      {existing && (
        <BigButton variant="danger" icon="trash" onClick={() => setConfirmDelete(true)}>
          {t('aidEditor.delete')}
        </BigButton>
      )}
      {error && <ErrorMessage>{t('aidEditor.error')}</ErrorMessage>}
    </StepScreen>
  );
}
