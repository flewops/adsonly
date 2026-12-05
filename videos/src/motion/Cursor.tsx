import { useCurrentFrame } from "remotion";
import { DUR, lin, prog } from "./presets";

/** One stop of the pointer: it ARRIVES at (x, y) on frame `at`; `click` presses there. Coordinates are in the screen it lives in. */
export type Stop = { at: number; x: number; y: number; click?: boolean };

const travelFrames = (a: Stop, b: Stop) => Math.round(Math.min(46, Math.max(18, Math.hypot(b.x - a.x, b.y - a.y) / 14)));

/** Where the pointer is at frame f: it waits where it is, then glides to the next stop so as to arrive exactly on `at`. */
export const pointerAt = (f: number, stops: Stop[]): { x: number; y: number } => {
  if (f <= stops[0].at) return stops[0];
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1];
    const b = stops[i];
    if (f <= b.at) {
      const d = Math.min(travelFrames(a, b), b.at - a.at);
      const p = prog(f, b.at - d, d);
      return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p };
    }
  }
  return stops[stops.length - 1];
};

/**
 * The web pointer. Glides between stops on the iOS curve with a slight arc (never a robotic straight line), dips on click
 * and sends out one soft ring. Fades in before the first stop and out after `outAt`.
 */
export const Cursor = ({ stops, outAt }: { stops: Stop[]; outAt?: number }) => {
  const f = useCurrentFrame();
  const { x, y } = pointerAt(f, stops);
  let arc = 0;
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1];
    const b = stops[i];
    const d = Math.min(travelFrames(a, b), b.at - a.at);
    if (f > b.at - d && f < b.at) {
      const p = prog(f, b.at - d, d);
      arc = Math.sin(p * Math.PI) * Math.min(26, Math.hypot(b.x - a.x, b.y - a.y) * 0.06);
    }
  }
  const clicks = stops.filter((s) => s.click);
  let dip = 1;
  let ring: { p: number; x: number; y: number } | undefined;
  for (const c of clicks) {
    const t = f - c.at;
    if (t >= -2 && t <= 10) dip = Math.min(dip, 1 - 0.14 * Math.sin(((t + 2) / 12) * Math.PI));
    if (t >= 0 && t <= 22) ring = { p: t / 22, x: c.x, y: c.y };
  }
  const visible = lin(f, stops[0].at - 24, 14) * (outAt === undefined ? 1 : 1 - lin(f, outAt, DUR.quick));
  return (
    <>
      {ring && <div style={{ position: "absolute", left: ring.x - 22, top: ring.y - 22, width: 44, height: 44, borderRadius: 22, border: "2px solid rgba(194,65,12,0.55)", opacity: 1 - ring.p, scale: String(0.35 + 0.65 * (1 - Math.pow(1 - ring.p, 3))), zIndex: 98, pointerEvents: "none" }} />}
      <svg width="26" height="30" viewBox="0 0 26 30" style={{ position: "absolute", left: x + arc - 4, top: y - 3, opacity: visible, scale: String(dip), transformOrigin: "4px 3px", filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.28))", zIndex: 99, pointerEvents: "none" }}>
        <path d="M4 3 L4 23.5 L9.2 18.8 L12.6 26.4 L16 24.9 L12.7 17.4 L19.6 17.2 Z" fill="#121413" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
    </>
  );
};
