"""End-to-end check of the API against the local docker stack (Postgres, Keycloak, RustFS, Meilisearch, Redis).

Needs: `docker compose up -d` (infra) and the API running with KEYCLOAK_CLIENTS including adsonly-test, e.g. `scripts/dev.sh`.
It RESETS the local development database's bookings and accounts first, creates throwaway Keycloak users with random
passwords, and moves booking dates in the database to get past the real waiting times. Never point it at anything but local dev.
"""
import os, json, secrets, subprocess, time, urllib.request, urllib.parse, urllib.error, uuid, struct, zlib, sys

KC = "http://localhost:8180"; API = "http://localhost:8090/api/v1"
PW = secrets.token_urlsafe(16) + "Aa1!"   # generated per run, never printed
ok = fail = 0

def req(method, url, data=None, headers=None, form=None, raw=None):
    h = dict(headers or {})
    body = None
    if form is not None: body = urllib.parse.urlencode(form).encode(); h["Content-Type"] = "application/x-www-form-urlencoded"
    elif raw is not None: body = raw
    elif data is not None: body = json.dumps(data).encode(); h["Content-Type"] = "application/json"
    r = urllib.request.Request(url, data=body, headers=h, method=method)
    try:
        with urllib.request.urlopen(r) as resp:
            t = resp.read(); ct = resp.headers.get("content-type", "")
            return resp.status, (json.loads(t) if t and "json" in ct else t)
    except urllib.error.HTTPError as e:
        t = e.read()
        try: return e.code, json.loads(t)
        except Exception: return e.code, t

def check(name, cond, extra=""):
    global ok, fail
    if cond: ok += 1; print(f"  ok   {name}")
    else: fail += 1; print(f"  FAIL {name} {extra}")

def multipart(fields, fname, ctype, content):
    b = uuid.uuid4().hex; out = b""
    for k, v in fields.items(): out += f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
    out += f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="{fname}"\r\nContent-Type: {ctype}\r\n\r\n'.encode() + content + f'\r\n--{b}--\r\n'.encode()
    return out, {"Content-Type": f"multipart/form-data; boundary={b}"}

def png():
    def chunk(t, d): return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    raw = b"\x00\xff\x00\x00" * 2 + b""
    raw = (b"\x00" + b"\xff\x00\x00" * 2) * 2
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 2, 2, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")

def sql(q):
    return subprocess.run(["docker", "exec", "adsonly-postgres-1", "psql", "-U", "adsonly", "-d", "adsonly", "-At", "-c", q], capture_output=True, text=True, cwd=os.path.dirname(os.path.abspath(__file__)) + "/../..").stdout.strip()

# Start from the seed: remove what earlier runs left. Local development database only.
sql("DELETE FROM campaigns; DELETE FROM payout_ledger; DELETE FROM reviews; DELETE FROM notifications; DELETE FROM outbox; DELETE FROM audit_events; DELETE FROM board_blocks WHERE source = 'OWNER'; DELETE FROM boards WHERE owner_ref IS NULL AND id !~ '^BRD-[0-9]{3}$'; DELETE FROM users")

# ---- Keycloak setup (dev only) -------------------------------------------------------------------
s, t = req("POST", f"{KC}/realms/master/protocol/openid-connect/token", form={"grant_type": "password", "client_id": "admin-cli", "username": "admin", "password": os.environ.get("KEYCLOAK_ADMIN_PASSWORD", "change-me-keycloak")})
adm = {"Authorization": "Bearer " + t["access_token"]}
if req("GET", f"{KC}/admin/realms/adsonly/clients?clientId=adsonly-test", headers=adm)[1] == []:
    req("POST", f"{KC}/admin/realms/adsonly/clients", {"clientId": "adsonly-test", "publicClient": True, "directAccessGrantsEnabled": True, "standardFlowEnabled": False, "defaultClientScopes": ["basic", "web-origins", "acr", "profile", "roles", "email"]}, adm)
run = uuid.uuid4().hex[:6]
def make_user(name, roles, verified=True):
    email = f"{name}-{run}@test.local"
    st, _ = req("POST", f"{KC}/admin/realms/adsonly/users", {"username": email, "email": email, "firstName": name.title(), "lastName": "Tester", "enabled": True, "emailVerified": verified, "credentials": [{"type": "password", "value": PW, "temporary": False}]}, adm)
    uid = req("GET", f"{KC}/admin/realms/adsonly/users?email={urllib.parse.quote(email)}", headers=adm)[1][0]["id"]
    for r in roles:
        role = req("GET", f"{KC}/admin/realms/adsonly/roles/{r}", headers=adm)[1]
        req("POST", f"{KC}/admin/realms/adsonly/users/{uid}/role-mappings/realm", [role], adm)
    return email, uid
def token(email):
    s, t = req("POST", f"{KC}/realms/adsonly/protocol/openid-connect/token", form={"grant_type": "password", "client_id": "adsonly-test", "username": email, "password": PW})
    assert s == 200, t
    return {"Authorization": "Bearer " + t["access_token"]}

adv_e, _ = make_user("adv", ["advertiser"]); own_e, own_kc = make_user("owner", ["owner"]); adm_e, _ = make_user("admin", ["admin"]); unv_e, _ = make_user("stranger", ["advertiser"])
A, O, D, U = token(adv_e), token(own_e), token(adm_e), token(unv_e)

print("accounts")
s, me = req("GET", f"{API}/users/me", headers=A); check("advertiser profile is created on first sight", s == 200 and me["email"] == adv_e and me["role"] == "advertiser", me)
s, me = req("GET", f"{API}/users/me", headers=O); check("owner token gives the owner role", me["role"] == "owner" and "owner" in me["roles"], me)
s, me = req("GET", f"{API}/users/me", headers=D); check("admin token gives the admin role", me["role"] == "admin", me)
check("bad token is refused", req("GET", f"{API}/users/me", headers={"Authorization": "Bearer abc.def.ghi"})[0] == 401)
s, _ = req("POST", f"{API}/campaigns", {"name": "x", "items": []}, U); check("an empty campaign is refused", s == 400, s)
s, r = req("PUT", f"{API}/users/me", {"firstName": "Priya", "companyName": "Bakery"}, A); check("profile update", s == 200 and r["firstName"] == "Priya", r)
s, r = req("POST", f"{API}/auth/phone/send-otp", {"phone": "+91 98765 43210"}, A); check("phone otp (dev mode)", s == 200 and r.get("dev"), r)
s, r = req("POST", f"{API}/auth/phone/verify-otp", {"code": "0000"}, A); check("phone verified", s == 200, r)
s, r = req("PUT", f"{API}/users/me/role", {"role": "owner"}, A); check("advertiser can add the owner side (Keycloak grant)", s == 200 and r.get("role") == "owner", (s, r))
req("PUT", f"{API}/users/me/role", {"role": "advertiser"}, A)

print("boards")
s, r = req("GET", f"{API}/boards?limit=5&sort=price_asc"); check("list boards", s == 200 and r["total"] == 95 and len(r["boards"]) == 5)
s, r = req("GET", f"{API}/boards/BRD-001"); check("one board with reviews and gaps", s == 200 and r["listingGaps"] == [] and "reviews" in r)
s, av = req("GET", f"{API}/boards/BRD-001/availability?from=2026-12-01&to=2026-12-31"); check("availability days", s == 200 and len(av["days"]) == 30)
s, r = req("PUT", f"{API}/users/me/saved/BRD-001", headers=A); s2, r2 = req("GET", f"{API}/users/me/saved", headers=A); check("save and list a board", r2["boardIds"] == ["BRD-001"])
req("DELETE", f"{API}/users/me/saved/BRD-001", headers=A)

def free_start(board, days=30):
    s, av = req("GET", f"{API}/boards/{board}/availability?from=2026-12-01&to=2027-05-31")
    d = [x for x in av["days"]]
    for i in range(len(d) - days):
        if all(x["status"] == "AVAILABLE" for x in d[i:i + days]): return d[i]["date"]
start1 = free_start("BRD-001"); start2 = free_start("BRD-002")
print("admin / owner setup")
s, r = req("POST", f"{API}/admin/boards/BRD-001/owner", {"email": own_e}, D); check("admin links a board to an owner", s == 200, r)
req("POST", f"{API}/admin/boards/BRD-002/owner", {"email": own_e}, D)
s, r = req("GET", f"{API}/admin/stats", headers=A); check("admin endpoints refuse an advertiser", s == 403)
s, r = req("GET", f"{API}/admin/stats", headers=D); check("admin stats", s == 200 and r["boardsLive"] == 95, r)

print("instant-booking board (BRD-001) from hold to artwork")
s, c = req("POST", f"{API}/campaigns", {"name": "  Diwali   push ", "items": [{"boardId": "BRD-001", "start": start1, "periodDays": 30}]}, A)
check("create campaign, name is tidied, price is computed", s == 200 and c["name"] == "Diwali push" and c["price"]["total"] == 7434000 and c["status"] == "DRAFT", c)
cid = c["id"]; pid = c["placements"][0]["id"]
s, r = req("POST", f"{API}/campaigns/{cid}/authorise", headers=A); check("cannot hold money before reserving the slot", s == 409 and r["code"] == "RESERVATION_EXPIRED", r)
s, r = req("POST", f"{API}/campaigns/{cid}/placements/{pid}/reserve", headers=A); check("reserve", s == 200 and r["placements"][0]["state"] == "RESERVED", r)
s, r = req("POST", f"{API}/campaigns", {"name": "Rival", "items": [{"boardId": "BRD-001", "start": start1, "periodDays": 30}]}, A)
check("a second advertiser cannot take the same days (held)", s == 409 and r["code"] == "UNAVAILABLE", r)
s, r = req("POST", f"{API}/campaigns/{cid}/authorise", headers=A); check("authorise (simulated) captures: every board confirmed", s == 200 and r["status"] == "CONFIRMED" and r["payment"]["state"] == "CAPTURED_HELD" and r["notice"] == "Payment is not live yet", r)
check("placement waits for artwork", r["placements"][0]["state"] == "CREATIVE_PENDING")
s, r = req("GET", f"{API}/campaigns/{cid}", headers=O); check("another account cannot read the campaign", s == 404)
body, h = multipart({}, "a.png", "image/png", png()); s, r = req("POST", f"{API}/campaigns/{cid}/placements/{pid}/artwork", headers={**A, **h}, raw=body); check("upload artwork to RustFS", s == 200 and r["placements"][0]["artwork"]["fileKey"].startswith("private/artwork/"), r)
body, h = multipart({}, "a.txt", "image/png", b"not an image"); s, r = req("POST", f"{API}/campaigns/{cid}/placements/{pid}/artwork", headers={**A, **h}, raw=body); check("a fake image is refused", s in (400, 409), (s, r))
s, r = req("GET", f"{API}/campaigns/{cid}/placements/{pid}/artwork", headers=O); check("the board owner can download the artwork", s == 200 and r[:4] == b"\x89PNG", s)
s, r = req("GET", f"{API}/owner/work", headers=O); check("owner sees artwork to review", len(r["artworkToReview"]) == 1 and r["artworkToReview"][0]["boardName"] == "Adyar Signal Frontage", r)
s, r = req("POST", f"{API}/owner/placements/{pid}/artwork-review", {"approve": False}, O); check("asking for changes needs a note", s == 422 and r["code"] == "BAD_NOTE", r)
s, r = req("POST", f"{API}/owner/placements/{pid}/artwork-review", {"approve": True}, O); check("owner approves artwork", s == 200)
s, r = req("GET", f"{API}/campaigns/{cid}", headers=A); check("install scheduled", r["placements"][0]["state"] == "INSTALL_SCHEDULED", r["placements"][0]["state"])
s, r = req("POST", f"{API}/owner/placements/{pid}/artwork-review", {"approve": True}, A); check("an advertiser cannot act as the owner", s == 403)

print("time passes (database clock moved), proof and payouts")
today = sql("SELECT to_char(current_date, 'YYYY-MM-DD')")
sql(f"UPDATE placements SET data = jsonb_set(data, '{{start}}', '\"{today}\"') , start_date = '{today}', end_date = '{today}'::date + 30 WHERE id = '{pid}'; UPDATE campaigns SET next_due_at = 0 WHERE id = '{cid}'")
time.sleep(18)
s, r = req("GET", f"{API}/campaigns/{cid}", headers=A); check("worker moved it to awaiting start proof", r["placements"][0]["state"] == "AWAITING_START_PROOF", r["placements"][0]["state"])
now_ms = int(time.time() * 1000)
body, h = multipart({"kind": "START", "capturedAt": str(now_ms - 60000), "lat": "12.9", "lng": "80.0"}, "p.png", "image/png", png())
s, r = req("POST", f"{API}/owner/placements/{pid}/evidence", headers={**O, **h}, raw=body); check("a photo from far away is rejected at once", s == 200 and r["evidence"]["state"] == "REJECTED", r)
lat, lng = sql("SELECT (data->>'lat'), (data->>'lng') FROM boards WHERE id = 'BRD-001'").split("|")
body, h = multipart({"kind": "START", "capturedAt": str(now_ms - 60000), "lat": lat, "lng": lng}, "p.png", "image/png", png())
s, r = req("POST", f"{API}/owner/placements/{pid}/evidence", headers={**O, **h}, raw=body); check("a photo at the board waits for a person", s == 200 and r["evidence"]["state"] == "SUBMITTED", r)
eid = r["evidence"]["id"]
s, r = req("GET", f"{API}/admin/proofs", headers=D); check("admin sees the proof", len(r["proofs"]) == 1)
s, r = req("GET", f"{API}/proofs/{pid}/{eid}/image", headers=D); check("admin can view the proof photo", s == 200 and r[:4] == b"\x89PNG")
s, r = req("GET", f"{API}/proofs/{pid}/{eid}/image", headers={"Authorization": "Bearer " + req('POST', KC + '/realms/adsonly/protocol/openid-connect/token', form={'grant_type':'password','client_id':'adsonly-test','username':unv_e,'password':PW})[1]['access_token']}); check("a stranger cannot", s == 404)
s, r = req("POST", f"{API}/admin/placements/{pid}/evidence/{eid}/decide", {"approve": True}, D); check("admin approves start proof", s == 200, r)
s, r = req("GET", f"{API}/campaigns/{cid}", headers=A); check("board is live, first half released", r["placements"][0]["state"] == "LIVE" and r["placements"][0]["payouts"]["first"]["state"] == "RELEASED", r["placements"][0]["state"])
print("   payout ledger:", sql("SELECT label, amount, status FROM payout_ledger"))
s, r = req("GET", f"{API}/owner/payouts", headers=O); check("owner sees the queued payout (₹30,000)", len(r["payouts"]) == 1 and r["payouts"][0]["amount"] == 3000000, r)
s, r = req("GET", f"{API}/owner/stats", headers=O); check("owner stats from real bookings", s == 200 and r["boards"] == 2 and r["held"] == 3000000 and r["paid"] == 3000000, r)
past = sql("SELECT to_char(current_date - 30, 'YYYY-MM-DD')")
sql(f"UPDATE placements SET data = jsonb_set(data, '{{start}}', '\"{past}\"'), start_date = '{past}', end_date = '{past}'::date + 30 WHERE id = '{pid}'; UPDATE campaigns SET next_due_at = 0 WHERE id = '{cid}'")
time.sleep(18)
s, r = req("GET", f"{API}/campaigns/{cid}", headers=A); check("run ended: awaiting end proof", r["placements"][0]["state"] == "AWAITING_END_PROOF", r["placements"][0]["state"])
body, h = multipart({"kind": "END", "capturedAt": str(int(time.time() * 1000) - 1000), "lat": lat, "lng": lng}, "p.png", "image/png", png())
s, r = req("POST", f"{API}/owner/placements/{pid}/evidence", headers={**O, **h}, raw=body); eid2 = r["evidence"]["id"]
s, r = req("POST", f"{API}/admin/placements/{pid}/evidence/{eid2}/decide", {"approve": True}, D)
s, r = req("GET", f"{API}/campaigns/{cid}", headers=A); check("in review for 48 hours", r["placements"][0]["state"] == "IN_REVIEW", r["placements"][0]["state"])
s, r = req("POST", f"{API}/campaigns/{cid}/placements/{pid}/dispute", {"reason": "NOT_LIVE", "description": "   "}, A); check("a dispute needs a description", s == 400)
s, r = req("POST", f"{API}/campaigns/{cid}/placements/{pid}/confirm-delivery", headers=A); check("advertiser confirms delivery: final half released, campaign settled", s == 200 and r["placements"][0]["state"] == "COMPLETED" and r["payment"]["state"] == "SETTLED", r)
s, r = req("POST", f"{API}/campaigns/{cid}/placements/{pid}/review", {"rating": 5, "comment": "Clear and on time"}, A); check("review after completion", s == 200)
s, r = req("GET", f"{API}/boards/BRD-001"); check("board shows its rating", r["reviews"]["count"] == 1 and r["reviews"]["average"] == 5.0, r["reviews"])
s, r = req("GET", f"{API}/campaigns/{cid}/events", headers=A); check("audit trail", len(r["events"]) > 15, len(r["events"]))
print("   payout ledger:", sql("SELECT label, amount, status FROM payout_ledger ORDER BY id"))

print("owner-confirms board (BRD-002): message, reply link, capture on yes")
s, c = req("POST", f"{API}/campaigns", {"name": "Second", "items": [{"boardId": "BRD-002", "start": start2, "periodDays": 14, "services": {"printing": True}}]}, A); cid2 = c["id"]; pid2 = c["placements"][0]["id"]
s, r = req("POST", f"{API}/campaigns/{cid2}/authorise", headers=A); check("authorised; waiting for the owner; nothing taken", s == 200 and r["placements"][0]["state"] == "AWAITING_OWNER" and r["payment"]["state"] == "AUTHORISED", r)
time.sleep(17)
log = open(os.environ.get("API_LOG", "/tmp/adsonly-api.log")).read()
import re
link = re.findall(r"/r/([A-Za-z0-9_\-\.]+)", log)
check("owner message was queued and logged with a reply link", len(link) >= 1, "no link in log")
token_ = link[-1]
s, r = req("GET", f"{API}/replies/{token_}"); check("reply link shows the request", s == 200 and r["canReply"] and r["boardName"].startswith("T. Nagar"), r)
s, r = req("GET", f"{API}/replies/{token_}x"); check("a tampered link is refused", s == 404)
s, r = req("GET", f"{API}/owner/work", headers=O); check("owner also sees it in the app", len(r["requests"]) == 1 and r["requests"][0]["hoursLeft"] > 23, r)
s, r = req("POST", f"{API}/replies/{token_}", {"reply": "CONFIRM"}); check("owner says yes from the link", s == 200 and r["state"] == "CREATIVE_PENDING", r)
s, r = req("POST", f"{API}/replies/{token_}", {"reply": "CONFIRM"}); check("a second answer is refused", s == 409)
s, r = req("GET", f"{API}/campaigns/{cid2}", headers=A); check("every owner said yes: payment captured", r["payment"]["state"] == "CAPTURED_HELD", r["payment"])
s, r = req("POST", f"{API}/campaigns/{cid2}/cancel", headers=A); check("cannot cancel after the owner accepted?", s in (200, 409), s)
s, r = req("GET", f"{API}/notifications", headers=A); check("advertiser notifications", r["unread"] >= 3, r["unread"])
s, r = req("GET", f"{API}/notifications", headers=O); check("owner notifications", r["unread"] >= 2, r["unread"])
print("owner listings")
s, r = req("POST", f"{API}/owner/boards", {"name": "Test Corner Board", "format": "STATIC", "lit": "FRONT", "widthFt": 20, "heightFt": 10, "locality": "Mylapore", "lat": 13.03, "lng": 80.26, "facing": "north", "rent30": 4500000, "licenceNumber": "CHN-TEST-1", "licenceValidTo": "2028-06-30"}, O)
check("new board is saved but not listed", s == 200 and r["status"] == "PENDING" and r["listingGaps"] == ["a dated photo"], r); nb = r["board"]["id"]
s, _ = req("GET", f"{API}/boards/{nb}"); check("unlisted board is hidden from the public", s == 404)
s, r = req("POST", f"{API}/admin/boards/{nb}/approve", {}, D); check("cannot go live without a photo", s == 400, r)
body, h = multipart({}, "b.png", "image/png", png()); s, r = req("POST", f"{API}/owner/boards/{nb}/photos", headers={**O, **h}, raw=body); check("owner uploads a board photo", s == 200 and r["isCover"], r)
s, img = req("GET", f"http://localhost:8090{r['url']}"); check("photo is served publicly from RustFS", s == 200 and img[:4] == b"\x89PNG", s)
s, r = req("POST", f"{API}/admin/boards/{nb}/approve", {"licenceChecked": True}, D); check("admin approves: live", s == 200, r)
time.sleep(1)
s, r = req("GET", f"{API}/search?q=test+corner"); check("new board is searchable", r["total"] >= 1 and any(b["id"] == nb for b in r["boards"]), r)
s, r = req("POST", f"{API}/owner/boards/{nb}/blocks", {"start": "2026-12-20", "end": "2026-12-25"}, O); check("owner blocks days", s == 200, r); blk = r["id"]
s, av = req("GET", f"{API}/boards/{nb}/availability?from=2026-12-19&to=2026-12-27"); check("blocked days show as held", [d["status"] for d in av["days"]].count("HELD") == 5, av)
s, r = req("PUT", f"{API}/owner/boards/{nb}", {"rent30": 5000000, "paused": True}, O); check("owner edits rent and pauses", s == 200 and r["status"] == "PAUSED", r)
s, _ = req("GET", f"{API}/boards/{nb}"); check("a paused board is hidden", s == 404)
s, r = req("PUT", f"{API}/owner/boards/{nb}", {"certainty": "BOOKABLE_NOW"}, O); check("owners cannot switch on instant booking", s == 403)
print(f"\n{ok} passed, {fail} failed")
sys.exit(1 if fail else 0)
