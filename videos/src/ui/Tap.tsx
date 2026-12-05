import { interpolate, useCurrentFrame } from "remotion";

/** A finger touch: a soft grey disc that lands on (x, y) at frame `at` and fades. Coordinates are in screen pixels (390 x 844). */
export const Tap = ({ x, y, at }: { x: number; y: number; at: number }) => {
  const f = useCurrentFrame();
  const p = f - at;
  if (p < -4 || p > 16) return null;
  const scale = interpolate(p, [-4, 1], [1.6, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const opacity = interpolate(p, [-4, 0, 6, 16], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div
      style={{
        position: "absolute",
        left: x - 28,
        top: y - 28,
        width: 56,
        height: 56,
        borderRadius: "50%",
        background: "rgba(70,70,78,0.26)",
        border: "2px solid rgba(255,255,255,0.75)",
        opacity,
        scale: String(scale),
        zIndex: 90,
        pointerEvents: "none",
      }}
    />
  );
};
