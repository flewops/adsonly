import type { ReactNode } from "react";
import { SCREEN_H, SCREEN_W } from "../theme";

export const PHONE_W = SCREEN_W + 28; // 418
export const PHONE_H = SCREEN_H + 28; // 872

const StatusBar = ({ dark }: { dark: boolean }) => {
  const c = dark ? "#fff" : "#000";
  return (
    <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 54, zIndex: 60, pointerEvents: "none" }}>
      <div style={{ position: "absolute", left: 44, top: 17, fontSize: 17, fontWeight: 600, color: c, letterSpacing: -0.2 }}>9:41</div>
      <svg style={{ position: "absolute", right: 30, top: 21 }} width="70" height="14" viewBox="0 0 70 14" fill={c}>
        <rect x="0" y="9" width="3" height="4" rx="1" />
        <rect x="5" y="6.5" width="3" height="6.5" rx="1" />
        <rect x="10" y="4" width="3" height="9" rx="1" />
        <rect x="15" y="1" width="3" height="12" rx="1" />
        <path d="M28 4.3a8 8 0 0 1 11 0l-1.3 1.4a6 6 0 0 0-8.4 0zM30.6 7a4.3 4.3 0 0 1 5.8 0l-1.4 1.5a2.3 2.3 0 0 0-3 0zM33.5 10.4a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6z" />
        <rect x="45" y="1" width="22" height="12" rx="3.5" fill="none" stroke={c} strokeOpacity="0.4" />
        <rect x="46.8" y="2.8" width="18.4" height="8.4" rx="2" />
        <rect x="68" y="4.5" width="1.6" height="5" rx="0.8" fill={c} fillOpacity="0.45" />
      </svg>
    </div>
  );
};

/** A flat, straight-on iPhone 17-style mockup: titanium frame, black bezel, Dynamic Island, home indicator. The screen is exactly 390 x 844. */
export const Phone = ({
  children,
  darkStatus = false,
  veil = 0,
}: {
  children: ReactNode;
  darkStatus?: boolean;
  /** 0 to 1: a soft stage-coloured wash over the screen, used to calm the phone that is not the focus. */
  veil?: number;
}) => (
  <div style={{ position: "relative", width: PHONE_W, height: PHONE_H }}>
    {/* side buttons */}
    {[
      { l: -3, t: 150, h: 34 },
      { l: -3, t: 215, h: 62 },
      { l: -3, t: 290, h: 62 },
    ].map((b) => (
      <div key={b.t} style={{ position: "absolute", left: b.l, top: b.t, width: 4, height: b.h, borderRadius: 2, background: "#7d7d82" }} />
    ))}
    <div style={{ position: "absolute", right: -3, top: 250, width: 4, height: 96, borderRadius: 2, background: "#7d7d82" }} />
    <div
      style={{
        position: "absolute",
        inset: 0,
        borderRadius: 68,
        padding: 2,
        background: "linear-gradient(145deg,#e4e4e8 0%,#9a9a9f 28%,#d3d3d8 52%,#76767b 100%)",
        boxShadow: "0 40px 80px rgba(0,0,0,0.22), 0 12px 24px rgba(0,0,0,0.12)",
      }}
    >
      <div style={{ width: "100%", height: "100%", borderRadius: 66, background: "#050505", padding: 12 }}>
        <div style={{ position: "relative", width: SCREEN_W, height: SCREEN_H, borderRadius: 54, overflow: "hidden", background: "#fff" }}>
          {children}
          <StatusBar dark={darkStatus} />
          <div style={{ position: "absolute", top: 11, left: "50%", marginLeft: -60, width: 120, height: 35, borderRadius: 18, background: "#000", zIndex: 70 }} />
          <div style={{ position: "absolute", bottom: 8, left: "50%", marginLeft: -67, width: 134, height: 5, borderRadius: 3, background: darkStatus ? "#fff" : "#111", opacity: 0.9, zIndex: 60 }} />
          {veil > 0 && <div style={{ position: "absolute", inset: 0, background: `rgba(238,238,243,${veil})`, zIndex: 80 }} />}
        </div>
      </div>
    </div>
  </div>
);
