import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { applyPrefs, autoAdvance } from '../../app/prefs';
import { BigButton } from '../../components/ui/BigButton';
import { ChoiceList } from '../../components/ui/ChoiceList';
import { Card, ErrorMessage, Page } from '../../components/ui/Page';
import { api, clearApiCache } from '../../lib/api';
import { useMe, useRefresh } from '../../lib/queries';
import type { FontScale, ThemePref, UiPrefs } from '../../lib/types';

export function Settings() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const refresh = useRefresh();
  const me = useMe().data!;
  const prefs = me.profile.ui_prefs;
  const [error, setError] = useState<string | null>(null);

  async function update(change: Partial<UiPrefs>) {
    applyPrefs({ ...prefs, ...change }); // instant feedback
    try {
      await api('/profile', 'PUT', { ui_prefs: change });
      await refresh('me');
    } catch {
      setError(t('errors.generic'));
    }
  }

  async function exportData() {
    setError(null);
    try {
      const data = await api<unknown>('/me/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'mejorate-mis-datos.json';
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setError(t('errors.generic'));
    }
  }

  async function logout() {
    await api('/auth/logout', 'POST').catch(() => undefined);
    clearApiCache();
    navigate('/');
    await refresh('me');
  }

  return (
    <Page title={t('settings.title')}>
      {error && <ErrorMessage>{error}</ErrorMessage>}

      <Card label={t('settings.textSize')}>
        <h2>{t('settings.textSize')}</h2>
        <ChoiceList<FontScale>
          label={t('settings.textSize')}
          selected={prefs.font_scale ?? 'normal'}
          options={[
            { value: 'normal', label: t('settings.fontNormal') },
            { value: 'large', label: t('settings.fontLarge') },
            { value: 'xlarge', label: t('settings.fontXLarge') },
          ]}
          onSelect={(font_scale) => void update({ font_scale })}
        />
      </Card>

      <Card label={t('settings.theme')}>
        <h2>{t('settings.theme')}</h2>
        <ChoiceList<ThemePref>
          label={t('settings.theme')}
          selected={prefs.theme ?? 'auto'}
          options={[
            { value: 'auto', label: t('settings.themeAuto') },
            { value: 'light', label: t('settings.themeLight') },
            { value: 'dark', label: t('settings.themeDark') },
          ]}
          onSelect={(theme) => void update({ theme })}
        />
        <BigButton
          icon="contrast"
          selected={prefs.high_contrast === true}
          onClick={() => void update({ high_contrast: !prefs.high_contrast })}
        >
          {t('settings.highContrast')}
        </BigButton>
      </Card>

      <Card label={t('settings.checkin')}>
        <h2>{t('settings.checkin')}</h2>
        <BigButton
          selected={autoAdvance(prefs)}
          hint={t('settings.autoAdvanceHint')}
          onClick={() => void update({ auto_advance: !autoAdvance(prefs) })}
        >
          {t('settings.autoAdvance')}
        </BigButton>
      </Card>

      <Card label={t('settings.privacy')}>
        <h2>{t('settings.privacy')}</h2>
        <BigButton variant="secondary" icon="lock" onClick={() => navigate('/ajustes/privacidad')}>
          {t('settings.consents')}
        </BigButton>
        {me.consents.weather_location && (
          <BigButton
            variant="secondary"
            icon="pin"
            hint={me.profile.municipality ?? t('settings.noMunicipality')}
            onClick={() => navigate('/ajustes/municipio')}
          >
            {t('settings.municipality')}
          </BigButton>
        )}
        <BigButton
          variant="secondary"
          icon="watch"
          hint={me.consents.wearable ? undefined : t('settings.wearableOff')}
          onClick={() => navigate('/ajustes/pulsera')}
        >
          {t('settings.wearable')}
        </BigButton>
        <BigButton variant="secondary" icon="download" onClick={() => void exportData()}>
          {t('settings.export')}
        </BigButton>
      </Card>

      <Card label={t('settings.account')}>
        <h2>{t('settings.account')}</h2>
        <p className="text-lg break-all">{me.user.email}</p>
        <BigButton variant="secondary" icon="logout" onClick={() => void logout()}>
          {t('settings.logout')}
        </BigButton>
        <BigButton variant="danger" icon="trash" onClick={() => navigate('/ajustes/borrar')}>
          {t('settings.deleteAccount')}
        </BigButton>
      </Card>

      <section className="flex flex-col gap-2 text-base text-text-muted">
        <p>{t('common.notMedical')}</p>
        <p>{t('weather.attribution')}</p>
        <p>{t('settings.version', { version: '0.1.0' })}</p>
      </section>
    </Page>
  );
}
