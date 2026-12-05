// Accounts that already exist but have no side yet (made by hand, or from before the onboarding step) are asked the same question
// the next time they sign in; an admin is never asked. KC_PORT is the port Keycloak is on (default 8180).
import { chromium } from 'playwright';
import { EXE } from './exe.mjs';
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const KC = process.env.KC_PORT || '8180';
const base = `http://localhost:${KC}`;
const tok = async () => (await (await fetch(`${base}/realms/master/protocol/openid-connect/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ grant_type: 'password', client_id: 'admin-cli', username: 'admin', password: process.env.KEYCLOAK_ADMIN_PASSWORD || 'change-me-keycloak' }) })).json()).access_token;
const h = async () => ({ Authorization: `Bearer ${await tok()}`, 'content-type': 'application/json' });

const name = `legacy${Date.now()}`, email = `${name}@adsonly.test`, PW = 'Adsonly-Test-1';
let r = await fetch(`${base}/admin/realms/adsonly/users`, { method: 'POST', headers: await h(), body: JSON.stringify({ username: name, email, enabled: true, emailVerified: true, credentials: [{ type: 'password', value: PW, temporary: false }] }) });
ok(r.status === 201, 'a side-less account was made by hand');

const b = await chromium.launch({ executablePath: EXE });
async function signIn(user, pw) {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await p.goto('http://localhost:5190/find', { waitUntil: 'domcontentloaded' });
  await p.getByRole('button', { name: 'Open profile' }).or(p.getByRole('button', { name: 'Your profile' })).first().click();
  await p.getByRole('button', { name: 'Sign in', exact: true }).click(); await p.waitForURL(new RegExp(KC));
  await p.fill('#username', user); await p.fill('#password', pw); await p.click('#kc-login'); await p.waitForLoadState('networkidle');
  return p;
}
{
  const p = await signIn(email, PW);
  ok(/What brings you to Adsonly/.test(await p.innerText('body')), 'signing in asks the question before the app opens');
  await p.locator('input[value=owner]').click(); await p.fill('#full_name', 'Legacy Owner'); await p.fill('#company_name', 'Old Town Media');
  await p.click('button[type=submit]'); await p.waitForLoadState('networkidle');
  ok(/Confirm your mobile number/.test(await p.innerText('body')), 'then it asks for a mobile number');
  await p.fill('#phone', '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0')); await p.click('button[type=submit]'); await p.waitForLoadState('networkidle');
  await p.fill('#code', '0000'); await p.click('button[type=submit]'); await p.waitForURL(/localhost:5190/); await p.waitForTimeout(3500);
  ok(/\/owner/.test(p.url()), 'then the app opens as an owner: ' + p.url());
}
{
  const p = await signIn('admin@adsonly.local', process.env.ADSONLY_ADMIN_PASSWORD || 'change-me-admin');
  await p.waitForTimeout(3000);
  ok(!/What brings you to Adsonly/.test(await p.innerText('body')) && /localhost:5190/.test(p.url()), 'an admin is not asked');
}
await b.close();
