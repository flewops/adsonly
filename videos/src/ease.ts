import { Easing, interpolate } from "remotion";

/** Apple's standard "decelerate" curve (the one iOS sheets and pushes use): fast start, long soft landing, no bounce. */
export const iosCurve = Easing.bezier(0.32, 0.72, 0, 1);

/** 0 to 1 over `dur` frames starting at `start`, clamped, eased with the iOS curve. */
export const prog = (frame: number, start: number, dur: number): number =>
  interpolate(frame, [start, start + dur], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: iosCurve,
  });

/** Linear 0 to 1, clamped. */
export const lin = (frame: number, start: number, dur: number): number =>
  interpolate(frame, [start, start + dur], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

/** A button's press: dips to 0.96 on the tap frame and springs back. */
export const press = (frame: number, at: number): number =>
  interpolate(frame, [at - 1, at + 3, at + 11], [1, 0.96, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
