import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { LABELS } from "./copy";
import { lin, prog } from "./ease";
import { OwnerApp } from "./screens/owner/OwnerApp";
import { UserApp } from "./screens/user/UserApp";
import { FONT, STAGE } from "./theme";
import { DURATION, T } from "./timeline";
import { Phone, PHONE_H, PHONE_W } from "./ui/Phone";

const SCALE = 1.09;
const CY = 505; // vertical centre of the phones
const CENTER = 960;
const OFFSET = 250; // each phone's distance from the middle when both are on screen

const Label = ({ x, text, opacity }: { x: number; text: string; opacity: number }) => (
  <div style={{ position: "absolute", left: x - 260, width: 520, top: 1010, textAlign: "center", fontFamily: FONT, fontSize: 28, fontWeight: 500, color: STAGE.sub, opacity }}>{text}</div>
);

/** No captions: the phones carry the story. One phone in the middle, two phones side by side while the owner replies, then one again. */
export const BookingFlow = () => {
  const f = useCurrentFrame();
  const comeIn = prog(f, T.ownerIn, 42);
  const goBack = prog(f, T.userBack, 40);
  const userX = CENTER - OFFSET * comeIn + OFFSET * goBack;
  const ownerAlive = lin(f, T.ownerIn + 6, 18) * (1 - lin(f, T.ownerOut, 24));
  const ownerSlide = (1 - comeIn) * 150;
  const userVeil = interpolate(f, [T.ownerIn + 30, T.ownerIn + 60, T.ownerOut, T.ownerOut + 24], [0, 0.5, 0.5, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ background: STAGE.bg, fontFamily: FONT }}>
      <div style={{ position: "absolute", left: userX - PHONE_W / 2, top: CY - PHONE_H / 2, scale: String(SCALE) }}>
        <Phone veil={userVeil}>
          <UserApp />
        </Phone>
      </div>
      {ownerAlive > 0.001 && (
        <div style={{ position: "absolute", left: CENTER + OFFSET - PHONE_W / 2, top: CY - PHONE_H / 2, scale: String(SCALE * (0.96 + 0.04 * ownerAlive)), translate: `${ownerSlide}px 0px`, opacity: ownerAlive }}>
          <Phone darkStatus={f < T.ownerOpen + 10}>
            <OwnerApp />
          </Phone>
        </div>
      )}
      <Label x={userX} text={LABELS.advertiser} opacity={lin(f, 20, 20)} />
      <Label x={CENTER + OFFSET} text={LABELS.owner} opacity={ownerAlive} />
      {/* the last second: everything eases back into the stage so the loop ends clean, not cut */}
      <div style={{ position: "absolute", inset: 0, background: STAGE.bg, opacity: lin(f, T.fadeOut, DURATION - T.fadeOut - 4) }} />
    </AbsoluteFill>
  );
};
