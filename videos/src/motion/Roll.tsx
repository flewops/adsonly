import { useCurrentFrame } from "remotion";
import { inr } from "../format";
import { prog } from "./presets";

export type RollStage = { at: number; value: number };

/**
 * A rolling number: every digit rolls from where it was to where it must be, left to right, then settles. With `fromZero` the first stage
 * rolls up from zero with one extra turn; otherwise it simply shows its value. `format` is "count" (plain digits) or "inr" (rupees with Indian grouping).
 * `ms` is the per-digit delay and `dur` the roll length, both in frames.
 */
export const Roll = ({ stages, size = 20, color, weight = 700, format = "count", ms = 4, dur = 34, fromZero = false }: { stages: RollStage[]; size?: number; color: string; weight?: number; format?: "count" | "inr"; ms?: number; dur?: number; fromZero?: boolean }) => {
  const f = useCurrentFrame();
  let idx = -1;
  stages.forEach((s, i) => {
    if (f >= s.at) idx = i;
  });
  const cur = stages[Math.max(idx, 0)];
  const prevValue = idx > 0 ? stages[idx - 1].value : fromZero ? 0 : stages[0].value;
  const text = format === "inr" ? inr(cur.value) : String(cur.value);
  const digitCount = text.replace(/\D/g, "").length;
  const prevDigits = String(prevValue).padStart(digitCount, "0").slice(-digitCount);
  const lh = Math.round(size * 1.25);
  let d = -1;
  return (
    <div style={{ display: "inline-flex", height: lh, lineHeight: `${lh}px`, fontSize: size, fontWeight: weight, color, letterSpacing: -0.3, fontVariantNumeric: "tabular-nums" }}>
      {text.split("").map((ch, k) => {
        if (!/\d/.test(ch)) return <span key={k}>{ch}</span>;
        d += 1;
        const from = Number(prevDigits[d]);
        const to = Number(ch);
        const p = idx < 0 ? 0 : prog(f, cur.at + d * ms, dur);
        const delta = ((to - from + 10) % 10) + (idx === 0 && fromZero ? 10 : 0);
        const pos = from + delta * p;
        return (
          <span key={k} style={{ display: "block", width: size * 0.62, height: lh, overflow: "hidden", textAlign: "center" }}>
            <span style={{ display: "block", translate: `0px ${-pos * lh}px` }}>
              {Array.from({ length: 30 }, (_, n) => (
                <span key={n} style={{ display: "block", height: lh }}>
                  {n % 10}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </div>
  );
};
