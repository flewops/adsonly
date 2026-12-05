# adsonly backend (Rust)

One API for the web app (`app/`) and the phone app (`mobile-app/`). Rust, axum, sqlx on Postgres.

| Part | What | Where |
|---|---|---|
| Sign-in | **Keycloak** (OIDC, PKCE). Registration, passwords, Google login, email verification, password reset. The API only checks the access token. | `keycloak/adsonly-realm.json`, `src/auth.rs` |
| Database | Postgres 16, migrations in `migrations/` run at start | `src/store.rs` |
| Files | **RustFS** (S3-compatible): listing photos, artwork, proof photos | `src/services/storage.rs` |
| Search | Meilisearch, falls back to Postgres if it is down | `src/services/search.rs` |
| Cache / OTP | Redis | phone codes |
| Money | Stripe manual-capture holds. With no key it is simulated and says "Payment is not live yet" | `src/services/payments.rs` |
| Owner messages | Webhook to a messaging service (WhatsApp, calls). With none, logged only | `src/services/notify.rs` |

## The booking engine

`src/domain/` is a port of the web app's engine (`app/src/domain/`), with real inputs instead of a demo clock. It is pure code: no
database, no network. Every outside effect comes back as an `Effect` that the service saves in the same transaction
(`src/campaigns.rs`): notifications, payout rows, and an `outbox` row for anything that must call out (messages, card capture, release, refund).
A background worker (`src/worker.rs`) advances campaigns when their time comes (`campaigns.next_due_at`) and drains the outbox with retries.

Journey: **find → confirm → hold → prove → release.** A card hold is placed first; money is captured only when every owner on the campaign has said yes;
the rent is paid out in two halves against start and end proof; a 48-hour review window follows, with a dispute holding only that board's final half.

Differences from the web app's simulation, on purpose:

- **Proof photos are never "verified by analysis".** The server checks what it can: the photo's own time (within a day) and place (within 250 m of the board), read from EXIF.
  If either fails, the photo is rejected at once with a reason. Otherwise a person on our team decides the rest (whole board in frame, licence legible) at `POST /admin/placements/:pid/evidence/:eid/decide`.
- **Double booking is prevented** by a per-board advisory lock plus a check against other campaigns' holds and bookings.
- Start dates must leave time to confirm, make and install the artwork (`TOO_SOON`), and the licence must cover the whole run (`LICENCE_ENDS`).
- Owners who are not app users answer from a signed one-tap link (`/replies/:token`), sent by the messaging webhook.
- Payouts are **queued** in `payout_ledger` when released. Moving the money to owners is a manual or provider step (`POST /admin/payouts/:id/paid`); nothing here claims money reached an owner.

## Run it

```bash
cp .env.example .env     # optional: every value has a development default
scripts/dev.sh           # Postgres, Redis, Meilisearch, RustFS, Mailpit, Keycloak in Docker; the API on the host
```

Or everything in Docker: `docker compose up -d --build` (API on `:8090`).

| Service | URL |
|---|---|
| API | http://localhost:8090 (`/health`, `/ready`) |
| Keycloak | http://localhost:8180 (realm `adsonly`; admin console user `admin`) |
| Mailpit (verification emails) | http://localhost:8025 |
| RustFS console | http://localhost:9201 |

First sign-in as the realm's admin uses `ADSONLY_ADMIN_EMAIL` / `ADSONLY_ADMIN_PASSWORD` from `.env` (the password must be changed at first login).
**Change every secret in `.env` before real use**, and set `ENV=production`, `LINK_SECRET`, `KEYCLOAK_SSL_REQUIRED=external` (behind https), and `STRIPE_*`.

### Tests

```bash
cd backend && cargo test                  # 22 tests: pricing, dates, the whole state machine, signatures, links
python3 backend/tests/e2e_smoke.py        # 71 checks against the running local stack (resets the local dev DB)
```

## Sign-in from the apps

Both apps are public OIDC clients with PKCE (`adsonly-web`, `adsonly-mobile`). They send `Authorization: Bearer <access token>`.

- Issuer: `http://localhost:8180/realms/adsonly`; discovery at `/.well-known/openid-configuration`.
- Web: `keycloak-js` or any OIDC library, redirect URI `http://localhost:5190/*`.
- Phone: `expo-auth-session`, redirect `adsonly://...`.
- A user's roles (`advertiser`, `owner`, `admin`) come from the token's `realm_access.roles`. `PUT /users/me/role` adds the owner side; the app then refreshes its token.
- The first request with a valid token creates the user's profile row.

## API (all under `/api/v1`, JSON, camelCase, money in paise)

Public: `GET /boards`, `/boards/:id`, `/boards/:id/availability`, `/boards/:id/reviews`, `POST /pricing/quote`, `GET /config/product`, `GET /search`, `GET /media/boards/*`.
Account: `GET|PUT /users/me`, `PUT /users/me/role`, `GET /users/me/saved`, `PUT|DELETE /users/me/saved/:boardId`, `POST /auth/phone/send-otp|verify-otp`, `GET /notifications`, `POST /notifications/read`.
Advertiser: `POST|GET /campaigns`, `GET|PATCH /campaigns/:id`, `POST /campaigns/:id/authorise|cancel`, `POST|PUT|DELETE /campaigns/:id/placements[/:pid]`,
`POST .../placements/:pid/reserve|enquiry|cancel|drop|swap|accept-dates|artwork|confirm-delivery|dispute|review`, `GET /campaigns/:id/events`.
Owner: `GET|POST /owner/boards`, `PUT /owner/boards/:id`, blocks, photos, `GET /owner/work`, `POST /owner/placements/:pid/reply|artwork-review|evidence|offer-again|dispute/respond`, `GET /owner/stats|payouts`.
Admin: `/admin/stats|users|boards|proofs|disputes|payouts` and their actions.
Outside: `POST /webhooks/stripe`, `GET|POST /replies/:token`.

Errors are `{ "error": "plain words", "code": "UNAVAILABLE" }`: 404 not found, 409 wrong state or taken, 422 a rule failed (`TOO_SOON`, `LICENCE_ENDS`, `BAD_PERIOD`).

## Not done yet

- The web app is wired to this API and to Keycloak (`app/src/api/`, switched on by `VITE_API_URL`). The phone app (`mobile-app/src/api/`, switched on by `EXPO_PUBLIC_API_URL`, see `mobile-app/.env.example`) uses it the same way: sign-in through `expo-auth-session` with the `adsonly-mobile` client, tokens in the secure store, the same booking calls. Its booking, campaign, plan, checkout and profile screens go through `mobile-app/src/api/actions.ts`; it has no owner screens.
- A card form for Stripe holds (the API returns the client secret; no app collects card details yet).
- Owner payouts are a ledger, not transfers (Stripe Connect or bank payouts are a separate step).
- WhatsApp and call delivery need a provider behind `NOTIFY_WEBHOOK_URL`.
- Rate limiting is left to the reverse proxy.

## Payments (India and elsewhere)

One `Payments` trait (`src/services/payments.rs`), three providers chosen at start-up: **Razorpay** when `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set (rupee cards, UPI, netbanking), else **Stripe** when `STRIPE_SECRET_KEY` is set, else a simulation that says "Payment is not live yet". `GET /health` reports `paymentProvider`.

- Razorpay flow: `POST /campaigns/:id/authorise` makes an order with manual capture and returns `checkout` (`keyId`, `orderId`, `amount`); the payer authorises in Razorpay Checkout; Razorpay calls `POST /webhooks/razorpay` (`payment.authorized`, signed with `RAZORPAY_WEBHOOK_SECRET`); the backend reads the order back from Razorpay to find the campaign, records the hold, and captures the payment only when every owner has said yes.
- Limits: Razorpay refunds an uncaptured authorisation after its own window (5 days unless your account is set otherwise), and UPI does not support authorise-then-capture, so a long wait for an owner can end in a release. Check your Razorpay account settings before going live.
- Other Indian providers (Cashfree, PayU, PhonePe) can be added as another `impl Payments`; none is added yet.
- The web app opens Razorpay Checkout (`app/src/api/razorpay.ts`) after `authorise`, then waits for the webhook to record the hold. Not yet run against a real Razorpay account. The phone app opens `GET /pay/razorpay?order=…` (a small page the API serves) in the system browser, which runs Razorpay Checkout and returns to the app through `adsonly://pay?status=paid|failed|cancelled`; that avoids a native Razorpay module. Stripe still shows "Card payments need the card form" on both apps.

**Payments are off by default.** `PAYMENTS_ENABLED=false` makes the API ignore every provider key: a booking request is recorded, no payment page or card step is shown, and no money moves. Set `PAYMENTS_ENABLED=true` in the API, `VITE_PAYMENTS=true` in `app/` and `EXPO_PUBLIC_PAYMENTS=true` in `mobile-app/` together when the payment stage is ready.

## Sign-in look

The Keycloak sign-in, sign-up and reset pages use the `adsonly` login theme in `keycloak/themes/adsonly/login/` (built on Keycloak's own `keycloak` theme: `theme.properties`, `resources/css/adsonly.css`, `resources/img/`, `messages/messages_en.properties`). Split layout: a street photograph with "Money follows proof." on the left, the form on the right; near-black pill buttons and no accent colour; light and dark follow the browser; under 900 px the photo is dropped. It is mounted into the Keycloak container by `docker-compose.yml` and set as the realm's `loginTheme` in `keycloak/adsonly-realm.json`; an already-imported realm needs `kcadm.sh update realms/adsonly -s loginTheme=adsonly` once. Not themed yet: the account console, the admin console and emails.

## Places (Ola Maps)

Adding a board uses the Ola Maps places API (search, place details, reverse lookup) through `app/src/components/map/PlacePicker.tsx`, with `VITE_OLA_MAPS_API_KEY` in `app/.env.local`. Map tiles stay CARTO. It is a browser key, so restrict it to your domains in the Ola console. With no key the owner gets plain coordinate fields. The phone app has no owner screens, so it does not use it.

## Sign-in, mobile number and Google

- **Mobile number: a Keycloak required action.** `adsonly-phone` ("Confirm your mobile number", source in `keycloak/extension`, page `adsonly-phone.ftl`) asks for a number, texts a code through Message Central (`MESSAGE_CENTRAL_*`, read by the Keycloak container) and stores the number as `phone_number` with `phone_verified=true`. A number already confirmed on another account is refused. Both attributes are admin-editable only and reach the API as the token claims `phone_number` and `phone_number_verified`; the API stores them and never handles a code. It runs for every account without a confirmed number (new sign-ups, Google sign-ins, older accounts) and never for admins, right after the account-type step. With no SMS keys in development the code is always `0000` and the page says so; in production with no keys the step refuses rather than pretend. `REQUIRE_PHONE_VERIFIED=false` switches the step off (`configure.py` reads it); the API also refuses booking and listing for an unconfirmed number while it is true.
- **Google.** Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (see `.env.example` for the redirect URI to register) and run `scripts/dev.sh`; the sign-in page then shows a Google button. Without them the button is removed. Only the redirect to Google is tested here; a full Google login needs your real credentials.

## Audience figures from map data

`services/analytics.rs` replaces the typed-in sample figures. For each board it reads OpenStreetMap through the Overpass API (free, no key): the class and lanes of the road it faces, and counts of shops, eateries, transit stops, offices, schools, hospitals and buildings around it. From those it models a daily count of people passing, an on-foot share, an hourly shape, the "good for" tags and the road type. The result is shown as an estimate with its source, month and the inputs. Age and gender are not shown: no free source has them per board. The constants (vehicles per road class, people per vehicle, weights per place) are assumptions of this model and are in that file's `vehicles`, `model` and `curve`.

A background task works through boards that have no figures (or older than 45 days), one at a time. The public Overpass service is shared and can take 30 seconds or more per board, so the first pass over 95 boards takes about an hour; a board that fails keeps its old figures and is retried at the next start. New owner boards are analysed when they are added. `POST /admin/boards/:id/analyse` redoes one. Set `ANALYTICS=false` to switch it off or `OVERPASS_URL` to use your own Overpass server.

## Place search

The find page searches places with the Ola Maps places API (`app/src/api/places.ts`): choosing one shows boards within 3 km of it, nearest first, and keeps the place in the link.

## Clean local data

`python3 scripts/reset_dev_data.py` (local only) removes every test account and what they made (campaigns, test boards) from Keycloak and the database, keeps `admin@adsonly.local` and your own sign-in (`KEEP_EMAILS`), and makes two ready accounts with the mobile number already confirmed: `advertiser@adsonly.test` and `owner@adsonly.test` (password `Adsonly-Demo-1`). The owner gets four of the sample boards, so owner requests can be tried. The sample listings keep their placeholder owners, licences and photos; only the audience figures and nearby places come from map data.

## Account types, chat and company search

- **Sign-up** asks only for a username, email and password. Straight after, Keycloak's own **required action** `adsonly-onboarding` ("What brings you to Adsonly?", source in `keycloak/extension`, page in `keycloak/themes/adsonly/login/adsonly-onboarding.ftl`) asks what the account is for: **advertiser** (books boards) or **owner** (lists them), the person's name, and for owners the **adspace company** (required, searchable). The answer becomes the realm role `advertiser` or `owner` (nobody has one by default; people cannot edit roles in the account console), the company is the `company_name` attribute (admin-editable only), and both reach the API as token claims (`realm_access.roles`, `company_name`). The API holds no onboarding logic: `auth.rs` reads the role from the token. The action runs for every account without a side (new sign-ups, Google sign-ins, accounts made by hand) and never for `admin`. A mobile number is then confirmed by code in the apps (`REQUIRE_PHONE_VERIFIED`). `scripts/dev.sh` builds the extension jar into `keycloak/providers` (needs `mvn`, or Docker) and `keycloak/configure.py` registers the action.
- **Two separate experiences.** Advertisers get the marketplace, campaigns and saved boards, and are refused the owner area; owners get only their overview, boards, proofs, earnings and messages, and are sent away from the marketplace (web `AdvertiserOnly`, `RequireSignIn role="owner"`; the API checks the role too).
- **Chat** (`routes/chat.rs`, tables `conversations` and `messages`): an advertiser starts one thread per board from the board page (`POST /chat/conversations`), both sides read and write it (`GET|POST /chat/conversations/:id/messages`), unread counts and a bell notification reach the other person. It polls every few seconds; it is not a live socket. Only boards whose owner has an account can be messaged: the 95 sample boards have no owner account except the four `scripts/reset_dev_data.py` gives the demo owner. No filtering of contact details or abuse reporting yet.
- **Company search.** `boards[].ownerCompany` is read from the owner's account; the find page suggests companies and matches them, `GET /boards?q=` matches them in the database, and the search index includes them.
