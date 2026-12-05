# IDEA.md: "Booking Flow" video (source of truth for revisions)

Read this before editing. Change only the part a revision names; leave everything else alone.

## The one idea the viewer must get on first watch

**You pay only when the owner says yes.** An advertiser requests a billboard, nothing is charged, the owner accepts on WhatsApp, and only then is the card debited.

Everything in the video serves that. If a change makes this less clear, it is the wrong change.

## Format

- `BookingFlow`, 1920 x 1080, 30 fps, 42 s (1260 frames), landscape, for a portfolio page. **No captions**: the phones carry the story.
- Flat, straight-on iPhone mockups, no tilt, no cuts. Arjun's phone starts alone in the middle; Raghavan's phone arrives and both sit side by side (each 250 px from centre); when the owner phone fades away, Arjun's returns to the middle.
- Labels under the phones, same style: "Arjun · Advertiser", "Raghavan · Adspace owner" (`LABELS` in `src/copy.ts`).
- Motion language: Apple's decelerate curve (`iosCurve`) for everything, no bounce. Booking is ONE page: back pill, title, progress bars and bottom bar stay; only the white card's content slides 44 px, fades, and its pieces rise in one after another (`Appear`); the card grows or shrinks between steps. The board photo grows out of the Explore card. The phone not in action is veiled.

## Story beats (all timing in `src/timeline.ts`)

| # | Time | Phone | What happens |
|---|------|-------|--------------|
| 1 | 0:00 | Arjun | Explore screen rises in; taps the Adyar Signal Frontage card. |
| 2 | 2:24 | Arjun | The card photo grows into the board page (no chips under the title). Taps Choose dates. |
| 3 | 5:00 | Arjun | Booking page: taps start 16 Nov, then end 29 Nov; days between fill as separate soft circles; only then the total rolls in (odometer) to Rs 34,692. |
| 4 | 10:00 | Arjun | Same page, step 2 (banner: tile with icon, title, description, price) and step 3 (installation, same tile). A price card (rent, fee, GST, total) stays under the card. |
| 5 | 14:40 | Arjun | Step 4: types card, name Arjun Ramachandran (fast, ~2 s). Taps Request booking. |
| 6 | 18:50 | Arjun | Sheet "Request sent": three-step status, "You're charged only after he does", "If he declines or doesn't reply, you pay nothing." |
| 7 | 22:00 | Raghavan | Phone arrives on lock screen; message notification arrives; he taps it; chat opens; he taps Accept; Adsonly confirms. |
| 8 | 32:20 | Arjun | Owner phone fades out first. Then Arjun's phone returns to the middle, the debit banner drops, rows tick slowly to "Booking confirmed". |

## Numbers (must match the product's pricing, `priceBreakdown` in Adsonly)

Rent 14 days Rs 28,000 + platform fee 5% Rs 1,400 + GST 18% Rs 5,292 = **Rs 34,692**. Owner rent: Rs 28,000, paid in two halves against proof. Owner has 24 hours to reply (`CONFIRMATION_DEADLINE_HOURS`). Card number 4242 4242 4242 4242 is a test number. Change a number in one place only: `PRICE` in `src/screens/user/parts.tsx`, plus the strings in `Notification.tsx`, `RequestSheet.tsx`, `OwnerApp.tsx`, `StepScreens.tsx` (summary), `BookingFlow.tsx` (caption 5).

## Honesty notes (read before changing copy)

- The shipped product has **no card step and says "Payment is not live yet"**. This video shows the intended payment moment as a concept clip. The Payment screen, the "debited" banner and the confirmed sheet are made for the video, in Adsonly's visual language. Do not post it as a working payment feature.
- The WhatsApp chat is a chat-style mockup (no WhatsApp logo). Names (Arjun, Raghavan) and the board are placeholder content from `src/data/boards.ts`.
- Board photo is the real seed photo of the board (`public/photos/board.webp` = Adsonly `photo-07.webp`).

## Where things live

- `src/timeline.ts` all timing. `src/BookingFlow.tsx` layout, caption copy, phone positions. `src/theme.ts` Adsonly tokens (light, orange accent `#c2410c`, Inter).
- `src/ui/` Phone mockup, Tap (finger), Appear, Odometer, Icons. `src/ease.ts` curves.
- `src/screens/user/` ExploreScreen, DetailScreen, booking/BookingPage (all four steps), RequestSheet, Notification, UserApp (layers + taps). `src/copy.ts` names, dates, money.
- `src/screens/owner/` LockScreen and OwnerApp (the chat).
- `out/` renders. `out/check/` stills used for review.

## Revision recipes

- Retime a beat: edit its number in `T`. Taps are separate entries, so move a tap without moving the screen.
- Change caption words: `CAPTIONS` in `BookingFlow.tsx`.
- Make it shorter: reduce beats 2 to 3 (artwork and installation can be dropped by deleting their entries in `STACK` in `UserApp.tsx` and renumbering the wizard steps).
- Vertical cut for Reels: new `<Composition>` in `Root.tsx` at 1080 x 1920 reusing `UserApp` and `OwnerApp`; stack the two phones.

## Open ideas (not built)

- Closing tagline "Money follows proof." in the last 2 s.
- Sound design (soft taps, a gentle notification chime).
- Dark variant.

## Version log

- v1 (2026-11-03): first full cut, 35 s, with captions.
- v3 (2026-11-03): ending rebuilt (badge clock→check, rows tick with ring and connector fill, amount row flash, receipt note, order: owner accepted → banner + card charged); search placeholder "Search an area"; "Boards around you" title; no chips on listing photos; glass heart; floating glass tab bar; second board in the list; booked board is now Nungambakkam High Road Board (owner Raghavan, photo-25, 44K daily, faces north, same Rs 34,692) and second listing is Velachery Bypass Hoarding (photo-16); tiles stacked one under the other; board photo, sheet and icons now open on one clock (26 frames); lock-screen notification sits under the clock like iOS; booking title "Book this board"; 43 s.
- v2 (2026-11-03): captions removed, phones centred, Explore to board photo-grow, single booking page with in-page steps, start and end date picks, rolling total, tile cards, faster card entry (Arjun Ramachandran), no "not charged" note on the card step, owner lock-screen notification, slower aftermath after the owner phone fades. Copy now lives in `src/copy.ts`; `src/ui/Caption.tsx` and old step files deleted.
- v5 (2026-11-03): Explore: Profile tab replaces Bookings, Filters pill beside "Boards around you" (dates and budget live inside it), no sort, no meta line on listings, no Run a campaign card, area chips row (All areas, Nungambakkam, T. Nagar, Anna Nagar, Mylapore); ending extended with View my bookings tap and fade-out; date fields transition smoothly. Render: --pixel-format=yuv420p --color-space=bt709.
- v8 (2026-11-03): booking spacing pass (4px rhythm: 8/16/24, card pad 20, header tightened, step cards re-sized); calendar: bigger gaps between fields, month row and weekdays; month chevrons; run is now 24 Nov to 7 Dec (start in November, tap next, end in December); 48 s.
- v9: removed the final tap on View my bookings (button stays, nothing presses it).
- v10: no Overview heading (tiles sit under title and place), step renamed Your banner, banner and installation advance as soon as a card is tapped (no Continue; hint 'Choose an option to continue'), ending cut to 43 s (fade from 1252).
- v11: board page now carries the real sections under the info cards (Who sees this board: 44K tile, Who/How/Busy hours tabs, men/women, age bars, AI Analytics estimates note, Around the board) and scrolls to them with a sticky header before Choose dates; Explore dwell shortened to fit; still 43 s.
- v12: age-chart 28% chip clear of the bar (bars max 72%); payment step carries 'If the owner declines or doesn't reply, you pay nothing.'; final set saved once in out/web + out/master.mp4, old renders removed.
- v13: banner step picks No (printing 2,400), installation picks Install it for me (2,000); bottom-bar total rolls 34,692 -> 37,524 -> 39,884 (checked against the app's priceBreakdown); Who-sees-this-board section appears in sequence on scroll (heading, 44K tile, chart card, bars grow, 28% chip, AI Analytics note); booking beats +10 frames; 43 s.
- v14: board page no longer scrolls. Second section is now "Around the board" (heading, then six coloured place-group chips rising in one by one, same clock as before, `T.detailScroll`); "Who sees this board" removed from the video (old file in `../archive/DetailScreen.v13.tsx`); info tiles made compact and photo 352 px so the section fits above the bottom bar. Booking: "Choose an option to continue" replaced by the Continue button, greyed on banner/installation steps and lit once a card is tapped (page still advances by itself, nothing taps it).
- v15: "Around the board" now starts rising with the page (`T.detailSection` = 70, was a late scroll-triggered 84+) and carries a drawn mini map (land, park, river, main road, blocks) with eight coloured place pins popping on one by one and "This board" ringed last (chips removed); photo 332 px. Dates step: info block under the calendar "You must choose at least 7 days."; once the start is tapped the next 7 days (25 Nov to 1 Dec) fade to low opacity, and come back when the end date is set; calendar rows 32 px, card 496 px. Archive scripts: `../archive/edit15.cjs`.
- v16: map is 250 px tall and runs behind the bottom bar (river is now a band, extra blocks, street and three more pins below it).
- v17: final export. One file only: out/final/booking-flow.mp4 (H.264 High, 1920x1080, 30 fps, 43 s, CRF 12 visually lossless, yuv420p, bt709, no audio, faststart, 7.4 MB) + booking-flow-poster.jpg + embed-snippet.html. Old master and out/web encodes deleted. `npm run render:web` rebuilds it.
- v18: new video CampaignFlow (web Run a campaign) added; see CAMPAIGN_IDEA.md. Shared motion kit in `src/motion/` (MOTION.md). BookingFlow untouched.
