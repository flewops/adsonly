import type { Board, NicheTag } from './types';

/*
 * Who lives around a board, as shares of the area's people. These are ILLUSTRATIVE ESTIMATES: a plain
 * city-wide profile, nudged by the crowds the board is strong with and by a small per-locality variation.
 * They are not Census figures and the UI says so on every view.
 */

export interface Share {
  label: string;
  pct: number;
}
export interface Demographics {
  age: Share[];
  medianAge: number;
  female: number;
  income: Share[];
  medianIncomeLakh: number;
  education: Share[];
  graduatePct: number;
  households: number;
}

const hash = (s: string): number => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
/** A repeatable value in [-1, 1] for a locality and a slot, so every visit shows the same numbers. */
const jitter = (locality: string, slot: number): number => ((hash(`${locality}:${slot}`) % 2001) - 1000) / 1000;

/** Rounds to whole percents that add up to exactly 100. */
function toShares(labels: string[], raw: number[]): Share[] {
  const floor = raw.map((v) => Math.max(1, v));
  const total = floor.reduce((a, c) => a + c, 0);
  const pcts = floor.map((v) => Math.round((v / total) * 100));
  const top = pcts.indexOf(Math.max(...pcts));
  pcts[top] += 100 - pcts.reduce((a, c) => a + c, 0);
  return labels.map((label, i) => ({ label, pct: pcts[i] }));
}

/** Median from banded shares, interpolating inside the band that crosses 50%. */
function median(edges: number[], pcts: number[]): number {
  let acc = 0;
  for (let i = 0; i < pcts.length; i++) {
    if (acc + pcts[i] >= 50) return edges[i] + ((50 - acc) / pcts[i]) * (edges[i + 1] - edges[i]);
    acc += pcts[i];
  }
  return edges[edges.length - 1];
}

const AGE_LABELS = ['Under 18', '18–24', '25–34', '35–44', '45–54', '55+'];
const AGE_EDGES = [0, 18, 25, 35, 45, 55, 80];
const INCOME_LABELS = ['Under ₹3 lakh', '₹3–6 lakh', '₹6–12 lakh', '₹12 lakh+'];
const INCOME_EDGES = [0, 3, 6, 12, 30];
const EDU_LABELS = ['Below class 10', 'Class 10 to 12', 'Graduate', 'Postgraduate'];

const AGE_NUDGE: Partial<Record<NicheTag, number[]>> = {
  COLLEGES: [-4, 12, 0, -3, -2, -3],
  IT_CORRIDOR: [-4, 2, 9, 1, -3, -5],
  RESIDENTIAL: [3, 0, -1, 1, 0, -3],
  HOSPITALS: [0, -2, -1, 0, 1, 2],
};
const INCOME_NUDGE: Partial<Record<NicheTag, number[]>> = {
  IT_CORRIDOR: [-12, -8, 8, 12],
  RETAIL: [-4, 0, 3, 1],
  COLLEGES: [-3, 0, 2, 1],
};
const EDU_NUDGE: Partial<Record<NicheTag, number[]>> = {
  COLLEGES: [-8, -4, 8, 4],
  IT_CORRIDOR: [-9, -6, 8, 7],
};

const nudged = (base: number[], by: Partial<Record<NicheTag, number[]>>, b: Board, slot: number): number[] =>
  base.map((v, i) => v + b.context.reduce((a, n) => a + (by[n]?.[i] ?? 0), 0) + jitter(b.locality, slot * 10 + i) * 2);

export function demographics(b: Board): Demographics {
  const age = toShares(AGE_LABELS, nudged([14, 10, 19, 17, 15, 25], AGE_NUDGE, b, 1));
  const income = toShares(INCOME_LABELS, nudged([30, 38, 22, 10], INCOME_NUDGE, b, 2));
  const education = toShares(EDU_LABELS, nudged([18, 32, 34, 16], EDU_NUDGE, b, 3));
  return {
    age,
    medianAge: Math.round(median(AGE_EDGES, age.map((s) => s.pct)) * 10) / 10,
    female: Math.round((49.4 + jitter(b.locality, 9) * 1.4) * 10) / 10,
    income,
    medianIncomeLakh: Math.round(median(INCOME_EDGES, income.map((s) => s.pct)) * 10) / 10,
    education,
    graduatePct: education[2].pct + education[3].pct,
    households: Math.round(b.area.population / 3.9),
  };
}
