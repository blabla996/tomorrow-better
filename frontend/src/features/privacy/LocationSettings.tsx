import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { StepScreen } from '../../components/ui/StepScreen';
import { useMe, useRefresh } from '../../lib/queries';
import { LocationPicker } from '../onboarding/LocationPicker';

export function LocationSettings() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const refresh = useRefresh();
  const me = useMe().data!;

  return (
    <StepScreen
      stepKey="location-settings"
      title={t('settings.municipality')}
      description={
        me.profile.municipality
          ? t('location.current', { name: me.profile.municipality })
          : t('onboarding.locationText')
      }
      onBack={() => navigate(-1)}
    >
      {me.consents.weather_location ? (
        <LocationPicker
          onSaved={async () => {
            await refresh('me', 'weather', 'prediction');
            navigate(-1);
          }}
        />
      ) : (
        <p className="text-lg">{t('weather.noConsent')}</p>
      )}
    </StepScreen>
  );
}
