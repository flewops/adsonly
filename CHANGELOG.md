# Changelog

All notable changes to Adsonly. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- **Mobile number as a Keycloak required action** (`adsonly-phone`): a code is texted through Message Central and the confirmed number is stored on the account and sent to the apps as token claims (`phone_number`, `phone_number_verified`). A number confirmed on another account is refused. `REQUIRE_PHONE_VERIFIED=false` switches it off.
- `scripts/check-prereqs.sh`, run by `start.sh` and `scripts/dev.sh`: reports missing tools (Docker, Rust, Node, Python) before anything starts, and finds `cargo` installed by rustup.
- Browser tests for the phone step, accounts that already exist (`existing-account.mjs`) and the add-a-board location (`board-location.mjs`).

### Changed
- `start.sh` creates `app/.env.local` from the example when it is missing. Without it the web app silently ran on its built-in simulation (no sign-in, "saved on this device").
- "Use my location" (and typed coordinates) on the add-a-board form now fills the area, the same as dragging the pin.

### Removed
- The in-app mobile-number screens (web and phone) and the API's `/auth/phone/*` endpoints and SMS settings; Keycloak does this now.

## [0.1.0] - 2026-12-05

First version in this repository: one backend shared by the web app and the phone app.

### Added
- **Backend** (Rust, axum, sqlx, Postgres): boards, bookings, campaigns, owner tools, proof photos, notifications, saved boards, admin routes. The booking engine is pure code; outside effects go through a transactional outbox with a background worker.
- **Sign-in with Keycloak** (realm `adsonly`, PKCE): email verification, password reset, optional Google sign-in, an `adsonly` login theme matching the product.
- **Account types.** Sign-up asks only for a username, email and password. A Keycloak required action (`keycloak/extension`) then asks whether the account advertises or lists adspace and grants the realm role `advertiser` or `owner`, with the company name for owners. The choice is final. Accounts that already exist are asked at their next sign-in; admins never are.
- **Separate experiences** for advertisers and owners, on web and in the API.
- **Chat** between an advertiser and a board's owner, with unread counts and notifications.
- **Search by owner company**, alongside board name and area; place search through Ola Maps.
- **Audience analytics** modelled from OpenStreetMap places around each board, shown as estimates with a source and month.
- **Mobile number confirmation** by code (Message Central; the code is `0000` in development).
- **Payments behind one interface** (simulated, Razorpay, Stripe), off by default with `PAYMENTS_ENABLED`; no screen claims money moved while it is off.
- **Web app** wired to the API and Keycloak (`VITE_API_URL`), with the built-in simulation kept when no API is set.
- **Phone app** wired to the same API and Keycloak (`EXPO_PUBLIC_API_URL`).
- **Real-browser tests** in `e2e/` (sign-up and onboarding, existing accounts, booking, chat, search and analytics, Google redirect) and unit tests across the backend, web app and Keycloak extension.
- `start.sh`, `scripts/dev.sh` and `scripts/reset_dev_data.py` for running and cleaning the local stack; `docker-compose.yml` for the supporting services.

### Changed
- The product is named **Adsonly** everywhere.
- Roles other than `admin` come from Keycloak realm roles, not from the app.

### Removed
- The in-app onboarding screens and the `/users/me/onboard` and `/users/me/role` endpoints, replaced by the Keycloak required action.

[Unreleased]: https://github.com/flewops/adsonly/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/flewops/adsonly/releases/tag/v0.1.0
