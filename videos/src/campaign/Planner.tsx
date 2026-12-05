import { useCurrentFrame } from "remotion";
import { C, FONT } from "../theme";
import { Reveal, Roll, StepStack, between, map, prog, track, DUR } from "../motion";
import { COUNTS, CT, scrollAt } from "./timeline";
import { BRIEF, FIT, PICKED, pickedTotal, rupees, TOTAL, withFees } from "./data";
import { Btn, Card, Chip, H2, Header, Photo, Sub, WIcon, COL, VH } from "./web";

/* ======================= layout constants (viewport pixels) ======================= */
export const MAIN_X = 384; // left edge of the main column
export const TOP = 270; // top of the first card
const ASIDE_X = 968;
const NOW = [ "When", "Who and where", "Kind of boards", "Choose boards", "Name and book" ];

/** Where each tappable thing sits, before scroll. The pointer stops are built from these. */
export const SPOT = {
  next: { x: ASIDE_X + 176, y: TOP + 414 }, // the aside's main button
  startDay: { x: MAIN_X + 24 + 16, y: TOP + 212 + 3 * 40 + 20 }, // 16 Nov (Monday, fourth row)
  endDay: { x: MAIN_X + 24 + 272 + 6 * 32 + 16, y: TOP + 212 + 1 * 40 + 20 }, // 13 Dec (Sunday, second row)
  crowdIT: { x: MAIN_X + 24 + 73, y: TOP + 128 + 22 },
  crowdColleges: { x: MAIN_X + 24 + 220, y: TOP + 128 + 22 },
  static: { x: MAIN_X + 24 + 90, y: TOP + 142 },
  reach25: { x: MAIN_X + 24 + 160, y: TOP + 218 },
  budgetPreset: { x: MAIN_X + 24 + 384, y: TOP + 340 + 234 },
  reviewBtn: { x: 1232, y: VH - 35 },
  hold: { x: ASIDE_X + 176, y: TOP + 330 },
};
const GRID_REL = 240; // the board grid's top inside the boards card
const CARD_W = 285.33;
const ROW_PITCH = 287;
/** Centre of board card `i` (index into FIT) of the picker, before scroll. */
export const boardSpot = (i: number) => ({ x: MAIN_X + 24 + (i % 3) * (CARD_W + 16) + CARD_W / 2, y: TOP + GRID_REL + Math.floor(i / 3) * ROW_PITCH + 90 });

/* ======================= small pieces ======================= */
const Label = ({ children }: { children: string }) => <div style={{ fontSize: 14.5, color: C.ink3, lineHeight: "20px", fontWeight: 500 }}>{children}</div>;

const Stepper = ({ top }: { top: number }) => {
  const f = useCurrentFrame();
  const starts = [-100, CT.who, CT.kind, CT.boards, CT.review];
  const now = f < CT.who ? 0 : f < CT.kind ? 1 : f < CT.boards ? 2 : f < CT.review ? 3 : 4;
  const heights = starts.map((s) => 56 + 14 * prog(f, s, DUR.calm));
  let y = 0;
  const ys = heights.map((h) => {
    const v = y;
    y += h;
    return v;
  });
  const boxY = track(f, [{ at: 0, v: 0 }, ...starts.slice(1).map((s, i) => ({ at: s, v: (i + 1) * 70 }))]);
  const notes = [BRIEF.range.replace("to", "to"), BRIEF.crowd, BRIEF.kind, `4 boards · ₹${rupees(TOTAL).slice(1)}`, ""];
  return (
    <div style={{ position: "absolute", left: COL, top, width: 232, fontFamily: FONT }}>
      <div style={{ position: "absolute", left: 0, top: boxY, width: 232, height: 66, borderRadius: 18, background: "#fff", border: `1px solid ${C.line}`, boxShadow: "0 1px 2px rgba(18,20,19,0.04)" }} />
      {NOW.map((t, i) => {
        const done = i < now;
        const cur = i === now;
        const k = prog(f, starts[i], DUR.base);
        return (
          <div key={t} style={{ position: "absolute", left: 16, top: ys[i] + (i === 0 ? 14 : 14), display: "flex", gap: 12, alignItems: "flex-start" }}>
            <div style={{ width: 28, height: 28, borderRadius: 9, background: done || cur ? C.accent : "#e4e7e5", color: done || cur ? "#fff" : C.ink3, fontSize: 14.5, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", marginTop: 0 }}>{i + 1}</div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 600, color: C.ink, lineHeight: "20px", marginTop: done || cur ? -2 : 4 }}>{t}</div>
              {(done || cur) && (
                <div style={{ fontSize: 14, color: C.ink3, lineHeight: "20px", marginTop: 2, opacity: cur ? 1 : k }}>
                  {cur ? `Step ${i + 1} of 5` : notes[i]}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/* ======================= step 1: when ======================= */
const NOV = { blank: 6, days: 30 };
const DEC = { blank: 1, days: 31 };

const Month = ({ x, name, blank, days, month }: { x: number; name: string; blank: number; days: number; month: "nov" | "dec" }) => {
  const f = useCurrentFrame();
  const def = 1 - prog(f, CT.tapStart, 8); // the preset 4 Nov to 3 Dec run, until the first tap
  const sPop = prog(f, CT.tapStart + 1, 12);
  const ePop = prog(f, CT.tapEnd + 1, 12);
  const cells = [];
  for (let i = 0; i < blank + days; i++) {
    const d = i - blank + 1;
    const col = i % 7;
    const row = Math.floor(i / 7);
    if (d < 1) continue;
    // a day's place in the preset run (4 Nov to 3 Dec) and in the chosen run (16 Nov to 13 Dec)
    const dayNo = month === "nov" ? d : 30 + d;
    const inDef = dayNo >= 4 && dayNo <= 33;
    const inNew = dayNo >= 16 && dayNo <= 43;
    const n = dayNo - 16;
    const strip = inDef ? def * prog(f, 0, 1) : 0;
    const stripNew = inNew ? prog(f, CT.rangeFill + n * 0.9, 12) : 0;
    const isStartDef = dayNo === 4;
    const isEndDef = dayNo === 33;
    const isStartNew = dayNo === 16;
    const isEndNew = dayNo === 43;
    const past = month === "nov" && d <= 3;
    const circle = Math.max(isStartDef || isEndDef ? def : 0, isStartNew ? sPop : 0, isEndNew ? ePop : 0);
    const stripOp = Math.max(strip, stripNew);
    const leftEdge = col === 0 || dayNo === 4 || dayNo === 16;
    const rightEdge = col === 6 || dayNo === 33 || dayNo === 43;
    cells.push(
      <div key={d} style={{ position: "absolute", left: x + col * 32, top: 212 + row * 40, width: 32, height: 40, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 3, bottom: 3, background: C.accentSoft, opacity: stripOp, borderRadius: `${leftEdge ? 17 : 0}px ${rightEdge ? 17 : 0}px ${rightEdge ? 17 : 0}px ${leftEdge ? 17 : 0}px` }} />
        <div style={{ position: "absolute", width: 34, height: 34, borderRadius: 17, background: C.accent, scale: String(circle), opacity: circle > 0 ? 1 : 0 }} />
        <span style={{ position: "relative", fontSize: 15.5, fontWeight: circle > 0.5 ? 600 : 400, color: circle > 0.5 ? "#fff" : past ? "#a8aeab" : C.ink }}>{d}</span>
      </div>,
    );
  }
  return (
    <>
      <div style={{ position: "absolute", left: x, top: 126, fontSize: 17, fontWeight: 600, color: C.ink, letterSpacing: -0.2, lineHeight: "40px" }}>{name}</div>
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w, k) => (
        <div key={w} style={{ position: "absolute", left: x + k * 32, top: 166, width: 32, textAlign: "center", fontSize: 12.5, fontWeight: 500, color: C.ink3, lineHeight: "20px" }}>
          {w}
        </div>
      ))}
      {cells}
    </>
  );
};

const WhenCard = () => {
  const f = useCurrentFrame();
  const picked = prog(f, CT.tapStart, 8);
  const done = prog(f, CT.tapEnd + 8, 12);
  return (
    <Card style={{ width: 552, height: 520, padding: 0 }}>
      <Reveal at={CT.plannerIn + 10} kind="text" style={{ position: "absolute", left: 24, top: 24, right: 24 }}>
        <H2>When should it run?</H2>
        <Sub>Pick the first day, then the last. Every board in the campaign goes live on the same day for the same time.</Sub>
      </Reveal>
      <Reveal at={CT.plannerIn + 16} kind="card" style={{ position: "absolute", inset: 0 }}>
        <Month x={24} name="November 2026" blank={NOV.blank} days={NOV.days} month="nov" />
        <Month x={296} name="December 2026" blank={DEC.blank} days={DEC.days} month="dec" />
        {[0, 1].map((k) => (
          <div key={k} style={{ position: "absolute", left: 458 + k * 40, top: 128, width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", color: C.ink, opacity: k === 0 ? 0.35 : 1 }}>
            <WIcon name={k === 0 ? "chevron-left" : "chevron-right"} size={18} />
          </div>
        ))}
        <div style={{ position: "absolute", left: 24, right: 24, top: 468, height: 28, fontSize: 15 }}>
          <div style={{ position: "absolute", inset: 0, opacity: 1 - picked, display: "flex", justifyContent: "space-between" }}>
            <b style={{ fontWeight: 600, color: C.ink }}>Wed, 4 Nov to Thu, 3 Dec</b>
            <span style={{ color: C.ink3 }}>1 month</span>
          </div>
          <div style={{ position: "absolute", inset: 0, opacity: picked * (1 - done), color: C.ink3 }}>Pick the last day.</div>
          <div style={{ position: "absolute", inset: 0, opacity: done, display: "flex", justifyContent: "space-between" }}>
            <b style={{ fontWeight: 600, color: C.ink }}>{BRIEF.rangeDow}</b>
            <span style={{ color: C.ink3 }}>{BRIEF.days}</span>
          </div>
        </div>
      </Reveal>
    </Card>
  );
};

/* ======================= step 2: who and where ======================= */
const CROWD: { label: string; icon: "building" | "cap" | "bag" | "hospital" | "road" | "home"; tap?: number }[] = [
  { label: "IT corridor", icon: "building", tap: CT.tapIT },
  { label: "Colleges", icon: "cap", tap: CT.tapColleges },
  { label: "Retail", icon: "bag" },
  { label: "Hospitals", icon: "hospital" },
  { label: "Highway", icon: "road" },
  { label: "Residential", icon: "home" },
];

const WhoStep = () => {
  const f = useCurrentFrame();
  const at = CT.who + 6;
  return (
    <>
      <Reveal at={at} kind="card" style={{ position: "absolute", left: 0, top: 0, width: 552 }}>
        <Card style={{ height: 272, padding: 0 }}>
          <div style={{ position: "absolute", left: 24, top: 24 }}>
            <H2>Who do you want to reach?</H2>
            <Sub style={{ marginTop: 6 }}>Leave it empty to see boards for every crowd.</Sub>
          </div>
          <div style={{ position: "absolute", left: 24, top: 102, display: "flex", gap: 12, fontSize: 14.5, color: C.ink3 }}>
            <span>Pick your crowd</span>
            <span>Choose as many as you like</span>
          </div>
          <div style={{ position: "absolute", left: 24, top: 128, width: 504, display: "flex", flexWrap: "wrap", gap: 8 }}>
            {CROWD.map((c, i) => (
              <Reveal key={c.label} at={at + 8} i={i} kind="item">
                <Chip label={c.label} icon={c.icon} on={c.tap ? prog(f, c.tap, DUR.quick) : 0} />
              </Reveal>
            ))}
          </div>
          <Reveal at={at + 22} kind="text" style={{ position: "absolute", left: 24, top: 242, fontSize: 13, color: C.ink3 }}>
            Based on places near the board. Not audience measurement.
          </Reveal>
        </Card>
      </Reveal>
      <Reveal at={at + 10} kind="card" style={{ position: "absolute", left: 0, top: 292, width: 552 }}>
        <Card style={{ height: 168, padding: 0 }}>
          <div style={{ position: "absolute", left: 24, top: 24 }}>
            <H2>Where?</H2>
            <Sub style={{ marginTop: 6 }}>Leave it empty to see boards across the whole city.</Sub>
          </div>
          <div style={{ position: "absolute", left: 24, right: 24, top: 100, height: 44, borderRadius: 12, background: "#e6e8e7", display: "flex", alignItems: "center", gap: 10, padding: "0 14px", fontSize: 16.5, color: C.ink3 }}>
            <WIcon name="search" size={16} />
            Add an area, like Adyar…
          </div>
        </Card>
      </Reveal>
    </>
  );
};

/* ======================= step 3: kind of boards ======================= */
const Seg = ({ items, on }: { items: string[]; on: number[] }) => (
  <div style={{ display: "flex", gap: 8 }}>
    {items.map((t, i) => (
      <Chip key={t} label={t} on={on[i]} h={30} size={14.5} padX={14} />
    ))}
  </div>
);

const KindStep = () => {
  const f = useCurrentFrame();
  const at = CT.kind + 6;
  const st = prog(f, CT.tapStatic, DUR.quick);
  const rc = prog(f, CT.tapReach, DUR.quick);
  const bud = prog(f, CT.tapBudget, DUR.quick);
  return (
    <>
      <Reveal at={at} kind="card" style={{ position: "absolute", left: 0, top: 0, width: 552 }}>
        <Card style={{ height: 320, padding: 0 }}>
          <div style={{ position: "absolute", left: 24, top: 24 }}>
            <H2>What kind of boards?</H2>
            <Sub style={{ marginTop: 6 }}>Leave everything as it is to see every kind.</Sub>
          </div>
          <div style={{ position: "absolute", left: 24, top: 102 }}>
            <Label>Format</Label>
            <div style={{ marginTop: 8 }}>
              <Seg items={["Any", "Static", "Digital"]} on={[1 - st, st, 0]} />
            </div>
          </div>
          <div style={{ position: "absolute", left: 24, top: 178 }}>
            <Label>People passing each day</Label>
            <div style={{ marginTop: 8 }}>
              <Seg items={["Any", "10K+", "25K+", "50K+"]} on={[1 - rc, 0, rc, 0]} />
            </div>
          </div>
          <div style={{ position: "absolute", left: 24, right: 24, top: 254, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontSize: 17, color: C.ink, fontWeight: 500 }}>Lit boards only</div>
              <div style={{ fontSize: 14.5, color: C.ink3, marginTop: 2 }}>Front-lit or back-lit static boards</div>
            </div>
            <div style={{ width: 50, height: 30, borderRadius: 15, background: "#d3d7d5", position: "relative" }}>
              <div style={{ position: "absolute", left: 3, top: 3, width: 24, height: 24, borderRadius: 12, background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,0.25)" }} />
            </div>
          </div>
        </Card>
      </Reveal>
      <Reveal at={at + 8} kind="card" style={{ position: "absolute", left: 0, top: 340, width: 552 }}>
        <Card style={{ height: 280, padding: 0 }}>
          <div style={{ position: "absolute", left: 24, top: 24, right: 24 }}>
            <H2>What is your budget?</H2>
            <Sub style={{ marginTop: 6 }}>The most you want to spend on the whole campaign, with the platform fee and GST. It is optional; we show how much is left as you choose.</Sub>
          </div>
          <div style={{ position: "absolute", left: 24, right: 24, top: 148, height: 44, borderRadius: 12, background: "#e6e8e7", display: "flex", alignItems: "center", gap: 10, padding: "0 14px", fontSize: 16.5 }}>
            <WIcon name="rupee" size={16} color={C.ink3} />
            <span style={{ color: C.ink3, opacity: 1 - bud, position: "absolute", left: 40 }}>No limit</span>
            <span style={{ color: C.ink, fontWeight: 600, opacity: bud, translate: `0px ${(1 - bud) * 8}px` }}>5,00,000</span>
          </div>
          <div style={{ position: "absolute", left: 24, top: 212, display: "flex", gap: 8 }}>
            {["₹50,000", "₹1,00,000", "₹2,50,000", "₹5,00,000"].map((t, i) => (
              <Chip key={t} label={t} on={i === 3 ? bud : 0} h={44} size={16} padX={16} />
            ))}
          </div>
        </Card>
      </Reveal>
    </>
  );
};

/* ======================= step 4: choose boards ======================= */
const Tool = ({ label, w }: { label: string; w?: number }) => (
  <div style={{ height: 36, padding: "0 16px", minWidth: w, borderRadius: 18, border: `1.5px solid ${C.line2}`, background: "#fff", fontSize: 14.5, fontWeight: 600, color: C.ink, display: "flex", alignItems: "center", justifyContent: "center" }}>{label}</div>
);

const PickCard = ({ i }: { i: number }) => {
  const f = useCurrentFrame();
  const b = FIT[i];
  const order = PICKED.indexOf(i);
  const tickAt = order < 0 ? 99999 : [CT.pick1, CT.pick2, CT.pick3, CT.pick4][order];
  const on = prog(f, tickAt, DUR.quick);
  return (
    <Reveal at={CT.cards + (i % 3) * 3 + Math.floor(i / 3) * 6} kind="card" style={{ position: "relative", width: CARD_W, height: 255 }}>
      <div style={{ position: "relative", width: CARD_W, height: 178, borderRadius: 20, overflow: "hidden", boxShadow: `0 0 0 ${3 * on}px ${C.accent}` }}>
        <Photo id={b.photo} style={{ scale: String(1 + 0.03 * on) }} />
        <div style={{ position: "absolute", left: 12, bottom: 12, display: "flex", gap: 6 }}>
          {[b.size, "Static"].map((t) => (
            <span key={t} style={{ height: 26, padding: "0 10px", borderRadius: 13, background: "rgba(255,255,255,0.92)", fontSize: 12.5, fontWeight: 600, color: C.ink, display: "flex", alignItems: "center" }}>
              {t}
            </span>
          ))}
        </div>
        <div style={{ position: "absolute", right: 12, top: 12, width: 30, height: 30, borderRadius: 15, background: on > 0.5 ? C.accent : "rgba(255,255,255,0.92)", border: on > 0.5 ? "none" : `1.5px solid ${C.line2}`, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", scale: String(1 + 0.12 * Math.sin(on * Math.PI)) }}>
          <div style={{ opacity: on > 0.5 ? 1 : 0 }}>
            <WIcon name="check" size={16} stroke={2.6} />
          </div>
        </div>
      </div>
      <div style={{ fontSize: 16, fontWeight: 600, color: C.ink, marginTop: 12, lineHeight: "22px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{b.name}</div>
      <div style={{ fontSize: 14.5, color: C.ink3, marginTop: 2 }}>
        {b.area} · {b.reach} pass daily
      </div>
      <div style={{ fontSize: 15.5, fontWeight: 600, color: C.ink, marginTop: 6 }}>
        {rupees(b.rent)} <span style={{ fontWeight: 400, color: C.ink3, fontSize: 13.5 }}>for 28 days</span>
      </div>
    </Reveal>
  );
};

const BoardsStep = () => {
  const f = useCurrentFrame();
  const at = CT.boards + 4;
  const ticked = [CT.pick1, CT.pick2, CT.pick3, CT.pick4].filter((t) => f >= t).length;
  return (
    <Reveal at={at} kind="card" style={{ position: "absolute", left: 0, top: 0, width: 936 }}>
      <Card style={{ height: 1396, padding: 0 }}>
        <div style={{ position: "absolute", left: 24, top: 24, width: 700 }}>
          <H2>12 boards fit your brief</H2>
          <Sub style={{ marginTop: 6 }}>Tick the ones you want. Prices are the rent for the whole run; the platform fee and GST are added at the end.</Sub>
        </div>
        <div style={{ position: "absolute", right: 24, top: 24 }}>
          <Tool label="Edit brief" />
        </div>
        <div style={{ position: "absolute", left: 24, top: 126, display: "flex", gap: 8 }}>
          {[`${BRIEF.start} · ${BRIEF.days}`, "IT corridor", "Colleges", "Static", "25K+ a day", "Up to ₹5,00,000"].map((t) => (
            <span key={t} style={{ height: 32, padding: "0 14px", borderRadius: 16, background: "#e9ebea", fontSize: 14, fontWeight: 500, color: C.ink2, display: "flex", alignItems: "center" }}>
              {t}
            </span>
          ))}
        </div>
        <div style={{ position: "absolute", left: 24, right: 24, top: 178, height: 48, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 15, color: C.ink, fontVariantNumeric: "tabular-nums" }}>{ticked} of 12 ticked</div>
          <div style={{ display: "flex", gap: 10 }}>
            <Tool label="Fit my budget" />
            <Tool label="Tick all" />
            <Tool label="Sort  Best match" />
          </div>
        </div>
        <div style={{ position: "absolute", left: 24, top: GRID_REL, width: 888, display: "grid", gridTemplateColumns: "repeat(3, 1fr)", columnGap: 16, rowGap: 32 }}>
          {FIT.map((_, i) => (
            <PickCard key={i} i={i} />
          ))}
        </div>
      </Card>
    </Reveal>
  );
};

/* ======================= step 5: name and book ======================= */
const ReviewStep = () => {
  const at = CT.review + 6;
  return (
    <>
      <Reveal at={at} kind="card" style={{ position: "absolute", left: 0, top: 0, width: 552 }}>
        <Card style={{ height: 168, padding: 0 }}>
          <div style={{ position: "absolute", left: 24, top: 24 }}>
            <H2>Name your campaign</H2>
            <Sub style={{ marginTop: 6 }}>You can change it later, from the campaign or your dashboard.</Sub>
          </div>
          <div style={{ position: "absolute", left: 24, right: 24, top: 100, height: 44, borderRadius: 12, background: "#e6e8e7", display: "flex", alignItems: "center", padding: "0 14px", fontSize: 16.5, color: C.ink }}>{BRIEF.name}</div>
        </Card>
      </Reveal>
      <Reveal at={at + 8} kind="card" style={{ position: "absolute", left: 0, top: 188, width: 552 }}>
        <Card style={{ height: 424, padding: 0 }}>
          <div style={{ position: "absolute", left: 24, top: 24, right: 24 }}>
            <H2>4 boards</H2>
            <Sub style={{ marginTop: 6, fontSize: 15 }}>{BRIEF.rangeDow.replace("Mon, ", "").replace("Sun, ", "")} · 28 days. Rent for the run is shown for each board.</Sub>
          </div>
          {PICKED.map((p, i) => {
            const b = FIT[p];
            return (
              <Reveal key={p} at={at + 22} i={i} kind="item" style={{ position: "absolute", left: 24, right: 24, top: 118 + i * 74, height: 74, borderTop: i ? `1px solid ${C.line}` : "none", display: "flex", alignItems: "center", gap: 16 }}>
                <div style={{ width: 64, height: 48, borderRadius: 8, overflow: "hidden", flex: "none" }}>
                  <Photo id={b.photo} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 600, color: C.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{b.name}</div>
                  <div style={{ fontSize: 13.5, color: C.ink3, marginTop: 2 }}>
                    {b.area} · {b.size} · Static
                  </div>
                </div>
                <div style={{ fontSize: 15, fontWeight: 600, color: C.ink, fontVariantNumeric: "tabular-nums" }}>{rupees(b.rent)}</div>
                <WIcon name="x" size={16} color={C.ink2} />
              </Reveal>
            );
          })}
        </Card>
      </Reveal>
    </>
  );
};

/* ======================= the right-hand card ======================= */
const Aside = ({ top }: { top: number }) => {
  const f = useCurrentFrame();
  const brief = f < CT.boards;
  const dates = prog(f, CT.tapEnd + 8, DUR.quick);
  const label = f < CT.tapStatic + 2 ? "Next" : "";
  const kindCount = f < CT.tapStatic + 24 ? 22 : f < CT.tapReach + 24 ? 17 : 12;
  const btn = f < CT.kind ? "Next" : f < CT.boards ? `See ${kindCount} boards` : "";
  void label;
  const review = f >= CT.review;
  const show = brief ? prog(f, CT.plannerIn + 18, DUR.calm) : review ? prog(f, CT.review + 14, DUR.calm) : 0;
  const hide = f >= CT.boards && f < CT.review ? 1 : 0;
  const rent = 382666.67;
  const fee = rent * 0.05;
  const gst = (rent + fee) * 0.18;
  return (
    <div style={{ position: "absolute", left: ASIDE_X, top, width: 352, opacity: Math.min(1, show * 1.6) * (1 - hide), translate: `0px ${(1 - show) * 24}px`, fontFamily: FONT }}>
      {!review ? (
        <Card style={{ height: 465, padding: 0 }}>
          <div style={{ position: "absolute", left: 24, top: 24, fontSize: 14.5, color: C.ink3 }}>Boards that fit</div>
          <div style={{ position: "absolute", left: 24, top: 48 }}>
            <Roll stages={COUNTS} size={42} color={C.ink} weight={600} />
          </div>
          <div style={{ position: "absolute", left: 24, right: 24, top: 124, borderTop: `1px solid ${C.line}` }} />
          <div style={{ position: "absolute", left: 24, right: 24, top: 150, display: "flex", fontSize: 14.5 }}>
            <span style={{ width: 112, color: C.ink3 }}>Runs</span>
            <span style={{ position: "relative", flex: 1, height: 22 }}>
              <span style={{ position: "absolute", left: 0, color: C.ink, opacity: 1 - dates, translate: `0px ${-dates * 8}px` }}>4 Nov to 3 Dec</span>
              <span style={{ position: "absolute", left: 0, color: C.ink, fontWeight: 500, opacity: dates, translate: `0px ${(1 - dates) * 8}px` }}>{BRIEF.range}</span>
            </span>
          </div>
          <div style={{ position: "absolute", left: 24, right: 24, top: 190, borderTop: `1px solid ${C.line}` }} />
          <div style={{ position: "absolute", left: 24, right: 24, top: 204, display: "flex", fontSize: 14.5 }}>
            <span style={{ width: 112, color: C.ink3 }}>For</span>
            <span style={{ position: "relative", flex: 1, height: 22 }}>
              <span style={{ position: "absolute", left: 0, color: C.ink, opacity: 1 - dates }}>1 month</span>
              <span style={{ position: "absolute", left: 0, color: C.ink, fontWeight: 500, opacity: dates }}>{BRIEF.days}</span>
            </span>
          </div>
          <div style={{ position: "absolute", left: 24, right: 24, top: 385 }}>
            <Btn label={btn} taps={[CT.tapNext1, CT.tapNext2, CT.tapSee]} w="100%" />
          </div>
        </Card>
      ) : (
        <Card style={{ height: 497, padding: 0 }}>
          <div style={{ position: "absolute", left: 24, top: 24, fontSize: 14.5, color: C.ink3 }}>Total to hold</div>
          <div style={{ position: "absolute", left: 24, top: 46 }}>
            <Roll stages={[{ at: CT.review + 22, value: TOTAL }]} size={38} color={C.ink} weight={600} format="inr" fromZero />
          </div>
          <div style={{ position: "absolute", left: 24, right: 24, top: 108, borderTop: `1px solid ${C.line}` }} />
          {[
            ["Rent · 4 boards", rupees(rent), ""],
            ["Platform fee", rupees(fee), "5% of the rent"],
            ["GST", rupees(gst), ""],
          ].map(([k, v, s], i) => (
            <Reveal key={k} at={CT.review + 30} i={i} kind="text" style={{ position: "absolute", left: 24, right: 24, top: 124 + i * 36 + (i === 2 ? 14 : 0), display: "flex", justifyContent: "space-between", fontSize: 16 }}>
              <span style={{ color: C.ink }}>
                {k}
                {s && <span style={{ display: "block", fontSize: 12, color: C.ink3, marginTop: -1 }}>{s}</span>}
              </span>
              <span style={{ color: C.ink, fontVariantNumeric: "tabular-nums" }}>{v}</span>
            </Reveal>
          ))}
          <div style={{ position: "absolute", left: 24, right: 24, top: 250, borderTop: `1px solid ${C.line}` }} />
          <Reveal at={CT.review + 40} kind="text" style={{ position: "absolute", left: 24, right: 24, top: 264, display: "flex", justifyContent: "space-between", fontSize: 16, fontWeight: 600 }}>
            <span>Total</span>
            <span style={{ fontVariantNumeric: "tabular-nums" }}>{rupees(TOTAL)}</span>
          </Reveal>
          <Reveal at={CT.review + 46} kind="text" style={{ position: "absolute", left: 24, right: 24, top: 304 }}>
            <div style={{ height: 6, borderRadius: 3, background: "#e4e7e5", overflow: "hidden" }}>
              <div style={{ width: `${(TOTAL / BRIEF.budget) * 100 * prog(f, CT.review + 52, 30)}%`, height: "100%", background: C.accent, borderRadius: 3 }} />
            </div>
            <div style={{ fontSize: 13.5, color: C.ink3, marginTop: 8 }}>Within your ₹5,00,000 budget</div>
          </Reveal>
          <div style={{ position: "absolute", left: 24, right: 24, top: 352 }}>
            <Btn label="Hold and continue" taps={[CT.tapHold1]} w="100%" />
          </div>
          <div style={{ position: "absolute", left: 24, right: 24, top: 420 }}>
            <Btn label="Save as a draft" kind="ghost" h={44} w="100%" />
          </div>
          <div style={{ position: "absolute", left: 24, right: 24, top: 472, fontSize: 11.5, color: C.ink3, lineHeight: "15px", opacity: 0 }}>.</div>
        </Card>
      )}
    </div>
  );
};

/* ======================= the bottom bar of the picker ======================= */
const PickBar = () => {
  const f = useCurrentFrame();
  const show = prog(f, CT.boards + 6, DUR.calm) * (1 - prog(f, CT.review, DUR.quick));
  const ticks = [CT.pick1, CT.pick2, CT.pick3, CT.pick4];
  const n = ticks.filter((t) => f >= t).length;
  const ready = prog(f, CT.pick1, DUR.quick);
  const stages = [{ at: 0, value: 0 }, ...ticks.map((t, i) => ({ at: t + 2, value: pickedTotal(i + 1) }))];
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 69, background: "rgba(255,255,255,0.97)", borderTop: `1px solid ${C.line}`, opacity: show, translate: `0px ${(1 - show) * 30}px`, zIndex: 25, fontFamily: FONT }}>
      <div style={{ position: "absolute", left: COL, top: 12, fontSize: 17, fontWeight: 600, color: C.ink, display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ minWidth: 76 }}>
          {n} {n === 1 ? "board" : "boards"}
        </span>
        <span>·</span>
        <Roll stages={stages} size={17} color={C.ink} weight={600} format="inr" dur={26} ms={3} />
      </div>
      <div style={{ position: "absolute", left: COL, top: 38, fontSize: 14.5, color: C.ink3, fontVariantNumeric: "tabular-nums" }}>
        {n === 0 ? "₹5,00,000 left of ₹5,00,000" : `${rupees(BRIEF.budget - pickedTotal(n))} left of ₹5,00,000`}
      </div>
      <div style={{ position: "absolute", left: 620, top: 14, display: "flex" }}>
        {PICKED.map((p, i) => {
          const k = prog(f, ticks[i] + 2, DUR.quick);
          return (
            <div key={p} style={{ width: 42, height: 42, borderRadius: 21, overflow: "hidden", border: "2.5px solid #fff", marginLeft: i ? -12 : 0, boxShadow: "0 1px 3px rgba(0,0,0,0.2)", scale: String(k), opacity: Math.min(1, k * 2) }}>
              <Photo id={FIT[p].photo} />
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", right: COL, top: 12, width: 176, height: 44, borderRadius: 22, background: C.accent, opacity: 0.4 + 0.6 * ready, color: "#fff", fontSize: 16, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", scale: String(1 - 0.04 * Math.sin(prog(f, CT.tapReview, 10) * Math.PI)) }}>
        <span style={{ opacity: 1 - ready, position: "absolute" }}>Choose a board</span>
        <span style={{ opacity: ready }}>Review campaign</span>
      </div>
    </div>
  );
};

/* ======================= the planner page ======================= */
export const Planner = () => {
  const f = useCurrentFrame();
  const scroll = scrollAt(f);
  const stick = Math.max(96, TOP - scroll);
  void withFees;
  void map;
  void between;
  return (
    <div style={{ position: "absolute", inset: 0, background: C.bg, fontFamily: FONT, overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, translate: `0px ${-scroll}px` }}>
        <Reveal at={CT.plannerIn} kind="text" style={{ position: "absolute", left: COL, top: 104, height: 40, padding: "0 16px 0 10px", borderRadius: 20, background: "#e6e8e7", display: "flex", alignItems: "center", gap: 6, fontSize: 15, color: C.ink2 }}>
          <WIcon name="chevron-left" size={18} /> Back to the map
        </Reveal>
        <Reveal at={CT.plannerIn + 2} kind="item" style={{ position: "absolute", left: COL, top: 160 }}>
          <div style={{ fontSize: 36, fontWeight: 600, color: C.ink, letterSpacing: -0.9, lineHeight: "46px" }}>Run a campaign</div>
        </Reveal>
        <Reveal at={CT.plannerIn + 5} kind="text" style={{ position: "absolute", left: COL, top: 214, fontSize: 17, color: C.ink3 }}>
          Say what you need, pick from the boards that fit, and book them together.
        </Reveal>
        <div style={{ position: "absolute", left: MAIN_X, top: TOP, width: 936, height: 1500 }}>
          <StepStack
            steps={[
              { from: 0, node: <WhenCard /> },
              { from: CT.who, node: <WhoStep /> },
              { from: CT.kind, node: <KindStep /> },
              { from: CT.boards, node: <BoardsStep /> },
              { from: CT.review, node: <ReviewStep /> },
            ]}
          />
        </div>
      </div>
      <Reveal at={CT.plannerIn + 6} kind="card" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
        <Stepper top={stick} />
      </Reveal>
      <Aside top={stick} />
      <PickBar />
      <Header />
    </div>
  );
};
