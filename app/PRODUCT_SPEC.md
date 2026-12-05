# PRODUCT_SPEC.md — Outdoor-advertising marketplace (portfolio case-study prototype)

> Audience: Claude Code (Sonnet 5.5, high effort). Read this whole file before writing code.
> Owner: Arun (designer). Status: concept. Last updated: 26 Oct 2026.

---

## 0. READ THIS FIRST

### 0.1 What you are building
A **working, clickable, animated prototype** of a billboard marketplace for Chennai, India. It exists to produce **portfolio-quality screens, interactions and screen-recordings** for a UX case study. It is **not** a production product.

- Everything runs on **demo data and simulated services**. No backend, no real payments, no real messaging, no real verification.
- Every screen must make the simulation obvious (see §18).
- The product name is a placeholder: **"Adsonly"**. Keep it in one constant (`PRODUCT_NAME`).

### 0.2 What is in and out of your scope (one-line version)
- **IN:** the prototype app (advertiser web + owner/advertiser mobile views), simulation layer, demo data, pricing + state-machine logic with tests, motion, and a `/capture` mode for clean screenshots/recordings.
- **OUT:** the case-study web page, the illustrations (Meena, Raghavan, coin, bench), final video editing. The designer does those elsewhere. Leave clean layout slots; do not draw characters.
- Details in §6.

### 0.3 Precedence (when instructions conflict)
1. The user's latest message.
2. `CLAUDE.md`.
3. §5.1 Decisions (D-items). **Never change a D-item silently.** If you think one is wrong, stop and propose a change with reasons.
4. The rest of this file.
5. Your own judgment — keep it simple, state the default you picked in one line, continue.

### 0.4 How to work (important)
- **Plan before coding.** Phase 0 = inspect the repo and summarise in ≤10 lines.
- **Use a task list.** Update it as you go. One phase at a time.
- **Verify as you go.** After each phase: typecheck, lint, run tests, run the app, click through the screens you built. Do not claim something works unless you ran it.
- **Small, reversible steps.** Prefer many small commits over one large one (if git is available).
- **Do not gold-plate.** Build exactly the scope in §6/§11. If you want to add something, list it under "Suggestions" in your report instead.
- **Do not re-ask answered questions.** Check §5 first. Ask only when a choice changes the story or is hard to undo. Ask **one** question at a time.
- **Never fabricate.** No invented reach/impression numbers, metrics, testimonials, owners, or "verified" results (see §18).
- **Report format after each phase** (keep it short): `Done / Remaining / Assumptions made / Risks / Next`.

### 0.5 Kickoff prompt (the user will paste this)
> Read CLAUDE.md and PRODUCT_SPEC.md fully. Do Phase 0 only: inspect the repo, summarise the stack and conventions in ≤10 lines, list anything missing, propose the palette/type options (2 choices, one line each), and ask me ONE question if blocked. Do not write feature code yet.

---

## 1. Product summary

**One line:** A Chennai-first billboard marketplace where **money follows proof** — licence, availability and delivery are visible before anyone pays.

**Two sides**
- **Advertisers** (small businesses, agencies) want to find a board, know it is real and available, pay safely, and see proof it ran.
- **Billboard owners** want bookings without living in an app, and to get paid fairly and on time.

**Why it is different (the five hero ideas)**
1. **Visible certainty:** every board shows booking certainty, licence status and last-confirmed date.
2. **Owner confirmation that finds the owner:** WhatsApp first, automated call as backup.
3. **Money waits:** payment is *authorised, not charged* until the owner confirms; then released to the owner in two halves against evidence.
4. **Proof timeline with honest limits:** start/end evidence with explicit verification states and a plain "what this does and doesn't prove".
5. **Honest price + launch timeline:** one itemised total before login, and a go-live date that back-plans artwork/print/install deadlines.

---

## 2. The problem (context — do not display these as claims in the UI)

Observed from public pages/terms of Indian OOH marketplaces and trade press (audit 13 Oct 2026; see Appendix A):
- Price and reach can sit behind login; listing cards can omit size/format/availability; photos can look years old.
- "Instant" booking often means a sales call or later confirmation.
- GST, printing and mounting can be added after the headline price.
- Terms commonly limit liability for non-delivery; no visible remedy.
- Proof is monthly/mailed photos with no "verified" state; trade press reports recycled, stock and AI-edited proof photos.
- Licence details (number, validity) are required on boards in Chennai but not surfaced on listings.
- Owners are not app-native; a missed notification stalls a booking.

**The gap is trust, not discovery.**

---

## 3. Core idea and principles

**Money follows proof.** Journey: **Find → Confirm → Hold → Prove → Release.**

Principles (use as tie-breakers in design decisions):
1. **Nothing assumed.** Every claim shows a state, a source and a date.
2. **Status over sales pitch.** Show what is true now, not what converts.
3. **Honest about proof.** Always say what evidence does and does not prove.
4. **Familiar outside, new inside.** Reuse Airbnb-style map/search patterns so the viewer understands instantly; spend novelty on trust features.
5. **One source of truth.** The same total and status appear everywhere (see AC-1).

---

## 4. Goals, non-goals, definition of done

**Goals**
- G1: A viewer can follow the full story (find → book → confirm → prove → settle) in the prototype with no dead ends.
- G2: Every hero idea has a polished screen and a purposeful animation.
- G3: Screens export cleanly for a case study (`/capture`).
- G4: Logic (pricing, timeline, state machines) is correct and tested.

**Non-goals:** real payments/messaging/calls; real inventory; auth/accounts; admin console (one simulated admin action is enough); analytics; SEO; i18n beyond optional owner-message Tamil text (Q-8).

**Definition of done:** all acceptance criteria in §17 pass, all screens in §11 exist and work at their listed breakpoints, demo data is labelled, and a final report lists assumptions and known gaps.

---

## 5. Decisions, assumptions, open questions

### 5.1 Decisions (D) — confirmed by the user; do not change silently
- **D1 Certainty labels:** `BOOKABLE_NOW` / `OWNER_CONFIRMS` / `ENQUIRY_ONLY`. A board with licence state other than `CHECKED` can only be `ENQUIRY_ONLY` (invariant).
- **D2 Payment = authorise, then capture on owner confirmation.** The advertiser approves once at booking; nothing is charged until the owner confirms. On confirmation, the **full payable amount is captured and held**. If the owner does not confirm by the deadline, the authorisation is **released automatically**. UI is **payment-method-agnostic** (do not name a gateway or UPI/card variants in UI copy). Never use the word **"escrow"**.
- **D3 Payout = Option B.** Per placement, on the owner's **rent only**: **first 50%** after go-live **and** verified start evidence; **final 50%** after end evidence is verified **and** the advertiser review window has elapsed or delivery is confirmed (and no open dispute on that placement). Advertiser silence never blocks payout. A dispute holds **only that placement's final half**.
- **D4 Owner confirmation ladder:** WhatsApp-style message with 3 quick replies (Confirm / Can't do these dates / Call me) → reminder if undelivered/unread → automated call (notification; keypad confirm shown as "pending compliance") → human follow-up task → expiry (authorisation released; alternatives offered).
- **D5 Multi-board campaigns:** capture nothing until **every required placement** is confirmed. If one fails, show alternatives side by side; the advertiser chooses accept / drop / cancel. **Never replace a board silently.**
- **D6 Evidence:** two checkpoints (start, end), captured **in-app** (camera overlay). States: Submitted / Under review / Verified / Rejected / Missing. Always show the honest-limits panel (two photos do not prove continuous display).
- **D7 Price sheet** is visible **before login**, itemised, recalculates live, formula on tap. "Dynamic" means **live recalculation, not demand-based pricing**.
- **D8 Launch timeline** back-plans from the chosen go-live date (artwork due → review → print → install → live); changing the date shifts the deadlines.
- **D9 Niche chips ("Pick your crowd")** are **location context from map data**, not audience measurement. Label them so.
- **D10 Map:** tiered pins (full pins for best matches, mini-dots for the rest); status uses **shape + label, never colour alone**; "search as I move the map" is toggleable.
- **D11 Device rule:** role decides device. Advertiser = web-first. Owner = mobile-first. Crossovers: advertiser status/review on mobile; Confirm is shown as web + phone side by side.
- **D12 Licence checking** is a **design principle**, not a claimed capability.
- **D13 Tone:** dry humour allowed in captions/subtitles/empty states only. **Never** in money, proof, dispute, expiry or error copy.

### 5.2 Working assumptions (A) — use these defaults; flag if they hurt the design
- **A1** Rent model: static boards sold in **30-day blocks**; digital boards in **7-day or 30-day** options (per `rateCard`). No demand-based pricing.
- **A2** GST rate **18%**, platform fee **5% of rent**, applied per §10. These are **config values**, not facts; the user must confirm with a CA.
- **A3** Service providers (printing, mounting, removal, design) are paid on **service completion** (demo rule): print+mount at start-proof verification, removal at end-proof verification, design on artwork approval. Shown as separate payout records.
- **A4** Confirmation deadline **24h**; authorisation validity **72h**; review window **48h**; slot reservation (bookable-now) **10 min**. All config; see §10.4 invariants.
- **A5** Lead times: artwork review **2 days**, print **5 days**, install **1 day** (calendar days).
- **A6** Map: use **MapLibre GL JS** with a style URL from env; if absent, render a built-in **schematic SVG map** of Chennai localities (so the prototype always works offline).
- **A7** Animation: CSS/Web Animations first; one orchestration library (e.g. `motion`) is allowed if justified in one line.
- **A8** Evidence verification is **simulated** from fixtures (deterministic), labelled "Simulated verification".

### 5.3 Open questions (Q) — do not decide silently; use the default until answered
| ID | Question | Default until answered |
|---|---|---|
| Q1 | Product name | "Adsonly" in `PRODUCT_NAME` |
| Q2 | Palette, type, illustration style | Propose 2 options in Phase 0; ask once; until then neutral tokens |
| Q3 | Confirmation / review window lengths | A4 values |
| Q4 | Owner rate-card logic (monthly blocks vs daily) | A1 |
| Q5 | Keypad confirm on the automated call | Shown as "pending compliance" |
| Q6 | How licences are checked | Not claimed (D12) |
| Q7 | Map provider/style | A6 |
| Q8 | Tamil + English owner messages | English only; structure copy for later i18n |
| Q9 | Should Claude Code also draw illustrations? | **No** — leave slots/placeholders |

---

## 6. Scope

### 6.1 Must (MVP of the prototype)
Screens W-01…W-11 and M-01…M-11 (§11), simulation layer (§13), pricing + timeline functions with tests (§10), state machines with tests (§9), demo data (§12), `/capture` mode, `/demo` control panel, reduced-motion support, responsive layouts.

### 6.2 Should
Keyboard-complete flows; skeleton/empty/error states on every data view; a scripted "hero loop" scenario that plays the 4-beat story automatically (see §13.4).

### 6.3 Could (only if everything above is done and verified)
Optional Tamil owner copy; dark mode; extra boards.

### 6.4 Out of scope
Real payments, real WhatsApp/telephony, real licence lookup, real photo analysis, accounts/auth, admin console, notifications infra, analytics, SEO, case-study page, illustrations, video editing.

---

## 7. Users, device rule, fictional cast

| Role | Primary device | Core jobs |
|---|---|---|
| Advertiser (e.g. "Meena", bakery owner) | Web | Find boards, compare, book, pay (hold), track, review proof, confirm or dispute |
| Owner (e.g. "Raghavan", hardware-shop owner) | Mobile | Confirm requests (WhatsApp/app), upload proof, see payout clock |
| Admin (simulated) | — | One action: resolve a dispute; one: review a flagged proof (via `/demo`) |

Meena and Raghavan are **fictional** and used only in demo data/labels. Do not use real names.

---

## 8. Domain model (TypeScript; adapt to repo conventions)

All money = **integer paise** (`type Money = number`). Dates = ISO strings; times derive from the **demo clock** (§13).

```ts
type Format = 'STATIC' | 'DIGITAL';
type Lit = 'FRONT' | 'BACK' | 'NON';
type Certainty = 'BOOKABLE_NOW' | 'OWNER_CONFIRMS' | 'ENQUIRY_ONLY';
type LicenceState = 'CHECKED' | 'UNCHECKED' | 'EXPIRED';
type NicheTag = 'IT_CORRIDOR'|'COLLEGES'|'RETAIL'|'HOSPITALS'|'HIGHWAY'|'RESIDENTIAL';

interface Board {
  id: string;                       // 'DEMO-001'
  ownerId: string;
  name: string;
  format: Format; lit: Lit;
  locality: string; city: 'Chennai';
  lat: number; lng: number;         // approximate locality centroid + jitter; NOT a real site
  sizeFt: { w: number; h: number };
  photos: { url: string; takenOn: string }[];       // placeholders; show takenOn
  rateCard: { periodDays: 7 | 30; rent: Money }[];
  included: string[]; excluded: string[];            // what the rent covers / doesn't
  serviceRates: { printingPerSqFt?: Money; mountingPerSqFt?: Money; removalPerSqFt?: Money; providerName: string };
  certainty: Certainty; certaintyConfirmedAt: string;
  licence: { state: LicenceState; number?: string; issuer?: string; validTo?: string; checkedOn?: string };
  reach: { status: 'NO_RELIABLE_DATA' | 'OWNER_DECLARED'; value?: number; source?: string; asOf?: string };
  context: NicheTag[];
  blockedRanges: { start: string; end: string; kind: 'BOOKED' | 'HELD' }[];
}

interface Campaign { id; advertiserId; name; placements: Placement[]; status: CampaignStatus /* derived */; createdAt }
interface Placement {
  id; campaignId; boardId; start: string; periods: number;
  services: { design?: DesignPackage; printing?: boolean; mounting?: boolean; removal?: boolean };
  state: PlacementState; ladder?: LadderRun; evidence: EvidenceItem[];
  payouts: { first: PayoutRecord; final: PayoutRecord }; dispute?: Dispute;
}
interface PaymentRecord { campaignId; amount: Money; state: PaymentState; authorisedAt?; expiresAt?; capturedAt? }
interface LadderRun { id; placementId; startedAt; deadlineAt; steps: LadderStep[]; ownerReply?: 'CONFIRM'|'CANT_DO'|'CALL_ME' }
interface EvidenceItem { id; placementId; kind: 'START'|'END'; state: EvidenceState; submittedAt?; checks?: CheckResult[]; rejectionReason?: string }
interface PayoutRecord { recipient: 'OWNER'|'PRINTER'|'INSTALLER'|'DESIGNER'; amount: Money; state: 'PENDING'|'RELEASED'|'HELD_DISPUTE'|'REFUNDED'; releasedAt? }
interface Dispute { id; placementId; reason: DisputeReason; description; state: 'OPEN'|'OWNER_RESPONDED'|'RESOLVED'; resolution?: 'RELEASE_TO_OWNER'|'PARTIAL_REFUND'|'REFUND_FINAL_HALF'; refundPct?: number }
interface AuditEvent { id; at: string; actor: string; entity: string; action: string; meta?: object }  // append-only; drives timelines
```

**Invariants (enforce in code + tests)**
- `licence.state !== 'CHECKED'` ⇒ `certainty === 'ENQUIRY_ONLY'`.
- `AUTH_VALIDITY_HOURS >= CONFIRMATION_DEADLINE_HOURS + 24`.
- `first + final === ownerRentEligible`; `first = floor(rent/2)`, `final = rent - first` (no rounding loss).
- Every state change writes an `AuditEvent`; UI timelines render from audit events.

---

## 9. State machines (implement as pure reducers/functions + unit tests)

### 9.1 Placement
| From | Trigger | Guard | To | Effects |
|---|---|---|---|---|
| DRAFT | choose dates (BOOKABLE_NOW) | slot free | RESERVED | start 10-min reservation timer |
| RESERVED | authorise payment | timer valid | CONFIRMED | auto-confirm; capture (D2); funds held |
| RESERVED | timer expires | — | DRAFT | slot released |
| DRAFT | submit (OWNER_CONFIRMS) | slot free | AWAITING_OWNER | authorise; start ladder (§9.3) |
| DRAFT | submit (ENQUIRY_ONLY) | — | ENQUIRY_SENT | no payment; simulated owner reply within demo clock → QUOTE_RECEIVED |
| QUOTE_RECEIVED | advertiser accepts | — | AWAITING_OWNER | authorise; ladder |
| AWAITING_OWNER | owner CONFIRM | before deadline | CONFIRMED | capture (all placements confirmed — D5); audit |
| AWAITING_OWNER | owner CANT_DO | — | DECLINED / CHANGE_PROPOSED | surface alternatives (D5) |
| AWAITING_OWNER | deadline reached | no reply | EXPIRED | release authorisation; offer alternatives |
| EXPIRED | owner confirms late | — | (stays EXPIRED) | show "expired" to owner; offer "Offer again" → notifies advertiser, no auto-capture |
| CONFIRMED | — | — | CREATIVE_PENDING | artwork due per §10.3 |
| CREATIVE_PENDING | artwork approved | — | INSTALL_SCHEDULED | |
| INSTALL_SCHEDULED | go-live reached | — | AWAITING_START_PROOF | start-proof grace 24h |
| AWAITING_START_PROOF | start proof VERIFIED | — | LIVE | release **first half** (D3) |
| AWAITING_START_PROOF | grace elapsed | no proof | (flag MISSING) | admin flag; payout stays pending |
| LIVE | end date reached | — | AWAITING_END_PROOF | end-proof grace 24h |
| AWAITING_END_PROOF | end proof VERIFIED | — | IN_REVIEW | start 48h review window |
| IN_REVIEW | advertiser confirms **or** window elapses | no open dispute | COMPLETED | release **final half** |
| IN_REVIEW | advertiser raises dispute | within window | DISPUTED | hold this placement's final half only |
| DISPUTED | resolved | — | COMPLETED | per resolution (§9.6) |
| any pre-LIVE | cancel | — | CANCELLED | refund per demo rule (full if before capture; per config after) |

### 9.2 Campaign (derived)
Capture happens when **all required placements** are `CONFIRMED`. If any is `DECLINED/EXPIRED/CHANGE_PROPOSED`, campaign status = `NEEDS_ATTENTION` and the **basket** screen (W-07) shows alternatives. Dropping a board recalculates the total and requires a (simulated) re-authorisation of the new total.

### 9.3 Owner ladder (config in §10.4; time = demo clock)
| Step | At | Condition | Result |
|---|---|---|---|
| S0 WHATSAPP_SENT | T+0 | — | message with 3 quick replies; track delivered/read/replied |
| S1 REMINDER | T+2h | undelivered or unread | resend |
| S2 CALL | T+6h | no reply | automated call notification (keypad confirm "pending compliance") |
| S3 HUMAN_TASK | T+12h | no reply | admin task created |
| S4 EXPIRED | T+24h (= deadline) | no reply | placement → EXPIRED |
Owner replies at any step: `CONFIRM` → CONFIRMED; `CANT_DO` (optional alternate dates) → DECLINED/CHANGE_PROPOSED; `CALL_ME` → immediate human task, ladder continues.

### 9.4 Payment
`NONE → AUTHORISED → CAPTURED_HELD → SETTLED`; branches: `AUTHORISED → AUTH_RELEASED` (expiry/decline/cancel before capture); `CAPTURED_HELD → REFUND_PENDING → REFUNDED`. Owner payouts are tracked separately in `PayoutRecord`s.

### 9.5 Evidence
`NOT_SUBMITTED → SUBMITTED → UNDER_REVIEW → VERIFIED | REJECTED(reason)`; rejected → resubmit allowed; `MISSING` after grace. **Simulated checks** (fixture-driven): board fully framed; licence number legible; timestamp present/absent; location present/absent. Show check results. **Never** present as real verification.

### 9.6 Dispute (per placement)
Reasons: `NOT_LIVE, LATE_INSTALL, REMOVED_EARLY, WRONG_LOCATION, WRONG_CREATIVE, SHARED_FACE, OTHER`. Flow: raise (within review window, pick placement + reason + optional photo) → owner response (48h) → simulated admin resolves: `RELEASE_TO_OWNER | PARTIAL_REFUND(x%) | REFUND_FINAL_HALF`. Effects are **limited to that placement's final half**; other placements proceed.

---

## 10. Pricing and timeline (single source of truth)

### 10.1 One function, used everywhere
`priceBreakdown(campaignDraft, config) → { lines, subtotal, gst, total, perPlacement }`. **Every screen that shows an amount must call this function** (or read its stored result). No duplicated math in components.

### 10.2 Rules
- Line kinds: `RENT, DESIGN, PRINTING, INSTALLATION, REMOVAL, PLATFORM_FEE, GST`.
- `RENT = rateCard rent × periods`.
- `area = w × h` (sq ft). `PRINTING = area × printingPerSqFt`; `INSTALLATION = area × mountingPerSqFt`; `REMOVAL = area × removalPerSqFt` (only if selected).
- `DESIGN` = fixed package price from a demo designer list.
- `PLATFORM_FEE = PLATFORM_FEE_RATE × RENT` (A2).
- `subtotal` = sum of all lines except GST. `GST = round(GST_RATE × subtotal)`. `total = subtotal + GST`.
- Calculate in **paise (integers)**; round half-up only at the GST line; display in Indian grouping (₹1,23,456), no decimals when `.00`.
- UI must show formula on tap for each line (e.g. "₹12/sq ft × 200 sq ft").

### 10.3 Launch timeline (go-live date = G; calendar days)
`artworkDue = G − (REVIEW + PRINT + INSTALL)` = **G − 8**.
Artwork review **G−8 … G−7** → print **G−6 … G−2** (5 days) → install **G−1** → **live G**.
`earliestGoLive = today + CONFIRMATION_DEADLINE_DAYS(1) + 8`. If the user picks earlier ⇒ show the **"too soon"** state with the earliest date and a one-tap "Use earliest". If printing is not selected, replace the print step with "Printed material delivered to owner by G−2".

### 10.4 Config (all in `src/config/product.ts`; values are placeholders)
```ts
GST_RATE = 0.18;               // confirm with a CA
PLATFORM_FEE_RATE = 0.05;      // of rent
SLOT_RESERVATION_MINUTES = 10;
CONFIRMATION_DEADLINE_HOURS = 24;
AUTH_VALIDITY_HOURS = 72;      // must be >= deadline + 24
LADDER = { reminderAfterH: 2, callAfterH: 6, humanTaskAfterH: 12 };
REVIEW_WINDOW_HOURS = 48;
START_PROOF_GRACE_H = 24; END_PROOF_GRACE_H = 24;
LEAD = { artworkReviewDays: 2, printDays: 5, installDays: 1 };
```

### 10.5 Worked examples (use as unit tests; board 20×10 ft = 200 sq ft, rent ₹60,000 / 30 days, 1 period)
Demo service rates: printing ₹12/sq ft, mounting ₹6/sq ft, removal ₹4/sq ft.

**T1 — all services**
| Line | Amount |
|---|---|
| Rent | ₹60,000 |
| Printing (200 × ₹12) | ₹2,400 |
| Installation (200 × ₹6) | ₹1,200 |
| Removal (200 × ₹4) | ₹800 |
| Platform fee (5% × ₹60,000) | ₹3,000 |
| **Subtotal** | **₹67,400** |
| GST 18% | ₹12,132 |
| **Total** | **₹79,532** |

**T2 — printing only:** subtotal ₹65,400 → GST ₹11,772 → **total ₹77,172**.
**T3 — no services:** subtotal ₹63,000 → GST ₹11,340 → **total ₹74,340**.
**Payout for T1 (owner, rent only):** first ₹30,000, final ₹30,000. Service providers per A3. Platform fee is platform revenue (demo). Tax treatment of payouts is **out of scope**; do not display.
Additional tests: two placements sum correctly; digital 7-day rateCard; zero-service case; rounding edge case (GST fractional paise).

---

## 11. Screens (build in this order of priority: Find → Book → Confirm → Run → Settle)

Breakpoints: web **1440×900** primary (must work 1024–2560+; scale to 4K); mobile **390×844** (must work 360–430). Every screen needs loading, empty and error states where data is involved.

### Web (advertiser) — W
**W-01 Find (map + list)** `/find`
- Split map/list; search; filters (format, size, lit, budget, dates); **niche chips** "Pick your crowd" (D9, with the "location context, not audience data" note); toggle "Search as I move the map".
- **Tiered pins:** full pins (format icon + ₹/month) for best matches, mini-dots for others. Status is shape + label (e.g. solid ring = Bookable now, dashed ring = Owner confirms, hollow ring = Enquiry only) — never colour alone. Cap full pins (default ≤ 12) to limit load.
- **Card:** dated photo ("Photo taken 12 Oct"), size, rent/month, certainty chip, licence chip, "last confirmed" stamp.
- States: loading skeleton, **empty ("No boards here — zoom out or clear a chip")**, filtered, clustered at low zoom.
- Acceptance: selecting a card highlights its pin and vice versa; price and chips visible **without login**.

**W-02 Find — niche selected** (state of W-01, same route via `?niche=`)
- Choosing a chip pulses/highlights matching zones; list re-ranks by relevance; results count updates.

**W-03 Board detail** `/boards/[id]`
- Gallery with taken-on dates; **certainty chip + last confirmed**; **Licence passport** (number, issuer, validity, checked-on, state; for UNCHECKED/EXPIRED show the honest explanation and "Enquiry only"); rate card; "What the rent includes / doesn't"; reach block (`NO_RELIABLE_DATA` is a valid, designed state); availability preview; primary CTA adapts to certainty.

**W-04 Book** `/book/[boardId]`  ← the key screen
- Date-range **calendar** with 4 states: available / held / booked / owner-confirms; duration per rateCard.
- **Service toggles** (design, printing, mounting, removal) each with provider and charge.
- **Live price sheet** (right panel): lines animate on change; total; **"Held, not charged"** chip; formula on tap.
- **Launch timeline** under the sheet: Artwork due → Review → Print → Install → Live; changing go-live shifts deadlines; "too soon" state (§10.3).
- Wow beat to support in motion: toggling printing updates total **and** shifts the timeline.

**W-05 Review & hold (checkout)** `/checkout/[campaignId]`
- Full itemised breakdown (same numbers as W-04); explanation: **"Held, not paid to the owner. Released automatically by {time} if not confirmed."**; delivery **remedy card** (what happens on late install/early removal — demo text); **simulated** authorisation step with a clear "Simulated — no real payment" banner; failure state (retry, preserve entered data).

**W-06 Status / Confirm** `/campaigns/[id]`
- **Ladder timeline** (live): WhatsApp sent → reminder → call → human follow-up → expiry, each with timestamp/state; honest wording like "Owner notified on WhatsApp"; countdown to deadline; actions: wait, switch board, cancel (releases authorisation).

**W-07 Basket (multi-board)** `/campaigns/[id]` (state)
- "2 of 3 confirmed"; failed board marked; **alternatives side by side** (same dates, comparable price, certainty, licence); accept / drop / cancel; total recalculates; **no silent replacement**.

**W-08 Delivery report** `/campaigns/[id]/report`
- Per-board cards: status, start/end evidence thumbnails with state chips and check results; **timeline with start and end stamps and a labelled gap: "Not continuously verified"**; the **"What this proves and doesn't"** panel (copy in §15.3).

**W-09 Review & dispute** `/campaigns/[id]/review`
- Review-window countdown; **Confirm delivery** or **Raise an issue** (pick board, reason, description, optional photo); confirmation of per-board effect ("Only this board's final payment is held").

**W-10 Money timeline** `/campaigns/[id]/money`
- Where the money is, in stages: Held → Confirmed (secured) → First half released → Final half released; per-placement; dispute branch shows one paused branch while others continue.

**W-11 My campaigns** `/campaigns`
- List with status chips and a "next action" line; links into W-06…W-10 (no dead ends).

### Mobile — M
**M-01 Find (map + bottom sheet)** — full-screen map; card carousel in bottom sheet; tiered pins.
**M-02 Filters / niche sheet** — chips, format, budget, dates.
**M-03 Booking summary sheet** — price bottom sheet (same numbers as W-04/W-05), hold explanation, CTA.
**M-04 Advertiser status tracker** — ladder timeline, push-style updates, deadline countdown.
**M-05 Owner message thread (simulated messaging)** — chat-style card: board, dates, "₹{amount} is secured", confirm-by time; **3 quick-reply buttons**; after Confirm: confirmed state. Label "Simulated message". Do **not** use any official messaging-app logo.
**M-06 Owner automated call (simulated)** — incoming-call style screen naming the listing and deadline; keypad confirm shown as "pending compliance"; "Automated call" disclosure.
**M-07 Owner "Today"** — requests list with deadlines; Confirm / Can't do these dates (with alternate dates) / Call me; empty state.
**M-08 Owner camera capture overlay** — in-app capture guide: full board in frame, **licence number visible**, surroundings; shutter; retake; submit. (Simulated camera: pick from fixtures or use a placeholder image.)
**M-09 Verification result** — Verified / Rejected (reason + retake) / Under review states, with check list.
**M-10 Owner payout clock** — stages with "releases when…" conditions; ₹ amounts per half (T1: ₹30,000 + ₹30,000).
**M-11 Advertiser delivery summary / review window** — compact report, countdown, Confirm / Raise issue.

**Cross-device pairing for the Confirm moment:** `/demo/confirm` renders W-06 and M-05 side by side and keeps them in sync (used for the hero loop).

---

## 12. Demo data

15 **fictional** boards, IDs `DEMO-001…015`, real Chennai **locality names only**, coordinates = approximate locality centroid + small jitter (not real sites). No real owner names, no real reach numbers (`reach.status = 'NO_RELIABLE_DATA'` for all except two boards with `OWNER_DECLARED` + source + `asOf` to demo that label).

| ID | Locality | Format | Size (ft) | Rent /30d | Certainty | Licence | Context tags |
|---|---|---|---|---|---|---|---|
| 001 | Adyar | Static | 20×10 | ₹60,000 | BOOKABLE_NOW | CHECKED | RESIDENTIAL, RETAIL |
| 002 | T. Nagar | Static | 30×20 | ₹1,40,000 | OWNER_CONFIRMS | CHECKED | RETAIL |
| 003 | Anna Nagar | Digital | 12×6 | ₹90,000 | BOOKABLE_NOW | CHECKED | RESIDENTIAL, RETAIL |
| 004 | Thoraipakkam | Digital | 20×10 | ₹85,000 | OWNER_CONFIRMS | CHECKED | IT_CORRIDOR, HIGHWAY |
| 005 | Guindy | Static | 40×10 | ₹1,10,000 | ENQUIRY_ONLY | UNCHECKED | HIGHWAY, COLLEGES |
| 006 | Velachery | Static | 20×10 | ₹45,000 | OWNER_CONFIRMS | CHECKED | RETAIL, RESIDENTIAL |
| 007 | Tambaram | Static | 30×10 | ₹38,000 | ENQUIRY_ONLY | EXPIRED | COLLEGES, HIGHWAY |
| 008 | Porur | Static | 20×10 | ₹52,000 | BOOKABLE_NOW | CHECKED | HIGHWAY, RESIDENTIAL |
| 009 | Egmore | Digital | 10×5 | ₹70,000 | OWNER_CONFIRMS | CHECKED | HOSPITALS, RETAIL |
| 010 | Mylapore | Static | 20×15 | ₹95,000 | OWNER_CONFIRMS | CHECKED | RETAIL, RESIDENTIAL |
| 011 | Perungudi | Static | 40×20 | ₹1,25,000 | ENQUIRY_ONLY | UNCHECKED | IT_CORRIDOR, HIGHWAY |
| 012 | Sholinganallur | Digital | 20×10 | ₹80,000 | OWNER_CONFIRMS | CHECKED | IT_CORRIDOR |
| 013 | Kilpauk | Static | 20×10 | ₹48,000 | BOOKABLE_NOW | CHECKED | HOSPITALS, COLLEGES |
| 014 | Ashok Nagar | Static | 25×12 | ₹58,000 | OWNER_CONFIRMS | CHECKED | RETAIL |
| 015 | Chromepet | Static | 30×15 | ₹65,000 | ENQUIRY_ONLY | UNCHECKED | HIGHWAY, RESIDENTIAL |

Mix check: BOOKABLE_NOW = 4 (001, 003, 008, 013); OWNER_CONFIRMS = 7; ENQUIRY_ONLY = 4; licence CHECKED = 11, UNCHECKED = 3, EXPIRED = 1.
- Digital boards: `rateCard` has 7-day and 30-day options (e.g. 003: ₹28,000/7d, ₹90,000/30d). Static: 30-day only (A1).
- Licence fields on CHECKED boards: fictional number format `DEMO-LIC-####`, issuer "Demo Authority", future `validTo`, `checkedOn` within the last 30 demo days.
- Photos: placeholder images with **different `takenOn` dates** (some recent, one deliberately old to show an "old photo" warning state).
- Also create: 1 advertiser ("Meena"), 3 owners (fictional), 3 demo designer packages, 3 demo providers.
- Every demo surface shows a **"Demo data"** marker (see §18).

---

## 13. Simulation layer

### 13.1 Service interfaces (replaceable later)
`BoardService, BookingService, PaymentService (simulated), MessagingService (simulated), CallService (simulated), EvidenceService, PayoutService, DisputeService`. All async, typed, behind interfaces; storage in `localStorage` with a **schema version** and a **Reset demo** action. No network calls except the optional map style.

### 13.2 Demo clock
A global simulated clock drives **all** timers (reservation, ladder, deadlines, review window). Controls in `/demo`: play/pause, ×1/×60/×3600 speed, "+1h / +6h / +24h", jump to next event, reset. UI countdowns derive from this clock.

### 13.3 Scenarios (scripts that put the app in a known state)
Provide `?scenario=` and `/demo` buttons for at least:
`find-default, find-niche-it, book-printing-toggle, book-too-soon, hold-review, ladder-s0, ladder-s1, ladder-s2, ladder-s3, ladder-expired, basket-one-failed, owner-confirms, proof-capture, proof-rejected, proof-verified, report-gap, review-window, dispute-open, payout-first, payout-final`.

### 13.4 Hero loop script (4 beats, ~12 s)
0–3s: W-01 map, one pin enlarges, card slides in → 3–6s: W-04 dates + live price + "Held, not charged" chip → 6–9s: M-05 owner taps **Confirm**, W-06 status chip flips → 9–12s: proof stamp lands, coin/amount moves to owner. Expose as `/demo/hero` (autoplays, loops, respects reduced-motion with a 4-still stepper).

### 13.5 Capture mode
`/capture/[screenId]?scenario=…` renders one screen in a fixed frame (web 1440×900, mobile 390×844), no dev chrome, demo markers on (toggle `?demoMarker=0` for clean exports only if the user asks), animations deterministic. Used for screenshots and screen recordings.

---

## 14. Technical approach

- **Inspect the repo first.** If none exists: **Next.js (App Router) + TypeScript + Tailwind CSS**, ask the user to confirm once. Prefer the repo's existing conventions.
- **Structure (suggested):** `src/config/`, `src/domain/` (types, pricing, timeline, state machines), `src/services/` (simulated), `src/data/` (demo boards), `src/components/` (ui, map, booking, ladder, evidence), `src/app/` (routes), `src/styles/tokens.css`.
- **Routes:** `/find`, `/boards/[id]`, `/book/[boardId]`, `/checkout/[campaignId]`, `/campaigns`, `/campaigns/[id]` (+ `/report`, `/review`, `/money`), `/owner` (Today), `/owner/requests/[id]`, `/owner/proof/[placementId]`, `/owner/payouts`, `/sim/message/[ladderId]`, `/sim/call/[ladderId]`, `/demo`, `/demo/confirm`, `/demo/hero`, `/capture/[screenId]`.
- **Dependencies:** keep minimal. Allowed with a one-line justification each: MapLibre GL JS (map), one animation lib (A7), a test runner (Vitest). Do not add UI kits unless the repo already has one.
- **Map:** per A6. The fallback SVG map must support pins, hover/selection, zoom-like scaling and zone highlights so the story works with no keys.
- **Accessibility (hard requirements):** WCAG-minded contrast; visible focus; full keyboard use of calendar, chips, sheets, dialogs; status = icon + shape + label; `prefers-reduced-motion` honoured (static alternatives); live regions for status changes; touch targets ≥ 44px on mobile.
- **Performance:** animate `transform`/`opacity` only; no layout thrash; images lazy; cap pins; no blocking work on the main thread.
- **Quality gates:** typecheck, lint, unit tests (pricing, timeline, state machines, invariants) must pass before each phase report.

---

## 15. Visual, motion, copy

### 15.1 Visual direction
Calm, spacious, modern marketplace — **not** an admin template. Warm neutral background; one accent reserved for **money**; separate semantic tokens for status (always paired with shape + label). Build tokens for colour, type scale, spacing, radius, shadow, motion. **Palette/type = Q2:** propose two restrained options in Phase 0 and ask once; no gradients/glass; one consistent icon set.

### 15.2 Motion
Purposeful, state-driven. Micro (150–250 ms), transitions (250–400 ms), the **Confirm sequence** is the longest (~10 s, ladder progress → owner confirm → status flip → amount "secured"). Respect reduced motion.
Signature moments: tiered-pin emphasis; chip → map-zone pulse; price lines ticking; timeline shifting with the date; ladder escalation; status-chip morph on confirm; proof stamp; payout release; the calm closing animation where the amount completes its journey.

### 15.3 Microcopy (use as written; keep dry humour out of D13 areas)
- Hold: **"Held, not paid to the owner. Released automatically by {time} if not confirmed."**
- Certainty chips: **"Bookable now" / "Owner confirms by {time}" / "Enquiry only"**; licence: **"Licence checked {date}" / "Licence not checked" / "Licence expired"**.
- Ladder: "Owner notified on WhatsApp" → "Reminder sent" → "Calling the owner now" → "Our team is following up" → "Request expired. Your hold was released."
- Honest limits (W-08): **"Start and end photos show the board's condition at two moments. They don't prove it was displayed continuously in between."**
- Reach empty state: **"No reliable audience data for this board."**
- Niche note: **"Pick your crowd uses nearby places on the map. It isn't audience measurement."**
- Demo markers: **"Demo data"**, **"Simulated — no real payment"**, **"Simulated message"**, **"Simulated verification"**.
- Owner message (simulated): "Hi {owner}, {advertiser} wants to book {board} for {dates}. ₹{amount} is secured. Please confirm by {deadline}." Buttons: **Confirm · Can't do these dates · Call me**.
- Humour budget (allowed): empty states, loading messages, captions, 404. Example: "No boards here. Even billboards need a neighbourhood."

---

## 16. Phases and checkpoints (stop and report after each)

| Phase | Deliverable | Checkpoint (must pass) |
|---|---|---|
| **0 Inspect & plan** | ≤10-line repo summary; palette/type options; task list | User answers Q2 or says "use defaults" |
| **1 Foundations** | tokens, config, types, demo data, `priceBreakdown`, timeline fn, state machines, demo clock, tests | T1–T3 pass; invariants tested; `/demo` clock works |
| **2 Find** | W-01, W-02, W-03, M-01, M-02 | AC-2, AC-3 |
| **3 Book & hold** | W-04, W-05, M-03 | AC-1, AC-4 |
| **4 Confirm** | ladder engine, W-06, W-07, M-04, M-05, M-06, M-07, `/demo/confirm` | AC-5, AC-6 |
| **5 Run & settle** | M-08, M-09, W-08, W-09, W-10, W-11, M-10, M-11 | AC-7, AC-8, AC-9 |
| **6 Motion & capture** | signature animations, `/demo/hero`, `/capture` | AC-10, AC-11 |
| **7 QA & polish** | a11y, responsive, empty/error states, cross-screen consistency | AC-12; final report |

---

## 17. Acceptance criteria (testable)

- **AC-1 One total:** for scenario T1, the amount **₹79,532** appears identically on W-04, W-05, M-03, W-06, W-10; and **₹30,000 + ₹30,000** on W-10/M-10.
- **AC-2 Visible before login:** price, size, certainty, licence chip, taken-on date visible on W-01/W-03 with no login.
- **AC-3 Map:** pin ↔ card selection sync; tiered pins; "search as I move the map" works; empty state reachable; status never colour-only.
- **AC-4 Calendar/timeline:** unavailable dates blocked with alternatives; picking go-live earlier than `earliestGoLive` shows "too soon"; changing date shifts all deadlines.
- **AC-5 Ladder:** advancing the demo clock triggers S1→S4 exactly per §9.3; a reply at any step stops escalation; expiry releases authorisation and offers alternatives.
- **AC-6 Basket:** with one failed board, nothing is captured; alternatives shown; dropping a board recalculates total; no silent replacement.
- **AC-7 Evidence:** start proof VERIFIED releases first half; REJECTED shows reason + retake; MISSING after grace flags admin and keeps payouts pending.
- **AC-8 Review:** final half releases when the window elapses or delivery is confirmed and no open dispute; advertiser silence never blocks.
- **AC-9 Dispute isolation:** disputing board A holds only A's final half; B and C proceed.
- **AC-10 Hero loop:** `/demo/hero` plays 4 beats ≈ 12 s, loops, reduced-motion fallback works.
- **AC-11 Capture:** every screen ID renders at fixed frame sizes for each listed scenario without dev chrome.
- **AC-12 Quality:** keyboard-only completion of the main flow; no horizontal scroll at 390 px; contrast checked; no console errors; every visible control does something.
- **AC-13 Invariants:** `licence != CHECKED ⇒ ENQUIRY_ONLY`; `AUTH_VALIDITY ≥ DEADLINE + 24h`; `first + final = rent` — enforced by tests.

---

## 18. Guardrails (non-negotiable)

- **Label everything simulated** (see §15.3 markers). Never show a success message that implies real money moved.
- **No fabrication:** no invented reach/impressions/rankings, metrics, testimonials, owners, listings, or "verified" claims. Reach stays `NO_RELIABLE_DATA` unless a demo board is explicitly `OWNER_DECLARED` with source and date.
- **Licence checks** are a design principle (D12), not a claimed capability.
- **Payments/payouts** are a concept pending regulatory validation; do **not** say "escrow", do not name a payment gateway in UI.
- **Messaging:** simulate a chat UI; do **not** use any official messaging-app logos, trademarks or brand assets; real sending requires approved templates and opt-in (out of scope).
- **Calls:** the automated call is a simulated notification; keypad confirm = "pending compliance".
- **No competitor logos, screenshots or copy.** Do not scrape third-party sites. Do not use copyrighted images; use placeholders.
- **No PII:** fictional names only; no real phone numbers/emails.
- **Security hygiene:** no secrets in code; map style URL via env; no external calls beyond the map.
- **Tone:** no jokes in money/proof/dispute/expiry/error copy (D13).

---

## Appendix A — Research context (for understanding; do not render as claims)

Dated 13 Oct 2026 unless noted. These informed the design; verify before publishing anything externally.
- Chennai civic body removed 31 boards from metro pillars in June 2026 for missing permission/fees (DT Next).
- Chennai rules require licensee name, licence number and period on boards; licences are for 3 years (Media4Growth, 2023 gazette report).
- India OOH "trust deficit": inflated traffic data, delayed/shortened installs, multiple clients on one board, location substitution, fake/recycled proof (invidis, 11 Aug 2026).
- Indian marketplace observations (HoardSpace, Mera Hoardings, GoHoardings): price/reach login gating on one; sparse cards and dated images on another; refund/liability terms as described in §2.
- Reference patterns from AdQuick/Blip (US): holds with expiry, one contract across owners, creative deadlines tied to launch, explained availability states, stated approval times, proof-of-performance reports.
- Airbnb map research: too many pins hurt booking; tiered pins (priced pins + mini-pins) help (Airbnb Engineering).
- Payments (verify with a provider/legal before any real build): authorise-then-capture with auto-release exists on common gateways; refunds don't return gateway fees and GST on fees; platforms holding funds fall under RBI payment-aggregator rules.
- WhatsApp business messaging needs approved templates and opt-in; quick-reply buttons limited to three per template. Automated/AI voice calls in India are regulated (TRAI); treat as "pending compliance".

## Appendix B — Glossary
**Placement:** one board booked for a date range within a campaign. **Authorise vs capture:** reserve funds without charging vs actually charge. **Go-live:** the date the creative is installed and showing. **Start/End proof:** the two evidence checkpoints. **Review window:** time after end proof during which the advertiser may confirm or dispute. **Honest-limits panel:** the plain statement of what evidence does not prove. **Demo clock:** the simulated clock that drives all timers.
