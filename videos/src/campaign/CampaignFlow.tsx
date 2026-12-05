import { AbsoluteFill, useCurrentFrame } from "remotion";
import { C, FONT, STAGE } from "../theme";
import { Camera, Cursor, DUR, lin, prog, type Move, type Stop } from "../motion";
import { Explore, RUN_BTN } from "./Explore";
import { HeldPage, HOLD_BTN } from "./Hold";
import { HoldPage } from "./Hold";
import { boardSpot, Planner, SPOT, TOP } from "./Planner";
import { CT, DURATION, scrollAt } from "./timeline";
import { VH, VW } from "./web";

/** Stage geometry: a browser window with the 1440 x 800 web page inside, scaled 1.2 to fill a 1920 x 1080 frame. */
const SCALE = 1.2;
const WIN = { x: 96, y: 40, w: 1728, bar: 40 };
const toStage = (x: number, y: number) => ({ x: WIN.x + x * SCALE, y: WIN.y + WIN.bar + y * SCALE });

const asideBtnY = (scroll: number) => Math.max(96, TOP - scroll) + 413;

/** Every pointer stop, in page pixels. Each one ARRIVES on the frame of the tap it belongs to. */
const STOPS: Stop[] = [
  { at: 28, x: 700, y: 470 },
  { at: CT.tapRun, x: RUN_BTN.x + RUN_BTN.w / 2, y: RUN_BTN.y + RUN_BTN.h / 2, click: true },
  { at: CT.tapStart, x: SPOT.startDay.x, y: SPOT.startDay.y, click: true },
  { at: CT.tapEnd, x: SPOT.endDay.x, y: SPOT.endDay.y, click: true },
  { at: CT.tapNext1, x: SPOT.next.x, y: asideBtnY(0), click: true },
  { at: CT.tapIT, x: SPOT.crowdIT.x, y: SPOT.crowdIT.y, click: true },
  { at: CT.tapColleges, x: SPOT.crowdColleges.x, y: SPOT.crowdColleges.y, click: true },
  { at: CT.tapNext2, x: SPOT.next.x, y: asideBtnY(0), click: true },
  { at: CT.tapStatic, x: SPOT.static.x, y: SPOT.static.y, click: true },
  { at: CT.tapReach, x: SPOT.reach25.x, y: SPOT.reach25.y, click: true },
  { at: CT.tapBudget, x: SPOT.budgetPreset.x, y: SPOT.budgetPreset.y - scrollAt(CT.tapBudget), click: true },
  { at: CT.tapSee, x: SPOT.next.x, y: asideBtnY(scrollAt(CT.tapSee)), click: true },
  { at: CT.pick1, x: boardSpot(0).x, y: boardSpot(0).y - scrollAt(CT.pick1), click: true },
  { at: CT.pick2, x: boardSpot(4).x, y: boardSpot(4).y - scrollAt(CT.pick2), click: true },
  { at: CT.pick3, x: boardSpot(7).x, y: boardSpot(7).y - scrollAt(CT.pick3), click: true },
  { at: CT.pick4, x: boardSpot(8).x, y: boardSpot(8).y - scrollAt(CT.pick4), click: true },
  { at: CT.tapReview, x: SPOT.reviewBtn.x, y: SPOT.reviewBtn.y, click: true },
  { at: CT.tapHold1, x: SPOT.hold.x, y: Math.max(96, TOP - scrollAt(CT.tapHold1)) + 380, click: true },
  { at: CT.tapHold2, x: HOLD_BTN.x, y: HOLD_BTN.y - 96, click: true },
  { at: CT.held + 30, x: HOLD_BTN.x + 90, y: HOLD_BTN.y - 40 },
];

/** The camera: it leans toward what is about to happen, then eases back out. Focus points are stage pixels. */
const MOVES: Move[] = [
  { at: 30, s: 1.12, ...toStage(RUN_BTN.x + RUN_BTN.w / 2, RUN_BTN.y + 40), dur: 56 },
  { at: CT.plannerIn + 24, s: 1, x: 960, y: 540, dur: 40 },
  { at: CT.tapStart - 44, s: 1.14, ...toStage(660, 500), dur: 52 },
  { at: CT.tapNext1 + 8, s: 1, x: 960, y: 540, dur: 40 },
  { at: CT.tapIT - 40, s: 1.12, ...toStage(620, 420), dur: 48 },
  { at: CT.tapNext2 + 8, s: 1, x: 960, y: 540, dur: 40 },
  { at: CT.tapStatic - 40, s: 1.12, ...toStage(640, 440), dur: 48 },
  { at: CT.tapSee + 6, s: 1, x: 960, y: 540, dur: 40 },
  { at: CT.cards + 40, s: 1.07, ...toStage(700, 460), dur: 60 },
  { at: CT.tapReview + 6, s: 1, x: 960, y: 540, dur: 40 },
  { at: CT.review + 20, s: 1.1, ...toStage(1100, 420), dur: 56 },
  { at: CT.hold - 4, s: 1, x: 960, y: 540, dur: 40 },
  { at: CT.tapHold2 - 50, s: 1.1, ...toStage(1100, 560), dur: 46 },
  { at: CT.held + 4, s: 1, x: 960, y: 540, dur: 50 },
];

const Url = ({ f }: { f: number }) => {
  const paths: [number, string][] = [
    [0, "/find"],
    [CT.plannerIn, "/campaigns/new"],
    [CT.hold, "/checkout/CMP-1008"],
    [CT.held, "/campaigns/CMP-1008"],
  ];
  const cur = [...paths].reverse().find(([at]) => f >= at)?.[1] ?? "/find";
  return <>{cur}</>;
};

/** The one video: Explore, then Run a campaign (when, who, kind, boards, name), then Review and hold, then Held. */
export const CampaignFlow = () => {
  const f = useCurrentFrame();
  const exploreOut = prog(f, CT.plannerIn, 16);
  const plannerIn = prog(f, CT.plannerIn, 16);
  const plannerOut = prog(f, CT.hold, 16);
  const holdIn = prog(f, CT.hold, 16);
  const holdOut = prog(f, CT.held, 16);
  const heldIn = prog(f, CT.held, 16);
  const layer = (show: number, hide = 0) => ({ position: "absolute" as const, inset: 0, opacity: Math.min(1, show * 1.4) * (1 - hide), scale: String(1 - 0.012 * (1 - show) - 0.012 * hide) });

  return (
    <AbsoluteFill style={{ background: STAGE.bg, fontFamily: FONT }}>
      <Camera moves={MOVES} w={1920} h={1080}>
        <div style={{ position: "absolute", left: WIN.x, top: WIN.y, width: WIN.w, height: WIN.bar + VH * SCALE, borderRadius: 18, background: "#fff", overflow: "hidden", boxShadow: "0 1px 0 rgba(0,0,0,0.04), 0 30px 80px rgba(20,20,40,0.18), 0 8px 24px rgba(20,20,40,0.08)" }}>
          <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: WIN.bar, background: "#eceef0", borderBottom: "1px solid rgba(0,0,0,0.08)" }}>
            {[0, 1, 2].map((i) => (
              <div key={i} style={{ position: "absolute", left: 18 + i * 20, top: 14, width: 12, height: 12, borderRadius: 6, background: ["#ff5f57", "#febc2e", "#28c840"][i] }} />
            ))}
            <div style={{ position: "absolute", left: 220, right: 220, top: 7, height: 26, borderRadius: 13, background: "#fff", color: "#6e6e73", fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid rgba(0,0,0,0.06)" }}>
              <Url f={f} />
            </div>
          </div>
          <div style={{ position: "absolute", left: 0, top: WIN.bar, width: VW, height: VH, scale: String(SCALE), transformOrigin: "0 0", overflow: "hidden", background: C.bg }}>
            {f < CT.plannerIn + 24 && (
              <div style={layer(1, exploreOut)}>
                <Explore />
              </div>
            )}
            {f >= CT.plannerIn - 2 && f < CT.hold + 24 && (
              <div style={layer(plannerIn, plannerOut)}>
                <Planner />
              </div>
            )}
            {f >= CT.hold - 2 && f < CT.held + 24 && (
              <div style={layer(holdIn, holdOut)}>
                <HoldPage />
              </div>
            )}
            {f >= CT.held - 2 && (
              <div style={layer(heldIn)}>
                <HeldPage />
              </div>
            )}
            <Cursor stops={STOPS} outAt={CT.held + 70} />
          </div>
        </div>
      </Camera>
      {/* the last second: everything eases back into the stage so a loop ends clean */}
      <div style={{ position: "absolute", inset: 0, background: STAGE.bg, opacity: lin(f, CT.fadeOut, DURATION - CT.fadeOut - 4) }} />
    </AbsoluteFill>
  );
};
export { DUR };
