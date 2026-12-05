import { useCurrentFrame } from "remotion";
import { BOARD, MONEY, RUN } from "../../copy";
import { prog } from "../../ease";
import { FONT } from "../../theme";
import { T } from "../../timeline";
import { Icon } from "../../ui/Icons";

/** Where the notification sits, so the finger lands on it. It sits right under the clock, as on an iPhone. */
export const NOTIF_TOP = 236;
export const NOTIF_XY = { x: 195, y: NOTIF_TOP + 42 };

const Padlock = () => (
  <svg width="16" height="20" viewBox="0 0 16 20" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.9 }}>
    <rect x="1.5" y="8.5" width="13" height="10" rx="2.5" fill="#fff" fillOpacity="0.9" />
    <path d="M4.5 8.5V6a3.5 3.5 0 0 1 7 0v2.5" />
  </svg>
);

/** The owner's lock screen: padlock, date, clock, then the notification right beneath them. */
export const LockScreen = () => {
  const f = useCurrentFrame();
  const n = prog(f, T.lockNotif, 30);
  return (
    <div style={{ position: "absolute", inset: 0, background: "linear-gradient(165deg,#16233f 0%,#4b3a78 48%,#d9795f 100%)", color: "#fff", fontFamily: FONT }}>
      <div style={{ position: "absolute", top: 58, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
        <Padlock />
      </div>
      <div style={{ position: "absolute", top: 90, left: 0, right: 0, textAlign: "center", fontSize: 19, fontWeight: 600, opacity: 0.85, letterSpacing: -0.2 }}>Tuesday 3 November</div>
      <div style={{ position: "absolute", top: 112, left: 0, right: 0, textAlign: "center", fontSize: 88, fontWeight: 600, letterSpacing: -3, lineHeight: 1.1 }}>9:41</div>
      <div
        style={{
          position: "absolute",
          left: 10,
          right: 10,
          top: NOTIF_TOP,
          padding: "13px 15px",
          borderRadius: 24,
          display: "flex",
          gap: 12,
          background: "rgba(255,255,255,0.22)",
          backdropFilter: "blur(34px) saturate(1.4)",
          boxShadow: "0 1px 0 rgba(255,255,255,0.18) inset",
          opacity: Math.min(1, n * 1.8),
          translate: `0px ${(1 - n) * -26}px`,
          scale: String(0.94 + 0.06 * n),
          filter: `blur(${(1 - n) * 6}px)`,
          transformOrigin: "50% 0%",
        }}
      >
        <div style={{ width: 38, height: 38, borderRadius: 9, background: "#25b866", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Icon name="chat" size={22} color="#fff" stroke={2.2} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15, fontWeight: 600 }}>
            <span>Adsonly</span>
            <span style={{ fontWeight: 400, opacity: 0.7, fontSize: 13 }}>now</span>
          </div>
          <div style={{ fontSize: 15, lineHeight: 1.3, marginTop: 1 }}>
            New booking request: {BOARD.name}, {RUN.dash}. Your rent {MONEY.rent}.
          </div>
        </div>
      </div>
      <div style={{ position: "absolute", bottom: 44, left: 40, width: 50, height: 50, borderRadius: 25, background: "rgba(0,0,0,0.3)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Icon name="sun" size={22} color="#fff" />
      </div>
      <div style={{ position: "absolute", bottom: 44, right: 40, width: 50, height: 50, borderRadius: 25, background: "rgba(0,0,0,0.3)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Icon name="camera" size={22} color="#fff" />
      </div>
    </div>
  );
};
