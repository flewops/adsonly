import { chromium } from 'playwright';
import { EXE } from './exe.mjs';
const AUTH = 'http://localhost:' + (process.env.KC_PORT || 8180) + '/realms/adsonly/protocol/openid-connect/auth?client_id=adsonly-web&response_type=code&redirect_uri=http://localhost:5190/&scope=openid&code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&code_challenge_method=S256';
const b = await chromium.launch({ executablePath: EXE });
for (const scheme of ['light', 'dark']) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: scheme });
  const p = await ctx.newPage();
  await p.goto(AUTH); await p.waitForLoadState('networkidle');
  await p.screenshot({ path: `shots/login-${scheme}.png` });
  await p.click('text=Create an account'); await p.waitForLoadState('networkidle');
  await p.screenshot({ path: `shots/register-${scheme}.png`, fullPage: true });
  await p.goto(AUTH); await p.click('text=Forgot your password'); await p.waitForLoadState('networkidle');
  await p.screenshot({ path: `shots/reset-${scheme}.png` });
  await ctx.close();
}
const m = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'light' });
const mp = await m.newPage(); await mp.goto(AUTH); await mp.waitForLoadState('networkidle'); await mp.screenshot({ path: 'shots/login-mobile.png' });
await b.close();
