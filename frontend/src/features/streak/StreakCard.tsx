import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { BigButton } from '../../components/ui/BigButton';
import { Card } from '../../components/ui/Page';
import { Icon, type IconName } from '../../components/ui/Icon';
import type { Streak } from '../../lib/types';

/** One level per year of streak; level N pays N € per day, up to 10 € (SPEC §2.2). */
export const DAYS_PER_LEVEL = 365;
export const MAX_LEVEL = 10;

export function levelIcon(level: number): IconName {
  if (level === 1) return 'seed';
  if (level <= 4) return 'sprout';
  return 'tree';
}

/** Days still missing for the next level (null at the top level). */
export function daysToNext(streak: Streak): number | null {
  return streak.next_level_at === null ? null : streak.next_level_at - streak.streak_days;
}

/** Bar with the progress inside the current level, always with the same info in words. */
export function LevelProgress({ streak }: { streak: Streak }) {
  const { t } = useTranslation();
  const toNext = daysToNext(streak);
  const done = toNext === null ? DAYS_PER_LEVEL : DAYS_PER_LEVEL - toNext;
  const percent = Math.max(0, Math.min(100, Math.round((done / DAYS_PER_LEVEL) * 100)));
  const label =
    toNext === null
      ? t('streak.maxLevel')
      : t('streak.toNext', { count: toNext, next: streak.level + 1 });
  return (
    <div className="flex flex-col gap-2">
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={label}
        className="h-5 w-full overflow-hidden rounded-full border-2 border-primary bg-surface"
      >
        <div className="h-full bg-primary" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-lg">{label}</p>
    </div>
  );
}

/** Short streak summary: level, days and progress. Euros only in the detail page. */
export function StreakCard({ streak }: { streak: Streak }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Card label={t('streak.title')}>
      <div className="flex items-center gap-4">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-growth text-on-growth">
          <Icon name={levelIcon(streak.level)} className="h-9 w-9" />
        </span>
        <div className="flex flex-col">
          <p className="text-base text-text-muted">{t('streak.title')}</p>
          <p className="text-2xl font-bold">{t('streak.levelName', { level: streak.level })}</p>
          <p className="text-lg font-bold">{t('streak.days', { count: streak.streak_days })}</p>
        </div>
      </div>
      <LevelProgress streak={streak} />
      <BigButton variant="secondary" icon="sprout" onClick={() => navigate('/racha')}>
        {t('streak.seeLevels')}
      </BigButton>
    </Card>
  );
}
