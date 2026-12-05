/**
 * THE TIMELINE. Every moment of the video lives here, in frames at 30 fps. To retime a beat, change one number.
 * Nothing else in the code knows seconds. See IDEA.md for what each beat means.
 */
export const FPS = 30;
export const DURATION = 1290; // 43 s

export const T = {
  // --- Arjun's phone: explore, then the board ---
  exploreAppear: 4, // list rises in
  tapCard: 56, // taps the Adyar board card
  detailOpen: 58, // photo grows into the board page
  detailSection: 70, // "Around the board" starts rising in right behind the page (the page does not scroll)
  tapChoose: 166, // taps "Choose dates"
  bookIn: 168, // booking page appears

  // --- booking: one page, the steps change inside it ---
  tapStart: 222, // taps 24 Nov
  tapNext: 254, // taps the next-month chevron
  monthFlip: 256, // November slides to December
  tapEnd: 286, // taps 7 Dec
  range: 290, // days between fill in
  roll: 300, // the total rolls in
  tapDatesContinue: 354,
  artworkIn: 358,
  tapYes: 396,
  installIn: 412,
  tapSelf: 454,
  payIn: 470,
  payNumber: 492,
  payExpiry: 524,
  payCvv: 536,
  payName: 546,
  tapRequest: 590,
  sheetUp: 593,

  // --- Raghavan's phone ---
  ownerIn: 690, // second phone arrives, first moves left
  lockNotif: 736, // lock-screen message arrives
  tapNotif: 810, // taps the message
  ownerOpen: 812, // chat opens
  tapAccept: 890,
  ownerReply: 928,

  // --- back to Arjun, alone ---
  ownerOut: 1000, // owner phone fades away
  userBack: 1014, // Arjun's phone returns to the middle
  notification: 1142, // "debited" banner
  rowAccepted: 1090,
  rowCharged: 1168,

  // --- the finish ---
  fadeOut: 1256, // the scene settles back into the stage
};

export const STEP_FADE = 26; // frames a booking step takes to swap
