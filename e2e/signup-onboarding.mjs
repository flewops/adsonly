// A new person from sign-up to a working account: only a username, email and password at sign-up, then two Keycloak required steps:
// what the account is for (final) and their name, then a code texted to their mobile number; then the email link, then the app.
// KC_PORT is the port Keycloak is on (default 8180).
import { chromium } from 'playwright';
import { EXE } from './exe.mjs';
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) process.exitCode = 1; };
const b = await chromium.launch({ executablePath: EXE });
const PW = 'Adsonly-Test-1';
const KC = process.env.KC_PORT || '8180';
// what Keycloak itself holds for an account: its realm roles and the company attribute
async function inKeycloak(email) {
  const base = `http://localhost:${KC}`;
  const t = (await (await fetch(`${base}/realms/master/protocol/openid-connect/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'password', client_id: 'admin-cli', username: 'admin', password: process.env.KEYCLOAK_ADMIN_PASSWORD || 'change-me-keycloak' }) })).json()).access_token;
  const h = { Authorization: `Bearer ${t}` };
  const [u] = await (await fetch(`${base}/admin/realms/adsonly/users?email=${encodeURIComponent(email)}&exact=true`, { headers: h })).json();
  const roles = (await (await fetch(`${base}/admin/realms/adsonly/users/${u.id}/role-mappings/realm`, { headers: h })).json()).map((r) => r.name);
  return { roles, phone: u.attributes?.phone_number?.[0], phoneConfirmed: u.attributes?.phone_verified?.[0], company: u.attributes?.company_name?.[0], first: u.firstName, last: u.lastName, actions: u.requiredActions };
}

async function signUp(kind, who, check) {
  const stamp = Date.now() + Math.floor(Math.random() * 1000);
  const user = `${kind}${stamp}`, email = `${user}@adsonly.test`;
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 160)));
  await p.goto('http://localhost:5190/find', { waitUntil: 'domcontentloaded' });
  await p.getByRole('button', { name: 'Open profile' }).or(p.getByRole('button', { name: 'Your profile' })).first().click();
  await p.getByRole('button', { name: 'Create an account' }).click(); await p.waitForURL(new RegExp(KC));
  await p.waitForLoadState('networkidle');
  if (kind === 'advertiser') {
    await p.screenshot({ path: 'shots/signup-simple.png', fullPage: true });
    const fields = await p.locator('form input:not([type=hidden]):not([type=submit])').evaluateAll((e) => e.map((x) => x.id || x.name));
    console.log('sign-up fields:', fields.join(', '));
    ok(!fields.includes('firstName') && !fields.includes('lastName') && !fields.includes('phone'), 'sign-up has no name or phone fields');
    ok(fields.includes('username') && fields.includes('email') && fields.includes('password'), 'sign-up asks for username, email and password');
  }
  await p.fill('#username', user); await p.fill('#email', email); await p.fill('#password', PW); await p.fill('#password-confirm', PW);
  await p.click('input[type=submit],button[type=submit]'); await p.waitForLoadState('networkidle');
  // Keycloak's required action comes straight after sign-up, before the email check
  ok(/What brings you to Adsonly/.test(await p.innerText('body')), kind + ': the step after sign-up asks what the account is for (in Keycloak)');
  if (check) await check(p);
  await p.locator(`input[value=${kind}]`).click();
  await p.fill('#full_name', who.name);
  if (who.company) await p.fill('#company_name', who.company);
  await p.screenshot({ path: `shots/onboarding-${kind}.png` });
  await p.click('button[type=submit]'); await p.waitForLoadState('networkidle');
  // the mobile number, also a Keycloak required action
  ok(/Confirm your mobile number/.test(await p.innerText('body')), kind + ': then Keycloak asks to confirm a mobile number');
  if (kind === 'advertiser') {
    await p.screenshot({ path: 'shots/phone-step.png' });
    await p.fill('#phone', '12345'); await p.click('button[type=submit]'); await p.waitForLoadState('networkidle');
    ok(/does not look like a mobile number/.test(await p.innerText('body')), 'a bad number is refused');
    await p.fill('#phone', '98450 00001'); await p.click('button[type=submit]'); await p.waitForLoadState('networkidle');
    ok(/already linked to another account/.test(await p.innerText('body')), 'a number another account has confirmed is refused');
  }
  await p.fill('#phone', '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0')); await p.click('button[type=submit]'); await p.waitForLoadState('networkidle');
  ok(/We sent a code to/.test(await p.innerText('body')) && /0000/.test(await p.innerText('body')), 'it says a code was sent and, in development, which one');
  if (kind === 'advertiser') {
    await p.fill('#code', '1111'); await p.click('button[type=submit]'); await p.waitForLoadState('networkidle');
    ok(/not right/i.test(await p.innerText('body')), 'a wrong code is refused');
  }
  await p.fill('#code', '0000'); await p.click('button[type=submit]'); await p.waitForLoadState('networkidle');
  ok(/verify|VERIFY_EMAIL|Confirm your email|Check your email/i.test(p.url() + (await p.innerText('body'))), kind + ': then asked to confirm the email');
  let link;
  for (let i = 0; i < 10 && !link; i++) {
    const list = await (await fetch('http://localhost:8025/api/v1/messages')).json();
    const m = list.messages.find((x) => x.To.some((t) => t.Address === email));
    if (m) link = (await (await fetch(`http://localhost:8025/api/v1/message/${m.ID}`)).json()).Text?.match(/https?:\/\/\S+/)?.[0];
    if (!link) await p.waitForTimeout(1000);
  }
  await p.goto(link); await p.waitForLoadState('networkidle');
  await p.goto('http://localhost:5190/find', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(3500);
  return { p, user, email };
}

// ---- an advertiser ----
{
  const { p, email } = await signUp('advertiser', { name: 'Ravi Kumar', company: 'Ravi Sweets' }, async (p) => {
    ok(await p.locator('input[name=side]:checked').count() === 0, 'nothing is pre-chosen');
    ok(/cannot be changed later/.test(await p.innerText('body')), 'the page says the choice is final');
    await p.screenshot({ path: 'shots/onboarding.png' });
    await p.locator('input[value=advertiser]').click();
    ok(/optional/.test(await p.innerText('body')), 'an advertiser is asked for a brand or business, optional');
  });
  ok(!/What brings you/.test(await p.innerText('body')), 'the app does not ask again');
  const kc = await inKeycloak(email);
  ok(kc.roles.includes('advertiser') && !kc.roles.includes('owner'), 'Keycloak holds the advertiser role: ' + kc.roles.join(','));
  ok(kc.first === 'Ravi' && kc.last === 'Kumar' && kc.company === 'Ravi Sweets', `name and brand stored in Keycloak: ${kc.first} ${kc.last} / ${kc.company}`);
  ok(!(kc.actions || []).includes('adsonly-onboarding'), 'the required action is cleared once answered');
  ok(!/Confirm your mobile number/.test(await p.innerText('body')), 'the app does not ask for a number: Keycloak already did');
  ok(kc.phone && kc.phoneConfirmed === 'true', 'Keycloak holds the confirmed number: ' + kc.phone);
  await p.goto('http://localhost:5190/dashboard', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(3000);
  ok(!/Confirm your mobile|What brings you/.test(await p.innerText('body')), 'the advertiser reaches their dashboard');
  await p.goto('http://localhost:5190/owner', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(3000);
  ok(/This area is for board owners/.test(await p.innerText('body')), 'an advertiser cannot open the owner area');
  await p.screenshot({ path: 'shots/advertiser-blocked.png' });
  await p.goto('http://localhost:5190/find', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2500);
  await p.getByRole('button', { name: 'Your profile' }).click(); await p.waitForTimeout(500);
  const menu = await p.innerText('.pm-pop');
  ok(!/View as|Board owner\b.*switch/i.test(menu) && /Advertiser/.test(menu), 'the profile menu shows the account type and no switch');
  // the side is a Keycloak role; the account console edits a profile, not roles
  await p.goto(`http://localhost:${KC}/realms/adsonly/account/`, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(3000);
  ok(!/role/i.test(await p.locator('body').innerText().catch(() => '')), 'the account console shows no role to edit');
  console.log(menu.replace(/\n+/g, ' | ').slice(0, 200));
}

// ---- an owner ----
{
  const { p, email } = await signUp('owner', { name: 'Meena Iyer', company: 'Marina Hoardings' }, async (p) => {
    await p.locator('input[value=owner]').click();
    ok(/Your adspace company/.test(await p.innerText('body')), 'an owner is asked for their adspace company');
    await p.fill('#full_name', 'Meena Iyer');
    ok(await p.locator('#company_name').evaluate((e) => e.validity.valueMissing), 'the browser asks an owner for the company before sending');
    await p.evaluate(() => { document.getElementById('kc-onboarding-form').noValidate = true; });  // skip the browser check to test the server's
    await p.click('button[type=submit]'); await p.waitForLoadState('networkidle');
    ok(/Enter the name of your adspace company/.test(await p.innerText('body')), 'the server refuses an owner without a company name');
    ok((await p.inputValue('#full_name')) === 'Meena Iyer', 'what they typed is kept');
  });
  const kc = await inKeycloak(email);
  ok(kc.roles.includes('owner') && !kc.roles.includes('advertiser') && kc.company === 'Marina Hoardings', 'Keycloak holds the owner role and the company: ' + kc.roles.join(',') + ' / ' + kc.company);
  await p.goto('http://localhost:5190/find', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(3000);
  ok(/\/owner/.test(p.url()), 'an owner who opens the marketplace is sent to the owner area: ' + p.url().replace('http://localhost:5190', ''));
  await p.screenshot({ path: 'shots/owner-home.png' });
  const nav = await p.locator('.ol-nav').innerText();
  ok(/Messages/.test(nav) && !/Find boards/.test(nav), 'the owner menu has Messages and no marketplace');
  await p.goto('http://localhost:5190/owner/boards', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2500);
  const me = await p.evaluate(async () => { const m = await import('/src/api/auth.ts'); return m.getAuth().me; });
  ok(me?.accountType === 'owner' && me?.companyName === 'Marina Hoardings' && me?.onboarded, 'the app knows them as an owner of ' + me?.companyName);
}
await b.close();
