import { useCurrentFrame } from "remotion";
import { prog } from "../ease";
import { inr } from "../format";

export type Stage = { at: number; value: number };

/**
 * A rolling number. At each stage every digit rolls forward from where it was to where it needs to be, left to right, then
 * settles. The first stage rolls up from zero with an extra full turn so the first price really "calculates".
 */
export const Odometer = ({ stages, size = 20, color, weight = 700 }: { stages: Stage[]; size?: number; color: string; weight?: number }) => {
  const f = useCurrentFrame();
  let idx = -1;
  stages.forEach((s, i) => {
    if (f >= s.at) idx = i;
  });
  const cur = stages[Math.max(idx, 0)];
  const prevValue = idx > 0 ? stages[idx - 1].value : 0;
  const text = inr(cur.value);
  const digitCount = text.replace(/\D/g, "").length;
  const prevDigits = String(prevValue).padStart(digitCount, "0").slice(-digitCount);
  const lh = Math.round(size * 1.25);
  let digitIndex = -1;
  return (
    <div style={{ display: "inline-flex", height: lh, lineHeight: `${lh}px`, fontSize: size, fontWeight: weight, color, letterSpacing: -0.3, fontVariantNumeric: "tabular-nums" }}>
      {text.split("").map((ch, k) => {
        if (!/\d/.test(ch)) return <span key={k}>{ch}</span>;
        digitIndex += 1;
        const from = Number(prevDigits[digitIndex]);
        const to = Number(ch);
        const p = idx < 0 ? 0 : prog(f, cur.at + digitIndex * 4, 34);
        const delta = ((to - from + 10) % 10) + (idx === 0 ? 10 : 0);
        const pos = from + delta * p;
        return (
          <span key={k} style={{ display: "block", width: size * 0.62, height: lh, overflow: "hidden", textAlign: "center" }}>
            <span style={{ display: "block", translate: `0px ${-pos * lh}px` }}>
              {Array.from({ length: 30 }, (_, d) => (
                <span key={d} style={{ display: "block", height: lh }}>
                  {d % 10}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </div>
  );
};
