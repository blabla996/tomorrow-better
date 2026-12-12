import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';

import { BigButton } from '../../components/ui/BigButton';
import { ErrorMessage, Loading } from '../../components/ui/Page';
import { StepScreen } from '../../components/ui/StepScreen';
import { capitalize, formatFull, formatMonth, todayISO } from '../../lib/dates';
import { formatCents } from '../../lib/money';
import { useStatement } from '../../lib/queries';

/** Monthly statement of the piggy bank. It never contains health data. */
export function StatementPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { month = '' } = useParams();
  const statement = useStatement(month);

  return (
    <StepScreen
      stepKey={`statement-${month}`}
      title={t('statement.title')}
      onBack={() => navigate('/hucha')}
      footer={
        <div className="no-print">
          <BigButton variant="primary" icon="print" onClick={() => window.print()}>
            {t('statement.print')}
          </BigButton>
        </div>
      }
    >
      {statement.isLoading && <Loading label={t('common.loading')} />}
      {statement.isError && <ErrorMessage>{t('errors.generic')}</ErrorMessage>}
      {statement.data && (
        <div className="flex flex-col gap-4 rounded-2xl border-2 border-border bg-surface p-4">
          <p className="text-lg font-bold">{t('statement.program')}</p>
          <p className="text-base">{t('statement.simulated')}</p>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-lg min-[22rem]:grid-cols-2">
            <dt className="font-bold">{t('statement.month')}</dt>
            <dd>{capitalize(formatMonth(statement.data.month))}</dd>
            <dt className="font-bold">{t('statement.beneficiary')}</dt>
            <dd className="break-all">{statement.data.beneficiary_id}</dd>
            <dt className="font-bold">{t('statement.days')}</dt>
            <dd>{statement.data.days_registered}</dd>
            <dt className="font-bold">{t('statement.amount')}</dt>
            <dd className="text-2xl font-bold">{formatCents(statement.data.amount_cents)}</dd>
            {Object.entries(statement.data.by_level).map(([level, days]) => (
              <div key={level} className="contents">
                <dt>{t('streak.levelName', { level })}</dt>
                <dd>{t('statement.daysAt', { count: days })}</dd>
              </div>
            ))}
            <dt className="font-bold">{t('statement.issued')}</dt>
            <dd>{formatFull(todayISO())}</dd>
          </dl>
          <p className="text-base">{t('statement.noHealthData')}</p>
        </div>
      )}
    </StepScreen>
  );
}
