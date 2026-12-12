import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Route, Routes } from 'react-router-dom';

import { BigButton } from '../components/ui/BigButton';
import { Loading } from '../components/ui/Page';
import { CheckinFlow } from '../features/checkin/CheckinFlow';
import { AidEditor } from '../features/costs/AidEditor';
import { Costs } from '../features/costs/Costs';
import { ExpenseDetail } from '../features/costs/ExpenseDetail';
import { ExpenseForm } from '../features/costs/ExpenseForm';
import { Agenda } from '../features/calendar/Agenda';
import { EventDetail } from '../features/calendar/EventDetail';
import { EventForm } from '../features/calendar/EventForm';
import { Home } from '../features/home/Home';
import { AuthForm } from '../features/onboarding/AuthForm';
import { Onboarding } from '../features/onboarding/Onboarding';
import { Welcome } from '../features/onboarding/Welcome';
import { DeleteAccount } from '../features/privacy/DeleteAccount';
import { LocationSettings } from '../features/privacy/LocationSettings';
import { Privacy } from '../features/privacy/Privacy';
import { Settings } from '../features/privacy/Settings';
import { Piggy } from '../features/streak/Piggy';
import { StatementPage } from '../features/streak/StatementPage';
import { StreakLevels } from '../features/streak/StreakLevels';
import { Tomorrow } from '../features/tomorrow/Tomorrow';
import { WearableSettings } from '../features/wearable/WearableSettings';
import { ApiError } from '../lib/api';
import { flushQueue } from '../lib/offlineQueue';
import { useMe, useRefresh } from '../lib/queries';
import { Layout } from './Layout';
import { applyPrefs } from './prefs';

export function App() {
  const { t } = useTranslation();
  const me = useMe();
  const refresh = useRefresh();

  // Send check-ins saved offline when the connection comes back.
  useEffect(() => {
    if (!me.data) return;
    const flush = () => {
      void flushQueue().then((sent) => {
        if (sent > 0) void refresh('streak', 'checkin', 'rewards');
      });
    };
    flush();
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.data?.user.id]);

  useEffect(() => {
    if (me.data) applyPrefs(me.data.profile.ui_prefs);
  }, [me.data]);

  if (me.isLoading) return <Loading label={t('common.loading')} />;

  if (me.error) {
    if (me.error instanceof ApiError && me.error.status === 401) return <PublicRoutes />;
    return (
      <main className="mx-auto flex max-w-xl flex-col gap-6 p-4 pt-10">
        <h1>{t('errors.offlineTitle')}</h1>
        <p className="text-lg">{t('errors.offlineText')}</p>
        <BigButton variant="primary" onClick={() => void me.refetch()}>
          {t('common.retry')}
        </BigButton>
      </main>
    );
  }

  const data = me.data!;
  if (!data.consents.essential || !data.profile.ui_prefs.onboarded) {
    return <Onboarding me={data} />;
  }

  return (
    <Routes>
      {/* Main tabs, with bottom navigation */}
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="manana" element={<Tomorrow />} />
        <Route path="agenda" element={<Agenda />} />
        <Route path="gastos" element={<Costs />} />
        <Route path="ajustes" element={<Settings />} />
        <Route path="hucha" element={<Piggy />} />
      </Route>
      {/* Full-screen flows */}
      <Route path="registro" element={<CheckinFlow />} />
      <Route path="agenda/nueva" element={<EventForm />} />
      <Route path="agenda/:id" element={<EventDetail />} />
      <Route path="hucha/justificante/:month" element={<StatementPage />} />
      <Route path="racha" element={<StreakLevels />} />
      <Route path="gastos/nuevo" element={<ExpenseForm />} />
      <Route path="gastos/:id" element={<ExpenseDetail />} />
      <Route path="ayudas/nueva" element={<AidEditor />} />
      <Route path="ayudas/:id" element={<AidEditor />} />
      <Route path="ajustes/privacidad" element={<Privacy />} />
      <Route path="ajustes/municipio" element={<LocationSettings />} />
      <Route path="ajustes/pulsera" element={<WearableSettings />} />
      <Route path="ajustes/borrar" element={<DeleteAccount />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function PublicRoutes() {
  return (
    <Routes>
      <Route index element={<Welcome />} />
      <Route path="entrar" element={<AuthForm mode="login" />} />
      <Route path="crear-cuenta" element={<AuthForm mode="register" />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
