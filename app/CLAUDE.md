# CLAUDE.md — Adsonly

Read this file and `PRODUCT_SPEC.md` before any change. Where they conflict, this file wins (spec §0.3, rank 2), except for the D-items in spec §5.1, which stay fixed unless the user changes them.

## Status: frontend-only portfolio product, built to production standard

- Purpose: land a job at a top company. Output is polished screens and short clips (6 to 12 s, one device, no cuts) for a portfolio. Flows and decisions are in `UX_FLOWS.md`, which extends the spec; where they conflict, `UX_FLOWS.md` wins once the user approves it.
- A real backend now exists in `../backend` (Rust, Keycloak sign-in, RustFS storage; see `../backend/README.md`), and the product is named **Adsonly**. The screens here still run on the built-in simulation until they are pointed at the API. Build every screen, state and flow to production standard: code quality, UX, polish, accessibility, performance, error and empty states.
- Do not call the project a demo or prototype in UI copy, file names, comments, commit messages or reports. No "Demo data" chips.
- Services (payment, messaging, call, evidence) stay behind the interfaces in spec §13.1 and are simulated in the browser.
- Honesty rules (spec §18) still apply, adjusted by the user on 2026-10-26: audience and area figures (population, footfall, nearby places) are allowed as estimates when shown with a source line and a month, never presented as measured. No invented metrics, testimonials, owners or real-business claims. No screen may claim money moved, a licence was checked by an authority, or a photo was verified by analysis; use a short plain notice such as "Payment is not live yet" where a service has no provider.
- Seed data is placeholder content in `src/data/`.
- Names that exist only for development (`/demo`, the demo clock, scenarios) are internal tooling. Keep them out of user-facing navigation.

## Design system

The visual system is **Daylight** (2026-10-30), replacing Dusk: photo-led, pale canvas with white surfaces, near-black pill buttons, one deep-green accent, a monochrome map (Mapbox Light 2D and Dark 2D look, built in MapLibre). Light is primary, with a dark twin. Read `DESIGN_SYSTEM.md`; tokens are in `src/styles/tokens.css`, components in `src/styles/system.css`, live reference at `/system`. Use tokens, never raw hex. Prices are bold ink; green is the accent and also the success status.

## Skills used on this project

Apply these in every session. Each skill is installed globally; invoke it with the Skill tool when its trigger applies.

| Skill | When | What it governs here |
|---|---|---|
| `karpathy-guidelines` | Every code change | Surface assumptions, minimum code, surgical edits, a verifiable success check per step. |
| `ponytail` | Every coding task | Smallest complete change. Reuse before writing. One small test for new non-trivial logic (money, state machines, parsers). Default level: full. |
| `ui-ux-pro-max` | Designing or reviewing any page or component | Layout, typography, colour, interaction, responsive behaviour, accessibility. |
| `apple-design` | Designing or reviewing screens, especially mobile (M-01..M-11) | Apple HIG compliance, navigation, sheets, dark mode, touch targets, design-craft critique. |
| `web-design-guidelines` | Before reporting any UI phase done | Audit of the UI code against web interface guidelines. Fix findings or list them. |
| `caveman` | Chat replies in this project | Terse replies, answer first. Does not apply to files, comments, commits or docs, which stay in plain prose. |

Workflow per UI phase: design with `ui-ux-pro-max` and `apple-design`, build with `karpathy-guidelines` and `ponytail`, then audit with `web-design-guidelines` before the phase report.

## Working rules

- One phase at a time (spec §16). Report after each: Done / Remaining / Assumptions / Risks / Next.
- Typecheck, tests and a real-browser check must pass before any "done". Do not claim a screen works unless it was opened and exercised.
- One pricing function (`priceBreakdown`). No money maths in components.
- Do not change D-items silently. Propose a change with reasons and stop.
- New code must not change behaviour that already works. Re-run the tests and re-check neighbouring screens before reporting.
- Run the dev server (`npm run dev`, port 5190) yourself and keep it running. Do not ask the user to run commands.
- Ask the user one question at a time, only when a choice changes the story or is hard to undo.
