import type { ImageSource } from 'expo-image';
import { defaultFilters, rank } from './core/domain/explore';
import { LIVE_BOARDS } from './core/domain/listing';

/** The street photographs of the boards: 26 pictures shared across 95 boards, each framed several ways (as on the web). */
const FULL = [
  require('../assets/boards/photo-00.webp'),
  require('../assets/boards/photo-01.webp'),
  require('../assets/boards/photo-02.webp'),
  require('../assets/boards/photo-03.webp'),
  require('../assets/boards/photo-04.webp'),
  require('../assets/boards/photo-05.webp'),
  require('../assets/boards/photo-06.webp'),
  require('../assets/boards/photo-07.webp'),
  require('../assets/boards/photo-08.webp'),
  require('../assets/boards/photo-09.webp'),
  require('../assets/boards/photo-10.webp'),
  require('../assets/boards/photo-11.webp'),
  require('../assets/boards/photo-12.webp'),
  require('../assets/boards/photo-13.webp'),
  require('../assets/boards/photo-14.webp'),
  require('../assets/boards/photo-15.webp'),
  require('../assets/boards/photo-16.webp'),
  require('../assets/boards/photo-17.webp'),
  require('../assets/boards/photo-18.webp'),
  require('../assets/boards/photo-19.webp'),
  require('../assets/boards/photo-20.webp'),
  require('../assets/boards/photo-21.webp'),
  require('../assets/boards/photo-22.webp'),
  require('../assets/boards/photo-23.webp'),
  require('../assets/boards/photo-24.webp'),
  require('../assets/boards/photo-25.webp'),
] as unknown as ImageSource[];
const SMALL = [
  require('../assets/boards/photo-00-sm.webp'),
  require('../assets/boards/photo-01-sm.webp'),
  require('../assets/boards/photo-02-sm.webp'),
  require('../assets/boards/photo-03-sm.webp'),
  require('../assets/boards/photo-04-sm.webp'),
  require('../assets/boards/photo-05-sm.webp'),
  require('../assets/boards/photo-06-sm.webp'),
  require('../assets/boards/photo-07-sm.webp'),
  require('../assets/boards/photo-08-sm.webp'),
  require('../assets/boards/photo-09-sm.webp'),
  require('../assets/boards/photo-10-sm.webp'),
  require('../assets/boards/photo-11-sm.webp'),
  require('../assets/boards/photo-12-sm.webp'),
  require('../assets/boards/photo-13-sm.webp'),
  require('../assets/boards/photo-14-sm.webp'),
  require('../assets/boards/photo-15-sm.webp'),
  require('../assets/boards/photo-16-sm.webp'),
  require('../assets/boards/photo-17-sm.webp'),
  require('../assets/boards/photo-18-sm.webp'),
  require('../assets/boards/photo-19-sm.webp'),
  require('../assets/boards/photo-20-sm.webp'),
  require('../assets/boards/photo-21-sm.webp'),
  require('../assets/boards/photo-22-sm.webp'),
  require('../assets/boards/photo-23-sm.webp'),
  require('../assets/boards/photo-24-sm.webp'),
  require('../assets/boards/photo-25-sm.webp'),
] as unknown as ImageSource[];
const COUNT = 26;
const FOCUS: [number, number][] = [
  [48, 40], [48, 38], [50, 45], [50, 25], [48, 38], [58, 38], [38, 38], [50, 52], [58, 40], [30, 45], [58, 40], [55, 28], [50, 25],
  [58, 38], [62, 48], [50, 20], [45, 38], [60, 30], [50, 45], [50, 42], [60, 45], [58, 38], [50, 32], [65, 40], [40, 32], [48, 38],
];
const FRAMES: ((fx: number, fy: number) => { z: number; x: number; y: number; r?: number })[] = [
  (fx, fy) => ({ z: 1, x: fx, y: fy }),
  (fx, fy) => ({ z: 1.45, x: fx, y: fy }),
  (fx, fy) => ({ z: 1.4, x: fx, y: Math.min(96, fy + 30) }),
  (fx, fy) => ({ z: 1.35, x: fx < 50 ? Math.min(92, fx + 26) : Math.max(8, fx - 26), y: fy }),
  (fx, fy) => ({ z: 1.25, x: fx, y: fy, r: -2.5 }),
  (fx, fy) => ({ z: 1.5, x: Math.min(92, fx + 10), y: Math.max(8, fy - 8), r: 2.5 }),
];

let place: Map<string, number> | undefined;
/** The photo order follows the ranking of the listings, so it is worked out again after they change. */
export const resetBoardOrder = () => {
  place = undefined;
};
const num = (id: string): number => {
  place ??= new Map(rank(LIVE_BOARDS, defaultFilters).map((b, i) => [b.id, i + 1]));
  const p = place.get(id);
  if (p) return p;
  const n = Number(id.replace(/\D/g, ''));
  return n > 0 ? n : 7;
};

export interface BoardShot {
  source: ImageSource;
  sm: ImageSource;
  focus: { left: string; top: string };
  origin: string;
  zoom: number;
  rotate: string;
}

/** Framing  (0, 1 or 2) of a board's photograph. The same board and slot always give the same crop. */
export function boardShot(boardId: string, slot: number): BoardShot {
  const n = num(boardId);
  const i = (n * 7) % COUNT;
  const frame = (Math.floor((n - 1) / COUNT) + slot * 2) % FRAMES.length;
  const [fx, fy] = FOCUS[i];
  const { z, x, y, r = 0 } = FRAMES[frame](fx, fy);
  return { source: FULL[i], sm: z > 1 ? FULL[i] : SMALL[i], focus: { left: fx + '%', top: fy + '%' }, origin: x + '% ' + y + '%', zoom: z, rotate: r + 'deg' };
}
