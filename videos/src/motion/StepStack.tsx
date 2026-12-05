import type { ReactNode } from "react";
import { useCurrentFrame } from "remotion";
import { DUR, prog, SLIDE } from "./presets";

/**
 * Steps inside one card or page area: the current one slides SLIDE px out and fades, the next slides in from the other side.
 * Nothing else on the page moves. `from` is the frame a step starts arriving (the first step is always shown).
 */
export const StepStack = ({ steps, dur = DUR.calm }: { steps: { from: number; node: ReactNode }[]; dur?: number }) => {
  const f = useCurrentFrame();
  return (
    <>
      {steps.map((s, k) => {
        const e = k === 0 ? 1 : prog(f, s.from, dur);
        const l = k < steps.length - 1 ? prog(f, steps[k + 1].from, dur - 8) : 0;
        if (k > 0 && f < s.from) return null;
        if (l >= 1) return null;
        return (
          <div key={k} style={{ position: "absolute", left: 0, right: 0, top: 0, opacity: e * (1 - l), translate: `${(1 - e) * SLIDE - l * SLIDE}px 0px` }}>
            {s.node}
          </div>
        );
      })}
    </>
  );
};
