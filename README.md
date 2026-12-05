# Adsonly

A marketplace for out-of-home advertising. Advertisers find billboards, walls and vehicles, book them and pay against proof. Owners list their adspace, confirm requests and get paid when the photo proof is in. The launch market is Chennai.

> **Money follows proof.** A booking is held first, released to the owner in two halves against start and end proof, and a dispute holds only the board it concerns.

This repository holds the whole product: one shared backend, a web app and a phone app.

| Folder | What it is | Docs |
|---|---|---|
| [`backend/`](backend) | Rust API (axum, sqlx, Postgres) used by both apps: booking engine, chat, search, payments, audience analytics | [backend/README.md](backend/README.md) |
| [`app/`](app) | Web app (React, Vite, MapLibre) | [app/HANDOFF.md](app/HANDOFF.md), [app/DESIGN_SYSTEM.md](app/DESIGN_SYSTEM.md) |
| [`mobile-app/`](mobile-app) | Phone app (React Native, Expo) | [mobile-app/.env.example](mobile-app/.env.example) |
| [`keycloak/`](keycloak) | Sign-in: realm, the `adsonly` login theme, `configure.py` and the onboarding extension | [keycloak/](keycloak) |
| [`e2e/`](e2e) | Real-browser tests (Playwright) | [e2e/README.md](e2e/README.md) |
| [`videos/`](videos) | Remotion clips for the product story | [videos/README.md](videos/README.md) |
| [`scripts/`](scripts) | `dev.sh` (start everything), `reset_dev_data.py` (clean local data and demo accounts) | |

## How it fits together

```
 web app (React) ─┐                         ┌─ Postgres   bookings, boards, chat, users
                  ├─ HTTPS ─▶ Rust API ─────┼─ Redis      phone codes
 phone app (Expo) ┘     ▲                   ├─ Meilisearch  board search (Postgres fallback)
                        │ token (RS256)     └─ RustFS     photos, artwork, proof (S3-compatible)
                    Keycloak  ◀── sign-in, roles, Google, email
```

- **Sign-in is Keycloak.** Sign-up asks for a username, email and password. Two Keycloak *required actions* (`keycloak/extension`) follow: "What brings you to Adsonly?" grants the realm role `advertiser` or `owner` (final), then "Confirm your mobile number" texts a code and stores the confirmed number. The API only validates the token and reads the role, company and confirmed number from it; it never handles a code.
- **Two separate experiences.** Advertisers get the marketplace, campaigns, saved boards and messages. Owners get an overview, their boards, proof photos, earnings and messages, and never see other owners' listings.
- **Chat.** An advertiser can message the owner of a board; each advertiser and board pair has one thread. Boards are also searchable by the owner's company name.
- **Payments are off by default** (`PAYMENTS_ENABLED=false`): requests are recorded, nothing moves money and no screen says it did. Razorpay (India) and Stripe sit behind one interface for when it is switched on.
- **Audience figures are estimates**, modelled from OpenStreetMap places around each board, shown with their source and month. There is no age or gender data.
- **Places** (search by address or area) use the Ola Maps API; map tiles are CARTO.

## Run it locally

You need **Docker** (running), **Rust** (stable, from https://rustup.rs), **Node 20+** and **Python 3**. Maven builds the Keycloak extension, or Docker does if Maven is missing. `./start.sh` checks all of this first and tells you what to install.

```bash
cp .env.example .env            # optional: every value has a development default
cp app/.env.example app/.env.local   # point the web app at the API and Keycloak
./start.sh                      # Docker services, the API and the web app
```

| | |
|---|---|
| Web app | http://localhost:5190 |
| API | http://localhost:8090 |
| Sign-in (Keycloak) | http://localhost:8180 |
| Mail (verification emails) | http://localhost:8025 |
| Storage console | http://localhost:9201 |

`./start.sh stop` also stops the Docker services. If another program already uses port 8180, set `KEYCLOAK_PORT` (for example `KEYCLOAK_PORT=8181 scripts/dev.sh`) and point `VITE_KEYCLOAK_URL` at it.

**Demo accounts** (local only, created by `scripts/reset_dev_data.py`; password `Adsonly-Demo-1`):

- `advertiser@adsonly.test`, an advertiser
- `owner@adsonly.test`, an owner (company "Chennai Signage Co", owns four sample boards)

Sample boards in `backend/seed/boards.json` are placeholder content. Set `SEED_BOARDS=false` to start with none.

The phone app is in [`mobile-app/`](mobile-app): `npm install --legacy-peer-deps`, set `EXPO_PUBLIC_API_URL` (see its `.env.example`), then `npx expo prebuild` and `npx expo run:android`.

## Configuration

Everything is an environment variable with a development default; see [`.env.example`](.env.example). The ones you will touch first:

| Variable | Purpose |
|---|---|
| `PAYMENTS_ENABLED` | Turn payments on. Off means requests only. |
| `RAZORPAY_*`, `STRIPE_*` | Payment provider keys |
| `REQUIRE_PHONE_VERIFIED` | Make people confirm a mobile number by code before booking or listing (`false` switches the step off) |
| `MESSAGE_CENTRAL_*` | SMS provider for those codes, used by Keycloak (in development the code is `0000`) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Turn on Google sign-in (your own OAuth client) |
| `VITE_OLA_MAPS_API_KEY` (in `app/.env.local`) | Place search |
| `LINK_SECRET`, `KEYCLOAK_*`, `*_PASSWORD` | Change all of these before any real deployment |

## Tests

```bash
cd backend && cargo test                      # booking engine, pricing, phone parsing
cd app && npm test && npx tsc --noEmit        # web app unit tests and types
cd mobile-app && npx tsc --noEmit             # phone app types
cd keycloak/extension && mvn test             # onboarding rules
cd e2e && npm install && node signup-onboarding.mjs   # real-browser flows, see e2e/README.md
```

The browser tests need the stack from `./start.sh` running. They cover sign-up and onboarding, booking from request to confirmation, chat, company search and the audience panel.

## Known gaps

- The phone app has no chat or owner screens yet.
- Chat polls every few seconds; there is no socket, and no abuse controls yet.
- Real Google sign-in and real SMS have not been run against live credentials.
- Most sample boards have no owner account, so they cannot be messaged.

See [CHANGELOG.md](CHANGELOG.md) for what changed and when, and [CONTRIBUTING.md](CONTRIBUTING.md) before sending a change.
