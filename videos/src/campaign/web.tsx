import type { CSSProperties, ReactNode } from "react";
import { Img, staticFile, useCurrentFrame } from "remotion";
import { C, FONT } from "../theme";
import { press } from "../motion";

/** The Adsonly web look (Daylight): 1200 px column, white cards with 28 px corners, orange pill buttons. Shared by every screen of this video. */
export const VW = 1440;
export const VH = 800;
export const COL = 120; // left edge of the content column

const ICONS: Record<string, { d: string[]; circle?: [number, number, number] }> = {
  bell: { d: ["M10.268 21a2 2 0 0 0 3.464 0", "M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"] },
  user: { d: ["M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"], circle: [12, 7, 4] },
  "chevron-left": { d: ["m15 18-6-6 6-6"] },
  "chevron-right": { d: ["m9 18 6-6-6-6"] },
  "chevron-down": { d: ["m6 9 6 6 6-6"] },
  search: { d: ["m21 21-4.34-4.34"], circle: [11, 11, 8] },
  x: { d: ["M18 6 6 18", "m6 6 12 12"] },
  check: { d: ["M20 6 9 17l-5-5"] },
  info: { d: ["M12 16v-4", "M12 8h.01"], circle: [12, 12, 10] },
  rupee: { d: ["M6 3h12", "M6 8h12", "m6 13 8.5 8", "M6 13h3", "M9 13c6.667 0 6.667-10 0-10"] },
  pin: { d: ["M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"], circle: [12, 10, 3] },
  calendar: { d: ["M8 2v4", "M16 2v4", "M3 10h18", "M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"] },
  lock: { d: ["M7 11V7a5 5 0 0 1 10 0v4", "M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z"] },
  clock: { d: ["M12 6v6l4 2"], circle: [12, 12, 10] },
  heart: { d: ["M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"] },
  list: { d: ["M3 6h.01", "M3 12h.01", "M3 18h.01", "M8 6h13", "M8 12h13", "M8 18h13"] },
  map: { d: ["M14.1 5.55a2 2 0 0 0 1.79 0l3.66-1.83A1 1 0 0 1 21 4.62v12.76a1 1 0 0 1-.55.9l-4.55 2.28a2 2 0 0 1-1.79 0l-4.21-2.1a2 2 0 0 0-1.79 0l-3.66 1.83A1 1 0 0 1 3 19.38V6.62a1 1 0 0 1 .55-.9l4.55-2.28a2 2 0 0 1 1.79 0z", "M15 5.76v15", "M9 3.24v15"] },
  sliders: { d: ["M21 4h-7", "M10 4H3", "M21 12h-9", "M8 12H3", "M21 20h-5", "M12 20H3", "M14 2v4", "M8 10v4", "M16 18v4"] },
  building: { d: ["M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z", "M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2", "M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2", "M10 6h4", "M10 10h4", "M10 14h4", "M10 18h4"] },
  cap: { d: ["M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z", "M22 10v6", "M6 12.5V16a6 3 0 0 0 12 0v-3.5"] },
  bag: { d: ["M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z", "M3 6h18", "M16 10a4 4 0 0 1-8 0"] },
  hospital: { d: ["M12 6v4", "M14 14h-4", "M14 18h-4", "M14 8h-4", "M18 12h2a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h2", "M18 22V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v18"] },
  road: { d: ["M4 19 8 3", "M20 19 16 3", "M12 5v2", "M12 11v2", "M12 17v2"] },
  home: { d: ["M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8", "M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"] },
};

export const WIcon = ({ name, size = 20, color = "currentColor", stroke = 2 }: { name: keyof typeof ICONS; size?: number; color?: string; stroke?: number }) => {
  const ic = ICONS[name];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" style={{ flex: "none", display: "block" }}>
      {ic.d.map((d) => (
        <path key={d} d={d} />
      ))}
      {ic.circle && <circle cx={ic.circle[0]} cy={ic.circle[1]} r={ic.circle[2]} />}
    </svg>
  );
};

export const Logo = () => (
  <div style={{ position: "absolute", left: COL, top: 22, display: "flex", alignItems: "center", gap: 12, fontFamily: FONT }}>
    <div style={{ width: 28, height: 28, borderRadius: 8, background: C.accent, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ width: 16, height: 11, borderRadius: 3, background: "#fff" }} />
    </div>
    <span style={{ fontSize: 20, fontWeight: 600, color: C.ink, letterSpacing: -0.3 }}>Adsonly</span>
  </div>
);

export const Header = ({ badge = 0, count = 3 }: { badge?: number; count?: number }) => (
  <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 72, background: "#fff", borderBottom: `1px solid ${C.line}`, zIndex: 30 }}>
    <Logo />
    {[1232, 1280].map((x, i) => (
      <div key={x} style={{ position: "absolute", left: x, top: 16, width: 40, height: 40, borderRadius: 20, background: "#e9ebea", border: `1px solid ${C.line2}`, display: "flex", alignItems: "center", justifyContent: "center", color: C.ink }}>
        <WIcon name={i === 0 ? "bell" : "user"} size={18} />
        {i === 0 && badge > 0 && <div style={{ position: "absolute", right: -4, top: -5, minWidth: 20, height: 20, borderRadius: 10, background: C.accent, color: "#fff", fontSize: 12, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", border: "2px solid #fff", scale: String(badge) }}>{count}</div>}
      </div>
    ))}
  </div>
);

export const Card = ({ children, style }: { children?: ReactNode; style?: CSSProperties }) => (
  <div style={{ position: "relative", background: "#fff", border: `1px solid ${C.line}`, borderRadius: 28, padding: 24, fontFamily: FONT, ...style }}>{children}</div>
);

export const H2 = ({ children }: { children: ReactNode }) => <div style={{ fontSize: 22, fontWeight: 600, color: C.ink, letterSpacing: -0.4, lineHeight: "28px" }}>{children}</div>;
export const Sub = ({ children, style }: { children: ReactNode; style?: CSSProperties }) => <div style={{ fontSize: 16.5, color: C.ink3, lineHeight: "24px", marginTop: 8, ...style }}>{children}</div>;

/** The pill button. `taps` are the frames it is pressed on. */
export const Btn = ({ label, taps = [], kind = "primary", w, h = 56, style }: { label: ReactNode; taps?: number[]; kind?: "primary" | "ghost"; w?: number | string; h?: number; style?: CSSProperties }) => {
  const f = useCurrentFrame();
  const s = taps.reduce((a, t) => a * press(f, t), 1);
  const primary = kind === "primary";
  return (
    <div style={{ width: w, height: h, borderRadius: h / 2, background: primary ? C.accent : "#fff", border: primary ? "none" : `1.5px solid ${C.line2}`, color: primary ? "#fff" : C.ink, fontSize: h > 50 ? 18 : 15.5, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", scale: String(s), fontFamily: FONT, ...style }}>
      {label}
    </div>
  );
};

/** A choice chip: outline, fills with the accent tint when chosen (`on` is 0 to 1). */
export const Chip = ({ label, icon, on = 0, h = 44, size = 16.5, padX = 18 }: { label: string; icon?: keyof typeof ICONS; on?: number; h?: number; size?: number; padX?: number }) => (
  <div
    style={{
      height: h,
      borderRadius: h / 2,
      padding: `0 ${padX}px`,
      display: "flex",
      alignItems: "center",
      gap: 9,
      fontSize: size,
      fontWeight: 600,
      color: on > 0.5 ? C.accent : C.ink,
      background: on > 0.5 ? C.accentSoft : "#fff",
      border: `1.5px solid ${on > 0.5 ? C.accent : C.line2}`,
      boxShadow: `0 0 0 ${3 * on}px rgba(194,65,12,${0.1 * on})`,
      fontFamily: FONT,
      whiteSpace: "nowrap",
    }}
  >
    {icon && <WIcon name={icon} size={size - 1} />}
    {label}
  </div>
);

export const Photo = ({ id, style }: { id: string; style?: CSSProperties }) => <Img src={staticFile(`boards/${id}.webp`)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", ...style }} />;
