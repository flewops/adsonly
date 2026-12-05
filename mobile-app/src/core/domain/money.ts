import type { Money } from './types';

const grouped = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const grouped2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Rupees to paise. */
export const inr = (rupees: number): Money => Math.round(rupees * 100);

/** ₹1,23,456 — no decimals when the amount is whole. */
export const formatMoney = (paise: Money, decimals = false): string => {
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(paise);
  return `${sign}₹${abs % 100 === 0 && !decimals ? grouped.format(abs / 100) : grouped2.format(abs / 100)}`; // decimals: always two, so a number that rolls does not lose or gain them on the way
};

/** ₹60K, ₹1.4L, ₹2.1Cr — map pin labels. */
export const formatCompact = (paise: Money): string => {
  const r = paise / 100;
  const trim = (n: number) => String(Math.round(n * 10) / 10);
  if (r >= 1_00_00_000) return `₹${trim(r / 1_00_00_000)}Cr`;
  if (r >= 1_00_000) return `₹${trim(r / 1_00_000)}L`;
  if (r >= 1000) return `₹${trim(r / 1000)}K`;
  return `₹${Math.round(r)}`;
};

/** Plain Indian-grouped integer, e.g. 48,000. */
export const formatCount = (n: number): string => grouped.format(n);

/** n × rate / 10000, rounded half-up (rate in basis points). Integer-safe. */
export const mulBps = (amount: Money, bps: number): Money => Math.floor((amount * bps + 5000) / 10000);

export const toBps = (rate: number): number => Math.round(rate * 10000);
