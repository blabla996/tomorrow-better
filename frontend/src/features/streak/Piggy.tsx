import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { BigButton } from '../../components/ui/BigButton';
import { Card, ErrorMessage, Loading, Page } from '../../components/ui/Page';
import { api } from '../../lib/api';
import { capitalize, formatMonth } from '../../lib/dates';
import { formatCents } from '../../lib/money';
import { useMe, useRefresh, useRewards, useStreak } from '../../lib/queries';
import { StreakCard } from './StreakCard';

/** «Mi hucha»: the simulated State aid for keeping the daily record (SPEC §2.4). */
export function Piggy() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const refresh = useRefresh();
  const me = useMe().data!;
  const enabled = me.consents.reward_program;
  const streak = useStreak();
  const rewards = useRewards(enabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function enable() {
    setBusy(true);
    setError(false);
    try {
      await api('/consents/reward_program', 'PUT', { granted: true });
      await refresh('me', 'rewards');
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title={t('piggy.title')}>
      {streak.data && <StreakCard streak={streak.data} />}

      <Card label={t('piggy.howTitle')}>
        <h2>{t('piggy.howTitle')}</h2>
        <ul className="flex list-disc flex-col gap-2 pl-6 text-lg">
          <li>{t('piggy.how1')}</li>
          <li>{t('piggy.how3')}</li>
        </ul>
      </Card>

      {!enabled && (
        <Card label={t('piggy.disabledTitle')}>
          <h2>{t('piggy.disabledTitle')}</h2>
          <p className="text-lg">{t('consent.reward_program.short')}</p>
          <BigButton variant="primary" onClick={() => void enable()} disabled={busy}>
            {t('piggy.enable')}
          </BigButton>
          {error && <ErrorMessage>{t('errors.generic')}</ErrorMessage>}
        </Card>
      )}

      {enabled && rewards.isLoading && <Loading label={t('common.loading')} />}
      {enabled && rewards.data && (
        <>
          <div className="grid grid-cols-1 gap-4 min-[22rem]:grid-cols-2">
            <div className="rounded-2xl border-2 border-border bg-coin p-4 text-on-coin">
              <p className="text-base">{t('piggy.thisMonth')}</p>
              <p className="text-3xl font-bold">{formatCents(rewards.data.this_month_cents)}</p>
            </div>
            <div className="rounded-2xl border-2 border-border bg-surface p-4">
              <p className="text-base text-text-muted">{t('piggy.total')}</p>
              <p className="text-3xl font-bold">{formatCents(rewards.data.total_cents)}</p>
            </div>
          </div>

          <section aria-labelledby="months-title" className="flex flex-col gap-4">
            <h2 id="months-title">{t('piggy.byMonth')}</h2>
            {rewards.data.months.length === 0 && <p className="text-lg">{t('piggy.empty')}</p>}
            {rewards.data.months.map((m) => (
              <BigButton
                key={m.month}
                icon="file"
                hint={t('piggy.monthLine', {
                  count: m.days,
                  amount: formatCents(m.amount_cents),
                })}
                onClick={() => navigate(`/hucha/justificante/${m.month}`)}
              >
                {capitalize(formatMonth(m.month))}
              </BigButton>
            ))}
          </section>
        </>
      )}
    </Page>
  );
}
