import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { BigButton } from '../../components/ui/BigButton';
import { ConfirmScreen } from '../../components/ui/ConfirmScreen';
import { Card, ErrorMessage, Loading } from '../../components/ui/Page';
import { StepScreen } from '../../components/ui/StepScreen';
import { api } from '../../lib/api';
import { useMe, useRefresh, useWearable } from '../../lib/queries';
import { readingText } from '../tomorrow/predictionText';

/** Connect or disconnect the (simulated) wristband (SPEC §4.3). */
export function WearableSettings() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const refresh = useRefresh();
  const me = useMe().data!;
  const consent = me.consents.wearable;
  const wearable = useWearable(consent);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(false);
    try {
      await action();
      await refresh('me', 'wearable', 'prediction');
      setConfirming(false);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  if (confirming) {
    return (
      <ConfirmScreen
        title={t('wearable.disconnectTitle')}
        message={t('wearable.disconnectText')}
        confirmLabel={t('wearable.disconnectYes')}
        cancelLabel={t('wearable.disconnectNo')}
        busy={busy}
        onCancel={() => setConfirming(false)}
        onConfirm={() => void run(() => api('/wearable', 'DELETE'))}
      />
    );
  }

  const status = wearable.data;

  return (
    <StepScreen
      stepKey="wearable-settings"
      title={t('wearable.title')}
      description={t('wearable.intro')}
      onBack={() => navigate(-1)}
    >
      {error && <ErrorMessage>{t('errors.generic')}</ErrorMessage>}

      {!consent && (
        <Card label={t('consent.wearable.title')}>
          <p className="text-lg">{t('wearable.noConsent')}</p>
          <BigButton
            variant="secondary"
            disabled={busy}
            onClick={() => void run(() => api('/consents/wearable', 'PUT', { granted: true }))}
          >
            {t('wearable.enable')}
          </BigButton>
        </Card>
      )}

      {consent && wearable.isLoading && <Loading label={t('common.loading')} />}

      {consent && status && (
        <Card label={t('wearable.title')}>
          <p className="text-lg font-bold">
            {status.connected ? `✓ ${t('wearable.connected')}` : t('wearable.notConnected')}
          </p>
          {status.connected && (
            <>
              <p className="text-lg">
                {status.latest
                  ? readingText(t, status.latest, 'wearable.latest')
                  : t('wearable.noRecent')}
              </p>
              <p className="text-base text-text-muted">
                {t('wearable.readings', { count: status.readings })}
              </p>
              <BigButton
                variant="danger"
                icon="trash"
                disabled={busy}
                onClick={() => setConfirming(true)}
              >
                {t('wearable.disconnect')}
              </BigButton>
            </>
          )}
          {!status.connected && (
            <BigButton
              variant="primary"
              icon="watch"
              disabled={busy}
              onClick={() => void run(() => api('/wearable/demo', 'POST'))}
            >
              {t('wearable.connectDemo')}
            </BigButton>
          )}
          <p className="text-base text-text-muted">{t('wearable.demoNote')}</p>
        </Card>
      )}
    </StepScreen>
  );
}
