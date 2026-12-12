import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { BigButton } from '../../components/ui/BigButton';
import { Icon } from '../../components/ui/Icon';
import { Card, Notice, Page } from '../../components/ui/Page';
import { addDays, capitalize, formatLong, todayISO } from '../../lib/dates';
import { formatCents } from '../../lib/money';
import { pendingCount } from '../../lib/offlineQueue';
import {
  useEvents,
  useMe,
  usePrediction,
  useRewards,
  useStreak,
  useWeatherTomorrow,
} from '../../lib/queries';
import { StreakCard } from '../streak/StreakCard';
import { alertText } from '../tomorrow/alerts';
import { hasEstimate } from '../tomorrow/predictionText';

export function Home() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const me = useMe().data!;
  const streak = useStreak();
  const rewards = useRewards(me.consents.reward_program);
  const weather = useWeatherTomorrow(me.consents.weather_location);
  const tomorrow = addDays(todayISO(), 1);
  const events = useEvents(tomorrow, tomorrow);
  const prediction = usePrediction();
  const pending = pendingCount();

  const registered = streak.data?.registered_today ?? false;
  const name = me.profile.display_name;
  const activeTomorrow = (events.data ?? []).filter((e) => e.status === 'confirmed');
  const firstAlert =
    weather.data?.available && weather.data.alerts.length > 0 ? weather.data.alerts[0] : null;

  return (
    <Page
      title={name ? t('home.helloName', { name }) : t('home.hello')}
      subtitle={capitalize(formatLong(todayISO()))}
      actions={
        <>
          {registered ? (
            <BigButton variant="secondary" icon="check" onClick={() => navigate('/registro')}>
              {t('home.editToday')}
            </BigButton>
          ) : (
            <BigButton variant="primary" icon="heart" onClick={() => navigate('/registro')}>
              {t('home.checkin')}
            </BigButton>
          )}
          <BigButton variant="secondary" icon="mic" onClick={() => navigate('/registro?voz=1')}>
            {t('voice.homeButton')}
          </BigButton>
        </>
      }
    >
      {pending > 0 && <Notice>{t('home.pending', { count: pending })}</Notice>}
      {registered && <Notice tone="success">{t('home.doneToday')}</Notice>}

      {streak.data && <StreakCard streak={streak.data} />}

      {me.consents.reward_program && rewards.data && (
        <Card label={t('piggy.title')}>
          <p className="text-base text-text-muted">{t('piggy.thisMonth')}</p>
          <p className="text-3xl font-bold">{formatCents(rewards.data.this_month_cents)}</p>
          <BigButton variant="secondary" icon="coin" onClick={() => navigate('/hucha')}>
            {t('home.openPiggy')}
          </BigButton>
        </Card>
      )}

      <Card label={t('home.tomorrowCard')}>
        <h2>{t('home.tomorrowCard')}</h2>
        {prediction.data && hasEstimate(prediction.data) && (
          <p className="flex items-center gap-2 text-lg font-bold">
            <Icon name="gauge" />
            {t('prediction.homeLine', {
              level: t(`prediction.levelShort.${prediction.data.level}`),
            })}
          </p>
        )}
        {weather.data?.available && (
          <p className="text-lg">
            {t('weather.maxMin', {
              max: Math.round(weather.data.tomorrow.temp_max ?? 0),
              min: Math.round(weather.data.tomorrow.temp_min ?? 0),
            })}
          </p>
        )}
        {firstAlert && <p className="text-lg font-bold">⚠ {alertText(t, firstAlert)}</p>}
        <p className="text-lg">{t('home.tomorrowEvents', { count: activeTomorrow.length })}</p>
        <BigButton variant="secondary" icon="sun" onClick={() => navigate('/manana')}>
          {t('home.seeTomorrow')}
        </BigButton>
      </Card>
    </Page>
  );
}
