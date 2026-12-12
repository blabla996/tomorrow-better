/** Money is always integer cents (CLAUDE.md §7). */

// es-ES does not group 4-digit numbers by default ("2340 €"); we always want "2.340 €".
const GROUPING = { useGrouping: 'always' } as unknown as Intl.NumberFormatOptions;
const euro = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', ...GROUPING });
const euroNoDecimals = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
  ...GROUPING,
});

export function formatCents(cents: number): string {
  return euro.format(cents / 100);
}

/** For big headline numbers: "2.340 €" */
export function formatCentsRounded(cents: number): string {
  return euroNoDecimals.format(Math.round(cents / 100));
}

/**
 * Typed digits from the number pad -> cents. The pad has a comma key; at most 2 decimals.
 * "45" -> 4500, "45,5" -> 4550, "45,50" -> 4550.
 */
export function digitsToCents(text: string): number {
  if (!text) return 0;
  const [whole, decimals = ''] = text.split(',');
  const euros = Number.parseInt(whole || '0', 10);
  const cents = Number.parseInt((decimals + '00').slice(0, 2), 10);
  return euros * 100 + cents;
}
