import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { BigButton } from '../../components/ui/BigButton';
import { ConfirmScreen } from '../../components/ui/ConfirmScreen';
import { Card, ErrorMessage } from '../../components/ui/Page';
import { StepScreen } from '../../components/ui/StepScreen';
import { api } from '../../lib/api';
import { useMe, useRefresh } from '../../lib/queries';
import { SCOPES, type Scope } from '../../lib/types';

/** Granular consent: revoking is as easy as granting (SPEC §7.2). */
export function Privacy() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const refresh = useRefresh();
  const me = useMe().data!;
  const [revoking, setRevoking] = useState<Scope | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function change(scope: Scope, granted: boolean) {
    setBusy(true);
    setError(false);
    try {
      await api(`/consents/${scope}`, 'PUT', { granted });
      await refresh('me', 'weather', 'rewards', 'wearable', 'prediction');
      setRevoking(null);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  if (revoking) {
    return (
      <ConfirmScreen
        title={t('privacy.revokeTitle', { scope: t(`consent.${revoking}.title`) })}
        message={t(`consent.${revoking}.revokeEffect`)}
        confirmLabel={t('privacy.revokeYes')}
        cancelLabel={t('privacy.revokeNo')}
        busy={busy}
        onCancel={() => setRevoking(null)}
        onConfirm={() => void change(revoking, false)}
      />
    );
  }

  return (
    <StepScreen stepKey="privacy" title={t('privacy.title')} onBack={() => navigate('/ajustes')}>
      <p className="text-lg">{t('privacy.intro')}</p>
      {error && <ErrorMessage>{t('errors.generic')}</ErrorMessage>}
      {SCOPES.map((scope) => {
        const granted = me.consents[scope];
        return (
          <Card key={scope} label={t(`consent.${scope}.title`)}>
            <h2>{t(`consent.${scope}.title`)}</h2>
            <p className="text-lg font-bold">
              {granted ? `✓ ${t('privacy.on')}` : `✕ ${t('privacy.off')}`}
            </p>
            <p className="text-lg">{t(`consent.${scope}.short`)}</p>
            <details className="text-lg">
              <summary className="min-h-14 cursor-pointer py-3 font-bold">
                {t('consent.moreInfo')}
              </summary>
              <p>{t(`consent.${scope}.long`)}</p>
            </details>
            {scope === 'essential' ? (
              <p className="text-base text-text-muted">{t('privacy.essentialNote')}</p>
            ) : granted ? (
              <BigButton variant="secondary" disabled={busy} onClick={() => setRevoking(scope)}>
                {t('privacy.revoke')}
              </BigButton>
            ) : (
              <BigButton
                variant="secondary"
                disabled={busy}
                onClick={() => void change(scope, true)}
              >
                {t('privacy.grant')}
              </BigButton>
            )}
          </Card>
        );
      })}
    </StepScreen>
  );
}
