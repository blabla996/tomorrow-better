import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { BigButton } from '../../components/ui/BigButton';
import { ChoiceList } from '../../components/ui/ChoiceList';
import { DatePicker } from '../../components/ui/DatePicker';
import { ErrorMessage } from '../../components/ui/Page';
import { NumberPad } from '../../components/ui/NumberPad';
import { StepScreen } from '../../components/ui/StepScreen';
import { api } from '../../lib/api';
import { addDays, capitalize, formatLong, todayISO } from '../../lib/dates';
import { digitsToCents, formatCents } from '../../lib/money';
import { useAids, useRefresh } from '../../lib/queries';
import { EXPENSE_CATEGORIES, type ExpenseCategory } from '../../lib/types';

type Step = 'amount' | 'category' | 'date' | 'otherDate' | 'aid' | 'summary';
const VISIBLE_CATEGORIES = 4;

/** Add an expense: amount → category → date (→ aid) → save (SPEC §6.3). */
export function ExpenseForm() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const refresh = useRefresh();
  const aids = useAids();
  const openAids = (aids.data ?? []).filter((a) => a.metrics.is_waiting);

  const [step, setStep] = useState<Step>('amount');
  const [digits, setDigits] = useState('');
  const [category, setCategory] = useState<ExpenseCategory | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [date, setDate] = useState<string | null>(null);
  const [aidId, setAidId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const today = todayISO();
  const afterDate = () => setStep(openAids.length > 0 ? 'aid' : 'summary');

  async function save() {
    setBusy(true);
    setError(false);
    try {
      await api('/expenses', 'POST', {
        date,
        amount_cents: digitsToCents(digits),
        category,
        aid_application_id: aidId,
      });
      await refresh('expenses', 'costs', 'aids');
      navigate('/gastos');
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  if (step === 'amount') {
    return (
      <StepScreen
        stepKey="amount"
        title={t('expenseForm.amountQuestion')}
        onBack={() => navigate('/gastos')}
        footer={
          <BigButton
            variant="primary"
            disabled={digitsToCents(digits) <= 0}
            onClick={() => setStep('category')}
          >
            {t('common.continue')}
          </BigButton>
        }
      >
        <NumberPad value={digits} onChange={setDigits} label={t('expenseForm.amountLabel')} />
      </StepScreen>
    );
  }

  if (step === 'category') {
    const list = showAll ? EXPENSE_CATEGORIES : EXPENSE_CATEGORIES.slice(0, VISIBLE_CATEGORIES);
    return (
      <StepScreen
        stepKey="category"
        title={t('expenseForm.categoryQuestion')}
        onBack={() => setStep('amount')}
      >
        <ChoiceList
          label={t('expenseForm.categoryQuestion')}
          selected={category}
          options={list.map((value) => ({ value, label: t(`category.${value}`) }))}
          onSelect={(value) => {
            setCategory(value);
            setStep('date');
          }}
        />
        {!showAll && (
          <BigButton variant="secondary" icon="plus" onClick={() => setShowAll(true)}>
            {t('expenseForm.moreCategories')}
          </BigButton>
        )}
      </StepScreen>
    );
  }

  if (step === 'date') {
    return (
      <StepScreen
        stepKey="date"
        title={t('expenseForm.dateQuestion')}
        onBack={() => setStep('category')}
      >
        <ChoiceList
          label={t('expenseForm.dateQuestion')}
          options={[
            { value: today, label: t('agenda.todayShort') },
            { value: addDays(today, -1), label: t('expenseForm.yesterday') },
            { value: 'other', label: t('expenseForm.otherDate') },
          ]}
          selected={date === today || date === addDays(today, -1) ? date : null}
          onSelect={(value) => {
            if (value === 'other') {
              setStep('otherDate');
              return;
            }
            setDate(value);
            afterDate();
          }}
        />
      </StepScreen>
    );
  }

  if (step === 'otherDate') {
    return (
      <StepScreen
        stepKey="otherDate"
        title={t('expenseForm.otherDate')}
        onBack={() => setStep('date')}
      >
        <DatePicker
          yearsBack={3}
          onPick={(value) => {
            setDate(value);
            afterDate();
          }}
        />
      </StepScreen>
    );
  }

  if (step === 'aid') {
    return (
      <StepScreen
        stepKey="aid"
        title={t('expenseForm.aidQuestion')}
        description={t('expenseForm.aidHelp')}
        onBack={() => setStep('date')}
      >
        <ChoiceList<number>
          label={t('expenseForm.aidQuestion')}
          selected={aidId ?? -1}
          options={[
            ...openAids.map((a) => ({ value: a.id, label: a.title })),
            { value: -1, label: t('expenseForm.noAid') },
          ]}
          onSelect={(value) => {
            setAidId(value === -1 ? null : value);
            setStep('summary');
          }}
        />
      </StepScreen>
    );
  }

  const aidTitle = openAids.find((a) => a.id === aidId)?.title ?? t('expenseForm.noAid');
  return (
    <StepScreen
      stepKey="summary"
      title={t('expenseForm.summaryTitle')}
      onBack={() => setStep(openAids.length > 0 ? 'aid' : 'date')}
      footer={
        <BigButton variant="primary" icon="check" disabled={busy} onClick={() => void save()}>
          {t('expenseForm.save')}
        </BigButton>
      }
    >
      <ul className="flex flex-col gap-4">
        <li>
          <BigButton hint={formatCents(digitsToCents(digits))} onClick={() => setStep('amount')}>
            {t('expenseForm.amountLabel')}
          </BigButton>
        </li>
        <li>
          <BigButton
            hint={category ? t(`category.${category}`) : ''}
            onClick={() => setStep('category')}
          >
            {t('expenseForm.categoryLabel')}
          </BigButton>
        </li>
        <li>
          <BigButton
            hint={date ? capitalize(formatLong(date)) : ''}
            onClick={() => setStep('date')}
          >
            {t('expenseForm.dateLabel')}
          </BigButton>
        </li>
        {openAids.length > 0 && (
          <li>
            <BigButton hint={aidTitle} onClick={() => setStep('aid')}>
              {t('expenseForm.aidLabel')}
            </BigButton>
          </li>
        )}
      </ul>
      {error && <ErrorMessage>{t('errors.generic')}</ErrorMessage>}
    </StepScreen>
  );
}
