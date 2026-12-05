import { interpolate, useCurrentFrame } from "remotion";
import { MONEY, OWNER, RUN } from "../../copy";
import { lin, prog } from "../../ease";
import { C } from "../../theme";
import { T } from "../../timeline";
import { Icon } from "../../ui/Icons";

/** A tick that draws itself, with a ring that breathes out as it lands. */
const Tick = ({ p, size, ring = true }: { p: number; size: number; ring?: boolean }) => (
  <div style={{ position: "relative", width: size, height: size }}>
    {ring && p > 0 && p < 1 && <div style={{ position: "absolute", inset: 0, borderRadius: size, border: `2px solid ${C.ok}`, opacity: (1 - p) * 0.55, scale: String(1 + p * 0.9) }} />}
    <div style={{ position: "absolute", inset: 0, borderRadius: size, background: C.ok, display: "flex", alignItems: "center", justifyContent: "center", scale: String(interpolate(p, [0, 1], [0.55, 1])), opacity: Math.min(1, p * 3) }}>
      <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 6 9 17l-5-5" strokeDasharray="24" strokeDashoffset={(1 - lin(p, 0.15, 0.85)) * 24} />
      </svg>
    </div>
  </div>
);

const Waiting = ({ live, size }: { live: boolean; size: number }) => {
  const f = useCurrentFrame();
  const pulse = live ? 0.5 + 0.5 * Math.sin(f / 7) : 0;
  return (
    <div style={{ width: size, height: size, borderRadius: size, border: `2px solid ${live ? C.accent : "#c9cecb"}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
      {live && <div style={{ width: 9, height: 9, borderRadius: 5, background: C.accent, opacity: 0.45 + pulse * 0.55 }} />}
    </div>
  );
};

/** Cross-fade in two beats (old fades out, then new fades in) so two texts never overlap. */
const outA = (p: number) => 1 - Math.min(1, p * 2);
const inB = (p: number) => Math.max(0, p * 2 - 1);

const Swap = ({ p, a, b }: { p: number; a: string; b: string }) => (
  <div style={{ display: "grid" }}>
    <span style={{ gridArea: "1 / 1", opacity: outA(p) }}>{a}</span>
    <span style={{ gridArea: "1 / 1", opacity: inB(p) }}>{b}</span>
  </div>
);

const Row = ({ done, live, title, titleDone, note, noteDone, last, flash }: { done: number; live: boolean; title: string; titleDone: string; note: string; noteDone: string; last?: boolean; flash?: boolean }) => (
  <div style={{ display: "flex", gap: 14, position: "relative", paddingBottom: last ? 0 : 20 }}>
    {flash && <div style={{ position: "absolute", left: -10, right: -10, top: -8, bottom: last ? -8 : 12, borderRadius: 16, background: C.okSoft, opacity: Math.sin(Math.PI * done) * 1.4 }} />}
    {!last && (
      <div style={{ position: "absolute", left: 14, top: 34, bottom: 4, width: 2, background: C.line2 }}>
        <div style={{ width: "100%", height: `${lin(done, 0.35, 0.65) * 100}%`, background: C.ok, opacity: 0.55 }} />
      </div>
    )}
    <div style={{ position: "relative", width: 30, height: 30 }}>{done < 0.02 ? <Waiting live={live} size={30} /> : <Tick p={done} size={30} />}</div>
    <div style={{ flex: 1, paddingTop: 1, position: "relative" }}>
      <div style={{ fontSize: 16.5, fontWeight: 600, color: done > 0.5 || live ? C.ink : C.ink3, letterSpacing: -0.2 }}>
        <Swap p={done} a={title} b={titleDone} />
      </div>
      <div style={{ fontSize: 14, color: C.ink3, marginTop: 3, lineHeight: 1.35 }}>
        <Swap p={done} a={note} b={noteDone} />
      </div>
    </div>
  </div>
);

/**
 * The sheet after "Request booking". Three steps tick off as the owner replies; when the card is charged the badge at the top
 * turns from a clock into a green check, the title changes, and the amount row flashes once.
 */
export const RequestSheet = () => {
  const f = useCurrentFrame();
  const up = prog(f, T.sheetUp, 28);
  if (up <= 0) return null;
  const sent = prog(f, T.sheetUp + 18, 16);
  const accepted = prog(f, T.rowAccepted, 20);
  const charged = prog(f, T.rowCharged, 22);
  const swap = lin(f, T.rowCharged + 4, 16);
  const badge = prog(f, T.rowCharged + 2, 24);
  return (
    <>
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.38)", opacity: up, zIndex: 30 }} />
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 620, borderRadius: "34px 34px 0 0", background: C.surface, translate: `0px ${(1 - up) * 660}px`, zIndex: 31, padding: "12px 24px 0" }}>
        <div style={{ width: 40, height: 5, borderRadius: 3, background: C.line2, margin: "0 auto 18px" }} />
        <div style={{ position: "relative", width: 52, height: 52, marginBottom: 14 }}>
          <div style={{ position: "absolute", inset: 0, borderRadius: 26, background: C.accentSoft, display: "flex", alignItems: "center", justifyContent: "center", opacity: 1 - swap, scale: String(1 - swap * 0.3) }}>
            <Icon name="clock" size={26} color={C.accent} />
          </div>
          {swap > 0 && <Tick p={badge} size={52} />}
        </div>
        <div style={{ position: "relative", height: 92 }}>
          <div style={{ position: "absolute", inset: 0, opacity: outA(swap), translate: `0px ${-swap * 8}px` }}>
            <div style={{ fontSize: 26, fontWeight: 600, color: C.ink, letterSpacing: -0.6 }}>Request sent</div>
            <div style={{ fontSize: 16, color: C.ink3, marginTop: 7, lineHeight: 1.4 }}>
              {OWNER.first} has 24 hours to accept. <b style={{ color: C.ink, fontWeight: 600 }}>You’re charged only after he does.</b>
            </div>
          </div>
          <div style={{ position: "absolute", inset: 0, opacity: inB(swap), translate: `0px ${(1 - swap) * 8}px` }}>
            <div style={{ fontSize: 26, fontWeight: 600, color: C.ink, letterSpacing: -0.6 }}>Booking confirmed</div>
            <div style={{ fontSize: 16, color: C.ink3, marginTop: 7, lineHeight: 1.4 }}>
              <b style={{ color: C.ink, fontWeight: 600 }}>{MONEY.totalText} debited</b> from your card ending {MONEY.card}. Your banner goes up on {RUN.live}.
            </div>
          </div>
        </div>
        <div style={{ marginTop: 8 }}>
          <Row done={sent} live={false} title={`Request sent to ${OWNER.first}`} titleDone={`Request sent to ${OWNER.first}`} note="Just now" noteDone="Just now" />
          <Row done={accepted} live={sent > 0.9 && accepted < 0.02} title={`${OWNER.first} accepts`} titleDone={`${OWNER.first} accepted`} note="Waiting · he has 24 hours" noteDone="Booking confirmed" />
          <Row done={charged} live={accepted > 0.9 && charged < 0.02} title="Your card is charged" titleDone="Your card was charged" note={`${MONEY.totalText}, only after he accepts`} noteDone={`${MONEY.totalText} debited · card ending ${MONEY.card}`} last flash />
        </div>
        <div style={{ position: "absolute", left: 24, right: 24, bottom: 120, display: "flex", gap: 12, alignItems: "center", padding: "13px 15px", borderRadius: 16, background: C.surface2, opacity: outA(swap) }}>
          <Icon name="lock" size={19} color={C.ink3} />
          <div style={{ fontSize: 14, color: C.ink2, lineHeight: 1.35 }}>If he declines or doesn’t reply, you pay nothing.</div>
        </div>
        <div style={{ position: "absolute", left: 24, right: 24, bottom: 120, display: "flex", gap: 12, alignItems: "center", padding: "13px 15px", borderRadius: 16, background: C.okSoft, opacity: inB(swap), translate: `0px ${(1 - swap) * 10}px` }}>
          <Icon name="shield" size={19} color={C.ok} />
          <div style={{ fontSize: 14, color: C.ink2, lineHeight: 1.35 }}>Rent reaches {OWNER.first} in two halves, each released against proof.</div>
        </div>
        <div style={{ position: "absolute", left: 24, right: 24, bottom: 40, height: 50, borderRadius: 25, background: C.ink, color: "#fff", fontSize: 16.5, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center" }}>View my bookings</div>
      </div>
    </>
  );
};
