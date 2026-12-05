import type { ReactNode } from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { DUR, EASE } from "./presets";

/** A camera move: starting at `at`, glide to scale `s` focused on (x, y) of the stage, taking `dur` frames. */
export type Move = { at: number; s: number; x: number; y: number; dur?: number };

const soft = (f: number, at: number, dur: number) => interpolate(f, [at, at + dur], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE.soft });

/**
 * A slow push-in. It always moves toward what is about to happen and goes back out between beats. `w` and `h` are the stage
 * size. The focus stays fixed under the zoom (a push-in about that point).
 */
export const Camera = ({ moves, w, h, children }: { moves: Move[]; w: number; h: number; children: ReactNode }) => {
  const f = useCurrentFrame();
  let s = 1;
  let x = w / 2;
  let y = h / 2;
  for (const m of moves) {
    const p = soft(f, m.at, m.dur ?? DUR.camera);
    s += (m.s - s) * p;
    x += (m.x - x) * p;
    y += (m.y - y) * p;
  }
  const tx = (w / 2 - x) * (s - 1) * 0.0;
  const ty = (h / 2 - y) * (s - 1) * 0.0;
  return <div style={{ position: "absolute", inset: 0, transformOrigin: `${x}px ${y}px`, scale: String(s), translate: `${tx}px ${ty}px` }}>{children}</div>;
};
