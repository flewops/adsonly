/**
 * THE TIMELINE of "Run a campaign". Frames at 30 fps. Nothing else in the code knows seconds. To retime a beat, change one number.
 * Taps are separate entries from the screens they belong to, so a tap can move without moving its screen.
 */
import { track } from "../motion";

export const FPS = 30;
export const DURATION = 1440; // 48 s

export const CT = {
  // --- Explore: the list arrives, the pointer finds "Run a campaign" ---
  exploreIn: 4,
  tapRun: 94,
  plannerIn: 98, // Explore eases back, the planner rises

  // --- 1 When ---
  tapStart: 176,
  tapEnd: 220,
  rangeFill: 224, // days between fill in
  countDates: 236, // 75 -> 74
  tapNext1: 286,

  // --- 2 Who and where ---
  who: 290,
  tapIT: 338,
  tapColleges: 374,
  tapNext2: 428,

  // --- 3 Kind of boards ---
  kind: 432,
  tapStatic: 476,
  tapReach: 518,
  scrollKind: 540, // the page scrolls down to the budget
  tapBudget: 592,
  tapSee: 650,

  // --- 4 Choose boards ---
  boards: 654,
  cards: 668, // first card rises; the rest follow
  pick1: 760,
  scroll1: 800,
  pick2: 846,
  scroll2: 880,
  pick3: 924,
  pick4: 968,
  scrollBack: 1010,
  tapReview: 1040,

  // --- 5 Name and book ---
  review: 1044,
  tapHold1: 1156,

  // --- Review and hold ---
  hold: 1160,
  tapHold2: 1272,

  // --- Held: waiting for the owners, not charged ---
  held: 1276,
  fadeOut: 1404,
};

/** The planner's vertical scroll, one track for the whole flow. */
export const scrollAt = (f: number): number =>
  track(
    f,
    [
      { at: 0, v: 0 },
      { at: CT.scrollKind, v: 170, dur: 40 },
      { at: CT.boards - 8, v: 0, dur: 26 },
      { at: CT.scroll1, v: 332, dur: 40 },
      { at: CT.scroll2, v: 604, dur: 40 },
      { at: CT.scrollBack, v: 0, dur: 30 },
      { at: CT.review + 70, v: 120, dur: 40 },
    ],
    40,
  );

/** Boards that fit after each answer: the real counts from the Adsonly planner for this brief. */
export const COUNTS = [
  { at: 0, value: 75 },
  { at: CT.countDates, value: 74 },
  { at: CT.tapIT + 2, value: 13 },
  { at: CT.tapColleges + 2, value: 22 },
  { at: CT.tapStatic + 2, value: 17 },
  { at: CT.tapReach + 2, value: 12 },
];
