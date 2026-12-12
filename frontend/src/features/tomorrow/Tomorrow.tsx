import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { BigButton } from '../../components/ui/BigButton';
import { Icon } from '../../components/ui/Icon';
import { Card, Loading, Notice, Page } from '../../components/ui/Page';
import { addDays, capitalize, formatLong, todayISO } from '../../lib/dates';
import { useEvents, useMe, usePrediction, useWeatherTomorrow } from '../../lib/queries';
import { EventList } from '../calendar/EventList';
import { alertText } from './alerts';
import { PredictionCard } from './PredictionCard';
import { hasEstimate } from './predictionText';

/** «Mañana»: fatigue risk, weather, change alerts and the agenda (SPEC §3.4, §4, §5.4). */
export function Tomorrow() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const me = useMe().data!;
  const tomorrow = addDays(todayISO(), 1);
  const weather = useWeatherTomorrow(me.consents.weather_location);
  const events = useEvents(tomorrow, tomorrow);
  const prediction = usePrediction();

  const w = weather.data;
  const alerts = w?.available ? w.alerts : [];
  const highRisk =
    prediction.data !== undefined &&
    hasEstimate(prediction.data) &&
    (prediction.data.level === 'high' || prediction.data.level === 'very_high');

  return (
    <Page
      title={t('tomorrow.title')}
      subtitle={capitalize(formatLong(tomorrow))}
      actions={
        <BigButton
          variant="primary"
          icon="plus"
          onClick={() => navigate(`/agenda/nueva?date=${tomorrow}`)}
        >
          {t('tomorrow.addActivity')}
        </BigButton>
      }
    >
      <PredictionCard />

      {/* Weather */}
      <Card label={t('weather.title')}>
        <h2 className="flex items-center gap-2">
          <Icon name="sun" />
          {t('weather.title')}
        </h2>
        {!me.consents.weather_location && (
          <>
            <p className="text-lg">{t('weather.noConsent')}</p>
            <BigButton variant="secondary" onClick={() => navigate('/ajustes/privacidad')}>
              {t('weather.enable')}
            </BigButton>
          </>
        )}
        {me.consents.weather_location && weather.isLoading && (
          <Loading label={t('common.loading')} />
        )}
        {me.consents.weather_location && (weather.error || w?.available === false) && (
          <>
            <p className="text-lg">
              {w?.available === false && w.reason === 'no_location'
                ? t('weather.noLocation')
                : t('weather.unavailable')}
            </p>
            {w?.available === false && w.reason === 'no_location' && (
              <BigButton
                variant="secondary"
                icon="pin"
                onClick={() => navigate('/ajustes/municipio')}
              >
                {t('weather.chooseMunicipality')}
              </BigButton>
            )}
          </>
        )}
        {w?.available && (
          <>
            <p className="text-lg text-text-muted">{w.municipality}</p>
            <p className="text-4xl font-bold">
              {t('weather.maxMin', {
                max: Math.round(w.tomorrow.temp_max ?? 0),
                min: Math.round(w.tomorrow.temp_min ?? 0),
              })}
            </p>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-lg min-[22rem]:grid-cols-2">
              <dt>{t('weather.feelsLike')}</dt>
              <dd className="font-bold">{Math.round(w.tomorrow.apparent_temp_max ?? 0)} °C</dd>
              <dt>{t('weather.humidity')}</dt>
              <dd className="font-bold">{Math.round(w.tomorrow.humidity_mean ?? 0)} %</dd>
              <dt>{t('weather.pressure')}</dt>
              <dd className="font-bold">{Math.round(w.tomorrow.pressure_mean ?? 0)} hPa</dd>
            </dl>
            {alerts.length > 0 && (
              <ul className="flex flex-col gap-2" aria-label={t('weather.alertsLabel')}>
                {alerts.map((a) => (
                  <li
                    key={a.code}
                    className="flex items-center gap-3 rounded-2xl border-2 border-primary bg-selected p-3 text-lg font-bold"
                  >
                    <Icon
                      name={
                        a.code === 'temp_down' || a.code === 'pressure_drop'
                          ? 'arrowDown'
                          : 'arrowUp'
                      }
                    />
                    {alertText(t, a)}
                  </li>
                ))}
              </ul>
            )}
            {!w.fresh && <p className="text-base">{t('weather.stale')}</p>}
            <p className="text-base text-text-muted">
              {w.source === 'demo' ? t('weather.demoSource') : t('weather.attribution')}
            </p>
          </>
        )}
      </Card>

      {(highRisk || alerts.length > 0) && (
        <Notice>
          <p>{highRisk ? t('prediction.reorganize') : t('tomorrow.reorganize')}</p>
        </Notice>
      )}

      {/* Agenda */}
      <section aria-labelledby="tomorrow-agenda" className="flex flex-col gap-4">
        <h2 id="tomorrow-agenda">{t('tomorrow.agendaTitle')}</h2>
        {events.isLoading && <Loading label={t('common.loading')} />}
        {events.data && events.data.length === 0 && (
          <p className="text-lg">{t('tomorrow.noEvents')}</p>
        )}
        {events.data && events.data.length > 0 && (
          <>
            <p className="text-base text-text-muted">{t('tomorrow.tapToChange')}</p>
            <EventList events={events.data} />
          </>
        )}
      </section>
    </Page>
  );
}
