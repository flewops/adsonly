import { useCurrentFrame } from "remotion";
import { C, FONT } from "../theme";
import { Reveal, prog, press } from "../motion";
import { CT } from "./timeline";
import { EXPLORE } from "./data";
import { Header, Photo, WIcon, COL } from "./web";

export const RUN_BTN = { x: 1172, y: 106, w: 148, h: 44 }; // the "Run a campaign" button, in screen pixels

const Pill = ({ x, w, children, h = 44, y = 106 }: { x: number; w: number; children: React.ReactNode; h?: number; y?: number }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: h, borderRadius: h / 2, border: `1.5px solid ${C.line2}`, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", gap: 9, fontSize: 15.5, color: C.ink3 }}>{children}</div>
);

/** The Explore page: the list of boards, and the orange "Run a campaign" button the story starts from. */
export const Explore = () => {
  const f = useCurrentFrame();
  const at = CT.exploreIn;
  const run = press(f, CT.tapRun);
  return (
    <div style={{ position: "absolute", inset: 0, background: C.bg, fontFamily: FONT }}>
      <Header />
      <Reveal at={at} kind="text" style={{ position: "absolute", left: COL, top: 104, width: 372, height: 48, borderRadius: 24, border: `1.5px solid ${C.line2}`, background: "#fff", display: "flex", alignItems: "center", gap: 12, padding: "0 18px", fontSize: 16, color: C.ink3 }}>
        <WIcon name="search" size={18} />
        Search an area or a board...
      </Reveal>
      <Reveal at={at + 2} kind="text" style={{ position: "absolute", inset: 0 }}>
        <Pill x={505} w={161}>
          <WIcon name="calendar" size={18} />
          Dates <b style={{ color: C.ink, fontWeight: 600 }}>Any</b>
          <WIcon name="chevron-down" size={16} />
        </Pill>
        <Pill x={679} w={171}>
          <WIcon name="rupee" size={17} />
          Budget <b style={{ color: C.ink, fontWeight: 600 }}>Any</b>
          <WIcon name="chevron-down" size={16} />
        </Pill>
        <Pill x={863} w={174}>
          <WIcon name="sliders" size={17} />
          Filters <b style={{ color: C.ink, fontWeight: 600 }}>None</b>
          <WIcon name="chevron-down" size={16} />
        </Pill>
        <Pill x={1054} w={105}>
          <WIcon name="heart" size={15} />
          <b style={{ color: C.ink, fontWeight: 600 }}>Saved</b>
        </Pill>
      </Reveal>
      <Reveal at={at + 4} kind="text" style={{ position: "absolute", left: RUN_BTN.x, top: RUN_BTN.y, width: RUN_BTN.w, height: RUN_BTN.h, borderRadius: 22, background: C.accent, color: "#fff", fontSize: 16, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", scale: String(run), boxShadow: `0 0 0 ${6 * prog(f, CT.tapRun - 8, 10) * (1 - prog(f, CT.tapRun + 2, 14))}px rgba(194,65,12,0.16)` }}>
        Run a campaign
      </Reveal>
      <Reveal at={at + 6} style={{ position: "absolute", left: 124, top: 182 }}>
        <div style={{ fontSize: 28, fontWeight: 600, color: C.ink, letterSpacing: -0.5 }}>Explore billboards</div>
        <div style={{ fontSize: 15.5, color: C.accent, marginTop: 6 }}>95 boards</div>
      </Reveal>
      <Reveal at={at + 8} kind="text" style={{ position: "absolute", left: 958, top: 194, width: 174, height: 44, borderRadius: 22, background: "#e9ebea", display: "flex", alignItems: "center", padding: 4, fontSize: 15, fontWeight: 600 }}>
        <div style={{ flex: 1, height: 36, borderRadius: 18, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, color: C.ink }}>
          <WIcon name="list" size={15} />
          List
        </div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, color: C.ink3 }}>
          <WIcon name="map" size={15} />
          Map
        </div>
      </Reveal>
      {EXPLORE.map((b, i) => {
        const col = i % 4;
        const row = Math.floor(i / 4);
        return (
          <Reveal key={b.name} at={at + 10 + (row * 4 + col) * 3} kind="card" style={{ position: "absolute", left: COL + col * 308, top: 292 + row * 270, width: 276 }}>
            <div style={{ width: 276, height: 172, borderRadius: 20, overflow: "hidden", position: "relative" }}>
              <Photo id={b.photo} />
              <div style={{ position: "absolute", right: 12, top: 12, width: 38, height: 38, borderRadius: 19, background: "rgba(255,255,255,0.9)", display: "flex", alignItems: "center", justifyContent: "center", color: C.ink }}>
                <WIcon name="heart" size={16} />
              </div>
            </div>
            <div style={{ fontSize: 16.5, color: C.ink, marginTop: 14, lineHeight: "22px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{b.name}</div>
            <div style={{ fontSize: 15.5, color: C.ink, marginTop: 4, fontWeight: 600 }}>
              {b.price} <span style={{ fontWeight: 400, color: C.ink3, fontSize: 14 }}>/ 30 days</span>
            </div>
          </Reveal>
        );
      })}
    </div>
  );
};
