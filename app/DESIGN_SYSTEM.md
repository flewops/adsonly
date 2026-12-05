# DESIGN_SYSTEM.md — Daylight

The visual system for Adsonly (reset 2026-10-30; it replaces the charcoal-and-amber "Dusk" look, whose component notes below still describe the structure). Source of truth in code: `src/styles/tokens.css` (tokens) and `src/styles/system.css` (shared components). Live reference: `/system` (internal, not in navigation). Derived from Lamar's ad marketplace, AdSpot (mobile), a real-estate dashboard, and Mapbox's Light 2D and Dark 2D themes: photo-led, airy, near-black pill buttons, one deep-green accent, a quiet monochrome map.

## Principles
1. **Photo first, quiet chrome.** The board photograph carries the screen. Surfaces are white on a pale canvas; one accent (deep green) marks what is selected, available or discounted. Prices are bold ink, not tinted.
2. **The map is monochrome.** Pale land and water in light, deep charcoal in dark, thin white or grey streets, soft labels, no colour. Chrome floats over it as white (or dark) panels with a hairline border.
3. **Status is never colour alone.** Availability is a ring shape plus a label: solid, dashed, hollow. Warnings and errors carry an icon and words.
4. **Light is primary; dark is a twin.** Same roles on a charcoal canvas, green lifted to `#3ecf8e`.
5. **Calm motion.** 150 to 400 ms, strong ease-out, transform and opacity only. Hover never moves a pin's target.

## Tokens (roles, not hex)
| Role | Light (primary) | Dark | Use |
|---|---|---|---|
| `--bg` | #f4f5f4 | #0e0f10 | app canvas |
| `--bg-soft` | #eceeed | #141516 | recessed rows |
| `--surface` / `--surface-2` | #fff / #f1f3f2 | #1a1b1d / #242628 | panels, cards / controls, hover |
| `--ink`, `--ink-2`, `--ink-3` | #121413, #3a3e3c, #636a67 | #f1f3f2, #cfd3d1, #9aa19e | text; ink-3 is secondary and passes 4.5:1 |
| `--line`, `--line-2`, `--line-3` | ink 8%, 14%, 32% | white 7%, 12%, 28% | hairlines, borders, strong borders |
| `--accent`, `--accent-ink` | #0f7a4f on #fff | #3ecf8e on #05241a | selected ring, discount, count label, availability |
| `--accent-soft`, `--accent-line` | green 10%, 40% | green 12%, 42% | selected rows, outlines |
| `--money` | #121413 | #f1f3f2 | price text (ink; bold, not coloured) |
| `--ok` `--warn` `--danger` `--info` | green, orange, red, blue | lifted twins | status, always with icon and label |
| `--map-*` | land #f1f2f1, water #dfe6ea, road #fff | land #15171a, water #0d0f11, road #24272b | schematic fallback; tile style in `mapStyle.ts` |

Type: Geist variable (one family; Geist Mono only for IDs and licence numbers via `.mono`). Weights 400, 500, 600 only. Body 16/24, tracking 0; tracking tightens from -0.01em (19 px) to -0.035em (56 px) and loosens to +0.04em at 12 px. Prices and figures use `.tabular`. Roles `.t-display .t-large .t-title1 .t-title2 .t-title3 .t-callout .t-foot .t-cap`. Space on a 4 px grid (`--s1`..`--s20`). Radius: 8, 12 (controls), 16, 20 (panels), 24, pill. Shadow: `--sh-1..3` deep and diffuse plus a 1 px top highlight.

## Components
- **Map-first layout** (`map-first.css`): the map fills the page; there is no navigation bar. Search, Filters, round glass buttons (saved, campaigns, theme), the list and the detail panel float over it on one glass material. Other pages get only a corner theme button.
- **List row** `.row`: a 76 px picture, title, place and footfall, price and availability, a heart. A hairline between rows, no card, no border. Hover and selected add a soft tint.
- **Filters popover:** crowd chips (IT corridor, Colleges, Retail, Hospitals, Highway, Residential), format, lit only, bookable now only.
- **Phone (under 900 px):** the list becomes a bottom sheet on the map, the detail panel a bottom card.
- **Search bar** `.pill`: three segments (Where, When, Budget), amber go button, amber outline while a segment is open.
- **Pins** `.pin`: round glyph (billboard) or price pill, 1.5 px ring. Solid amber ring = bookable now, dashed = owner confirms, hollow grey = enquiry only. Hover adds a soft amber halo; selected fills amber.
- **Cluster** `.cluster`: grey disc with a count; pressing zooms to its boards. Selected and saved boards never join a cluster.
- **Pin card** `.pin-card`: gold-outlined card that follows a hovered pin: name pill, tag, place, two figures, arrow. Never takes the pointer.
- **Detail panel** `.panel`: floats top right of the map. Title and place, close button, tabs (Overview, Around, Specs), scrolling body, sticky footer with save and the primary action.
- **Tabs** `.tabs .tab`: amber underline grows from the centre.
- **Key/value list** `.kv`: bright label, dim value, hairline rows. Money values use `--money`.
- **Usage chart** `.usage`: 24 amber bars on striped columns, busiest window at full strength, a "now" flag for the demo clock's hour.
- **Tag** `.tag`, **chips** `.chip`, **buttons** `.btn-primary` (amber), `.btn-ghost`, **switch**, **checkbox**.

## Depth and space (2026-10-28)
- Flat and quiet: opaque surfaces, a hairline border, one soft shadow token (`--sh-float`). No blur over the live map (costly, muddies streets). Shadows are never stacked.
- Generous space is the luxury: 24 px between floating pieces, 32 px panel padding, 64 px search bar, 84 px row picture.
- Map chips show only the price. Availability labels (bookable now, owner confirms) are not shown while browsing.
- Map performance: chips follow the map in the DOM on every frame (no React render); clusters regroup when movement settles.

## Luxe pass (2026-10-28)
- The main action is ink (white on dark, black on light), never a colour. Amber is rare: the selected pin, the busiest hour, a saved heart.
- Hierarchy: a 36 px semibold title, one quiet line under it, then rows. Weights stop at 600. Secondary text is 14 px in the muted ink.
- Tabs are a segmented control. Filter chips are ink pills and the crowd filter allows several at once.
- Panels: list 456 px, detail 448 px, 40 px inner padding, 24 px radius and up, hairline plus one soft shadow.
- Source: `src/styles/luxe.css`, loaded last.

## Rules
- Use tokens, never raw hex, except the drawn board scenes in `boardScene.ts`.
- Price text is `--money` (ink). Green fill is `--accent` with `--accent-ink` text. Older notes above that say "amber" now mean the green accent.
- One pricing function; no money maths in components.
- Honesty rules in `CLAUDE.md` still apply: estimates carry a source and month; no screen claims money moved.

## Type, spacing and alignment: the Gamma system (2026-11-01)

Source: https://styles.refero.design/style/4782832c-1c23-4fe3-997c-2a08d7b6c5d1 (Gamma). This replaces the Geist type values above; colours and radii are unchanged (vermilion accent, Daylight surfaces).

- **Family:** Inter (`@fontsource-variable/inter`) stands in for Gamma Sans Display, which is not public. Geist Mono stays for IDs only. Weights 300 (oversized titles, `.t-display`), 400 (body, metadata, nav links), 600 (short labels, buttons, titles).
- **Scale (size, line height, letter spacing in px):** 12 / 1.43 / 0.02, 14 / 1.43 / 0.01, 16 / 1.5 / 0, 18 / 1.33 / 0, 20 / 1.33 / -0.005, 24 / 1.25 / -0.01, 32 / 1.2 / -0.01, 40 / 1.17 / -0.02, 48 / 1.15 / -0.02, 72 / 1.15 / -0.05. Tokens: `--fs-*`, `--lh-NN`, `--tr-NN` in `tokens.css`. Every `font-size` in the stylesheets is one of these sizes and carries its line height and tracking; do not add other sizes.
- **Token mapping:** caption 12, footnote and sub 14, callout and body 16, title3 20, title2 24, title1 32, large 40, display 48.
- **Spacing (4px base):** 4, 8, 12, 16, 20, 24, 32, 40, 52, 88, 104. `--s12` is 52, `--s16` 88, `--s20` 104. Raw px in padding, margin and gap snap to this scale; 1 to 3px hairlines are the only exception. Section gap 40 to 88, card padding 20 to 24, element gap 4 to 8.
- **Alignment:** content max width 1200px (`--page-w`, wider only on 2K and 4K screens), centred. Body text and metadata are left-aligned, never centred; empty states are left-aligned. Section headers sit left with their action on the right.
- **Weights in use:** at most two per screen. 500 was folded into 400, or into 600 for buttons and chips.
- A backup of the files before this pass is in `C:\Arun\Projects\Adsonly-backup-before-gamma`.

## Polish: 4pt grid and UX laws (2026-11-01)

The shadcn/ui redesign was reverted (a copy of it is in `C:\Arun\Projects\Adsonly-shadcn-attempt`); the design is the Daylight look on the Gamma type scale, now tightened:

- **4pt grid:** every padding, margin, gap, width and height is a multiple of 4 (hairlines of 1 to 2px excepted; absolute offsets inside icons are optical). Every text line height is a multiple of 4px (12/16, 14/20, 16/24, 18/24, 20/28, 24/32, 32/40, 40/48, 48/56, 72/80); letter spacing stays as in the Gamma table.
- **Fitts:** on touch screens every control is at least 44 x 44 (`@media (pointer: coarse)`). Primary actions stay full-width in cards.
- **Doherty:** nothing interactive animates for more than 240ms (`--t-slow` 240ms).
- **Zeigarnik and goal gradient:** the active step in the booking and add-a-board wizards says "Step n of N".
- **Visibility of system status and error prevention:** when Continue is off, the reason sits beside it (`.wz-hint`): "Choose yes or no to continue", "Choose when you will send the design", "Choose who does the labour to continue".
- **Jakob:** "Cancel request" is a red-text ghost button (`.btn-ghost.is-danger`); destructive actions keep at least 12px from their neighbours (proximity).
- **Von Restorff:** one filled primary action per view or card; everything else is ghost.
