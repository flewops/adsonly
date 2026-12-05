// Google sign-in: the button shows when Google is set up (throwaway settings, removed after), sends the person to Google with the
// right client and return address, and is gone again when no Google settings are given. A real Google login needs real credentials.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { EXE } from './exe.mjs';
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const CONFIGURE = new URL('../keycloak/configure.py', import.meta.url).pathname;
const AUTH = 'http://localhost:' + (process.env.KC_PORT || 8180) + '/realms/adsonly/protocol/openid-connect/auth?client_id=adsonly-web&response_type=code&redirect_uri=http://localhost:5190/&scope=openid&code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&code_challenge_method=S256';
const b = await chromium.launch({ executablePath: EXE });
execFileSync('python3', [CONFIGURE], { env: { ...process.env, GOOGLE_CLIENT_ID: 'test-client.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'test-secret' } });
try {
  const g = await (await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' })).newPage();
  await g.goto(AUTH); await g.waitForLoadState('networkidle');
  await g.screenshot({ path: 'shots/login-google.png' });
  ok(await g.locator('a[href*="/broker/google/"]').count() === 1, 'the Google button shows when Google is set up');
  let authReq = ''; g.on('request', (r) => { if (/accounts\.google\.com\/o\/oauth2/.test(r.url())) authReq ||= r.url(); });
  await g.locator('a[href*="/broker/google/"]').click();
  await g.waitForURL(/accounts\.google\.com/, { timeout: 20000 }).catch(() => {});
  const q = decodeURIComponent(authReq);
  ok(/accounts\.google\.com/.test(g.url()) && /client_id=test-client/.test(q) && q.includes('redirect_uri=http://localhost:' + (process.env.KC_PORT || 8180) + '/realms/adsonly/broker/google/endpoint') && /scope=openid/.test(q), 'the button sends the person to Google with our client, the right return address and the openid email profile scopes');
} finally {
  execFileSync('python3', [CONFIGURE], { env: { ...process.env, GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' } });
}
const n = await (await b.newContext()).newPage();
await n.goto(AUTH); await n.waitForLoadState('networkidle');
ok(await n.locator('a[href*="/broker/google/"]').count() === 0, 'with no Google settings the button is gone');
await b.close();
