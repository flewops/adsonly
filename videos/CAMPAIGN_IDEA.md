# CAMPAIGN_IDEA.md: "Run a campaign" video (source of truth for revisions)

`CampaignFlow`, 1920 x 1080, 30 fps, 48 s (1440 frames), landscape, for the case study. No captions: the product carries the story.

## The one idea

**Say what you need once, tick several boards, and hold them all together.** One brief, many boards, one hold.

## Format

- The Adsonly **web** app in a browser window (1440 x 800 page scaled 1.2 inside a 1920 x 1080 stage). A pointer does everything; no cuts.
- Motion comes from `src/motion/` (see `MOTION.md`): one iOS curve, rise-and-fade entrances, staggered siblings, rolling numbers, a slow camera push-in before each beat.
- Screens are rebuilt in Remotion from the real product screens, with the **real data**: counts, boards, prices and totals are what the Adsonly planner returns for this brief (checked in the app on 2026-11-04).

## Story beats (all timing in `src/campaign/timeline.ts`)

| # | Time | What happens |
|---|------|--------------|
| 1 | 0:00 | Explore list arrives. The pointer goes to **Run a campaign** and clicks. |
| 2 | 3:08 | Planner rises. **When**: picks 16 Nov, then 13 Dec (28 days); the run fills in; boards that fit 75 to 74. |
| 3 | 9:20 | **Who and where**: ticks IT corridor (13) and Colleges (22). Where is left empty. |
| 4 | 14:12 | **Kind of boards**: Static (17), 25K+ people a day (12), page scrolls, budget Rs 5,00,000. "See 12 boards". |
| 5 | 21:24 | **Choose boards**: 12 cards rise in; ticks Manapakkam, Thiruvanmiyur, Sholinganallur, Saidapet while the bar keeps the total and the money left. Review campaign. |
| 6 | 34:24 | **Name and book**: name, four boards, total Rs 4,74,124 (rent 3,82,666.67 + 5% fee + 18% GST), within budget. Hold and continue. |
| 7 | 38:20 | **Review and hold**: boards, price lines, slot reserved. Clicks Hold Rs 4,74,124. |
| 8 | 42:28 | **Held**: "Waiting for owner", "Held, not charged", Rs 4,74,124, each board "Waiting for owner". Fades out. |

## Honesty notes

- The shipped product says "Payment is not live yet. Holding records your approval in the app; no money moves." The video shows exactly that, no concept screens.
- Owner confirmation times on the Held page ("Tue, 27 Oct") come from the app's simulated clock; they do not match the 16 Nov start, as in the product.
- The browser address bar shows paths only (no invented domain).

## Where things live

- `src/campaign/timeline.ts` all timing and the scroll track. `COUNTS` there holds the "boards that fit" numbers.
- `src/campaign/data.ts` brief, the 12 boards, the four ticked, money helpers. Change a board there only.
- `src/campaign/Explore.tsx`, `Planner.tsx` (steps 1 to 5, stepper, aside, picker bar), `Hold.tsx` (Review and hold, Held), `web.tsx` (shared web UI), `CampaignFlow.tsx` (stage, camera, pointer stops, page hand-overs).
- Board photos: `public/boards/` (copied from the app's `public/boards`).

## Revision recipes

- Retime a beat: edit its number in `CT`. Pointer stops are in `STOPS` (CampaignFlow.tsx) and read the same numbers.
- Different brief: change `BRIEF`, `FIT`, `PICKED` in `data.ts` and the counts in `COUNTS` (harvest real values with the app: `/campaigns/new` stores its brief in `sessionStorage` key `adsonly.plan`).
- Shorter cut: drop the budget answer (delete its tap and the scroll) and tick three boards instead of four.
- Vertical cut: new `<Composition>` at 1080 x 1920 reusing `Planner` at a narrower scale.

## Version log

- v1 (2026-11-04): first full cut, 48 s.
