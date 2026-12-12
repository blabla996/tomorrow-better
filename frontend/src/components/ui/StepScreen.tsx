import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { markScreenChange } from '../../lib/tapGuard';

interface Props {
  /** Changes on every step: resets focus, scroll and the tremor guard. */
  stepKey: string;
  title: string;
  /** e.g. "Pregunta 2 de 6". */
  progress?: string;
  description?: ReactNode;
  onBack: () => void;
  backLabel?: string;
  children: ReactNode;
  /** Main actions, shown at the bottom in the thumb zone. */
  footer?: ReactNode;
}

/**
 * Full-screen step of a flow: back button always visible, one question per screen,
 * actions at the bottom.
 */
export function StepScreen({
  stepKey,
  title,
  progress,
  description,
  onBack,
  backLabel,
  children,
  footer,
}: Props) {
  const { t } = useTranslation();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    markScreenChange();
    scrollRef.current?.scrollTo({ top: 0 });
    headingRef.current?.focus();
  }, [stepKey]);

  return (
    <div className="flex h-dvh flex-col bg-bg">
      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 pt-4 pb-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={onBack}
              className="flex min-h-14 min-w-14 items-center gap-2 rounded-2xl border-2 border-border bg-surface px-4 text-lg font-bold"
            >
              <span aria-hidden="true">←</span>
              {backLabel ?? t('common.back')}
            </button>
            {progress && <p className="text-lg font-bold text-text-muted">{progress}</p>}
          </div>
          <h1 ref={headingRef} tabIndex={-1} className="outline-none">
            {title}
          </h1>
          {description && <div className="text-lg text-text-muted">{description}</div>}
          {children}
        </div>
      </div>
      {footer && (
        <div className="border-t-2 border-border bg-bg">
          <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-4">{footer}</div>
        </div>
      )}
    </div>
  );
}
