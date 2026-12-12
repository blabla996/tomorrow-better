import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';

import { BigButton } from '../../components/ui/BigButton';
import { ConfirmScreen } from '../../components/ui/ConfirmScreen';
import { ErrorMessage, Loading } from '../../components/ui/Page';
import { StepScreen } from '../../components/ui/StepScreen';
import { api } from '../../lib/api';
import { capitalize, formatLong } from '../../lib/dates';
import { formatCents } from '../../lib/money';
import { useAids, useExpenses, useRefresh } from '../../lib/queries';

export function ExpenseDetail() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const refresh = useRefresh();
  const { id } = useParams();
  const expenses = useExpenses();
  const aids = useAids();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  if (expenses.isLoading) return <Loading label={t('common.loading')} />;
  const expense = expenses.data?.find((e) => String(e.id) === id);
  if (!expense) {
    return (
      <StepScreen stepKey="missing" title={t('agenda.notFound')} onBack={() => navigate('/gastos')}>
        <p className="text-lg">{t('agenda.notFoundText')}</p>
      </StepScreen>
    );
  }

  if (confirm) {
    return (
      <ConfirmScreen
        title={t('expenseDetail.confirmTitle')}
        message={t('expenseDetail.confirmText', { amount: formatCents(expense.amount_cents) })}
        confirmLabel={t('expenseDetail.confirmYes')}
        cancelLabel={t('expenseDetail.confirmNo')}
        busy={busy}
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          setBusy(true);
          try {
            await api(`/expenses/${expense.id}`, 'DELETE');
            await refresh('expenses', 'costs', 'aids');
            navigate('/gastos');
          } catch {
            setError(true);
            setBusy(false);
            setConfirm(false);
          }
        }}
      />
    );
  }

  const aid = aids.data?.find((a) => a.id === expense.aid_application_id);
  return (
    <StepScreen
      stepKey={`expense-${expense.id}`}
      title={`${formatCents(expense.amount_cents)} · ${t(`category.${expense.category}`)}`}
      onBack={() => navigate('/gastos')}
    >
      <dl className="flex flex-col gap-2 text-lg">
        <dt className="font-bold">{t('expenseForm.dateLabel')}</dt>
        <dd>{capitalize(formatLong(expense.date))}</dd>
        {expense.description && (
          <>
            <dt className="font-bold">{t('expenseDetail.description')}</dt>
            <dd>{expense.description}</dd>
          </>
        )}
        <dt className="font-bold">{t('expenseForm.aidLabel')}</dt>
        <dd>{aid ? aid.title : t('expenseForm.noAid')}</dd>
      </dl>
      <BigButton variant="danger" icon="trash" onClick={() => setConfirm(true)}>
        {t('expenseDetail.delete')}
      </BigButton>
      {error && <ErrorMessage>{t('errors.generic')}</ErrorMessage>}
    </StepScreen>
  );
}
