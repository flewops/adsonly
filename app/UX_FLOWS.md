# UX_FLOWS.md — Adsonly product design, flows and critique

Status: proposal for approval. Written 26 Oct 2026. Companion to `PRODUCT_SPEC.md` and `CLAUDE.md`. Where this file changes a D-item in the spec, it says so under "Spec changes requiring your yes".

## 1. What this project is now

A frontend-only design project. Its job is to win a job at a top company, and its output is short clips and stills for a portfolio. That sets the bar:

1. Every screen must be good enough to be a still on its own.
2. Every flow must be short enough to film in 6 to 12 seconds without cuts.
3. The product must read in one glance as "Airbnb for billboards, made with Apple's restraint".
4. Content must be informative, not decorative: the viewer should learn something true about the board from every card.

There is no backend. Data is placeholder content in `src/data/`, shown the way a real product would show estimates: with a source line and a date. Nothing in the UI says "demo".

## 2. Research summary

What I could verify, and how reliable it is.

- **AdQuick** (vendor-reported, their own pages; their site blocked my direct fetch). Search by ZIP or radius with filters for format, price and impressions. Each listing carries street-level photos, panel size, estimated daily impressions and price. Audience demographics and traffic data sit beside each placement. The campaign flow is one dashboard: explore on a map, filter by audience, location and budget, pick placements, upload creative, approve proofs, confirm flight dates. A "Plan, Buy, Measure" framing runs through the marketing. I found no confirmed nearby-landmark feature, so the landmark layer in your brief is an improvement over what I could verify, not a copy.
- **Airbnb host app** (their help centre, Dec 2025). Five tabs. The first, Today, is a glanceable list of current and upcoming reservations. Calendar is a separate tab. Earnings and Insights sit in the menu, with custom earnings reports and a rating comparison against similar listings. Lesson: owners open the app to answer "what needs me today", not to read charts. Put the day's work first and the analytics second.
- **OOH owner metrics** (practitioner blogs and vendor pitches, not standards). Useful owner numbers: capacity utilisation (share of sellable days sold; 85% or more is quoted as healthy), average revenue per board, revenue against potential (yield), margin per board, and "spoil" (a board left empty while waiting for a better price). Rising occupancy with falling revenue per board means discounting. Treat these as dashboard ideas, not industry definitions.
- **Airbnb search patterns** (spec Appendix A, Airbnb Engineering). Priced pins for best matches, mini pins for the rest. Keep that.

Sources:
- https://www.adquick.com/answers/whats-the-process-for-creating-a-billboard-campaign
- https://www.adquick.com/answers/billboards/where-to-find-new-billboards-near-me
- https://www.airbnb.com/resources/hosting-homes/a/new-hosting-tools-to-help-grow-your-business-738
- https://www.movingwalls.com/blog/ooh-yield-management-for-classic-ooh-media-owners
- https://beancount.io/blog/2026/07/29/billboard-outdoor-advertising-bookkeeping-yield-volume-lease-cogs-guide

## 3. Expert critique of the current spec

Reviewed as an Apple-style product designer and a creative director. Severity: **High** blocks the portfolio goal, **Medium** weakens it, **Low** polish.

| # | Gap | Severity | Fix in this document |
|---|---|---|---|
| G1 | No answer to "is this the right board for my customers?". Cards show price, size and trust chips but nothing about who passes by. This is the main thing your brief asks for. | High | Area insight block on every card and board page (section 5). |
| G2 | Owner side is three phone screens. No overview of which boards earn, which sit empty, what needs action. | High | Owner dashboard on the web, plus the phone screens for time-critical actions (section 7). |
| G3 | Campaigns start only after boards are chosen. Your brief wants to start from a niche and audience. | High | "Plan a campaign" entry that suggests a set of boards (section 6.2). |
| G4 | Eleven linear web screens read as an admin tool, not an Apple product. Too many routes, too much on each. | High | Collapse to five advertiser surfaces with sheets and progressive disclosure (section 6). |
| G5 | The spec shows the trust story (licence, hold, proof) as chips and long panels. It will not film well. | Medium | One trust moment per screen, shown as a single line plus a tap-to-expand detail. |
| G6 | Creative upload is missing between "Confirmed" and "Install scheduled". A real advertiser has to do something here. | Medium | Artwork step in the campaign tracker (section 6.4). |
| G7 | No shortlist or compare. Airbnb's wishlist is how people actually decide. | Medium | Shortlist tray plus compare of up to three boards (section 6.1). |
| G8 | No owner onboarding: adding a board, photos, licence, rate card, availability. Empty owner dashboard has no first-run state. | Medium | Add-a-board flow and first-run state (section 7.4). |
| G9 | Calendar legend uses four states with colour. Colour-only is banned by D10 and also hard to read in a clip. | Medium | Shape and fill patterns plus labels, one line of legend. |
| G10 | "Simulated" banners on every screen would ruin stills. | Medium | Remove demo chrome. Keep one plain footnote where a service is not live (CLAUDE.md). |
| G11 | No notification or activity surface. The owner confirm story needs somewhere to land on web. | Low | Activity sheet from the bell icon, same data as the audit log. |
| G12 | No dark mode, no motion spec per screen. Both help a portfolio. | Low | Dark mode is a "could" item. Motion list in section 9. |

## 4. Design principles (what "Apple" means here)

1. **One job per screen.** A single primary action, always in the same place. Everything else is a sheet or a disclosure.
2. **Content is the interface.** Large photographs, big numbers, quiet chrome. No boxes inside boxes, no gradients, no glass.
3. **Show, then explain.** A number first, its source and meaning one tap away.
4. **Direct manipulation.** Drag the map, drag the date range, tap a pin and the card responds in place. No page reloads between related states.
5. **Calm motion.** 150 to 400 ms, ease-out, one thing moves at a time, nothing bounces unless it confirms money or proof.
6. **Same total everywhere.** The one pricing function, unchanged.
7. **Plain words.** The copy rules in spec §15.3 stay, including no jokes in money, proof or error text.

Visual system stays as built: white canvas, near-black ink, one green accent reserved for money, 4 px grid, system type with Inter fallback.

## 5. Board information model (the AdQuick-style layer)

Every board card and board page answers five questions in this order.

1. **What is it?** Photo with date taken, format, size, lit or not.
2. **Can I have it?** Certainty label, the dates available, price per period.
3. **Is it legitimate?** Licence chip and last-confirmed date. One line, detail on tap.
4. **Who passes by?** Area insight (below).
5. **What is nearby?** Landmark list (below).

### 5.1 Area insight

Shown as a compact panel with four figures and a source line.

- **Area population:** the locality's resident population estimate.
- **Daily footfall band:** a range for people passing the board, for example "40,000 to 50,000 a day".
- **On foot versus in vehicles:** a split bar.
- **Peak hours:** a small 24-bar chart, with the peak window named ("5 to 8 pm").

Every figure carries a label of the form "Estimate · source · month year". Placeholder values must look plausible and must not be presented as measured audience. The existing `DEMO_MODEL` reach type already holds footfall, on-foot share and hourly shape; rename it `ESTIMATE` and add population and provenance. The reach type `NO_RELIABLE_DATA` stays as a designed state for boards without an estimate.

### 5.2 Nearby places

A list grouped by category, each with a name and walking or driving distance: malls and markets, schools and colleges, hospitals, offices and IT parks, transit stops, places of worship, parks. Show the three nearest on the card as icon plus count ("2 colleges, 1 mall, 3 offices within 1 km") and the full list on the board page with a small map that draws the 1 km ring.

Decision needed: use real landmark names or fictional ones. Real names look more credible in a portfolio but I cannot verify distances, and they imply facts. I recommend fictional names with real categories ("Marina Mall, 450 m"). See section 11.

### 5.3 Pick your crowd

A horizontal category rail under the search pill, like Airbnb's icon rail: IT corridor, Colleges, Retail, Hospitals, Highway, Residential. Selecting one filters and re-ranks boards and highlights matching zones on the map. The note from D9 stays as a footnote: "Based on places near the board. Not audience measurement."

## 6. Advertiser flow

Five surfaces. Each is one route with sheets on top.

### 6.1 Explore (replaces W-01, W-02, W-03)

Layout on web: a three-part search pill on top (Where, When, Budget), the crowd rail below it, then map and list side by side. List cards are large photographs with the five answers above, kept to four lines. Hovering a card highlights its pin; tapping a pin opens a floating card on the map.

- **Shortlist:** a heart on each card. A tray at the bottom shows saved boards with a running total and two buttons: Compare and Book. Compare shows up to three boards in columns: photo, price, footfall band, nearby places, licence, availability.
- **Board page** opens as a full-height sheet over the map, so the map context never disappears. A sticky booking card on the right (Airbnb's reserve card) holds dates, a one-line price and the primary button.
- **Empty and loading states:** skeleton cards; "No boards here. Even billboards need a neighbourhood." with a clear-filters button.

Phone: full-screen map with a bottom sheet of cards (M-01). Filters and crowd rail in a sheet (M-02).

### 6.2 Plan a campaign (new)

For advertisers who start from a goal, not a board. Entered from a button beside the search pill. Four short steps in one sheet, each a single question with chips:

1. **Goal:** Footfall near my shop, Daily commuters, Students, Hospital visitors, Brand awareness.
2. **Where:** city and localities on a map, or "anywhere in Chennai".
3. **Budget and dates:** one slider, one date range.
4. **Result:** a suggested set of two to five boards that fit, drawn on the map, with total price, combined daily footfall band and a one-line reason for each ("Next to two colleges, peak 8 to 10 am"). The advertiser can swap any board for the next-best alternative, remove it, or add one by hand. Suggestions are ranked by a documented, simple rule over the board's crowd tags, distance to the chosen area and price, never claimed as audience science.

Output is a campaign draft that flows into 6.3. The multi-board basket rule D5 is unchanged.

### 6.3 Book and hold (replaces W-04, W-05)

One page, two columns on web, a stacked sheet on phone.

- Left: date calendar, service toggles, launch timeline.
- Right: the live price sheet with the "Held, not charged" line.
- The primary button reads "Review and hold". It opens a confirmation sheet with the itemised total, the hold explanation and the remedy line, then a single "Authorise hold" button.
- Too-soon go-live shows an inline message with "Use earliest date".
- Calendar states use fill pattern plus label: Available (plain), Held (diagonal hatch), Booked (solid grey), Owner confirms (dotted outline).

### 6.4 Track (replaces W-06 to W-11)

One campaign page with a sticky stage header: Confirm, Artwork, Live, Review, Settled. The body shows the current stage in full and earlier stages collapsed.

- **Confirm:** ladder timeline, countdown, switch-board and cancel. Multi-board: "2 of 3 confirmed" with alternatives side by side (W-07 content).
- **Artwork (new):** upload area, specs for the board, due date from the timeline, review state.
- **Live:** delivery report per board: start and end evidence, labelled gap, and the honest-limits line. The longer panel opens on tap.
- **Review:** countdown, Confirm delivery, Raise an issue (per board).
- **Settled:** money timeline per board. The same total as everywhere.

Campaign list (W-11) is the home for returning users: cards with status and a next-action line.

### 6.5 Advertiser on phone

Status tracker (M-04) and delivery summary and review (M-11) only. Booking is a web job.

## 7. Owner flow

Role decides device, now in two layers: the dashboard on the web for the overview, the phone for work that cannot wait.

### 7.1 Owner dashboard (web, new)

Opening view answers three questions in this order: what needs me, how am I doing, which boards are earning.

**Top strip, "Today":** a short list of action items with the deadline on each. Confirm request (countdown), upload start proof, respond to dispute, renew licence. Empty state: "Nothing needs you today."

**KPI row,** four figures for the chosen period (default last 30 days), each with a small trend line:
- Earned (rent paid out)
- Pending payout (held, with the next release date)
- Occupancy (sold days divided by available days)
- Revenue per board

**Board status board.** One row per board, grouped by state, with a photo, name, locality and the figure that matters for that state:
- **Running:** campaign name, days left, earned so far, proof status.
- **Booked next:** start date, advertiser, rent.
- **Sitting still:** days vacant, the rent not earned, and a plain suggestion ("Rent is 14% above the median for nearby boards of this size"). The comparison is advisory and sourced; it does not change the advertiser's price.
- **Needs attention:** expired licence, rejected proof, open dispute.

**Earning versus potential.** A bar per board: earned this period against what full occupancy at its rate would have earned. Sorted so the weakest board is first. This is the "which are converting money and which sit still" view.

**Calendar.** All boards on one horizontal timeline. Gaps are visible as empty space; a gap longer than 14 days is marked. Click a gap to adjust price or block dates.

**Right rail,** activity feed from the audit log.

### 7.2 Board detail (owner)

Same facts the advertiser sees, plus: performance (enquiries, holds, bookings, conversion), earnings history, licence passport with renewal date, rate card editor, availability and blocked dates, and the preview of how the listing looks to advertisers.

### 7.3 Phone owner flow

Today list (M-07), message thread with three quick replies (M-05), automated call (M-06), proof capture and result (M-08, M-09), payout clock (M-10). Unchanged from the spec.

### 7.4 Add a board and first run (new)

Five short steps: location on a map, photos, size and format, licence details, rate card and availability. Last step shows the listing preview exactly as advertisers see it. First run of the dashboard, with no boards, shows one large "Add your first board" action and a preview of what the dashboard becomes.

## 8. Screen list after the changes

Advertiser web: Explore (with board sheet and compare), Plan a campaign (sheet), Book and hold, Track, Campaign list.
Advertiser phone: Explore, Filters, Booking summary, Status tracker, Delivery summary.
Owner web: Dashboard, Board detail, Calendar, Add a board.
Owner phone: Today, Message, Call, Proof capture, Verification result, Payout clock.

That is 5 + 5 + 4 + 6 = 20 screens against 22 before, with the two biggest gaps (audience information and owner overview) filled.

## 9. Portfolio clips

Each clip is one device, one flow, no cuts, 6 to 12 seconds, filmed from the capture route.

1. **Find your crowd** (web, 8 s): tap "Colleges" in the rail, map zones pulse, list re-ranks, a card opens with the area insight and nearby places.
2. **Shortlist and compare** (web, 8 s): heart three boards, open the tray, compare columns slide in.
3. **Plan a campaign** (web, 10 s): choose "Students", set budget, three boards appear on the map with total and combined footfall.
4. **Book and hold** (web, 8 s): pick dates, toggle printing, total ticks and the timeline shifts, "Held, not charged".
5. **Owner confirms** (phone, 10 s): message arrives, tap Confirm, the status chip on the web tracker flips (shown as a second clip of the web view, not a split screen).
6. **Owner dashboard** (web, 10 s): KPIs count in, the "sitting still" group highlights, one board expands to show earning versus potential.
7. **Proof and release** (phone, 8 s): camera overlay, check list passes, payout clock moves.

Motion rules: transform and opacity only, 150 to 400 ms, reduced-motion shows stills.

## 10. Spec changes requiring your yes

- **D11 device rule:** owner is "mobile-first". Change to: owner has a web dashboard for the overview and a phone app for time-critical actions. You asked for the dashboard, so I treat this as approved unless you say otherwise.
- **D9 niche chips:** unchanged in meaning (map context, not audience measurement), but the area insight panel adds population and footfall estimates. These are shown as sourced estimates, per your earlier choice.
- **D7 pricing:** the owner "sitting still" suggestion compares rent with nearby boards. It is advice to the owner. The advertiser price stays a live recalculation, never demand-based.
- **§18 guardrail "no invented reach":** replaced by "estimates are allowed when labelled with source and date; never presented as measured". Needs the `CLAUDE.md` update below.
- **Board count and scope:** the build has 23 boards across Tamil Nadu. For clips I recommend keeping Chennai as the hero city and the other cities as proof of range. Confirm.

## 11. Open decisions

1. Real or fictional landmark names (recommended: fictional names, real categories).
2. Keep 23 boards across Tamil Nadu, or trim to Chennai only for a tighter story.
3. Light mode only, or add dark mode as a second clip variant.
4. Final product name (currently "Adsonly").

## 12. Build order

1. Data: `AreaInsight` and nearby places on each board; owner portfolio seed with running, booked, vacant and attention boards.
2. Explore with crowd rail, area insight, shortlist and compare (clip 1, 2).
3. Plan a campaign (clip 3).
4. Book and hold (clip 4).
5. Track, then owner phone screens (clip 5, 7).
6. Owner dashboard (clip 6).
7. Capture route, motion pass, accessibility and web-guidelines audit, stills and clips.

Each step ends with a phase report and a real-browser check, as in `CLAUDE.md`.
