import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis } from 'recharts';

import { BigButton } from '../../components/ui/BigButton';
import { Card, Loading, Page } from '../../components/ui/Page';
import { capitalize, formatFull, formatMonth, formatMonthShort } from '../../lib/dates';
import { formatCents, formatCentsRounded } from '../../lib/money';
import { useAids, useCostSummary, useExpenses } from '../../lib/queries';

const RECENT = 8;

/** Hidden cost: what the person advanced while waiting for aid (SPEC §6). */
export function Costs() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const summary = useCostSummary();
  const aids = useAids();
  const expenses = useExpenses();
  const s = summary.data;

  return (
    <Page
      title={t('costs.title')}
      actions={
        <>
          <BigButton variant="primary" icon="plus" onClick={() => navigate('/gastos/nuevo')}>
            {t('costs.addExpense')}
          </BigButton>
          <BigButton variant="secondary" icon="file" onClick={() => navigate('/ayudas/nueva')}>
            {t('costs.addAid')}
          </BigButton>
        </>
      }
    >
      {summary.isLoading && <Loading label={t('common.loading')} />}

      {s?.headline && (
        <section
          aria-label={t('costs.headlineLabel')}
          className="rounded-2xl border-2 border-border bg-coin p-4 text-on-coin"
        >
          <p className="text-2xl leading-snug font-bold">
            {t('costs.headline', {
              amount: formatCentsRounded(s.headline.net_cost_cents),
              aid: t(`aidType.${s.headline.aid_type}`).toLowerCase(),
              days: s.headline.wait_days,
            })}
          </p>
        </section>
      )}

      {s && (
        <Card label={t('costs.totalLabel')}>
          <p className="text-base text-text-muted">{t('costs.totalLabel')}</p>
          <p className="text-3xl font-bold">{formatCents(s.total_cents)}</p>
          <p className="text-base text-text-muted">
            {t('costs.period', { from: formatFull(s.from), to: formatFull(s.to) })}
          </p>
        </Card>
      )}

      {/* Monthly chart + the same data as a table (CLAUDE.md: charts always have text) */}
      {s && s.by_month.length > 0 && (
        <section aria-labelledby="by-month" className="flex flex-col gap-3">
          <h2 id="by-month">{t('costs.byMonth')}</h2>
          <div aria-hidden="true" className="h-56 w-full text-text">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={s.by_month} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                <XAxis
                  dataKey="month"
                  tickFormatter={(m: string) => formatMonthShort(m)}
                  tick={{ fill: 'var(--color-text)', fontSize: 16 }}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tickFormatter={(c: number) => `${Math.round(c / 100)} €`}
                  tick={{ fill: 'var(--color-text)', fontSize: 16 }}
                  width={72}
                />
                <Bar dataKey="amount_cents" fill="var(--color-primary)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <details className="rounded-2xl border-2 border-border bg-surface p-4">
            <summary className="min-h-14 cursor-pointer py-3 text-lg font-bold">
              {t('costs.showTable')}
            </summary>
            <table className="w-full text-lg">
              <caption className="sr-only">{t('costs.byMonth')}</caption>
              <thead>
                <tr>
                  <th scope="col" className="text-left">
                    {t('costs.month')}
                  </th>
                  <th scope="col" className="text-right">
                    {t('costs.amount')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {s.by_month.map((row) => (
                  <tr key={row.month}>
                    <td>{capitalize(formatMonth(row.month))}</td>
                    <td className="text-right">{formatCents(row.amount_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </section>
      )}

      {s && s.by_category.length > 0 && (
        <section aria-labelledby="by-category" className="flex flex-col gap-3">
          <h2 id="by-category">{t('costs.byCategory')}</h2>
          <ul className="flex flex-col gap-2 text-lg">
            {s.by_category.map((row) => (
              <li
                key={row.category}
                className="flex justify-between gap-4 border-b-2 border-border py-2"
              >
                <span>{t(`category.${row.category}`)}</span>
                <strong>{formatCents(row.amount_cents)}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="aids" className="flex flex-col gap-3">
        <h2 id="aids">{t('costs.aids')}</h2>
        {aids.data?.length === 0 && <p className="text-lg">{t('costs.noAids')}</p>}
        {aids.data?.map((aid) => (
          <BigButton
            key={aid.id}
            icon="file"
            hint={`${t(`aidStatus.${aid.status}`)} · ${t('costs.waitDays', {
              count: aid.metrics.wait_days,
            })} · ${formatCents(aid.metrics.net_cost_cents)}`}
            onClick={() => navigate(`/ayudas/${aid.id}`)}
          >
            {aid.title}
          </BigButton>
        ))}
      </section>

      <section aria-labelledby="recent" className="flex flex-col gap-3">
        <h2 id="recent">{t('costs.recent')}</h2>
        {expenses.data?.length === 0 && <p className="text-lg">{t('costs.noExpenses')}</p>}
        {expenses.data?.slice(0, RECENT).map((e) => (
          <BigButton
            key={e.id}
            hint={`${formatFull(e.date)}${e.description ? ` · ${e.description}` : ''}`}
            onClick={() => navigate(`/gastos/${e.id}`)}
          >
            {formatCents(e.amount_cents)} · {t(`category.${e.category}`)}
          </BigButton>
        ))}
      </section>
    </Page>
  );
}
