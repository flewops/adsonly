// Finding an owner by company, chatting about a board, and the owner answering.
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
  await p.waitForTimeout(2000);
  const btn = p.getByRole('button', { name: 'Sign in', exact: true });
  if (await btn.count()) await btn.first().click(); else { await p.getByRole('button', { name: 'Your profile' }).click(); await p.getByRole('button', { name: 'Sign in' }).click(); }
  await p.waitForURL(new RegExp(process.env.KC_PORT || '8180'));
  await p.fill('#username', email); await p.fill('#password', PW); await p.click('#kc-login');
  await p.waitForURL(/localhost:5190/); await p.waitForTimeout(3000);
  return p;
}
const adv = await signIn('advertiser@adsonly.test', '/find');
// search by company
await adv.fill('input[name=where]', 'Chennai Signage'); await adv.waitForTimeout(1500);
ok(await adv.locator('ul[aria-label=Companies] li').count() === 1, 'typing a company name suggests the company');
await adv.screenshot({ path: 'shots/search-company.png' });
await adv.locator('ul[aria-label=Companies] li button').click(); await adv.waitForTimeout(1500);
const found = await adv.getByText(/\d+ boards?/).first().innerText();
ok(/^4 boards?/.test(found.trim()), 'choosing it shows that company\'s boards: ' + found.trim());
// a board with an owner on Adsonly
await adv.goto('http://localhost:5190/boards/BRD-001', { waitUntil: 'domcontentloaded' }); await adv.waitForTimeout(4000);
ok(/Listed by Chennai Signage Co/.test(await adv.innerText('body')), 'the board page says who lists it');
await adv.screenshot({ path: 'shots/board-chat-button.png' });
await adv.getByRole('button', { name: 'Message owner' }).click(); await adv.waitForURL(/\/messages\//); await adv.waitForTimeout(1500);
const text1 = 'Hello, is the first week of January free for a 30 day run?';
await adv.fill('input[aria-label=Message]', text1); await adv.getByRole('button', { name: 'Send' }).click(); await adv.waitForTimeout(1500);
ok((await adv.locator('.msg-log li.is-mine').allInnerTexts()).some((t) => t.includes(text1)), 'the advertiser\'s message appears in the thread');
await adv.screenshot({ path: 'shots/chat-advertiser.png' });
// a board with no owner on Adsonly has no chat
await adv.goto('http://localhost:5190/boards/BRD-010', { waitUntil: 'domcontentloaded' }); await adv.waitForTimeout(3500);
ok(await adv.getByRole('button', { name: 'Message owner' }).count() === 0, 'a board whose owner is not on Adsonly has no Message button');

// the owner sees it and answers
const own = await signIn('owner@adsonly.test', '/messages');
await own.waitForTimeout(2500);
const list = await own.locator('.msg-list').innerText();
ok(/Asha|Asha Bakery|Advertiser/.test(list) && /Adyar Signal Frontage/.test(list), 'the owner sees the new thread: ' + list.replace(/\n+/g, ' | ').slice(0, 120));
await own.screenshot({ path: 'shots/chat-owner-list.png' });
await own.locator('.msg-list li a').first().click(); await own.waitForTimeout(2000);
ok((await own.locator('.msg-log li').allInnerTexts()).some((t) => t.includes(text1)), 'the owner reads the message');
const text2 = 'Yes, 4 Jan to 2 Feb is free. Rent is as listed.';
await own.fill('input[aria-label=Message]', text2); await own.getByRole('button', { name: 'Send' }).click(); await own.waitForTimeout(1500);
await own.screenshot({ path: 'shots/chat-owner.png' });
// the advertiser sees the answer (the thread refreshes every few seconds)
await adv.goto('http://localhost:5190/messages', { waitUntil: 'domcontentloaded' }); await adv.waitForTimeout(3500);
ok(/1/.test(await adv.locator('.msg-list .ob-dot').first().innerText().catch(() => '')), 'the advertiser sees an unread count on the thread');
await adv.locator('.msg-list li a').first().click(); await adv.waitForTimeout(2500);
ok((await adv.locator('.msg-log li').allInnerTexts()).some((t) => t.includes(text2)), 'the advertiser reads the owner\'s answer');
await adv.waitForTimeout(500);
ok(await adv.locator('.msg-list .ob-dot').count() === 0, 'reading it clears the unread count');
await b.close();
