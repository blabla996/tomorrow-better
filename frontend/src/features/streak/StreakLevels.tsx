import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { Icon } from '../../components/ui/Icon';
import { Card, Loading } from '../../components/ui/Page';
import { StepScreen } from '../../components/ui/StepScreen';
import { formatCentsRounded } from '../../lib/money';
import { useStreak } from '../../lib/queries';
import { LevelProgress, MAX_LEVEL, levelIcon } from './StreakCard';

const LEVELS = Array.from({ length: MAX_LEVEL }, (_, i) => i + 1);

function perDay(level: number): string {
  return formatCentsRounded(level * 100);
}

/** Detail of the streak: progress and every level with what it pays (SPEC §2.4). */
export function StreakLevels() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const streak = useStreak();
  const s = streak.data;

  return (
    <StepScreen stepKey="streak-levels" title={t('streak.levelsTitle')} onBack={() => navigate(-1)}>
      {streak.isLoading && <Loading label={t('common.loading')} />}
      {s && (
        <>
          <Card label={t('streak.title')}>
            <p className="text-2xl font-bold">
              {t('streak.levelName', { level: s.level })} ·{' '}
              {t('streak.perDay', { amount: perDay(s.level) })}
            </p>
            <p className="text-lg font-bold">{t('streak.days', { count: s.streak_days })}</p>
            <LevelProgress streak={s} />
          </Card>

          <p className="text-lg">{t('streak.levelsIntro')}</p>
          <ol className="flex flex-col gap-3">
            {LEVELS.map((level) => {
              const current = level === s.level;
              return (
                <li
                  key={level}
                  className={`flex items-center gap-3 rounded-2xl p-3 text-lg ${
                    current ? 'border-[3px] border-primary bg-selected' : 'border-2 border-border'
                  }`}
                >
                  <Icon name={levelIcon(level)} />
                  <span className="flex flex-1 flex-col">
                    <span className="font-bold">
                      {t('streak.levelName', { level })} ·{' '}
                      {t('streak.perDay', { amount: perDay(level) })}
                    </span>
                    <span className="text-base text-text-muted">
                      {level === MAX_LEVEL
                        ? t('streak.levelYearFrom', { year: level })
                        : t('streak.levelYear', { year: level })}
                    </span>
                  </span>
                  {current && <span className="font-bold">✓ {t('streak.current')}</span>}
                </li>
              );
            })}
          </ol>
          <p className="text-lg">{t('piggy.how3')}</p>
        </>
      )}
    </StepScreen>
  );
}
