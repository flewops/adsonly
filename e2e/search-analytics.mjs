// Place search (Ola Maps) on the find page, and the audience panel built from map data.
import { chromium } from 'playwright';
import { EXE } from './exe.mjs';
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const b = await chromium.launch({ executablePath: EXE });
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' })).newPage();
p.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 160)));
await p.goto('http://localhost:5190/find'); await p.waitForLoadState('networkidle'); await p.waitForTimeout(1500);
const all = await p.getByText(/\d+ boards?/).first().innerText();
await p.fill('input[name=where]', 'Besant Nagar');
await p.waitForTimeout(2500);
const places = await p.locator('ul[aria-label=Places] li').count();
ok(places > 0, `typing a place name brings real place suggestions (${places})`);
await p.screenshot({ path: 'shots/search-suggest.png' });
await p.locator('ul[aria-label=Places] li button').first().click();
await p.waitForTimeout(2000);
const url = p.url();
ok(/nlat=1[23]\./.test(url) && /nlng=80\./.test(url), 'choosing a place puts its position in the link: ' + url.slice(url.indexOf('?')));
ok(await p.locator('.sb-near').count() === 1, 'a "Near <place>" chip shows');
const near = await p.getByText(/\d+ boards?/).first().innerText();
console.log('boards before:', all, '| near the place:', near);
ok(near !== all, 'the list narrows to boards near the place');
await p.screenshot({ path: 'shots/search-near.png' });
await p.locator('.sb-near button').click(); await p.waitForTimeout(800);
ok((await p.getByText(/\d+ boards?/).first().innerText()) === all, 'clearing the place brings every board back');
// a reloaded link keeps the place
await p.goto('http://localhost:5190/find?nlat=13.0006&nlng=80.2665&near=Besant%20Nagar'); await p.waitForTimeout(2500);
ok(await p.locator('.sb-near').count() === 1, 'a shared link keeps the place');

// the audience panel
await p.goto('http://localhost:5190/boards/BRD-001', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(6000);
const txt = await p.innerText('body');
ok(/Modelled from OpenStreetMap/.test(txt), 'the board page says where the audience figure comes from');
ok(!/\bWho\b\s*\n?\s*How/.test(txt) && (await p.getByRole('radio', { name: 'Who' }).count()) + (await p.getByRole('tab', { name: 'Who' }).count()) === 0, 'no invented age and gender tab');
ok(/People pass each day, estimated/.test(txt), 'the figure is labelled as an estimate');
await p.locator('.ad').first().scrollIntoViewIfNeeded(); await p.waitForTimeout(2500);
await p.screenshot({ path: 'shots/audience.png' });
await b.close();
