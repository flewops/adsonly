import type { CSSProperties, ReactNode } from "react";
import { useCurrentFrame } from "remotion";
import { PRESET, prog, type PresetName } from "./presets";

/**
 * The Adsonly entrance: a thing rises a little and fades in. `kind` picks the size of the move (see PRESET), `i` staggers
 * siblings. Use this instead of hand-writing opacity and translate.
 */
export const Reveal = ({ at, i = 0, kind = "item", children, style }: { at: number; i?: number; kind?: PresetName; children: ReactNode; style?: CSSProperties }) => {
  const f = useCurrentFrame();
  const p = PRESET[kind];
  const k = prog(f, at + i * p.gap, p.dur);
  return <div style={{ opacity: Math.min(1, k * 1.6), translate: `0px ${(1 - k) * p.rise}px`, ...style }}>{children}</div>;
};
