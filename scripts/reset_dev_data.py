#!/usr/bin/env python3
"""
Local development only. Clears everything tests and experiments left behind and sets up a small, tidy starting point:

  - deletes every test account (@test.local, @adsonly.test, e2e-, signup-) from Keycloak and the database, with their
    campaigns, saved boards, notifications and any board they added
  - keeps the admin account and your own sign-in (KEEP_EMAILS, comma separated, default admin@adsonly.local)
  - creates two ready-to-use accounts, with the mobile number already confirmed:
        advertiser@adsonly.test   and   owner@adsonly.test    (password printed at the end)
  - makes the owner account the owner of four listed boards, so the owner pages and booking requests have something real to work on

It never touches the 95 sample listings other than setting those four owners. Run:  python3 scripts/reset_dev_data.py
"""
import json
import os
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request

KC = os.environ.get("KEYCLOAK_URL", "http://localhost:8180").rstrip("/")
REALM = os.environ.get("KEYCLOAK_REALM", "adsonly")
ADMIN = os.environ.get("KEYCLOAK_ADMIN", "admin")
ADMIN_PW = os.environ.get("KEYCLOAK_ADMIN_PASSWORD", "change-me-keycloak")
KEEP = {e.strip().lower() for e in os.environ.get("KEEP_EMAILS", "admin@adsonly.local").split(",") if e.strip()}
PASSWORD = os.environ.get("DEMO_PASSWORD", "Adsonly-Demo-1")
OWNED_BOARDS = ["BRD-001", "BRD-002", "BRD-003", "BRD-004"]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def call(method, path, body=None, token=None, form=None):
    data, headers = None, {}
    if form is not None:
        data = urllib.parse.urlencode(form).encode(); headers["Content-Type"] = "application/x-www-form-urlencoded"
    elif body is not None:
        data = json.dumps(body).encode(); headers["Content-Type"] = "application/json"
    if token: headers["Authorization"] = f"Bearer {token}"
    try:
        with urllib.request.urlopen(urllib.request.Request(KC + path, data=data, method=method, headers=headers), timeout=30) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read()
        try: return e.code, json.loads(raw)
        except Exception: return e.code, raw.decode(errors="replace")


def sql(q):
    out = subprocess.run(["docker", "compose", "exec", "-T", "postgres", "psql", "-U", "adsonly", "-d", "adsonly", "-At", "-c", q], cwd=ROOT, capture_output=True, text=True)
    if out.returncode != 0: sys.exit(f"database: {out.stderr.strip()}")
    return out.stdout.strip()


def is_test(email):
    e = email.lower()
    return e not in KEEP and (e.endswith("@test.local") or e.endswith("@adsonly.test") or e.startswith(("e2e-", "signup-")))


def main():
    st, t = call("POST", "/realms/master/protocol/openid-connect/token", form={"grant_type": "password", "client_id": "admin-cli", "username": ADMIN, "password": ADMIN_PW})
    if st != 200: sys.exit(f"Could not sign in to Keycloak: {t}")
    tok = t["access_token"]
    admin = f"/admin/realms/{REALM}"

    st, users = call("GET", f"{admin}/users?max=500", token=tok)
    gone = [u for u in users if is_test(u.get("email") or u["username"])]
    emails = [(u.get("email") or u["username"]).lower() for u in gone]
    if emails:
        lit = ",".join("'" + e.replace("'", "''") + "'" for e in emails)
        ids = f"(SELECT id FROM users WHERE lower(email) IN ({lit}))"
        sql(f"""BEGIN;
DELETE FROM campaigns WHERE advertiser_id IN {ids};
DELETE FROM reviews WHERE reviewer_id IN {ids};
DELETE FROM boards WHERE owner_id IN {ids} AND id NOT LIKE 'BRD-0%';
UPDATE boards SET owner_id = NULL WHERE owner_id IN {ids};
DELETE FROM users WHERE lower(email) IN ({lit});
COMMIT;""")
    for u in gone: call("DELETE", f"{admin}/users/{u['id']}", token=tok)
    print(f"removed {len(gone)} test account(s)")

    roles = {n: call("GET", f"{admin}/roles/{n}", token=tok)[1] for n in ("advertiser", "owner")}
    made = {}
    for email, first, last, owner in (("advertiser@adsonly.test", "Asha", "Advertiser", False), ("owner@adsonly.test", "Omar", "Owner", True)):
        st, out = call("POST", f"{admin}/users", {"username": email, "email": email, "firstName": first, "lastName": last, "enabled": True, "emailVerified": True,
                       "attributes": {"phone_number": ["+919845000002" if owner else "+919845000001"], "phone_verified": ["true"], "company_name": ["Chennai Signage Co" if owner else "Asha Bakery"]}, "credentials": [{"type": "password", "value": PASSWORD, "temporary": False}]}, tok)
        if st not in (201, 409): sys.exit(f"could not create {email}: {out}")
        st, found = call("GET", f"{admin}/users?email={urllib.parse.quote(email)}&exact=true", token=tok)
        kid = found[0]["id"]
        # the side is a Keycloak realm role, the same one the onboarding step grants
        call("POST", f"{admin}/users/{kid}/role-mappings/realm", [roles["owner" if owner else "advertiser"]], tok)
        made[email] = (kid, first, last, owner)
    for email, (kid, first, last, owner) in made.items():
        phone = "+919845000002" if owner else "+919845000001"
        sql(f"INSERT INTO users (keycloak_id, email, role, first_name, last_name, company_name, email_verified, is_verified, phone, phone_verified, onboarded) VALUES ('{kid}', '{email}', '{'owner' if owner else 'advertiser'}', '{first}', '{last}', {"'Chennai Signage Co'" if owner else "'Asha Bakery'"}, TRUE, TRUE, '{phone}', TRUE, TRUE) "
            f"ON CONFLICT (keycloak_id) DO UPDATE SET phone = EXCLUDED.phone, phone_verified = TRUE, role = EXCLUDED.role, company_name = EXCLUDED.company_name, onboarded = TRUE")
    owner_kid = made["owner@adsonly.test"][0]
    lit = ",".join(f"'{b}'" for b in OWNED_BOARDS)
    sql(f"UPDATE boards SET owner_id = (SELECT id FROM users WHERE keycloak_id = '{owner_kid}') WHERE id IN ({lit})")
    print("owner of:", sql(f"SELECT string_agg(name, ' | ') FROM boards WHERE id IN ({lit})"))
    print(f"ready: advertiser@adsonly.test and owner@adsonly.test, password {PASSWORD} (local only)")


if __name__ == "__main__":
    main()
