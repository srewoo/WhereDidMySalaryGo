/** Money formatting. Defaults to INR with Indian digit grouping (PRD uses ₹). */

const formatters = new Map<string, Intl.NumberFormat>();

function formatterFor(currency: string): Intl.NumberFormat {
  let fmt = formatters.get(currency);
  if (!fmt) {
    fmt = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    });
    formatters.set(currency, fmt);
  }
  return fmt;
}

/** e.g. formatMoney(7788) → "₹7,788". Rounds to whole units. */
export function formatMoney(amount: number, currency = 'INR'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return formatterFor(currency).format(Math.round(safe));
}

/** Compact form for large numbers, e.g. 57600 → "₹57.6K". */
export function formatMoneyCompact(amount: number, currency = 'INR'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(safe);
}

/** Signed percentage label, e.g. 0.34 → "+34%", -0.08 → "-8%". */
export function formatPercentDelta(ratio: number): string {
  if (!Number.isFinite(ratio)) return '0%';
  const pct = Math.round(ratio * 100);
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct}%`;
}
