import type { CSSProperties, ReactNode } from "react";
import { useCurrentFrame } from "remotion";
import { ADVERTISER, BOARD, MONEY, RUN } from "../../copy";
import { lin, press, prog } from "../../ease";
import { T } from "../../timeline";
import { AppIcon, Icon } from "../../ui/Icons";
import { Tap } from "../../ui/Tap";
import { LockScreen, NOTIF_XY } from "./LockScreen";

// Chat colours (a WhatsApp-style chat; the product is Adsonly, so only the look of a chat is borrowed).
const WA = { header: "#f7f7f7", wall: "#ece5dd", out: "#d9fdd3", teal: "#0b8a6e", link: "#027eb5", ink: "#111b21", sub: "#667781" };

export const ACCEPT_XY = { x: 176, y: 452 };

const Bubble = ({ side, children, time, ticks }: { side: "in" | "out"; children: ReactNode; time: string; ticks?: boolean }) => (
  <div style={{ display: "flex", justifyContent: side === "in" ? "flex-start" : "flex-end" }}>
    <div
      style={{
        maxWidth: 318,
        padding: "10px 12px 8px",
        borderRadius: side === "in" ? "4px 16px 16px 16px" : "16px 4px 16px 16px",
        background: side === "in" ? "#fff" : WA.out,
        boxShadow: "0 1px 1px rgba(0,0,0,0.12)",
        fontSize: 15.5,
        color: WA.ink,
        lineHeight: 1.35,
      }}
    >
      {children}
      <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 4, fontSize: 11.5, color: WA.sub, marginTop: 2 }}>
        {time}
        {ticks && (
          <svg width="18" height="11" viewBox="0 0 18 11" fill="none" stroke="#34b7f1" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M1 6l3 3 6.5-7.5M7 8.5l1 .8L14.5 2" />
          </svg>
        )}
      </div>
    </div>
  </div>
);

const Detail = ({ k, v }: { k: string; v: string }) => (
  <div style={{ marginTop: 7 }}>
    <div style={{ fontSize: 12.5, color: WA.sub }}>{k}</div>
    <div style={{ fontSize: 15.5, fontWeight: 500 }}>{v}</div>
  </div>
);

const buttonStyle: CSSProperties = {
  height: 42,
  borderRadius: 14,
  background: "#fff",
  boxShadow: "0 1px 1px rgba(0,0,0,0.12)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontSize: 16,
  fontWeight: 500,
  color: WA.link,
};

/** Raghavan's phone: first the lock screen with the message, then the chat it opens, where he taps Accept. */
export const OwnerApp = () => {
  const f = useCurrentFrame();
  const open = prog(f, T.ownerOpen, 26);
  const msg = prog(f, T.ownerOpen + 8, 22);
  const out = prog(f, T.tapAccept + 6, 18);
  const reply = prog(f, T.ownerReply, 18);
  return (
    <div style={{ position: "absolute", inset: 0, background: WA.wall }}>
      {/* the chat, which opens from the notification */}
      <div style={{ position: "absolute", inset: 0, opacity: Math.min(1, open * 1.6), scale: String(0.9 + 0.1 * open), transformOrigin: "50% 62%" }}>
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 112, background: WA.header, borderBottom: "1px solid rgba(0,0,0,0.08)", zIndex: 20 }}>
          <div style={{ position: "absolute", left: 10, top: 62, display: "flex", alignItems: "center", gap: 8, width: 370 }}>
            <Icon name="chevron-left" size={28} color={WA.teal} stroke={2.4} />
            <AppIcon size={38} />
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 17, fontWeight: 600, color: WA.ink }}>
                Adsonly
                <svg width="15" height="15" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="11" fill="#1d9bf0" />
                  <path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div style={{ fontSize: 12.5, color: WA.sub }}>Business account</div>
            </div>
            <Icon name="video" size={25} color={WA.teal} />
            <Icon name="phone" size={23} color={WA.teal} style={{ marginLeft: 12, marginRight: 6 }} />
          </div>
        </div>
        <div style={{ position: "absolute", top: 126, left: 0, right: 0, padding: "0 14px", display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ alignSelf: "center", padding: "5px 12px", borderRadius: 10, background: "rgba(255,255,255,0.85)", fontSize: 12.5, color: WA.sub, fontWeight: 500 }}>TODAY</div>
          <div style={{ opacity: msg, translate: `0px ${(1 - msg) * 18}px` }}>
            <Bubble side="in" time="9:41">
              <div style={{ fontSize: 17, fontWeight: 600 }}>New booking request</div>
              <div style={{ fontSize: 15.5, color: WA.sub, marginTop: 1 }}>{BOARD.name}</div>
              <Detail k="Dates" v={`${RUN.dash} · ${RUN.days}`} />
              <Detail k="From" v={ADVERTISER.full} />
              <Detail k="Your rent" v={`${MONEY.rent}, paid in two halves against proof`} />
              <div style={{ marginTop: 10, fontSize: 14.5 }}>Please reply within 24 hours.</div>
            </Bubble>
            <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 4, width: 318 }}>
              <div style={{ ...buttonStyle, scale: String(press(f, T.tapAccept)) }}>Accept</div>
              <div style={buttonStyle}>Decline</div>
            </div>
          </div>
          <div style={{ opacity: out, translate: `0px ${(1 - out) * 22}px` }}>
            <Bubble side="out" time="9:42" ticks>
              Accept
            </Bubble>
          </div>
          <div style={{ opacity: reply, translate: `0px ${(1 - reply) * 22}px` }}>
            <Bubble side="in" time="9:42">
              <b style={{ fontWeight: 600 }}>Accepted.</b> The booking is confirmed. {ADVERTISER.first}’s banner goes up on {RUN.live}.
            </Bubble>
          </div>
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 84, background: WA.header, borderTop: "1px solid rgba(0,0,0,0.08)", display: "flex", alignItems: "flex-start", gap: 12, padding: "10px 14px", zIndex: 20 }}>
          <Icon name="plus" size={27} color={WA.teal} style={{ marginTop: 6 }} />
          <div style={{ flex: 1, height: 40, borderRadius: 20, background: "#fff", border: "1px solid rgba(0,0,0,0.1)", padding: "0 14px", display: "flex", alignItems: "center", color: "#9aa5ab", fontSize: 16 }}>Message</div>
          <Icon name="camera" size={25} color={WA.teal} style={{ marginTop: 7 }} />
          <Icon name="mic" size={25} color={WA.teal} style={{ marginTop: 7 }} />
        </div>
        <Tap {...ACCEPT_XY} at={T.tapAccept} />
      </div>
      {/* the lock screen, which the chat replaces */}
      {open < 1 && (
        <div style={{ position: "absolute", inset: 0, opacity: 1 - lin(f, T.ownerOpen, 14), scale: String(1 + 0.06 * open) }}>
          <LockScreen />
        </div>
      )}
      <Tap {...NOTIF_XY} at={T.tapNotif} />
    </div>
  );
};
