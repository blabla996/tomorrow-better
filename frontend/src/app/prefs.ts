/** Applies the display preferences (text size, theme, contrast) to <html>. */

import type { UiPrefs } from '../lib/types';

const KEY = 'mejorate.prefs';

export function applyPrefs(prefs: UiPrefs): void {
  const root = document.documentElement;
  root.classList.toggle('text-large', prefs.font_scale === 'large');
  root.classList.toggle('text-xlarge', prefs.font_scale === 'xlarge');
  root.classList.toggle('theme-light', prefs.theme === 'light');
  root.classList.toggle('theme-dark', prefs.theme === 'dark');
  root.classList.toggle('high-contrast', prefs.high_contrast === true);
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

/** Applied before the first render so the text size does not jump. */
export function applyStoredPrefs(): void {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored) applyPrefs(JSON.parse(stored) as UiPrefs);
  } catch {
    // ignore
  }
}

export function autoAdvance(prefs: UiPrefs): boolean {
  return prefs.auto_advance !== false;
}
