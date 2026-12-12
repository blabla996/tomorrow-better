import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { BigButton } from '../../components/ui/BigButton';
import { ChoiceList } from '../../components/ui/ChoiceList';
import { ErrorMessage } from '../../components/ui/Page';
import { StepScreen } from '../../components/ui/StepScreen';
import { api, clearApiCache } from '../../lib/api';
import { useRefresh } from '../../lib/queries';
import { SCOPES, type Me, type Scope } from '../../lib/types';
import { LocationPicker } from './LocationPicker';

type Step =
  | { kind: 'consent'; index: number }
  | { kind: 'essential_needed' }
  | { kind: 'condition' }
  | { kind: 'location' };

/** Layered consent (SPEC §7.2), condition and municipality. */
export function Onboarding({ me }: { me: Me }) {
  const { t } = useTranslation();
  const refresh = useRefresh();
  const [step, setStep] = useState<Step>(
    me.consents.essential ? { kind: 'condition' } : { kind: 'consent', index: 0 },
  );
  const [granted, setGranted] = useState<Record<Scope, boolean>>(me.consents);
  const [condition, setCondition] = useState(me.profile.condition);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch {
      setError(t('errors.generic'));
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    await run(async () => {
      await api('/profile', 'PUT', { ui_prefs: { onboarded: true } });
      await refresh('me');
    });
  }

  async function logout() {
    await api('/auth/logout', 'POST').catch(() => undefined);
    clearApiCache();
    await refresh('me');
  }

  if (step.kind === 'consent') {
    const scope = SCOPES[step.index];
    const answer = (value: boolean) =>
      run(async () => {
        if (scope === 'essential' && !value) {
          setStep({ kind: 'essential_needed' });
          return;
        }
        await api(`/consents/${scope}`, 'PUT', { granted: value });
        setGranted((g) => ({ ...g, [scope]: value }));
        if (step.index + 1 < SCOPES.length) setStep({ kind: 'consent', index: step.index + 1 });
        else setStep({ kind: 'condition' });
      });
    return (
      <StepScreen
        stepKey={`consent-${scope}`}
        title={t(`consent.${scope}.title`)}
        progress={t('onboarding.consentProgress', { n: step.index + 1, total: SCOPES.length })}
        onBack={() =>
          step.index === 0 ? void logout() : setStep({ kind: 'consent', index: step.index - 1 })
        }
        footer={
          <div className="grid grid-cols-1 gap-4 min-[22rem]:grid-cols-2">
            <BigButton variant="secondary" onClick={() => void answer(false)} disabled={busy}>
              {t('consent.no')}
            </BigButton>
            <BigButton variant="secondary" onClick={() => void answer(true)} disabled={busy}>
              {t('consent.yes')}
            </BigButton>
          </div>
        }
      >
        <p className="text-xl">{t(`consent.${scope}.short`)}</p>
        <details className="rounded-2xl border-2 border-border bg-surface p-4 text-lg">
          <summary className="min-h-14 cursor-pointer py-3 font-bold">
            {t('consent.moreInfo')}
          </summary>
          <p className="pt-2">{t(`consent.${scope}.long`)}</p>
        </details>
        {scope === 'essential' && <p className="text-base">{t('common.notMedical')}</p>}
        {error && <ErrorMessage>{error}</ErrorMessage>}
      </StepScreen>
    );
  }

  if (step.kind === 'essential_needed') {
    return (
      <StepScreen
        stepKey="essential-needed"
        title={t('onboarding.essentialNeededTitle')}
        onBack={() => setStep({ kind: 'consent', index: 0 })}
        footer={
          <>
            <BigButton variant="primary" onClick={() => setStep({ kind: 'consent', index: 0 })}>
              {t('onboarding.reviewAgain')}
            </BigButton>
            <BigButton variant="secondary" onClick={() => void logout()}>
              {t('onboarding.leave')}
            </BigButton>
          </>
        }
      >
        <p className="text-lg">{t('onboarding.essentialNeededText')}</p>
      </StepScreen>
    );
  }

  if (step.kind === 'condition') {
    const next = () =>
      run(async () => {
        await api('/profile', 'PUT', { condition });
        if (granted.weather_location) setStep({ kind: 'location' });
        else await finish();
      });
    return (
      <StepScreen
        stepKey="condition"
        title={t('onboarding.conditionTitle')}
        onBack={() => setStep({ kind: 'consent', index: SCOPES.length - 1 })}
        footer={
          <BigButton variant="primary" onClick={() => void next()} disabled={busy}>
            {t('common.continue')}
          </BigButton>
        }
      >
        <ChoiceList
          label={t('onboarding.conditionTitle')}
          options={[
            { value: 'MS', label: t('condition.MS') },
            { value: 'ALS', label: t('condition.ALS') },
            { value: 'OTHER', label: t('condition.OTHER') },
          ]}
          selected={condition}
          onSelect={setCondition}
        />
        {error && <ErrorMessage>{error}</ErrorMessage>}
      </StepScreen>
    );
  }

  return (
    <StepScreen
      stepKey="location"
      title={t('onboarding.locationTitle')}
      description={t('onboarding.locationText')}
      onBack={() => setStep({ kind: 'condition' })}
      footer={
        <BigButton variant="secondary" onClick={() => void finish()} disabled={busy}>
          {t('onboarding.locationLater')}
        </BigButton>
      }
    >
      <LocationPicker onSaved={() => void finish()} />
      {error && <ErrorMessage>{error}</ErrorMessage>}
    </StepScreen>
  );
}
