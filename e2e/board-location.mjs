// "Use my location" on the add-a-board form moves the pin and fills the area from it. KC_PORT is Keycloak's port (default 8180).
import { chromium } from 'playwright';
import { EXE } from './exe.mjs';
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const KC = process.env.KC_PORT || '8180';
const b = await chromium.launch({ executablePath: EXE });
// a position in T. Nagar, Chennai
const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, permissions: ['geolocation'], geolocation: { latitude: 13.0418, longitude: 80.2341 } });
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 160)));
await p.goto('http://localhost:5190/owner/new', { waitUntil: 'domcontentloaded' });
await p.getByRole('button', { name: 'Sign in', exact: true }).first().click().catch(() => {});
await p.waitForURL(new RegExp(KC));
await p.fill('#username', 'owner@adsonly.test'); await p.fill('#password', 'Adsonly-Demo-1'); await p.click('#kc-login');
await p.waitForURL(/localhost:5190/); await p.waitForTimeout(3500);
await p.getByText('Where it stands').first().click(); await p.waitForTimeout(1500);
const area = p.locator('input[name=locality]');
ok(await area.count() === 1, 'the form is on the "Where it stands" step');
await area.fill('');
await p.getByText('Type the coordinates instead').click();
await p.getByRole('button', { name: 'Use my location' }).click();
await p.waitForTimeout(4000);
ok((await p.inputValue('input[name=lat]')).startsWith('13.0418'), 'the pin moved to the device position: ' + await p.inputValue('input[name=lat]'));
const filled = await area.inputValue();
ok(filled.trim().length > 1, 'the area was filled from it: "' + filled + '"');
await p.screenshot({ path: 'shots/board-location.png' });
await b.close();
