import { useCurrentFrame } from "remotion";
import { C, FONT } from "../theme";
import { DUR, Reveal, Roll, prog, track } from "../motion";
import { CT } from "./timeline";
import { BRIEF, FIT, PICKED, rupees, TOTAL } from "./data";
import { Btn, Card, H2, Header, Photo, WIcon, COL } from "./web";

const rent = 382666.67;
const fee = rent * 0.05;
const gst = (rent + fee) * 0.18;

/** Scroll of the hold page: a little, so the Hold button is comfortably on screen. */
export const holdScroll = (f: number) => track(f, [{ at: 0, v: 0 }, { at: CT.hold + 56, v: 96, dur: 36 }]);
/** Scroll of the held page: down to the boards. */
export const heldScroll = (f: number) => track(f, [{ at: 0, v: 0 }, { at: CT.held + 92, v: 236, dur: 48 }]);
export const HOLD_BTN = { x: 968 + 176, y: 238 + 506 + 28 };

const Back = ({ label, w, at }: { label: string; w: number; at: number }) => (
  <Reveal at={at} kind="text" style={{ position: "absolute", left: COL, top: 104, width: w, height: 40, borderRadius: 20, background: "#e6e8e7", display: "flex", alignItems: "center", gap: 6, fontSize: 15, color: C.ink2, justifyContent: "center" }}>
    <WIcon name="chevron-left" size={18} /> {label}
  </Reveal>
);

/* ======================= Review and hold ======================= */
export const HoldPage = () => {
  const f = useCurrentFrame();
  const s = holdScroll(f);
  const at = CT.hold;
  const items: [string, string][] = [
    ["Dates", BRIEF.range.replace("to", "to")],
    ["Your artwork", "Own banner"],
    ["Installation", "You install it"],
    ["Review and hold", "Step 4 of 4"],
  ];
  return (
    <div style={{ position: "absolute", inset: 0, background: C.bg, fontFamily: FONT, overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, translate: `0px ${-s}px` }}>
        <Back label="Back" w={83} at={at} />
        <Reveal at={at + 2} kind="item" style={{ position: "absolute", left: COL, top: 160, fontSize: 36, fontWeight: 600, color: C.ink, letterSpacing: -0.9, lineHeight: "46px" }}>
          Review and hold
        </Reveal>
        <div style={{ position: "absolute", left: COL, top: 238, width: 232 }}>
          <Reveal at={at + 8} kind="card">
            <div style={{ position: "absolute", left: 0, top: 3 * 70, width: 232, height: 66, borderRadius: 18, background: "#fff", border: `1px solid ${C.line}` }} />
            {items.map(([t, n], i) => (
              <div key={t} style={{ position: "absolute", left: 16, top: i * 70 + 12, display: "flex", gap: 12 }}>
                <div style={{ width: 28, height: 28, borderRadius: 9, background: C.accent, color: "#fff", fontSize: 14.5, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center" }}>{i + 1}</div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 600, color: C.ink, lineHeight: "20px", marginTop: -2 }}>{t}</div>
                  <div style={{ fontSize: 14, color: C.ink3, marginTop: 2 }}>{n}</div>
                </div>
              </div>
            ))}
          </Reveal>
        </div>
        <Reveal at={at + 12} kind="section" style={{ position: "absolute", left: 384, top: 238, width: 552 }}>
          <Card style={{ height: 8 + 70 + 4 * 196, padding: 0 }}>
            <div style={{ position: "absolute", left: 24, top: 24 }}>
              <H2>Your boards</H2>
            </div>
            {PICKED.map((p, i) => {
              const b = FIT[p];
              return (
                <Reveal key={p} at={at + 24} i={i} kind="card" style={{ position: "absolute", left: 24, top: 72 + i * 196, width: 504, height: 176, borderRadius: 22, border: `1px solid ${C.line}`, background: "#fff", display: "flex", gap: 20, padding: 12 }}>
                  <div style={{ width: 200, height: 150, borderRadius: 14, overflow: "hidden", flex: "none" }}>
                    <Photo id={b.photo} />
                  </div>
                  <div style={{ paddingTop: 4 }}>
                    <div style={{ fontSize: 17, fontWeight: 600, color: C.ink, lineHeight: "24px" }}>{b.name}</div>
                    <div style={{ fontSize: 14.5, color: C.ink3, marginTop: 4 }}>
                      {b.area} · {b.size} · Static
                    </div>
                    <div style={{ fontSize: 16.5, color: C.ink, marginTop: 6 }}>16 Nov – 13 Dec</div>
                    <div style={{ fontSize: 14.5, color: C.ink3, marginTop: 6, lineHeight: "20px" }}>Rent only, you send your own artwork</div>
                  </div>
                </Reveal>
              );
            })}
          </Card>
        </Reveal>
        <Reveal at={at + 18} kind="section" style={{ position: "absolute", left: 968, top: 238, width: 352 }}>
          <Card style={{ height: 668, padding: 0 }}>
            <div style={{ position: "absolute", left: 24, top: 24, fontSize: 14.5, color: C.ink3 }}>Total to hold</div>
            <div style={{ position: "absolute", left: 24, top: 44 }}>
              <Roll stages={[{ at: at + 26, value: TOTAL }]} size={36} color={C.ink} weight={600} format="inr" fromZero />
            </div>
            <div style={{ position: "absolute", left: 24, right: 24, top: 106, borderTop: `1px solid ${C.line}` }} />
            {PICKED.map((p, i) => (
              <Reveal key={p} at={at + 36} i={i} kind="text" style={{ position: "absolute", left: 24, right: 24, top: 122 + i * 48, display: "flex", justifyContent: "space-between", fontSize: 16 }}>
                <span>
                  Rent · 28 days
                  <span style={{ display: "block", fontSize: 12, color: C.ink3, marginTop: -1 }}>{FIT[p].area}</span>
                </span>
                <span style={{ fontVariantNumeric: "tabular-nums" }}>{rupees(FIT[p].rent)}</span>
              </Reveal>
            ))}
            {[
              ["Platform fee", rupees(fee)],
              ["GST 18%", rupees(gst)],
            ].map(([k, v], i) => (
              <Reveal key={k} at={at + 52} i={i} kind="text" style={{ position: "absolute", left: 24, right: 24, top: 322 + i * 32, display: "flex", justifyContent: "space-between", fontSize: 16 }}>
                <span>{k}</span>
                <span style={{ fontVariantNumeric: "tabular-nums" }}>{v}</span>
              </Reveal>
            ))}
            <div style={{ position: "absolute", left: 24, right: 24, top: 394, borderTop: `1px solid ${C.line}` }} />
            <Reveal at={at + 58} kind="text" style={{ position: "absolute", left: 24, right: 24, top: 408, display: "flex", justifyContent: "space-between", fontSize: 16, fontWeight: 600 }}>
              <span>Total</span>
              <span style={{ fontVariantNumeric: "tabular-nums" }}>{rupees(TOTAL)}</span>
            </Reveal>
            <Reveal at={at + 64} kind="text" style={{ position: "absolute", left: 24, right: 24, top: 452, display: "flex", gap: 10, fontSize: 14.5, color: C.ink3, lineHeight: "20px" }}>
              <WIcon name="clock" size={16} />
              <span>Your slot is reserved until Mon, 26 Oct, 10:10 am.</span>
            </Reveal>
            <div style={{ position: "absolute", left: 24, right: 24, top: 506 }}>
              <Btn label={`Hold ${rupees(TOTAL)}`} taps={[CT.tapHold2]} w="100%" />
            </div>
            <div style={{ position: "absolute", left: 24, right: 24, top: 580, fontSize: 12.5, color: C.ink3, lineHeight: "17px" }}>Payment is not live yet. Holding here records your approval in the app; no money moves.</div>
          </Card>
        </Reveal>
      </div>
      <Header />
    </div>
  );
};

/* ======================= Held: waiting for the owners, not charged ======================= */
export const HeldPage = () => {
  const f = useCurrentFrame();
  const s = heldScroll(f);
  const at = CT.held;
  const lock = prog(f, at + 28, DUR.base);
  return (
    <div style={{ position: "absolute", inset: 0, background: C.bg, fontFamily: FONT, overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, translate: `0px ${-s}px` }}>
        <Back label="My campaigns" w={147} at={at} />
        <Reveal at={at + 3} kind="item" style={{ position: "absolute", left: COL, top: 166, display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 22, fontWeight: 600, color: C.ink, letterSpacing: -0.4 }}>{BRIEF.name}</span>
          <span style={{ height: 36, padding: "0 18px", borderRadius: 18, border: `1.5px solid ${C.line2}`, background: "#fff", fontSize: 14.5, fontWeight: 600, display: "flex", alignItems: "center" }}>Rename</span>
        </Reveal>
        <Reveal at={at + 8} kind="section" style={{ position: "absolute", left: COL, top: 220, width: 1200 }}>
          <Card style={{ height: 248, padding: 0, borderRadius: 32 }}>
            <div style={{ position: "absolute", left: 32, top: 32, width: 64, height: 64, borderRadius: 18, background: C.accentSoft, display: "flex", alignItems: "center", justifyContent: "center", color: C.accent }}>
              <WIcon name="clock" size={30} />
            </div>
            <div style={{ position: "absolute", left: 120, top: 30 }}>
              <div style={{ fontSize: 36, fontWeight: 600, color: C.ink, letterSpacing: -0.8, lineHeight: "44px" }}>Waiting for owner</div>
              <div style={{ fontSize: 17, color: C.ink3, marginTop: 8 }}>Owner confirms by Tue, 27 Oct, 10:00 am</div>
              <div style={{ marginTop: 18, display: "inline-flex", alignItems: "center", gap: 8, height: 32, padding: "0 14px", borderRadius: 16, background: "#e9ebea", fontSize: 14, fontWeight: 600, color: C.ink, opacity: lock, translate: `0px ${(1 - lock) * 8}px` }}>
                <WIcon name="lock" size={14} />
                Held, not charged
              </div>
            </div>
            <div style={{ position: "absolute", right: 32, top: 30, textAlign: "right" }}>
              <Roll stages={[{ at: at + 20, value: TOTAL }]} size={36} color={C.ink} weight={600} format="inr" fromZero />
              <div style={{ fontSize: 14.5, color: C.ink3, marginTop: 4 }}>{BRIEF.name}</div>
            </div>
            <div style={{ position: "absolute", left: 32, right: 32, top: 150, borderTop: `1px solid ${C.line}` }} />
            <div style={{ position: "absolute", left: 32, right: 32, top: 176, display: "flex", alignItems: "center", gap: 14, fontSize: 15 }}>
              {["Confirm", "Artwork", "Live", "Review", "Settled"].map((t, i) => (
                <div key={t} style={{ display: "flex", alignItems: "center", gap: 10, flex: i < 4 ? 1 : "none" }}>
                  <div style={{ width: 26, height: 26, borderRadius: 8, background: i === 0 ? C.accent : "#e4e7e5", color: i === 0 ? "#fff" : C.ink3, fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>{i + 1}</div>
                  <span style={{ color: i === 0 ? C.ink : C.ink3, fontWeight: i === 0 ? 500 : 400 }}>{t}</span>
                  {i < 4 && <div style={{ flex: 1, height: 1, background: C.line2 }} />}
                </div>
              ))}
            </div>
          </Card>
        </Reveal>
        <Reveal at={at + 40} kind="section" style={{ position: "absolute", left: COL, top: 500, width: 800 }}>
          <Card style={{ height: 70 + 4 * 112 + 16, padding: 0 }}>
            <div style={{ position: "absolute", left: 24, top: 24 }}>
              <H2>Boards in this campaign</H2>
            </div>
            {PICKED.map((p, i) => {
              const b = FIT[p];
              return (
                <Reveal key={p} at={at + 54} i={i} kind="card" style={{ position: "absolute", left: 24, right: 24, top: 72 + i * 112, height: 96, borderRadius: 20, border: `1px solid ${C.line}`, display: "flex", alignItems: "center", gap: 18, padding: "0 12px" }}>
                  <div style={{ width: 96, height: 72, borderRadius: 12, overflow: "hidden", flex: "none" }}>
                    <Photo id={b.photo} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 17, fontWeight: 600, color: C.ink }}>{b.name}</div>
                    <div style={{ fontSize: 14.5, color: C.ink3, marginTop: 3 }}>
                      {b.area} · {b.size} · Static · 16 Nov – 13 Dec
                    </div>
                  </div>
                  <div style={{ height: 30, padding: "0 12px", borderRadius: 15, background: "#e9ebea", fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 6, color: C.ink2 }}>
                    <WIcon name="clock" size={13} />
                    Waiting for owner
                  </div>
                </Reveal>
              );
            })}
          </Card>
        </Reveal>
        <Reveal at={at + 46} kind="section" style={{ position: "absolute", left: 960, top: 500, width: 360 }}>
          <Card style={{ height: 380, padding: 0 }}>
            <div style={{ position: "absolute", left: 24, top: 24, fontSize: 14.5, color: C.ink3 }}>Total</div>
            <div style={{ position: "absolute", left: 24, top: 44, fontSize: 34, fontWeight: 600, color: C.ink, letterSpacing: -0.7 }}>{rupees(TOTAL)}</div>
            <div style={{ position: "absolute", left: 24, top: 90, fontSize: 13.5, color: C.ink3 }}>Held, not charged</div>
            {PICKED.map((p, i) => (
              <Reveal key={p} at={at + 62} i={i} kind="text" style={{ position: "absolute", left: 24, right: 24, top: 134 + i * 44, display: "flex", justifyContent: "space-between", fontSize: 15 }}>
                <span>{FIT[p].area}</span>
                <span style={{ fontVariantNumeric: "tabular-nums" }}>{rupees(FIT[p].rent)}</span>
              </Reveal>
            ))}
            <div style={{ position: "absolute", left: 24, right: 24, top: 322, borderTop: `1px solid ${C.line}` }} />
            <div style={{ position: "absolute", left: 24, right: 24, top: 336, fontSize: 13, color: C.ink3 }}>Rent plus 5% fee and 18% GST</div>
          </Card>
        </Reveal>
      </div>
      <Header badge={prog(f, at + 6, DUR.quick)} count={3} />
    </div>
  );
};
