import { useLayoutEffect, type ReactNode } from 'react';

import { markScreenChange } from '../../lib/tapGuard';

interface Props {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  /** Main actions, sticky at the bottom of the page (thumb zone). */
  actions?: ReactNode;
}

/** A main tab page (shown with the bottom navigation). */
export function Page({ title, subtitle, children, actions }: Props) {
  useLayoutEffect(() => {
    markScreenChange();
  }, []);

  return (
    <>
      <div className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 pt-6 pb-8">
        <header className="flex flex-col gap-1">
          <h1>{title}</h1>
          {subtitle && <p className="text-lg text-text-muted">{subtitle}</p>}
        </header>
        {children}
      </div>
      {actions && (
        <div className="sticky bottom-0 border-t-2 border-border bg-bg">
          <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-4">{actions}</div>
        </div>
      )}
    </>
  );
}

export function Card({
  children,
  className = '',
  as: Tag = 'section',
  label,
}: {
  children: ReactNode;
  className?: string;
  as?: 'section' | 'div' | 'article';
  label?: string;
}) {
  return (
    <Tag
      aria-label={label}
      className={`flex flex-col gap-3 rounded-2xl border-2 border-border bg-surface p-4 ${className}`}
    >
      {children}
    </Tag>
  );
}

/** Persistent message (never disappears by itself, CLAUDE.md §4.8). */
export function Notice({
  children,
  tone = 'info',
}: {
  children: ReactNode;
  tone?: 'info' | 'success';
}) {
  const style = tone === 'success' ? 'border-growth bg-surface' : 'border-primary bg-selected';
  return (
    <div
      role="status"
      className={`flex gap-3 rounded-2xl border-l-8 border-2 p-4 text-lg ${style}`}
    >
      <span aria-hidden="true" className="text-2xl leading-none">
        {tone === 'success' ? '✓' : 'ℹ'}
      </span>
      <div className="flex-1">{children}</div>
    </div>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <p role="status" className="py-6 text-center text-lg text-text-muted">
      {label}
    </p>
  );
}

export function ErrorMessage({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-2xl border-2 border-border bg-surface p-4 text-lg font-bold">
      <span aria-hidden="true">⚠ </span>
      {children}
    </p>
  );
}
