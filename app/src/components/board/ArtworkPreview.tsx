import { useEffect, useRef, useState } from 'react';
import { boardPhotoIndex } from '../../data/boardImages';
import { FACES, type Quad } from '../../data/billboardFaces';
import type { Board } from '../../domain/types';

const BASE = import.meta.env.BASE_URL;

/** Maps a point of the unit square to the quad, in perspective (the standard square-to-quadrilateral projective mapping). */
export function squareToQuad(q: [number, number][]): (u: number, v: number) => [number, number] {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const sx = x0 - x1 + x2 - x3;
  const sy = y0 - y1 + y2 - y3;
  let g = 0;
  let h = 0;
  if (Math.abs(sx) > 1e-9 || Math.abs(sy) > 1e-9) {
    const det = dx1 * dy2 - dx2 * dy1;
    g = (sx * dy2 - dx2 * sy) / det;
    h = (dx1 * sy - sx * dy1) / det;
  }
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + h * x3;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + h * y3;
  return (u, v) => {
    const w = g * u + h * v + 1;
    return [(a * u + b * v + x0) / w, (d * u + e * v + y0) / w];
  };
}

/** The width-to-height ratio of the face as it appears in the photograph, from its corners (so the design is trimmed to it, never stretched). */
export function faceRatio(q: Quad, w: number, h: number): number {
  const len = (a: [number, number], b: [number, number]) => Math.hypot((a[0] - b[0]) * w, (a[1] - b[1]) * h);
  const width = (len(q[0], q[1]) + len(q[3], q[2])) / 2;
  const height = (len(q[0], q[3]) + len(q[1], q[2])) / 2;
  return width / height;
}

/** The part of an image that fills a face of the given width-to-height ratio: centred, trimmed only where the shapes differ. */
export function coverRect(w: number, h: number, ratio: number): { sx: number; sy: number; sw: number; sh: number } {
  const got = w / h;
  if (got > ratio) {
    const sw = h * ratio;
    return { sx: (w - sw) / 2, sy: 0, sw, sh: h };
  }
  const sh = w / ratio;
  return { sx: 0, sy: (h - sh) / 2, sw: w, sh };
}

const load = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('image'));
    i.src = src;
  });

const STEPS_U = 28;
const STEPS_V = 14;

/** The average colour round the edge of the (cropped) design: what the rest of the face is filled with when the shapes differ. */
function edgeColour(art: HTMLImageElement, sx: number, sy: number, sw: number, sh: number): string {
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 8;
  const g = c.getContext('2d');
  if (!g) return '#e8e8e8';
  g.drawImage(art, sx, sy, sw, sh, 0, 0, 8, 8);
  let r = 0;
  let gg = 0;
  let b = 0;
  let n = 0;
  const d = g.getImageData(0, 0, 8, 8).data;
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      if (x > 0 && x < 7 && y > 0 && y < 7) continue;
      const k = (y * 8 + x) * 4;
      r += d[k];
      gg += d[k + 1];
      b += d[k + 2];
      n++;
    }
  return `rgb(${Math.round(r / n)}, ${Math.round(gg / n)}, ${Math.round(b / n)})`;
}

/** Draws the design onto the face quad with a mesh of small triangles, each an affine copy of its piece of the design. */
function paste(ctx: CanvasRenderingContext2D, art: HTMLImageElement, quad: Quad, w: number, h: number, boardShape: number) {
  const map = squareToQuad(quad.map(([x, y]) => [x * w, y * h]));
  // the design is trimmed to the board's own print shape, then that whole picture goes on the face
  const { sx, sy, sw, sh } = coverRect(art.naturalWidth, art.naturalHeight, boardShape);
  const face = faceRatio(quad, w, h);
  // close shapes fill the face; a very different shape is fitted inside it, undistorted, on the design's own edge colour
  let u0 = 0;
  let v0 = 0;
  let uw = 1;
  let vh = 1;
  if (boardShape > face * 1.18) {
    vh = face / boardShape;
    v0 = (1 - vh) / 2;
  } else if (boardShape < face * 0.85) {
    uw = boardShape / face;
    u0 = (1 - uw) / 2;
  }
  if (uw < 1 || vh < 1) {
    ctx.save();
    ctx.beginPath();
    quad.forEach(([x, y], k) => (k ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)));
    ctx.closePath();
    ctx.fillStyle = edgeColour(art, sx, sy, sw, sh);
    ctx.fill();
    ctx.restore();
  }
  const P = (i: number, j: number) => {
    const [x, y] = map(u0 + (i / STEPS_U) * uw, v0 + (j / STEPS_V) * vh);
    return [x, y] as [number, number];
  };
  const tri = (s: [number, number][], d: [number, number][]) => {
    // the affine transform that takes the three source points to the three destination points
    const [[u0, v0], [u1, v1], [u2, v2]] = s;
    const [[x0, y0], [x1, y1], [x2, y2]] = d;
    const det = u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1);
    if (Math.abs(det) < 1e-9) return;
    const a = (x0 * (v1 - v2) + x1 * (v2 - v0) + x2 * (v0 - v1)) / det;
    const b = (y0 * (v1 - v2) + y1 * (v2 - v0) + y2 * (v0 - v1)) / det;
    const c = (x0 * (u2 - u1) + x1 * (u0 - u2) + x2 * (u1 - u0)) / det;
    const dd = (y0 * (u2 - u1) + y1 * (u0 - u2) + y2 * (u1 - u0)) / det;
    const e = (x0 * (u1 * v2 - u2 * v1) + x1 * (u2 * v0 - u0 * v2) + x2 * (u0 * v1 - u1 * v0)) / det;
    const f = (y0 * (u1 * v2 - u2 * v1) + y1 * (u2 * v0 - u0 * v2) + y2 * (u0 * v1 - u1 * v0)) / det;
    // grow the triangle by half a pixel so neighbours overlap and no seam shows
    const cx = (x0 + x1 + x2) / 3;
    const cy = (y0 + y1 + y2) / 3;
    const grow = ([x, y]: [number, number]): [number, number] => {
      const l = Math.hypot(x - cx, y - cy) || 1;
      return [x + ((x - cx) / l) * 0.7, y + ((y - cy) / l) * 0.7];
    };
    const [g0, g1, g2] = [grow(d[0]), grow(d[1]), grow(d[2])];
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(g0[0], g0[1]);
    ctx.lineTo(g1[0], g1[1]);
    ctx.lineTo(g2[0], g2[1]);
    ctx.closePath();
    ctx.clip();
    ctx.setTransform(a, b, c, dd, e, f);
    ctx.drawImage(art, sx, sy, sw, sh, 0, 0, sw, sh);
    ctx.restore();
  };
  // source coordinates are in pixels of the cropped design, so the mesh is laid over [0, sw] x [0, sh]
  for (let j = 0; j < STEPS_V; j++) {
    for (let i = 0; i < STEPS_U; i++) {
      const s00: [number, number] = [(i / STEPS_U) * sw, (j / STEPS_V) * sh];
      const s10: [number, number] = [((i + 1) / STEPS_U) * sw, (j / STEPS_V) * sh];
      const s01: [number, number] = [(i / STEPS_U) * sw, ((j + 1) / STEPS_V) * sh];
      const s11: [number, number] = [((i + 1) / STEPS_U) * sw, ((j + 1) / STEPS_V) * sh];
      const d00 = P(i, j);
      const d10 = P(i + 1, j);
      const d01 = P(i, j + 1);
      const d11 = P(i + 1, j + 1);
      tri([s00, s10, s01], [d00, d10, d01]);
      tri([s10, s11, s01], [d10, d11, d01]);
    }
  }
}

/**
 * A board's real photograph, with the person's design laid onto the billboard face. The design is trimmed to the booked board's
 * own shape (never stretched) and the whole picture is put in perspective on the photographed face, and toned down a touch so it sits in the light.
 * Without a design the photograph is shown as it is.
 */
export function ArtworkPreview({ board, art, alt }: { board: Board; art?: string; alt: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const idx = boardPhotoIndex(board.id, 0);
  const photo = `${BASE}boards/photo-${String(idx).padStart(2, '0')}.webp`;
  const [size, setSize] = useState<{ w: number; h: number }>();

  useEffect(() => {
    let alive = true;
    void (async () => {
      const bg = await load(photo);
      if (!alive) return;
      const w = bg.naturalWidth;
      const h = bg.naturalHeight;
      setSize({ w, h });
      const c = canvas.current;
      if (!c) return;
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(bg, 0, 0, w, h);
      if (!art) return;
      try {
        const img = await load(art);
        if (!alive) return;
        paste(ctx, img, FACES[idx], w, h, faceRatio(FACES[idx], w, h));
        // a touch of shade over the face, so the design sits in the same light as the street
        ctx.save();
        ctx.beginPath();
        FACES[idx].forEach(([x, y], k) => (k ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)));
        ctx.closePath();
        ctx.fillStyle = 'rgba(22, 20, 18, 0.07)';
        ctx.fill();
        ctx.restore();
      } catch {
        /* the photograph alone is shown */
      }
    })();
    return () => {
      alive = false;
    };
  }, [photo, art, idx, board]);

  return <canvas ref={canvas} className="art-canvas" role="img" aria-label={alt} style={size ? { aspectRatio: `${size.w} / ${size.h}` } : undefined} />;
}
