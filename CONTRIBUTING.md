# Contributing

## Before you start

- Run the stack with `./start.sh` and read [README.md](README.md). The backend is documented in [backend/README.md](backend/README.md); the web app's rules are in [app/CLAUDE.md](app/CLAUDE.md) and [app/HANDOFF.md](app/HANDOFF.md).
- The product name is **Adsonly**. Do not reintroduce the old name in code, copy or docs.

## Rules that matter

- **Be honest in the interface.** No screen may say money moved, a licence was checked by an authority, or a photo was verified by analysis unless that really happened. Audience figures are estimates and say so.
- **No secrets in the repository.** Keys go in `.env` or `app/.env.local` (both ignored). Add new settings to `.env.example` with a safe default.
- **Do not copy real company brands or invented metrics** into sample data.
- **One pricing function** (`priceBreakdown` on the web, `domain/pricing.rs` in the API). No money maths in components.
- **Account type is final.** The `advertiser` and `owner` roles come from Keycloak's onboarding action; do not add a way to switch in the apps.

## Making a change

1. Branch from `main`.
2. Keep the change small and focused; reuse what exists before writing something new.
3. Add a test for new logic (money, state machines, parsers, rules). For a user-facing flow, add or update a script in `e2e/`.
4. Run the checks below and make sure they pass.
5. Describe what changed and why in the pull request, and add a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md).

## Checks

```bash
cd backend && cargo test && cargo clippy
cd app && npm test && npx tsc --noEmit && npm run build
cd mobile-app && npx tsc --noEmit
cd keycloak/extension && mvn test
```

Browser tests (`e2e/`) need the stack running; see [e2e/README.md](e2e/README.md).

## Database changes

Add a new numbered file in `backend/migrations/`; never edit one that has been applied. Migrations run when the API starts.

## Keycloak changes

Realm settings that an import cannot change once the realm exists go in `keycloak/configure.py` (safe to run again). The login theme is `keycloak/themes/adsonly`; the onboarding step is `keycloak/extension` plus `adsonly-onboarding.ftl` in the theme.
