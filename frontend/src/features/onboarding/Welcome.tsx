import { useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { BigButton } from '../../components/ui/BigButton';
import { ErrorMessage } from '../../components/ui/Page';
import { api } from '../../lib/api';
import { useRefresh } from '../../lib/queries';
import { markScreenChange } from '../../lib/tapGuard';

export function Welcome() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const refresh = useRefresh();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useLayoutEffect(() => markScreenChange(), []);

  async function tryDemo() {
    setBusy(true);
    setError(null);
    try {
      await api('/auth/demo', 'POST');
      await refresh('me');
    } catch {
      setError(t('welcome.demoError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 pt-10 pb-6">
        <img src="/icons/logo.svg" alt="" width={112} height={112} className="mx-auto" />
        <h1 className="text-center text-4xl">{t('app.name')}</h1>
        <p className="text-center text-xl">{t('welcome.tagline')}</p>
        <ul className="flex flex-col gap-3 text-lg">
          <li>✓ {t('welcome.point1')}</li>
          <li>✓ {t('welcome.point2')}</li>
          <li>✓ {t('welcome.point3')}</li>
        </ul>
        <p className="text-center text-lg">{t('welcome.about')}</p>
        {error && <ErrorMessage>{error}</ErrorMessage>}
      </main>
      <div className="border-t-2 border-border">
        <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-4">
          <BigButton variant="primary" icon="plus" onClick={() => navigate('/crear-cuenta')}>
            {t('welcome.create')}
          </BigButton>
          <BigButton variant="secondary" icon="lock" onClick={() => navigate('/entrar')}>
            {t('welcome.login')}
          </BigButton>
          <BigButton variant="secondary" icon="play" onClick={tryDemo} disabled={busy}>
            {t('welcome.demo')}
          </BigButton>
        </div>
      </div>
    </div>
  );
}
