#!/usr/bin/env python3
"""
Applies the parts of the Adsonly sign-in setup that a realm import cannot change once the realm exists. Safe to run again.

  - the sign-in theme
  - the "What brings you to Adsonly?" required action (keycloak/extension): every account without a side is asked once,
    and the answer becomes the realm role advertiser or owner. New accounts, Google sign-ins and old accounts all go through it.
  - the "Confirm your mobile number" required action (REQUIRE_PHONE_VERIFIED, default true): a code is texted to the number and,
    when right, stored as phone_number with phone_verified=true. Both are admin-editable only
  - the company name (company_name), the number and its confirmation in the token, so the API never handles a code
  - Google sign-in, when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set (otherwise any Google button is removed)

Reads KEYCLOAK_URL (default http://localhost:8180), KEYCLOAK_ADMIN and KEYCLOAK_ADMIN_PASSWORD.
"""
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

BASE = os.environ.get("KEYCLOAK_URL", "http://localhost:8180").rstrip("/")
REALM = os.environ.get("KEYCLOAK_REALM", "adsonly")
ADMIN = os.environ.get("KEYCLOAK_ADMIN", "admin")
PASSWORD = os.environ.get("KEYCLOAK_ADMIN_PASSWORD", "change-me-keycloak")
GOOGLE_ID = os.environ.get("GOOGLE_CLIENT_ID", "").strip()
GOOGLE_SECRET = os.environ.get("GOOGLE_CLIENT_SECRET", "").strip()
REQUIRE_PHONE = os.environ.get("REQUIRE_PHONE_VERIFIED", "true").strip().lower() != "false"


def call(method, path, body=None, token=None, form=None):
    url = f"{BASE}{path}"
    data, headers = None, {}
    if form is not None:
        data = urllib.parse.urlencode(form).encode()
        headers["Content-Type"] = "application/x-www-form-urlencoded"
    elif body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, raw.decode(errors="replace")


def main():
    st, tok = call("POST", "/realms/master/protocol/openid-connect/token",
                   form={"grant_type": "password", "client_id": "admin-cli", "username": ADMIN, "password": PASSWORD})
    if st != 200:
        sys.exit(f"Could not sign in to Keycloak as {ADMIN}: {tok}")
    token = tok["access_token"]
    admin = f"/admin/realms/{REALM}"

    # 1. theme, display name, and sign-up that asks only for a username, an email and a password
    st, realm = call("GET", admin, token=token)
    realm.update({"loginTheme": "adsonly", "displayName": "Adsonly", "registrationAllowed": True, "resetPasswordAllowed": True,
                  "registrationEmailAsUsername": False, "loginWithEmailAllowed": True, "editUsernameAllowed": False, "duplicateEmailsAllowed": False})
    st, out = call("PUT", admin, realm, token)
    assert st in (200, 204), out
    print("theme: adsonly; sign-up asks for username, email and password")

    # 2. the user profile: name and phone are not asked at sign-up. The app asks who the account is for (booking or listing boards),
    #    the person's name and, for owners, the company, and then confirms a mobile number by text.
    st, prof = call("GET", f"{admin}/users/profile", token=token)
    attrs = []
    for a in prof["attributes"]:
        if a["name"] in ("phone", "company_name", "phone_number", "phone_verified"):
            continue
        if a["name"] in ("firstName", "lastName"):
            # no "required" key at all: an empty one means "always required"
            a = {k: v for k, v in a.items() if k != "required"}
            a["permissions"] = {"view": ["admin", "user"], "edit": ["admin"]}
        attrs.append(a)
    # the adspace company an owner named in the onboarding step: shown to them, changed only by an admin
    attrs.append({"name": "company_name", "displayName": "Company", "validations": {"length": {"max": 160}},
                  "permissions": {"view": ["admin", "user"], "edit": ["admin"]}, "multivalued": False})
    # the confirmed mobile number: written by the required action, shown to the person, changed only by an admin
    for name, label in (("phone_number", "Mobile number"), ("phone_verified", "Mobile number confirmed")):
        attrs.append({"name": name, "displayName": label, "permissions": {"view": ["admin", "user"], "edit": ["admin"]}, "multivalued": False})
    attrs.sort(key=lambda a: {"email": 0, "username": 1}.get(a["name"], 2))  # email first, then username
    prof["attributes"] = attrs
    st, out = call("PUT", f"{admin}/users/profile", prof, token)
    assert st in (200, 204), out
    print("profile: username and email only")

    # the sides are realm roles; nobody gets one by default, the required action grants it
    for role in ("advertiser", "owner", "admin"):
        st, _ = call("GET", f"{admin}/roles/{role}", token=token)
        if st == 404:
            st, out = call("POST", f"{admin}/roles", {"name": role}, token)
            assert st in (200, 201), out
    st, dflt = call("GET", f"{admin}/roles/default-roles-{REALM}/composites", token=token)
    sides = [r for r in (dflt or []) if r["name"] in ("advertiser", "owner")]
    if sides:
        call("DELETE", f"{admin}/roles/default-roles-{REALM}/composites", sides, token)
        print("default role: no side until chosen")

    # the required actions: registered once, switched on for every new account. Onboarding first, then the number, then the email check.
    st, actions = call("GET", f"{admin}/authentication/required-actions", token=token)
    have = {a["alias"] for a in actions}
    for alias, name, priority, on in (("adsonly-onboarding", "What brings you to Adsonly?", 5, True), ("adsonly-phone", "Confirm your mobile number", 6, REQUIRE_PHONE)):
        if alias not in have:
            st, out = call("POST", f"{admin}/authentication/register-required-action", {"providerId": alias, "name": name}, token)
            if st not in (200, 204):
                sys.exit(f"Could not register the {alias} required action ({st}: {out}). Is keycloak/providers/adsonly-keycloak.jar loaded?")
        st, ra = call("GET", f"{admin}/authentication/required-actions/{alias}", token=token)
        ra.update({"enabled": on, "defaultAction": on, "priority": priority, "name": name})
        st, out = call("PUT", f"{admin}/authentication/required-actions/{alias}", ra, token)
        assert st in (200, 204), out
    print("required actions: adsonly-onboarding on; adsonly-phone " + ("on" if REQUIRE_PHONE else "off (REQUIRE_PHONE_VERIFIED=false)"))

    # 3. the number in the token (both apps)
    st, clients = call("GET", f"{admin}/clients?max=50", token=token)
    for c in clients:
        if c["clientId"] not in ("adsonly-web", "adsonly-mobile"):
            continue
        st, full = call("GET", f"{admin}/clients/{c['id']}", token=token)
        mappers = [m for m in full.get("protocolMappers", []) if m["name"] not in ("phone number", "phone number confirmed", "company name")]
        mappers.append({
            "name": "company name", "protocol": "openid-connect", "protocolMapper": "oidc-usermodel-attribute-mapper",
            "config": {"user.attribute": "company_name", "claim.name": "company_name", "jsonType.label": "String",
                       "id.token.claim": "true", "access.token.claim": "true", "userinfo.token.claim": "true"},
        })
        mappers.append({
            "name": "phone number", "protocol": "openid-connect", "protocolMapper": "oidc-usermodel-attribute-mapper",
            "config": {"user.attribute": "phone_number", "claim.name": "phone_number", "jsonType.label": "String",
                       "id.token.claim": "true", "access.token.claim": "true", "userinfo.token.claim": "true"},
        })
        mappers.append({
            "name": "phone number confirmed", "protocol": "openid-connect", "protocolMapper": "oidc-usermodel-attribute-mapper",
            "config": {"user.attribute": "phone_verified", "claim.name": "phone_number_verified", "jsonType.label": "boolean",
                       "id.token.claim": "true", "access.token.claim": "true", "userinfo.token.claim": "true"},
        })
        full["protocolMappers"] = mappers
        st, out = call("PUT", f"{admin}/clients/{c['id']}", full, token)
        assert st in (200, 204), out
    print("tokens: phone_number, phone_number_verified and company_name claims on both apps")

    # 4. Google
    st, idps = call("GET", f"{admin}/identity-provider/instances", token=token)
    has_google = any(i["alias"] == "google" for i in idps)
    if GOOGLE_ID and GOOGLE_SECRET:
        body = {"alias": "google", "displayName": "Google", "providerId": "google", "enabled": True, "trustEmail": True,
                "storeToken": False, "firstBrokerLoginFlowAlias": "first broker login",
                "config": {"clientId": GOOGLE_ID, "clientSecret": GOOGLE_SECRET, "defaultScope": "openid email profile", "syncMode": "IMPORT"}}
        st, out = call("PUT" if has_google else "POST", f"{admin}/identity-provider/instances" + ("/google" if has_google else ""), body, token)
        assert st in (200, 201, 204), out
        print("google: sign-in on")
    elif has_google:
        call("DELETE", f"{admin}/identity-provider/instances/google", token=token)
        print("google: removed (no GOOGLE_CLIENT_ID set)")
    else:
        print("google: off (set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to turn it on)")


if __name__ == "__main__":
    main()
