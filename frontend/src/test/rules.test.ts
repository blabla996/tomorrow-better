/**
 * Project rules checked over the source code:
 * - no sliders anywhere (SPEC §1.4, CLAUDE.md §4.2);
 * - every literal t('key') exists in es.json (CLAUDE.md: all texts in locales).
 */
import { describe, expect, it } from 'vitest';

import es from '../locales/es.json';
import { digitsToCents, formatCentsRounded } from '../lib/money';

const sources = import.meta.glob(['../**/*.{ts,tsx}', '!../test/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function hasKey(key: string): boolean {
  let node: unknown = es;
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null) return false;
    node = (node as Record<string, unknown>)[part];
  }
  if (node !== undefined) return true;
  // Plural forms: key_one / key_other
  const parent = key.split('.').slice(0, -1);
  const last = key.split('.').at(-1)!;
  let container: unknown = es;
  for (const part of parent) container = (container as Record<string, unknown>)?.[part];
  return (
    typeof container === 'object' &&
    container !== null &&
    `${last}_other` in (container as Record<string, unknown>)
  );
}

describe('project rules', () => {
  it('has no range inputs (sliders)', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(30);
    for (const [file, code] of Object.entries(sources)) {
      expect(code, file).not.toMatch(/type=["']range["']/);
    }
  });

  it('every literal translation key exists in es.json', () => {
    const missing: string[] = [];
    for (const [file, code] of Object.entries(sources)) {
      for (const match of code.matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)) {
        if (!hasKey(match[1])) missing.push(`${file}: ${match[1]}`);
      }
    }
    expect(missing).toEqual([]);
  });
});

describe('money', () => {
  it('converts typed digits to integer cents', () => {
    expect(digitsToCents('45')).toBe(4500);
    expect(digitsToCents('45,5')).toBe(4550);
    expect(digitsToCents('45,05')).toBe(4505);
    expect(digitsToCents('0,99')).toBe(99);
    expect(digitsToCents('')).toBe(0);
  });

  it('always groups thousands', () => {
    expect(formatCentsRounded(292500).replace(/\s/g, ' ')).toBe('2.925 €');
  });
});
