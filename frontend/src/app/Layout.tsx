import { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet, useLocation } from 'react-router-dom';

import { Icon, type IconName } from '../components/ui/Icon';
import { markScreenChange } from '../lib/tapGuard';

const TABS: { to: string; icon: IconName; labelKey: string }[] = [
  { to: '/', icon: 'home', labelKey: 'nav.home' },
  { to: '/manana', icon: 'sun', labelKey: 'nav.tomorrow' },
  { to: '/agenda', icon: 'calendar', labelKey: 'nav.agenda' },
  { to: '/gastos', icon: 'euro', labelKey: 'nav.costs' },
  { to: '/ajustes', icon: 'settings', labelKey: 'nav.settings' },
];

/** Main layout: scrollable content + bottom navigation in the thumb zone. */
export function Layout() {
  const { t } = useTranslation();
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    markScreenChange();
    mainRef.current?.scrollTo({ top: 0 });
  }, [location.pathname]);

  return (
    <div className="flex h-dvh flex-col bg-bg">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:m-2 focus:rounded-2xl focus:bg-surface focus:p-4"
      >
        {t('nav.skip')}
      </a>
      <main id="contenido" ref={mainRef} className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
      <nav aria-label={t('nav.label')} className="border-t-2 border-border bg-surface">
        <ul className="mx-auto flex max-w-xl flex-wrap">
          {TABS.map((tab) => (
            <li key={tab.to} className="min-w-[4.5rem] flex-1">
              <NavLink
                to={tab.to}
                end={tab.to === '/'}
                className={({ isActive }) =>
                  `flex min-h-16 flex-col items-center justify-center gap-0.5 px-1 py-1 text-base ${
                    isActive
                      ? 'border-t-4 border-primary font-bold text-primary'
                      : 'border-t-4 border-transparent text-text'
                  }`
                }
              >
                <Icon name={tab.icon} />
                <span>{t(tab.labelKey)}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
