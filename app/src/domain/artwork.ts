import type { Board } from './types';

/** The width-to-height ratio a board needs, from its own artwork spec. */
export const boardRatio = (b: Board): number => (b.creative.kind === 'STATIC' ? b.creative.printMm.w / b.creative.printMm.h : b.creative.resolution.w / b.creative.resolution.h);

export interface ArtworkFit {
  /** Share of the image cut off to fill the face, 0 to 1. */
  crop: number;
  quality: 'good' | 'fair' | 'low';
  /** What to tell the person, in plain words; empty when there is nothing to say. */
  notes: string[];
}

/**
 * The artwork is fitted to the board for them: scaled to fill the face and centred, so only the shape matters, never an exact
 * pixel size. What we do tell them is when a lot of the picture will be cut off, and when the file is too small to look sharp.
 */
export function artworkFit(b: Board, w: number, h: number): ArtworkFit {
  const want = boardRatio(b);
  const got = w / h;
  const crop = got > want ? 1 - want / got : 1 - got / want;
  const long = Math.max(w, h);
  const need = b.creative.kind === 'DIGITAL' ? b.creative.resolution.w : 2400;
  const quality = long >= need ? 'good' : long >= need * 0.5 ? 'fair' : 'low';
  const notes: string[] = [];
  if (crop > 0.12) {
    const side = got > want ? 'left and right' : 'top and bottom';
    notes.push(`The picture is a different shape from this board, so about ${Math.round(crop * 100)}% will be trimmed from the ${side}. Keep the important parts in the middle.`);
  }
  return { crop, quality, notes };
}
