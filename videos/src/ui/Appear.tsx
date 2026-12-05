import type { CSSProperties, ReactNode } from "react";
import { useCurrentFrame } from "remotion";
import { prog } from "../ease";

/** The web-style entrance: an item rises 14 px and fades in. `i` staggers siblings by 3 frames each. */
export const Appear = ({ at, i = 0, children, style, rise = 14 }: { at: number; i?: number; children: ReactNode; style?: CSSProperties; rise?: number }) => {
  const f = useCurrentFrame();
  const p = prog(f, at + i * 3, 20);
  return <div style={{ opacity: Math.min(1, p * 1.6), translate: `0px ${(1 - p) * rise}px`, ...style }}>{children}</div>;
};
