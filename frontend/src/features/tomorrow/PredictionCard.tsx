import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { BigButton } from '../../components/ui/BigButton';
import { Icon } from '../../components/ui/Icon';
import { Card, Loading } from '../../components/ui/Page';
import { usePrediction } from '../../lib/queries';
import { RISK_LEVELS, type RiskLevel } from '../../lib/types';
import { hasEstimate, percentOf, reasonText } from './predictionText';

/** Five boxes, filled up to the level. Always shown next to the level in words. */
export function LevelMeter({ level }: { level: RiskLevel }) {
  const { t } = useTranslation();
  const n = RISK_LEVELS.indexOf(level) + 1;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex gap-1" aria-hidden="true">
        {RISK_LEVELS.map((value, i) => (
          <span
            key={value}
            className={`h-4 w-8 rounded-md border-2 border-primary ${i < n ? 'bg-primary' : 'bg-surface'}`}
          />
        ))}
      </div>
      <span className="text-base text-text-muted">{t('prediction.scale', { n })}</span>
    </div>
  );
}

/** Tomorrow's fatigue risk and its reasons (SPEC §4). */
export function PredictionCard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const prediction = usePrediction();
  const p = prediction.data;

  return (
    <Card label={t('tomorrow.predictionTitle')}>
      <h2 className="flex items-center gap-3">
        <Icon name="gauge" className="h-8 w-8" />
        {t('tomorrow.predictionTitle')}
      </h2>

      {prediction.isLoading && <Loading label={t('common.loading')} />}
      {prediction.isError && !p && <p className="text-lg">{t('tomorrow.predictionSoon')}</p>}

      {p && (
        <>
          {hasEstimate(p) ? (
            <>
              <p className="text-3xl font-bold">{t(`prediction.level.${p.level}`)}</p>
              <LevelMeter level={p.level} />
            </>
          ) : (
            <p className="text-2xl font-bold">{t('prediction.noEstimate')}</p>
          )}

          <h3 className="pt-2 text-xl font-bold">{t('prediction.whyTitle')}</h3>
          <ul className="flex flex-col gap-3 text-lg">
            {p.reasons.map((reason, i) => (
              <li key={`${reason.code}-${i}`} className="flex gap-3">
                <span aria-hidden="true" className="font-bold">
                  •
                </span>
                <span>{reasonText(t, reason)}</span>
              </li>
            ))}
          </ul>

          <h3 className="pt-2 text-xl font-bold">{t('prediction.learnedTitle')}</h3>
          {p.learned.length === 0 ? (
            <p className="text-lg">{t('prediction.nothingLearned')}</p>
          ) : (
            <ul className="flex flex-col gap-3 text-lg">
              {p.learned.map((l) => (
                <li key={l.factor}>
                  <p className="font-bold">{t(`prediction.factorLabel.${l.factor}`)}</p>
                  <p>
                    {t('prediction.learnedLine', {
                      percent: percentOf(l.exposed_hard, l.exposed_days),
                      otherPercent: percentOf(l.other_hard, l.other_days),
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}

          {!p.sources.wearable && (
            <BigButton
              variant="secondary"
              icon="watch"
              hint={t('prediction.connectHint')}
              onClick={() => navigate('/ajustes/pulsera')}
            >
              {t('prediction.connectWearable')}
            </BigButton>
          )}
        </>
      )}
    </Card>
  );
}
