/**
 * ADSONLY MOTION PRESETS: the one place every video draws its motion from.
 * Names, not numbers: write `PRESET.rise` or `DUR.base`, never a raw 14 or 0.32. See MOTION.md for when to use which.
 *
 * Rules the presets encode (they came from BookingFlow and hold for every Adsonly video):
 *  - ONE curve for everything (Apple's decelerate, `iosCurve`): fast start, long soft landing, no bounce, no overshoot.
 *  - Things arrive by rising a little and fading in; they leave by fading, never by flying off.
 *  - Siblings arrive one after another (stagger), parents first.
 *  - A press dips to 0.96 and returns. A selection fills, it does not blink.
 *  - Numbers roll, they do not swap.
 *  - The camera moves slowly and only toward what is about to happen.
 */
import { Easing, interpolate } from "remotion";
import { iosCurve, lin, press, prog } from "../ease";

export { iosCurve, lin, press, prog };

/** Curves. `ios` is the default; `soft` is for the camera and long travels; `out` for fades that must not linger. */
export const EASE = {
  ios: iosCurve,
  soft: Easing.bezier(0.45, 0, 0.15, 1),
  out: Easing.bezier(0.16, 1, 0.3, 1),
};

/** Durations in frames at 30 fps. */
export const DUR = {
  micro: 8, // a press, a tick, a colour change
  quick: 14, // a chip fill, a small fade
  base: 22, // an item arriving, a number rolling
  calm: 34, // a card growing, a page hand-over
  camera: 48, // a camera push-in or pull-out
} as const;

/** Frames between siblings arriving one after another. */
export const STAGGER = { tight: 2, base: 3, loose: 5 } as const;

/** How far (px) a thing travels while it fades in. Bigger things travel further. */
export const RISE = { text: 10, item: 14, card: 24, section: 28, page: 36 } as const;

/** A step inside a card slides this far and fades; the next one comes from the other side. */
export const SLIDE = 44;

/** Named entrances: pass to <Reveal kind="…">. `rise` px, `dur` frames, `gap` frames between siblings. */
export const PRESET = {
  text: { rise: RISE.text, dur: DUR.base, gap: STAGGER.tight },
  item: { rise: RISE.item, dur: DUR.base, gap: STAGGER.base },
  card: { rise: RISE.card, dur: DUR.base + 4, gap: STAGGER.base },
  section: { rise: RISE.section, dur: DUR.calm, gap: STAGGER.loose },
  page: { rise: RISE.page, dur: DUR.calm, gap: STAGGER.loose },
} as const;
export type PresetName = keyof typeof PRESET;

/** A value that moves between keyframes. Starts at keys[0].v; each later key animates from the previous value starting at `at`. */
export const track = (f: number, keys: { at: number; v: number; dur?: number }[], dur: number = DUR.calm): number => {
  let v = keys[0].v;
  for (let i = 1; i < keys.length; i++) v = v + (keys[i].v - v) * prog(f, keys[i].at, keys[i].dur ?? dur);
  return v;
};

/** 0 until `at`, then 1: for things that simply are or are not (which step you are on). */
export const after = (f: number, at: number): number => (f >= at ? 1 : 0);

/** Fade a thing in at `from` and out at `to`. */
export const between = (f: number, from: number, to: number, dur: number = DUR.quick): number => prog(f, from, dur) * (1 - prog(f, to, dur));

/** A linear map clamped at both ends, for dimming, parallax and progress bars. */
export const map = (v: number, a: number, b: number, c: number, d: number): number => interpolate(v, [a, b], [c, d], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
