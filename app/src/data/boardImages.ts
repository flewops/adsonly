import type { CSSProperties } from 'react';
import { defaultFilters, rank } from '../domain/explore';
import { LIVE_BOARDS } from '../domain/listing';

/**
 * The street photographs of the boards. There are 26 photographs for 95 boards, so some are shown more than once. They are
 * spread so that no two boards in a row share one, a board's own three photos are three different pictures, and every time a
 * photograph comes round again it is framed from a different distance and side. Files are in public/boards (the originals are
 * kept in assets/adsonly billboards).
 */
const COUNT = 26;
const BASE = import.meta.env.BASE_URL;

/** Where the billboard sits in each photograph, in percent from the top left. Crops keep it in frame. */
const FOCUS: [number, number][] = [
  [48, 40], [48, 38], [50, 45], [50, 25], [48, 38], [58, 38], [38, 38], [50, 52], [58, 40], [30, 45], [58, 40], [55, 28], [50, 25],
  [58, 38], [62, 48], [50, 20], [45, 38], [60, 30], [50, 45], [50, 42], [60, 45], [58, 38], [50, 32], [65, 40], [40, 32], [48, 38],
];
/**
 * Four framings of every photograph, so 26 photographs read as 104 different pictures: the whole scene, a tight shot of the
 * billboard, the street below it, and the surroundings to one side. A photograph that comes round again is cut a different way.
 */
const FRAMES: ((fx: number, fy: number) => { z: number; x: number; y: number; r?: number })[] = [
  (fx, fy) => ({ z: 1, x: fx, y: fy }),
  (fx, fy) => ({ z: 1.45, x: fx, y: fy }),
  (fx, fy) => ({ z: 1.4, x: fx, y: Math.min(96, fy + 30) }),
  (fx, fy) => ({ z: 1.35, x: fx < 50 ? Math.min(92, fx + 26) : Math.max(8, fx - 26), y: fy }),
  // a slight tilt, as if shot from a different angle
  (fx, fy) => ({ z: 1.25, x: fx, y: fy, r: -2.5 }),
  (fx, fy) => ({ z: 1.5, x: Math.min(92, fx + 10), y: Math.max(8, fy - 8), r: 2.5 }),
];

// the order the listing opens in: the first 26 boards in it get 26 different photographs, whatever the board numbers are
let place: Map<string, number> | undefined;
/** The listing changed: work out the photograph order again. */
export const resetBoardOrder = () => {
  place = undefined;
};
const position = (id: string): number | undefined => {
  place ??= new Map(rank(LIVE_BOARDS, defaultFilters).map((b, i) => [b.id, i + 1]));
  return place.get(id);
};
const num = (id: string): number => {
  const p = position(id);
  if (p) return p;
  const n = Number(id.replace(/\D/g, ''));
  return n > 0 ? n : [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
};

export interface BoardImage {
  src: string;
  sm: string;
  style: CSSProperties;
}

/** Which of the 26 photographs a board shows. A board has one photograph: its carousel shows that same picture framed three ways. 7 shares no factor with 26, so 26 boards in a row never repeat. */
export const boardPhotoIndex = (boardId: string, _slot = 0): number => (num(boardId) * 7) % COUNT;

/** Framing `slot` (0, 1 or 2) of a board's photograph: the whole scene, then closer and from another side or angle. The same board and slot always give the same crop. */
export function boardImage(boardId: string, slot: number): BoardImage {
  const n = num(boardId);
  const i = boardPhotoIndex(boardId, slot);
  const frame = (Math.floor((n - 1) / COUNT) + slot * 2) % FRAMES.length; // (photograph, framing) is never the same for two boards
  const [fx, fy] = FOCUS[i];
  const { z, x, y, r = 0 } = FRAMES[frame](fx, fy);
  const id = String(i).padStart(2, '0');
  return {
    src: `${BASE}boards/photo-${id}.webp`,
    sm: z > 1 ? `${BASE}boards/photo-${id}.webp` : `${BASE}boards/photo-${id}-sm.webp`, // a close crop needs the large file
    style: { objectPosition: `${fx}% ${fy}%`, transformOrigin: `${x}% ${y}%`, ['--z' as string]: z, ['--r' as string]: `${r}deg` } as CSSProperties,
  };
}
