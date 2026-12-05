import type { CSSProperties } from "react";
import { useCurrentFrame } from "remotion";
import { press } from "../../../ease";
import { C } from "../../../theme";

/** The orange pill used for every main action. `at` is the frame a finger presses it. */
export const PillButton = ({ label, at, style }: { label: string; at?: number; style?: CSSProperties }) => {
  const f = useCurrentFrame();
  return (
    <div
      style={{
        height: 50,
        borderRadius: 25,
        background: C.accent,
        color: "#fff",
        fontSize: 16.5,
        fontWeight: 600,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        scale: String(at === undefined ? 1 : press(f, at)),
        ...style,
      }}
    >
      {label}
    </div>
  );
};
