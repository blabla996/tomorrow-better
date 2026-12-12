/**
 * Tremor protection (CLAUDE.md §4.7):
 * - taps in the first 300 ms after a screen change are ignored;
 * - repeated taps on the same control within 500 ms are ignored.
 */

export const SCREEN_GUARD_MS = 300;
export const REPEAT_GUARD_MS = 500;

let lastScreenChange = 0;
let enabled = true;

export function markScreenChange(): void {
  lastScreenChange = performance.now();
}

/** Tests turn the guard off so clicks are not swallowed. */
export function setTapGuardEnabled(value: boolean): void {
  enabled = value;
}

/** Returns true if this tap must be ignored. `lastTap` is the control's own last tap time. */
export function shouldIgnoreTap(lastTap: number, now: number = performance.now()): boolean {
  if (!enabled) return false;
  return now - lastScreenChange < SCREEN_GUARD_MS || now - lastTap < REPEAT_GUARD_MS;
}
