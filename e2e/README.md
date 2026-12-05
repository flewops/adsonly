# End-to-end checks

Real browser runs against the local stack (`./start.sh` first). Each prints PASS or FAIL lines and exits non-zero on a failure.

```bash
cd e2e && npm install && npx playwright install chromium
python3 ../scripts/reset_dev_data.py   # the two demo accounts the booking and chat checks use
node signup-onboarding.mjs   # sign-up with username, email, password; Keycloak's "what brings you" step (final, grants a role) and "confirm your mobile number" step; email link; role walls
node existing-account.mjs    # an account with no side is asked at its next sign-in; an admin is not
node booking.mjs             # advertiser asks for a board, its owner confirms, the advertiser sees it
node chat.mjs                # find an owner by company, message about a board, the owner answers
node board-location.mjs      # owner's add-a-board form: Use my location moves the pin and fills the area
node search-analytics.mjs    # Ola place search on the find page, and the audience panel built from map data
node google.mjs              # the Google button (throwaway Google settings, removed after)
node kc-shots.mjs            # screenshots of the sign-in pages into ./shots
```

`booking.mjs` and `chat.mjs` sign in as `advertiser@adsonly.test` and `owner@adsonly.test` (password `Adsonly-Demo-1`). `signup-onboarding.mjs`
makes throwaway accounts (`advertiser…@adsonly.test`, `owner…@adsonly.test`); run `python3 ../scripts/reset_dev_data.py` afterwards to clear them,
along with any bookings and messages. They need the Keycloak admin login from `.env` (defaults to the dev one) and, for the search test,
`VITE_OLA_MAPS_API_KEY` in `app/.env.local`. Set `CHROMIUM_PATH` to use a browser you already have.
Real Google sign-in is not covered: it needs your own Google OAuth client (see `.env.example`).

Set `KC_PORT` when Keycloak is not on 8180 (for example `KC_PORT=8181 node signup-onboarding.mjs`).
