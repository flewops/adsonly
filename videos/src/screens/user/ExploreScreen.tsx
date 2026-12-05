import { Img, staticFile, useCurrentFrame } from "remotion";
import { press } from "../../ease";
import { C } from "../../theme";
import { T } from "../../timeline";
import { Appear } from "../../ui/Appear";
import { Icon, type IconName } from "../../ui/Icons";

/** Where the booked board's photo sits on Explore. The board page's photo grows out of exactly this rectangle. */
export const CARD_RECT = { left: 16, top: 232, width: 358, height: 224, radius: 24 };
export const CARD_TAP_XY = { x: 195, y: 344 };

const Area = ({ label, on }: { label: string; on?: boolean }) => (
  <div style={{ height: 36, padding: "0 16px", borderRadius: 18, border: `1px solid ${on ? C.ink : C.line2}`, background: on ? C.ink : C.surface, color: on ? "#fff" : C.ink, display: "flex", alignItems: "center", fontSize: 14.5, fontWeight: 500, flexShrink: 0 }}>{label}</div>
);

/** A soft glass heart: barely there until you look for it. */
const Heart = () => (
  <div
    style={{
      position: "absolute",
      top: 12,
      right: 12,
      width: 38,
      height: 38,
      borderRadius: 19,
      background: "rgba(255,255,255,0.26)",
      border: "1px solid rgba(255,255,255,0.4)",
      backdropFilter: "blur(10px)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
    }}
  >
    <Icon name="heart" size={19} color="#fff" stroke={2} />
  </div>
);

const Listing = ({ photo, pos, name, price, top, hide = false }: { photo: string; pos: string; name: string; price: string; top: number; hide?: boolean }) => (
  <>
    <div style={{ position: "absolute", left: 16, top, width: 358, height: 224, borderRadius: 24, overflow: "hidden", opacity: hide ? 0 : 1 }}>
      <Img src={staticFile(photo)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: pos }} />
      <Heart />
    </div>
    <div style={{ position: "absolute", left: 20, top: top + 224 + 12 }}>
      <div style={{ fontSize: 17, fontWeight: 600, color: C.ink, letterSpacing: -0.3 }}>{name}</div>
      <div style={{ fontSize: 17, fontWeight: 700, color: C.ink, marginTop: 5 }}>
        {price} <span style={{ fontSize: 14, fontWeight: 400, color: C.ink3 }}>/ 30 days</span>
      </div>
    </div>
  </>
);

const Tab = ({ icon, label, active }: { icon: IconName; label: string; active?: boolean }) => (
  <div style={{ flex: 1, height: 52, borderRadius: 26, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, color: active ? C.accent : C.ink3, background: active ? "rgba(194,65,12,0.1)" : "transparent" }}>
    <Icon name={icon} size={23} stroke={active ? 2.2 : 1.8} />
    <div style={{ fontSize: 10.5, fontWeight: active ? 600 : 500, letterSpacing: 0.1 }}>{label}</div>
  </div>
);

/** The phone's Explore tab. `hidePhoto` lets the board page's growing photo take over the first card. */
export const ExploreScreen = ({ hidePhoto }: { hidePhoto: boolean }) => {
  const f = useCurrentFrame();
  const a = T.exploreAppear;
  const tapScale = press(f, T.tapCard);
  return (
    <div style={{ position: "absolute", inset: 0, background: C.bg, overflow: "hidden" }}>
      <Appear at={a} i={0} style={{ position: "absolute", left: 16, right: 16, top: 62, display: "flex", gap: 10 }}>
        <div style={{ flex: 1, height: 46, borderRadius: 23, border: `1px solid ${C.line2}`, background: C.surface, display: "flex", alignItems: "center", gap: 10, padding: "0 16px", fontSize: 15.5, color: C.ink3, whiteSpace: "nowrap" }}>
          <Icon name="search" size={19} color={C.ink} /> Search an area
        </div>
        {(["bell", "sliders"] as IconName[]).map((n) => (
          <div key={n} style={{ width: 46, height: 46, borderRadius: 23, border: `1px solid ${C.line2}`, background: C.surface, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Icon name={n} size={19} />
          </div>
        ))}
      </Appear>
      <Appear at={a} i={1} style={{ position: "absolute", left: 20, right: 16, top: 124, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 22, fontWeight: 600, color: C.ink, letterSpacing: -0.5 }}>Boards around you</span>
      </Appear>
      <Appear at={a} i={2} style={{ position: "absolute", left: 16, right: 0, top: 176, display: "flex", gap: 8 }}>
        <Area label="All areas" on />
        <Area label="Nungambakkam" />
        <Area label="T. Nagar" />
        <Area label="Anna Nagar" />
        <Area label="Mylapore" />
      </Appear>
      {/* the booked board's card */}
      <Appear at={a} i={3} style={{ position: "absolute", inset: 0 }} rise={22}>
        <div style={{ scale: String(tapScale), transformOrigin: "50% 40%" }}>
          <Listing photo="photos/board.webp" pos="48% 38%" name="Nungambakkam High Road Board" price="₹60,000" top={CARD_RECT.top} hide={hidePhoto} />
        </div>
      </Appear>
      <Appear at={a} i={4} style={{ position: "absolute", inset: 0 }} rise={22}>
        <Listing photo="photos/board2.webp" pos="45% 38%" name="Velachery Bypass Hoarding" price="₹45,000" top={CARD_RECT.top + 224 + 12 + 48 + 24} />
      </Appear>
      {/* floating glass tab bar */}
      <Appear at={a + 6} i={0} style={{ position: "absolute", left: 16, right: 16, bottom: 26, height: 64, borderRadius: 32, background: "rgba(255,255,255,0.8)", backdropFilter: "blur(24px)", border: "1px solid rgba(255,255,255,0.9)", boxShadow: "0 8px 30px rgba(18,20,19,0.14), 0 1px 0 rgba(18,20,19,0.04)", display: "flex", alignItems: "center", gap: 2, padding: "0 6px" }} rise={20}>
        <Tab icon="search" label="Explore" active />
        <Tab icon="heart" label="Saved" />
        <Tab icon="layers" label="Campaigns" />
        <Tab icon="user" label="Profile" />
      </Appear>
    </div>
  );
};
