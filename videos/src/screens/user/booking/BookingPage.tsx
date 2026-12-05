import type { ReactNode } from "react";
import { interpolate, interpolateColors, useCurrentFrame } from "remotion";
import { ADVERTISER, MONEY, RUN } from "../../../copy";
import { lin, press, prog } from "../../../ease";
import { C } from "../../../theme";
import { STEP_FADE, T } from "../../../timeline";
import { Appear } from "../../../ui/Appear";
import { Icon, type IconName } from "../../../ui/Icons";
import { Odometer } from "../../../ui/Odometer";

/**
 * ONE booking page. The back pill, title, progress bars and bottom bar stay put for the whole flow; only the white card's
 * content changes (it slides a little, fades, and its pieces rise in one after another) and the card grows or shrinks to fit.
 *
 * Spacing is one 4 px rhythm: 8 inside a group, 16 between related blocks, 24 between sections, 20 card padding.
 */
const CARD_PAD = 20;
const STEPS = [
  { from: T.bookIn, h: 496, label: "Dates" },
  { from: T.artworkIn, h: 368, label: "Your banner" },
  { from: T.installIn, h: 394, label: "Installation" },
  { from: T.payIn, h: 408, label: "Payment" },
];

const CARD_TOP = 198;
export const CONTINUE_XY = { x: 247, y: 785 };

// taps, in screen pixels (390 x 844). Card content starts at CARD_TOP + 1 (border) + CARD_PAD.
const CELL = 316 / 7;
const gridX = (col: number) => 37 + col * CELL + CELL / 2;
const GRID_TOP = CARD_TOP + 1 + CARD_PAD + 26 + 16 + 66 + 24 + 36 + 14 + 20 + 6; // title, gap, fields, gap, month row, gap, weekdays, gap
const ROW = 32; // calendar row height
const rowY = (row: number) => GRID_TOP + row * ROW + ROW / 2;
export const TAP_START_XY = { x: gridX(1), y: rowY(4) }; // Tue 24 Nov
export const TAP_NEXT_XY = { x: 337, y: CARD_TOP + 1 + CARD_PAD + 26 + 16 + 66 + 24 + 18 }; // next-month chevron
export const TAP_END_XY = { x: gridX(0), y: rowY(1) }; // Mon 7 Dec
export const TAP_NO_XY = { x: 180, y: 478 }; // banner step: No, print it for me
export const TAP_INSTALL_XY = { x: 180, y: 352 }; // installation step: Install it for me

/* ---------- small pieces ---------- */

const Title = ({ children }: { children: ReactNode }) => <div style={{ fontSize: 20, fontWeight: 600, color: C.ink, letterSpacing: -0.4, lineHeight: "26px" }}>{children}</div>;

const Tile = ({ icon, title, desc, price, selected }: { icon: IconName; title: string; desc: string; price: string; selected: number }) => (
  <div
    style={{
      position: "relative",
      borderRadius: 18,
      padding: "14px 16px",
      border: `${1.5 + selected * 0.5}px solid ${selected > 0.5 ? C.accent : C.line2}`,
      background: selected > 0.5 ? C.accentSoft : C.surface,
    }}
  >
    <div style={{ width: 32, height: 32, borderRadius: 10, background: C.accentSoft, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <Icon name={icon} size={18} color={C.accent} />
    </div>
    <div style={{ position: "absolute", top: 14, right: 16, width: 24, height: 24, borderRadius: 12, border: `2px solid ${selected > 0.5 ? C.accent : C.line2}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ width: 12, height: 12, borderRadius: 6, background: C.accent, scale: String(selected) }} />
    </div>
    <div style={{ fontSize: 16, fontWeight: 600, color: C.ink, marginTop: 10, lineHeight: "20px" }}>{title}</div>
    <div style={{ fontSize: 13, color: C.ink3, marginTop: 2, lineHeight: "17px" }}>{desc}</div>
    <div style={{ fontSize: 14.5, fontWeight: 600, color: C.ink, marginTop: 8, lineHeight: "20px" }}>{price}</div>
  </div>
);

const Field = ({ label, value, active = false, ring, placeholder, swap = 1 }: { label: string; value: string; active?: boolean; ring?: number; placeholder?: string; swap?: number }) => {
  const r = ring ?? (active ? 1 : 0);
  return (
    <div style={{ flex: 1 }}>
      <div style={{ fontSize: 12.5, color: C.ink3, marginBottom: 6, lineHeight: "14px" }}>{label}</div>
      <div
        style={{
          position: "relative",
          height: 46,
          borderRadius: 13,
          border: `${1.5 + r * 0.5}px solid ${interpolateColors(r, [0, 1], ["#c9cecb", C.accent])}`,
          boxShadow: `0 0 0 4px rgba(194,65,12,${0.1 * r})`,
          padding: "0 14px",
          display: "flex",
          alignItems: "center",
          fontSize: 16.5,
          fontWeight: 500,
          color: C.ink,
          background: C.surface,
        }}
      >
        {placeholder !== undefined && (
          <span style={{ position: "absolute", left: 14, color: C.ink3, opacity: (1 - swap) * 0.7, translate: `0px ${-swap * 10}px`, filter: `blur(${swap * 3}px)` }}>{placeholder}</span>
        )}
        <span style={{ opacity: placeholder !== undefined ? swap : 1, translate: placeholder !== undefined ? `0px ${(1 - swap) * 12}px` : undefined, filter: placeholder !== undefined ? `blur(${(1 - swap) * 4}px)` : undefined }}>{value}</span>
      </div>
    </div>
  );
};

const typed = (f: number, start: number, dur: number, text: string) => text.slice(0, Math.floor(lin(f, start, dur) * text.length + 0.001));

/* ---------- step 1: dates ---------- */

type Day = { d: number; past?: boolean; sel?: number; between?: number; dim?: number };

/** One month of the calendar: six rows of 32 px so the card never changes height when the month flips. */
const MonthGrid = ({ blank, days }: { blank: number; days: Day[] }) => (
  <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gridAutoRows: ROW }}>
    {Array.from({ length: blank }, (_, i) => (
      <div key={`b${i}`} />
    ))}
    {days.map(({ d, past, sel = 0, between = 0, dim = 0 }) => {
      const onAccent = sel > 0.5;
      return (
        <div key={d} style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {between > 0 && <div style={{ position: "absolute", width: 30, height: 30, borderRadius: 15, background: C.accentSoft, opacity: between, scale: String(0.6 + 0.4 * between) }} />}
          {sel > 0 && <div style={{ position: "absolute", width: 30, height: 30, borderRadius: 15, background: C.accent, scale: String(sel) }} />}
          <span style={{ position: "relative", opacity: 1 - 0.65 * dim, fontSize: 15.5, fontWeight: onAccent ? 600 : 400, color: onAccent ? "#fff" : past ? "#9aa09d" : C.ink }}>{d}</span>
        </div>
      );
    })}
  </div>
);

const Chevron = ({ dir, enabled, at }: { dir: "left" | "right"; enabled: number; at?: number }) => {
  const f = useCurrentFrame();
  return (
    <div
      style={{
        width: 32,
        height: 32,
        borderRadius: 16,
        border: `1px solid ${C.line2}`,
        background: C.surface,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: C.ink,
        opacity: 0.35 + 0.65 * enabled,
        scale: String(at === undefined ? 1 : press(f, at)),
      }}
    >
      <Icon name={dir === "left" ? "chevron-left" : "chevron-right"} size={18} />
    </div>
  );
};

const DatesStep = () => {
  const f = useCurrentFrame();
  const at = T.bookIn + 8;
  const startSel = prog(f, T.tapStart, 12);
  const endSel = prog(f, T.tapEnd, 12);
  const flip = prog(f, T.monthFlip, 22);
  // the 7 days after the start (25 Nov to 1 Dec) are out of reach: minimum booking is 7 days. They fade as soon as the start is picked and come back once the end is set.
  const dim = prog(f, T.tapStart + 2, 14) * (1 - prog(f, T.tapEnd, 10));

  // November 2026: starts on a Sunday (6 blanks, Monday-first), 30 days. 24 Nov is the start.
  const nov: Day[] = Array.from({ length: 30 }, (_, i) => {
    const d = i + 1;
    return { d, past: d <= 10, sel: d === 24 ? startSel : 0, dim: d > 24 ? dim : 0, between: d > 24 ? prog(f, T.range + (d - 25) * 1.6, 14) : 0 };
  });
  // December 2026: starts on a Tuesday (1 blank), 31 days. 7 Dec is the end; 1 to 6 Dec fill in between.
  const dec: Day[] = Array.from({ length: 31 }, (_, i) => {
    const d = i + 1;
    return { d, sel: d === 7 ? endSel : 0, dim: d === 1 ? dim : 0, between: d < 7 ? prog(f, T.range + (d - 1) * 1.6, 14) : 0 };
  });

  const layer = (p: number, out: boolean) => ({ opacity: out ? 1 - p : p, translate: `${out ? -p * 40 : (1 - p) * 40}px 0px` });

  return (
    <>
      <Appear at={at} i={0}>
        <Title>Choose your dates</Title>
      </Appear>
      <Appear at={at} i={1} style={{ display: "flex", gap: 12, marginTop: 16, height: 66 }}>
        <Field label="Start" value={RUN.start} placeholder="Select" swap={prog(f, T.tapStart + 2, 18)} ring={1 - prog(f, T.tapStart, 12)} />
        <Field label="End" value={RUN.end} placeholder="Select" swap={prog(f, T.tapEnd + 2, 18)} ring={prog(f, T.tapStart + 4, 12) * (1 - prog(f, T.tapEnd, 12))} />
      </Appear>
      <Appear at={at} i={2} style={{ marginTop: 24, height: 36, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ position: "relative", height: 36, width: 180, fontSize: 17, fontWeight: 600, color: C.ink, letterSpacing: -0.2 }}>
          <div style={{ position: "absolute", left: 0, top: 0, lineHeight: "36px", ...layer(flip, true) }}>November 2026</div>
          <div style={{ position: "absolute", left: 0, top: 0, lineHeight: "36px", ...layer(flip, false) }}>December 2026</div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Chevron dir="left" enabled={flip} />
          <Chevron dir="right" enabled={1} at={T.tapNext} />
        </div>
      </Appear>
      <Appear at={at} i={3} style={{ marginTop: 14, display: "grid", gridTemplateColumns: "repeat(7, 1fr)", height: 20 }}>
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} style={{ textAlign: "center", fontSize: 12.5, fontWeight: 500, color: C.ink3, lineHeight: "20px" }}>
            {d}
          </div>
        ))}
      </Appear>
      <Appear at={at} i={4} style={{ position: "relative", marginTop: 6, height: 6 * ROW }} rise={10}>
        <div style={{ position: "absolute", inset: 0, ...layer(flip, true) }}>
          <MonthGrid blank={6} days={nov} />
        </div>
        <div style={{ position: "absolute", inset: 0, ...layer(flip, false) }}>
          <MonthGrid blank={1} days={dec} />
        </div>
      </Appear>
      <Appear at={at} i={5} style={{ marginTop: 12, display: "flex", gap: 10, alignItems: "center", height: 44, padding: "0 14px", borderRadius: 14, background: "rgba(11,92,173,0.08)", border: "1px solid rgba(11,92,173,0.18)" }}>
        <Icon name="info" size={19} color="#0b5cad" />
        <div style={{ fontSize: 13.5, color: C.ink2, lineHeight: "18px" }}>
          <b style={{ fontWeight: 600, color: C.ink }}>You must choose at least 7 days.</b>
        </div>
      </Appear>
    </>
  );
};

/* ---------- steps 2 to 4 ---------- */

const ArtworkStep = () => {
  const f = useCurrentFrame();
  const at = T.artworkIn + 10;
  const chosen = prog(f, T.tapYes, 10);
  return (
    <>
      <Appear at={at} i={0}>
        <Title>Do you already have a banner?</Title>
      </Appear>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 16 }}>
        <Appear at={at} i={1}>
          <Tile icon="board" title="Yes" desc="I have a printed banner" price="Included" selected={0} />
        </Appear>
        <Appear at={at} i={2}>
          <Tile icon="upload" title="No" desc="We print your design on flex" price="₹2,400" selected={chosen} />
        </Appear>
      </div>
    </>
  );
};

const InstallStep = () => {
  const f = useCurrentFrame();
  const at = T.installIn + 10;
  const chosen = prog(f, T.tapSelf, 10);
  return (
    <>
      <Appear at={at} i={0}>
        <Title>Installation</Title>
      </Appear>
      <Appear at={at} i={1} style={{ fontSize: 14, color: C.ink3, marginTop: 6, lineHeight: "18px" }}>
        Who puts the banner up and takes it down?
      </Appear>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 16 }}>
        <Appear at={at} i={2}>
          <Tile icon="user" title="Install it for me" desc="Our crew puts it up and takes it down" price="₹2,000" selected={chosen} />
        </Appear>
        <Appear at={at} i={3}>
          <Tile icon="user" title="I’ll install it myself" desc="Your own people put it up and take it down" price="No charge" selected={0} />
        </Appear>
      </div>
    </>
  );
};

const PayStep = () => {
  const f = useCurrentFrame();
  const at = T.payIn + 10;
  const number = typed(f, T.payNumber, 28, "4242 4242 4242 4242");
  const expiry = typed(f, T.payExpiry, 8, "08 / 29");
  const cvv = typed(f, T.payCvv, 6, "•••");
  const name = typed(f, T.payName, 22, ADVERTISER.full);
  return (
    <>
      <Appear at={at} i={0}>
        <Title>Pay with card</Title>
      </Appear>
      <div style={{ display: "flex", flexDirection: "column", gap: 16, marginTop: 16 }}>
        <Appear at={at} i={1} style={{ display: "flex" }}>
          <Field label="Card number" value={number} active={f >= T.payNumber - 6 && f < T.payExpiry} />
        </Appear>
        <Appear at={at} i={2} style={{ display: "flex", gap: 12 }}>
          <Field label="Expiry" value={expiry} active={f >= T.payExpiry && f < T.payCvv} />
          <Field label="CVV" value={cvv} active={f >= T.payCvv && f < T.payName} />
        </Appear>
        <Appear at={at} i={3} style={{ display: "flex" }}>
          <Field label="Name on card" value={name} active={f >= T.payName && f < T.tapRequest - 6} />
        </Appear>
      </div>
      <Appear at={at} i={4} style={{ marginTop: 20, display: "flex", gap: 12, alignItems: "center", padding: "14px 16px", borderRadius: 16, background: C.surface2 }}>
        <Icon name="lock" size={20} color={C.ink3} />
        <div style={{ fontSize: 14, color: C.ink2, lineHeight: "20px" }}>If the owner declines or doesn’t reply, you pay nothing.</div>
      </Appear>
    </>
  );
};

const STEP_VIEWS = [<DatesStep key="d" />, <ArtworkStep key="a" />, <InstallStep key="i" />, <PayStep key="p" />];

/* ---------- the page ---------- */

export const BookingPage = () => {
  const f = useCurrentFrame();
  const enter = (k: number) => (k === 0 ? 1 : prog(f, STEPS[k].from, STEP_FADE));
  const leave = (k: number) => (k < STEPS.length - 1 ? prog(f, STEPS[k + 1].from, STEP_FADE - 8) : 0);

  let cardH = STEPS[0].h;
  for (let k = 1; k < STEPS.length; k++) cardH += (STEPS[k].h - STEPS[k - 1].h) * prog(f, STEPS[k].from, STEP_FADE);

  // Continue is always on screen. It is greyed until the step has what it needs (both dates; a banner card; an installation card)
  // and lights up the moment that is set. On the banner and installation steps nothing presses it: the page moves on by itself.
  const ready = interpolate(
    f,
    [T.roll + 20, T.roll + 30, T.artworkIn, T.artworkIn + 10, T.tapYes, T.tapYes + 6, T.installIn, T.installIn + 10, T.tapSelf, T.tapSelf + 6, T.payIn],
    [0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const pressScale = [T.tapDatesContinue, T.tapRequest].reduce((s, at) => s * press(f, at), 1);
  const payMode = lin(f, T.payIn + 6, 10);

  return (
    <div style={{ position: "absolute", inset: 0, background: C.bg, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 16, top: 58, height: 36, padding: "0 14px 0 8px", borderRadius: 18, background: "#e6e8e7", display: "flex", alignItems: "center", gap: 3, fontSize: 14.5, color: C.ink2 }}>
        <Icon name="chevron-left" size={18} /> Back to the board
      </div>
      <div style={{ position: "absolute", left: 20, top: 106, fontSize: 22, fontWeight: 600, color: C.ink, letterSpacing: -0.5, lineHeight: "28px" }}>Book this board</div>
      <div style={{ position: "absolute", left: 20, right: 20, top: 148, height: 22 }}>
        {STEPS.map((s, k) => (
          <div key={s.label} style={{ position: "absolute", left: 0, top: 0, fontSize: 16, fontWeight: 600, color: C.ink, lineHeight: "22px", opacity: enter(k) * (1 - leave(k)), translate: `${(1 - enter(k)) * 14 - leave(k) * 14}px 0px` }}>
            {s.label}
          </div>
        ))}
        <div style={{ position: "absolute", right: 0, top: 0, fontSize: 13.5, color: C.ink3, lineHeight: "22px" }}>
          Step {f >= STEPS[3].from ? 4 : f >= STEPS[2].from ? 3 : f >= STEPS[1].from ? 2 : 1} of 4
        </div>
      </div>
      <div style={{ position: "absolute", left: 20, right: 20, top: 178, display: "flex", gap: 8 }}>
        {STEPS.map((s, k) => {
          const fill = k === 0 ? 1 : prog(f, s.from, 22);
          const toInk = k < STEPS.length - 1 ? prog(f, STEPS[k + 1].from, 22) : 0;
          return (
            <div key={s.label} style={{ flex: 1, height: 4, borderRadius: 2, background: C.line2, overflow: "hidden" }}>
              <div style={{ width: `${fill * 100}%`, height: "100%", background: interpolateColors(toInk, [0, 1], [C.accent, C.ink]) }} />
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", left: 16, right: 16, top: CARD_TOP, height: cardH, background: C.surface, borderRadius: 26, border: `1px solid ${C.line}`, overflow: "hidden" }}>
        {STEPS.map((s, k) => {
          const e = enter(k);
          const l = leave(k);
          if (f < s.from && k > 0) return null;
          if (l >= 1) return null;
          return (
            <div key={s.label} style={{ position: "absolute", left: 0, right: 0, top: 0, padding: CARD_PAD, opacity: e * (1 - l), translate: `${(1 - e) * 44 - l * 44}px 0px` }}>
              {STEP_VIEWS[k]}
            </div>
          );
        })}
      </div>

      {/* bottom bar: stays for every step */}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "12px 16px 34px", background: "rgba(255,255,255,0.96)", borderTop: `1px solid ${C.line}`, zIndex: 20 }}>
        <div style={{ position: "relative", height: 34, margin: "0 4px 10px" }}>
          <div style={{ position: "absolute", left: 0, top: 7, fontSize: 14.5, color: C.ink3, opacity: 1 - lin(f, T.tapStart, 6) }}>Pick a start date</div>
          <div style={{ position: "absolute", left: 0, top: 7, fontSize: 14.5, color: C.ink3, opacity: lin(f, T.tapStart + 7, 8) * (1 - lin(f, T.tapEnd, 6)) }}>Pick an end date</div>
          <div style={{ position: "absolute", left: 0, right: 0, top: 0, display: "flex", justifyContent: "space-between", alignItems: "center", height: 34, opacity: lin(f, T.tapEnd + 2, 8) }}>
            <span style={{ fontSize: 14.5, color: C.ink3 }}>
              {RUN.days} · {RUN.range}
            </span>
            <Odometer
              stages={[
                { at: T.roll, value: MONEY.datesTotal },
                { at: T.tapYes + 6, value: MONEY.withPrinting },
                { at: T.tapSelf + 6, value: MONEY.total },
              ]}
              size={22}
              color={C.ink}
            />
          </div>
        </div>
        <div style={{ display: "flex", gap: 12 }}>
          <div style={{ width: 92, height: 50, borderRadius: 25, border: `1.5px solid ${C.line2}`, background: C.surface, color: C.ink, fontSize: 16.5, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center" }}>Back</div>
          <div style={{ flex: 1, position: "relative", height: 50 }}>
            <div style={{ position: "absolute", inset: 0, borderRadius: 25, background: C.accent, color: "#fff", fontSize: 16.5, fontWeight: 600, opacity: 0.4 + ready * 0.6, scale: String(pressScale) }}>
              <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", opacity: 1 - payMode }}>Continue</div>
              <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", opacity: payMode }}>Request booking</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
