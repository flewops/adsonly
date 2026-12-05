import { useCurrentFrame } from "remotion";
import { MONEY, OWNER } from "../../copy";
import { prog } from "../../ease";
import { C } from "../../theme";
import { T } from "../../timeline";
import { AppIcon } from "../../ui/Icons";

/** An iOS notification banner: drops in from above the Dynamic Island, rests, then lifts away. */
export const Notification = () => {
  const f = useCurrentFrame();
  const inP = prog(f, T.notification, 22);
  const outP = prog(f, T.notification + 96, 20);
  const y = (1 - inP) * -150 - outP * 150;
  if (inP <= 0 || outP >= 1) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: 10,
        right: 10,
        top: 58,
        translate: `0px ${y}px`,
        scale: String(0.94 + inP * 0.06),
        borderRadius: 26,
        padding: "13px 15px",
        display: "flex",
        gap: 12,
        background: "rgba(246,246,248,0.92)",
        backdropFilter: "blur(24px)",
        boxShadow: "0 12px 40px rgba(0,0,0,0.22)",
        zIndex: 100,
      }}
    >
      <AppIcon size={38} />
      <div style={{ flex: 1 }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14.5, fontWeight: 600, color: C.ink }}>
          <span>Adsonly</span>
          <span style={{ fontWeight: 400, color: C.ink3, fontSize: 13 }}>now</span>
        </div>
        <div style={{ fontSize: 14.5, color: C.ink, lineHeight: 1.32, marginTop: 2 }}>
          <b style={{ fontWeight: 600 }}>{OWNER.first} accepted.</b> {MONEY.totalText} has been debited from your card ending {MONEY.card}.
        </div>
      </div>
    </div>
  );
};
