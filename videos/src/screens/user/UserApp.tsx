import { useCurrentFrame } from "remotion";
import { lin, prog } from "../../ease";
import { C } from "../../theme";
import { T } from "../../timeline";
import { Tap } from "../../ui/Tap";
import { BookingPage, CONTINUE_XY, TAP_END_XY, TAP_INSTALL_XY, TAP_NEXT_XY, TAP_NO_XY, TAP_START_XY } from "./booking/BookingPage";
import { CHOOSE_XY, DetailScreen } from "./DetailScreen";
import { CARD_TAP_XY, ExploreScreen } from "./ExploreScreen";
import { Notification } from "./Notification";
import { RequestSheet } from "./RequestSheet";

/**
 * Arjun's phone. Three layers: Explore, the board page (its photo grows out of the card), and the one booking page.
 * Moving between the board and booking is a soft hand-over (the old page eases back, the new one rises), never a push.
 */
export const UserApp = () => {
  const f = useCurrentFrame();
  const book = prog(f, T.bookIn, 28);
  const detailGone = f > T.bookIn + 30;
  return (
    <div style={{ position: "absolute", inset: 0, background: C.bg }}>
      {f < T.detailOpen + 40 && <ExploreScreen hidePhoto={f >= T.detailOpen} />}
      {f >= T.detailOpen && !detailGone && (
        <div style={{ position: "absolute", inset: 0, opacity: 1 - lin(f, T.bookIn, 20), scale: String(1 - 0.04 * book) }}>
          <DetailScreen />
        </div>
      )}
      {f >= T.bookIn && (
        <div style={{ position: "absolute", inset: 0, opacity: Math.min(1, book * 1.5), translate: `0px ${(1 - book) * 36}px` }}>
          <BookingPage />
        </div>
      )}
      <RequestSheet />
      <Notification />
      <Tap {...CARD_TAP_XY} at={T.tapCard} />
      <Tap {...CHOOSE_XY} at={T.tapChoose} />
      <Tap {...TAP_START_XY} at={T.tapStart} />
      <Tap {...TAP_NEXT_XY} at={T.tapNext} />
      <Tap {...TAP_END_XY} at={T.tapEnd} />
      <Tap {...CONTINUE_XY} at={T.tapDatesContinue} />
      <Tap {...TAP_NO_XY} at={T.tapYes} />
      <Tap {...TAP_INSTALL_XY} at={T.tapSelf} />
      <Tap {...CONTINUE_XY} at={T.tapRequest} />
    </div>
  );
};
