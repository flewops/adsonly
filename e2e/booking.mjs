// The whole booking story with two real accounts: an advertiser asks for a board, its owner confirms, the advertiser sees it.
import { chromium } from 'playwright';
import { EXE } from './exe.mjs';
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const PW = 'Adsonly-Demo-1';
const b = await chromium.launch({ executablePath: EXE });
async function signIn(email, to) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 160)));
  await p.goto('http://localhost:5190' + to, { waitUntil: 'domcontentloaded' });
  if (to === '/dashboard') { await p.locator('.gate').waitFor({ timeout: 10000 }).catch(() => {}); ok(await p.locator('.gate').count() === 1, 'signed out, the dashboard shows a centred sign-in card'); await p.screenshot({ path: 'shots/gate.png' }); }
  await p.getByRole('button', { name: 'Sign in', exact: true }).click(); await p.waitForURL(new RegExp(process.env.KC_PORT || '8180'));
  await p.fill('#username', email); await p.fill('#password', PW); await p.click('#kc-login');
  await p.waitForURL(/localhost:5190/); await p.waitForTimeout(3000);
  return p;
}
const adv = await signIn('advertiser@adsonly.test', '/dashboard');
ok(!/Confirm your mobile number|Sign in to continue/.test(await adv.innerText('body')), 'the advertiser signs in and goes straight to the dashboard');
await adv.screenshot({ path: 'shots/adv-dashboard.png' });
await adv.goto('http://localhost:5190/boards/BRD-004', { waitUntil: 'domcontentloaded' }); await adv.waitForTimeout(5000);
await adv.screenshot({ path: 'shots/book-1.png' });
const free = adv.locator('.cal-day:not([disabled])');
const n = await free.count(); console.log('free days shown:', n);
await free.nth(1).click(); await adv.waitForTimeout(400);
await free.nth(Math.min(n - 1, 9)).click(); await adv.waitForTimeout(800);
await adv.screenshot({ path: 'shots/book-2.png' });
const cta = adv.getByRole('link', { name: /Book this board/ }).or(adv.getByRole('button', { name: /Book this board/ })).first();
console.log('cta text:', await cta.innerText(), 'disabled:', await cta.isDisabled().catch(() => 'n/a'));
await cta.click(); await adv.waitForTimeout(2500);
console.log('now at', adv.url());
for (let i = 0; i < 6; i++) {
  const inst = adv.getByText("I'll install it myself");
  if (await inst.count()) { await inst.first().click(); await adv.waitForTimeout(500); }
  if (/\/checkout\//.test(adv.url())) break;
  const next = adv.locator('footer.wz-foot button.btn-primary, footer.wz-foot a.btn-primary').last();
  if (!(await next.count()) || !(await next.isEnabled())) break;
  await next.click(); await adv.waitForTimeout(1800);
}
ok(/\/checkout\//.test(adv.url()), 'the wizard ends on the review page: ' + adv.url().replace('http://localhost:5190', ''));
await adv.screenshot({ path: 'shots/checkout.png' });
const reqBtn = adv.getByRole('button', { name: /Request booking/ });
ok(await reqBtn.count() === 1, 'the button says "Request booking" (payments are off)');
const total = (await adv.innerText('body')).match(/Total\s*\n?\s*(₹[\d,]+)/)?.[1];
console.log('total shown:', total);
await reqBtn.click(); await adv.waitForTimeout(3500);
ok(/\/campaigns\//.test(adv.url()), 'sending the request opens the campaign: ' + adv.url().replace('http://localhost:5190', ''));
await adv.screenshot({ path: 'shots/campaign-requested.png' });
const ctext = await adv.innerText('body');
ok(/owner|reply|confirm|waiting/i.test(ctext), 'the campaign says it is waiting for the owner');
ok(!/Captured|Held, not charged/.test(ctext), 'no line claims money was held or taken while payments are off');
const cid = adv.url().split('/campaigns/')[1];

// the owner sees it and confirms
const own = await signIn('owner@adsonly.test', '/owner');
await own.waitForTimeout(2000);
await own.screenshot({ path: 'shots/owner-overview.png' });
const otext = await own.innerText('body');
ok(/OMR Thoraipakkam Digital Wall/.test(otext), 'the owner sees the request for their board');
await own.getByRole('button', { name: 'Confirm' }).first().click(); await own.waitForTimeout(3000);
await own.screenshot({ path: 'shots/owner-confirmed.png' });
ok(!/Waiting for your reply[\s\S]*OMR Thoraipakkam Digital Wall/.test(await own.innerText('body')) || /Nothing is waiting/.test(await own.innerText('body')), 'confirming clears it from the owner\'s list');

// the advertiser sees the answer
await adv.goto('http://localhost:5190/campaigns/' + cid, { waitUntil: 'domcontentloaded' }); await adv.waitForTimeout(3500);
await adv.screenshot({ path: 'shots/campaign-confirmed.png' });
const after = await adv.innerText('body');
ok(/confirmed|artwork|upload|goes live/i.test(after) && !/Waiting for the owner/i.test(after), 'the advertiser sees the board confirmed');
console.log(after.slice(0, 500).replace(/\n+/g, ' | '));
await b.close();
