import { DEFAULT_PRICING, type PricingConfig } from '../config/product';
import { BOARD_BY_ID, DESIGN_PACKAGES } from '../data/boards';
import { formatMoney, mulBps, toBps } from './money';
import type { Board, Money, ServiceSel } from './types';

export type LineKind = 'RENT' | 'DESIGN' | 'PRINTING' | 'INSTALLATION' | 'REMOVAL' | 'PLATFORM_FEE' | 'GST';

export interface PriceLine {
  id: string;
  placementId: string; // '' for campaign-level lines (GST)
  boardName: string;
  kind: LineKind;
  label: string;
  amount: Money;
  formula: string;
}

export interface DraftPlacement {
  id: string;
  boardId: string;
  periods: number;
  periodDays: number;
  services: ServiceSel;
}

export interface PriceBreakdown {
  lines: PriceLine[];
  subtotal: Money;
  gst: Money;
  total: Money;
  perPlacement: Record<string, { rent: Money; subtotal: Money; lines: PriceLine[] }>;
}

/** Any whole number of days, from a week to half a year. */
export const MIN_DAYS = 7;
export const MAX_DAYS = 180;
export const minDays = (_board: Board): number => MIN_DAYS;

/** A listed rate (7 or 30 days) is used as listed; any other length is the 30-day rent pro rata, rounded to the paisa. */
export const rentFor = (board: Board, periodDays: number): Money => {
  const entry = board.rateCard.find((r) => r.periodDays === periodDays);
  if (entry) return entry.rent;
  const month = board.rateCard.find((r) => r.periodDays === 30);
  if (!month) throw new Error(`${board.id} has no 30-day rate`);
  return Math.round((month.rent * periodDays) / 30);
};

/**
 * The single source of truth for money. Every screen that shows an amount calls this (or reads a
 * stored result of it). Integer paise throughout; half-up rounding only on the GST line (and the
 * platform fee, which is exact for sane rents).
 */
export function priceBreakdown(
  placements: DraftPlacement[],
  getBoardFn: (id: string) => Board = (id) => BOARD_BY_ID[id],
  cfg: PricingConfig = DEFAULT_PRICING,
): PriceBreakdown {
  const lines: PriceLine[] = [];
  const perPlacement: PriceBreakdown['perPlacement'] = {};

  for (const p of placements) {
    const board = getBoardFn(p.boardId);
    const area = board.sizeFt.w * board.sizeFt.h;
    const mine: PriceLine[] = [];
    const push = (kind: LineKind, label: string, amount: Money, formula: string) =>
      mine.push({ id: `${p.id}:${kind}`, placementId: p.id, boardName: board.locality, kind, label, amount, formula });

    const unitRent = rentFor(board, p.periodDays);
    const rent = unitRent * p.periods;
    const days = p.periodDays * p.periods;
    push('RENT', `Rent · ${days} days`, rent, p.periods === 1 ? `${formatMoney(unitRent)} for ${p.periodDays} days` : `${formatMoney(unitRent)} × ${p.periods} periods of ${p.periodDays} days`);

    const pkg = p.services.design ? DESIGN_PACKAGES.find((d) => d.id === p.services.design) : undefined;
    if (pkg) push('DESIGN', `Design · ${pkg.name}`, pkg.price, `Fixed package price, ${pkg.provider}`);

    const sr = board.serviceRates;
    if (p.services.printing && sr.printingPerSqFt !== undefined)
      push('PRINTING', 'Printing', area * sr.printingPerSqFt, `${formatMoney(sr.printingPerSqFt)}/sq ft × ${area} sq ft`);
    if (p.services.mounting && sr.mountingPerSqFt !== undefined)
      push('INSTALLATION', 'Installation', area * sr.mountingPerSqFt, `${formatMoney(sr.mountingPerSqFt)}/sq ft × ${area} sq ft`);
    if (p.services.removal && sr.removalPerSqFt !== undefined)
      push('REMOVAL', 'Removal', area * sr.removalPerSqFt, `${formatMoney(sr.removalPerSqFt)}/sq ft × ${area} sq ft`);

    const feeBps = toBps(cfg.platformFeeRate);
    push('PLATFORM_FEE', 'Platform fee', mulBps(rent, feeBps), `${feeBps / 100}% of rent (${formatMoney(rent)})`);

    lines.push(...mine);
    perPlacement[p.id] = { rent, subtotal: mine.reduce((s, l) => s + l.amount, 0), lines: mine };
  }

  const subtotal = lines.reduce((s, l) => s + l.amount, 0);
  const gstBps = toBps(cfg.gstRate);
  const gst = mulBps(subtotal, gstBps);
  lines.push({ id: 'GST', placementId: '', boardName: '', kind: 'GST', label: `GST ${gstBps / 100}%`, amount: gst, formula: `${gstBps / 100}% of ${formatMoney(subtotal)}` });
  return { lines, subtotal, gst, total: subtotal + gst, perPlacement };
}

/** Shows the platform fee once, however many boards: its lines are added up into one, placed after the rent and any extras. */
export function withSingleFee(lines: PriceLine[]): PriceLine[] {
  const fees = lines.filter((l) => l.kind === 'PLATFORM_FEE');
  if (fees.length < 2) return lines;
  const one: PriceLine = { ...fees[0], id: 'FEE', boardName: '', placementId: '', amount: fees.reduce((s, l) => s + l.amount, 0), formula: fees[0].formula };
  const rest = lines.filter((l) => l.kind !== 'PLATFORM_FEE');
  const gst = rest.findIndex((l) => l.kind === 'GST');
  return gst < 0 ? [...rest, one] : [...rest.slice(0, gst), one, ...rest.slice(gst)];
}

/** D3: first = floor(rent / 2), final = rent − first. No rounding loss. */
export const splitRent = (rent: Money): { first: Money; final: Money } => {
  const first = Math.floor(rent / 2);
  return { first, final: rent - first };
};
