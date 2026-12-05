import type { ReactNode } from "react";
import { Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { BOARD } from "../../copy";
import { prog } from "../../ease";
import { C } from "../../theme";
import { T } from "../../timeline";
import { Appear } from "../../ui/Appear";
import { Icon, type IconName } from "../../ui/Icons";
import { PillButton } from "./booking/parts";
import { CARD_RECT } from "./ExploreScreen";

export const CHOOSE_XY = { x: 280, y: 784 };
const HERO_H = 332;

const Round = ({ icon, right, o }: { icon: IconName; right?: number; o: number }) => (
  <div
    style={{
      position: "absolute",
      top: 62,
      ...(right === undefined ? { left: 16 } : { right }),
      width: 42,
      height: 42,
      borderRadius: 21,
      background: "rgba(255,255,255,0.92)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: C.ink,
      opacity: o,
    }}
  >
    <Icon name={icon} size={21} />
  </div>
);

const Tile = ({ icon, text }: { icon: IconName; text: string }) => (
  <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 10, background: C.surface, border: `1px solid ${C.line}`, borderRadius: 16, padding: "0 14px", height: 52 }}>
    <Icon name={icon} size={20} color={C.accent} />
    <div style={{ fontSize: 15.5, fontWeight: 600, color: C.ink }}>{text}</div>
  </div>
);

const Section = ({ children }: { children: ReactNode }) => <div style={{ fontSize: 20, fontWeight: 600, color: C.ink, letterSpacing: -0.4, lineHeight: "26px" }}>{children}</div>;

// The six groups the product's "Around the board" map offers (same colours as the app). [colour, x, y] are map pin spots in the 358 x 150 map.
const PINS: [string, number, number][] = [
  ["#2f6fed", 70, 46], // school
  ["#e03131", 122, 108], // food
  ["#2f9e44", 276, 40], // health
  ["#7048e8", 306, 102], // shops
  ["#0c8599", 54, 108], // transit
  ["#b08900", 228, 114], // landmark
  ["#e03131", 250, 78], // food
  ["#7048e8", 90, 178], // shops
  ["#2f9e44", 214, 190], // health
  ["#b08900", 322, 176], // landmark
  ["#2f6fed", 330, 60], // school
];
const BOARD_PT = { x: 180, y: 76 };

/** A flat, quiet map: land, a park, a river, blocks, a main road and side streets. Drawn once, no tiles. */
const MiniMap = () => (
  <svg width="358" height="250" viewBox="0 0 358 250" style={{ display: "block" }}>
    <rect width="358" height="250" fill="#dcdfdc" />
    <path d="M0 126 C60 112 110 140 170 126 S300 110 358 124 L358 140 C300 126 230 156 170 142 S60 128 0 142 Z" fill="#bacbd5" />
    <rect x="196" y="12" width="70" height="44" rx="10" fill="#c6d6c6" />
    {[
      [18, 14, 34, 24], [60, 14, 40, 24], [112, 10, 34, 28], [18, 52, 30, 26], [60, 52, 22, 30], [292, 14, 44, 26], [292, 52, 30, 28],
      [330, 52, 20, 28], [112, 50, 40, 22], [212, 66, 44, 24], [262, 66, 22, 24], [18, 88, 36, 20], [64, 88, 30, 20], [112, 88, 34, 18], [296, 88, 40, 16],
    ].map(([x, y, w, h], i) => (
      <rect key={i} x={x} y={y} width={w} height={h} rx="4" fill="#cdd1ce" />
    ))}
    {[
      [18, 158, 40, 26], [70, 158, 30, 26], [112, 160, 50, 22], [192, 158, 44, 24], [248, 158, 30, 26], [292, 158, 46, 24],
      [18, 202, 30, 36], [58, 204, 40, 30], [112, 204, 52, 28], [192, 204, 34, 34], [248, 206, 36, 28], [296, 204, 44, 34],
    ].map(([x, y, w, h], i) => (
      <rect key={"l" + i} x={x} y={y} width={w} height={h} rx="4" fill="#cdd1ce" />
    ))}
    <path d="M0 192 L358 196" stroke="#c7cbc8" strokeWidth="5" />
    <path d="M0 192 L358 196" stroke="#f2f3f2" strokeWidth="3.6" />
    <path d="M0 86 L358 62" stroke="#b4b9b6" strokeWidth="11" strokeLinecap="round" />
    <path d="M0 86 L358 62" stroke="#fbfbfb" strokeWidth="8.5" strokeLinecap="round" />
    <path d="M180 0 L180 250" stroke="#bdc2bf" strokeWidth="7" />
    <path d="M180 0 L180 250" stroke="#f6f7f6" strokeWidth="5.5" />
    {[104, 262].map((x) => (
      <g key={x}>
        <path d={`M${x} 0 L${x} 250`} stroke="#c7cbc8" strokeWidth="5" />
        <path d={`M${x} 0 L${x} 250`} stroke="#f2f3f2" strokeWidth="3.6" />
      </g>
    ))}
    <path d="M0 40 L358 32" stroke="#c7cbc8" strokeWidth="5" />
    <path d="M0 40 L358 32" stroke="#f2f3f2" strokeWidth="3.6" />
  </svg>
);

/**
 * The second section, "Around the board". It rises in with the page (no scroll, no wait): heading, then the map card, then the
 * place pins pop onto it one after another and the board's own pin lands last. All timing hangs off T.detailSection.
 */
const Around = () => {
  const f = useCurrentFrame();
  const s0 = T.detailSection;
  const ring = prog(f, s0 + 40, 22);
  return (
    <>
      <Appear at={s0} style={{ marginTop: 20 }} rise={20}>
        <Section>Around the board</Section>
      </Appear>
      <Appear at={s0 + 4} style={{ marginTop: 12, position: "relative", height: 250, borderRadius: 20, overflow: "hidden", border: `1px solid ${C.line}` }} rise={26}>
        <MiniMap />
        {PINS.map(([color, x, y], i) => {
          const k = prog(f, s0 + 16 + i * 3, 14);
          return <div key={i} style={{ position: "absolute", left: x - 9, top: y - 9, width: 18, height: 18, borderRadius: 9, background: color, border: "2.5px solid #fff", boxShadow: "0 1px 3px rgba(0,0,0,0.25)", scale: String(k), opacity: Math.min(1, k * 2) }} />;
        })}
        <div style={{ position: "absolute", left: BOARD_PT.x - 22, top: BOARD_PT.y - 22, width: 44, height: 44, borderRadius: 22, border: `2.5px solid ${C.accent}`, opacity: ring, scale: String(0.5 + 0.5 * ring) }} />
        <div style={{ position: "absolute", left: BOARD_PT.x - 9, top: BOARD_PT.y - 9, width: 18, height: 18, borderRadius: 9, background: C.accent, border: "3px solid #fff", scale: String(prog(f, s0 + 36, 14)) }} />
        <div style={{ position: "absolute", left: BOARD_PT.x - 40, top: BOARD_PT.y - 40, width: 80, textAlign: "center", fontSize: 12.5, fontWeight: 600, color: C.accent, opacity: ring, textShadow: "0 0 3px #e8eae8, 0 0 3px #e8eae8" }}>This board</div>
      </Appear>
    </>
  );
};

/** The board page. Its photo starts as the Explore card's photo and grows to full width; the page content rises in under it. The page does not scroll. */
export const DetailScreen = () => {
  const f = useCurrentFrame();
  const p = prog(f, T.detailOpen, 26); // one clock for the photo, the sheet and the icons: they arrive together
  const mix = (a: number, b: number) => interpolate(p, [0, 1], [a, b]);
  const body = p;
  const chrome = Math.min(1, p * 1.6);
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, background: C.bg, opacity: Math.min(1, p * 3) }} />
      <div style={{ position: "absolute", inset: 0 }}>
        <div style={{ position: "absolute", left: mix(CARD_RECT.left, 0), top: mix(CARD_RECT.top, 0), width: mix(CARD_RECT.width, 390), height: mix(CARD_RECT.height, HERO_H), borderRadius: mix(CARD_RECT.radius, 0), overflow: "hidden" }}>
          <Img src={staticFile("photos/board.webp")} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "48% 38%" }} />
          <div style={{ position: "absolute", left: 0, top: 0, right: 0, height: 130, background: "linear-gradient(rgba(0,0,0,0.26),rgba(0,0,0,0))", opacity: chrome }} />
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, top: HERO_H - 32, height: 1100, borderRadius: "30px 30px 0 0", background: C.bg, padding: "26px 20px", opacity: Math.min(1, body * 2.2), translate: `0px ${(1 - body) * 90}px` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <div style={{ fontSize: 21, fontWeight: 600, color: C.ink, letterSpacing: -0.5, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{BOARD.name}</div>
            <Icon name="shield" size={21} color={C.accent} />
          </div>
          <div style={{ fontSize: 16, color: C.ink3, marginTop: 5 }}>{BOARD.place}</div>
          <div style={{ display: "flex", gap: 12, marginTop: 18 }}>
            <Tile icon="size" text="20 × 10 ft" />
            <Tile icon="board" text="Static board" />
          </div>
          <div style={{ display: "flex", gap: 12, marginTop: 12 }}>
            <Tile icon="sun" text="Front-lit" />
            <Tile icon="map" text="Faces north" />
          </div>
          <Around />
        </div>
      </div>
      <Round icon="chevron-left" o={chrome} />
      <Round icon="share" right={66} o={chrome} />
      <Round icon="heart" right={16} o={chrome} />
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "12px 16px 34px", background: "rgba(255,255,255,0.96)", borderTop: `1px solid ${C.line}`, display: "flex", alignItems: "center", justifyContent: "space-between", opacity: Math.min(1, body * 2.2), translate: `0px ${(1 - body) * 60}px` }}>
        <div>
          <div style={{ fontSize: 24, fontWeight: 700, color: C.ink, letterSpacing: -0.5 }}>₹60,000</div>
          <div style={{ fontSize: 14, color: C.ink3 }}>/ 30 days</div>
        </div>
        <PillButton label="Choose dates" at={T.tapChoose} style={{ width: 176 }} />
      </div>
    </div>
  );
};
