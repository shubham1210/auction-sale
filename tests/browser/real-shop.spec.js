// The live Browse store on the REAL shop (specs/004-live-browse-store/contracts/browser-tests.md, R1–R5).
// It runs only when you start it:   BFA_REAL_SHOP=yes npm run test:real            (R1–R3, about 10 minutes)
//                                   BFA_REAL_SHOP=yes npm run test:real -- --grep @long   (R4, and R5 in a busy period)
// - A visible Chrome with its own profile in tests/browser/.profile/, never logged in: no login form is ever
//   filled and no cookies are imported. Nothing from your everyday Chrome is used.
// - Only the GitHub Pages address is answered with this repo's files, so the new page is tried before you upload
//   it. Everything to buyfromauction.in is real, at the watcher's default speeds.
// - At the first 403, 429 or 503 from the shop's product lists or a page load, or its security check page, the run
//   stops. It never retries and never tries to get round the check. (A picture the shop won't serve doesn't count:
//   the page already shows "Photo unavailable" for those.)
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { test, expect, chromium } = require('@playwright/test');
const H = require('./helpers');

test.skip(process.env.BFA_REAL_SHOP !== 'yes', 'Real-shop run: start it by hand with BFA_REAL_SHOP=yes');
test.describe.configure({ mode: 'serial' });

const SHOP_RX = /^https:\/\/(www\.)?buyfromauction\.in\//;
const STOP = 'stopped: the shop refused or asked for a security check';
let context, page, stopped = '';

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext(path.join(__dirname, '.profile'), { channel: 'chrome', headless: false, viewport: { width: 1400, height: 900 } });
  await H.routeFinder(context);
  context.on('response', (r) => {
    if (stopped || !SHOP_RX.test(r.url()) || ![403, 429, 503].includes(r.status())) return;
    const matters = new URL(r.url()).pathname.startsWith('/wp-json/') || r.request().isNavigationRequest();
    if (matters) stopped = `HTTP ${r.status()} for ${r.url()}`;
  });
  page = context.pages()[0] || await context.newPage();
});
test.afterAll(async () => { if (context) await context.close(); });

async function guard() {
  for (const p of context.pages()) for (const f of p.frames()) {
    const t = await f.title().catch(() => '');
    if (!stopped && /just a moment|attention required/i.test(t)) stopped = `security check page: ${t}`;
  }
  if (stopped) throw new Error(`${STOP} (${stopped})`);
}
async function startWatcher() {
  await page.goto('https://buyfromauction.in/');
  await guard();
  await page.evaluate(fs.readFileSync(path.join(H.ROOT, 'flash-sale-capture.js'), 'utf8'));
  await page.waitForSelector('#bfa-w', { state: 'attached' });
}
const storeKind = (url) => {
  const u = new URL(url), q = u.searchParams;
  if (u.pathname.endsWith('/wp/v2/product')) return 'dates';
  if (!u.pathname.endsWith('/wc/store/v1/products')) return '';
  if (q.get('include') && q.get('_fields') === 'id,prices,is_in_stock,is_purchasable') return 'store-check';
  if ((q.get('orderby') === 'id' && q.has('min_price')) || (q.get('per_page') === '1' && q.get('_fields') === 'prices')) return 'full-read';
  return '';
};
let frame = null;

test('R1 Browse store goes live, and opens again within 2 s', async () => {
  test.setTimeout(20 * 60000);
  await startWatcher();
  frame = await H.openStore(page, { timeout: 60000 });
  await expect.poll(async () => { await guard(); return (await H.header(frame)) || ''; }, { timeout: 15 * 60000, intervals: [5000] }).toMatch(/^Live from BuyFromAuction/);
  await page.reload();
  await page.evaluate(fs.readFileSync(path.join(H.ROOT, 'flash-sale-capture.js'), 'utf8'));
  await page.waitForSelector('#bfa-w', { state: 'attached' });
  const t0 = Date.now();
  frame = await H.openStore(page, { timeout: 10000 });
  const ms = Date.now() - t0;
  console.log(`R1: first card ${ms} ms after the click`);
  await guard();
  expect(ms).toBeLessThanOrEqual(2000);
});

test('R2 the store\'s count is within 1% of the shop\'s own count', async () => {
  test.setTimeout(20 * 60000);
  await H.waitLive(frame, 15 * 60000);
  await expect.poll(async () => (await H.liveState(frame)).reading, { timeout: 15 * 60000 }).toBe(false);
  const shopPage = await context.newPage();
  await shopPage.goto('https://buyfromauction.in/shop/?min_price=50&max_price=159300&filter_stock_status=instock');
  await guard();
  const text = await shopPage.locator('.woocommerce-result-count').first().textContent();
  await shopPage.close();
  const theirs = Number((String(text).match(/of\s+([\d,]+)/i) || String(text).match(/([\d,]+)\s+results?/i) || [])[1]?.replace(/,/g, ''));
  const ours = await H.storeUnits(frame);
  console.log(`R2: the shop says ${theirs}, the store has ${ours}`);
  expect(theirs).toBeGreaterThan(0);
  expect(Math.abs(ours - theirs) / theirs).toBeLessThanOrEqual(0.01);
});

test('R3 20 opened listings each show their check within 5 s, and none sold says in stock', async () => {
  test.setTimeout(20 * 60000);
  const picks = await frame.evaluate(() => {
    const pool = items.filter((x) => !x.sold && (x.ids || []).some(Boolean));
    return Array.from({ length: 20 }, () => pool[Math.floor(Math.random() * pool.length)].u);
  });
  const second = await context.newPage();
  for (const link of picks) {
    await guard();
    await frame.evaluate((link) => { const g = items.find((x) => x.us.includes(link)); openItem(g.i); }, link);
    await expect(frame.locator('#dCheck')).toHaveText(/^(In stock|Sold)/, { timeout: 5000 });
    const line = await frame.locator('#dCheck').textContent();
    if (/^In stock/.test(line)) {
      await page.waitForTimeout(5000);
      await second.goto(link);
      await guard();
      expect(await second.locator('body').textContent(), `${link} says in stock`).not.toMatch(/Out of stock/i);
    }
    await frame.evaluate(() => closeAll());
    await page.waitForTimeout(10000);
  }
  await second.close();
});

test('R4 30 minutes on screen: 10 store requests a minute or fewer @long', async () => {
  test.setTimeout(40 * 60000);
  let n = 0;
  const count = (r) => { if (SHOP_RX.test(r.url()) && storeKind(r.url())) n++; };
  page.on('request', count);
  for (let step = 0; step < 60; step++) {
    await guard();
    await frame.evaluate((y) => scrollTo(0, y), (step % 8) * 500);
    await page.waitForTimeout(30000);
  }
  page.off('request', count);
  console.log(`R4: ${n} store requests in 30 minutes (${(n / 30).toFixed(1)} a minute)`);
  expect(n).toBeLessThanOrEqual(300);
});

test('R5 in a busy period: new listings reach the store within 5 s of New listings @long', async () => {
  test.setTimeout(40 * 60000);
  const start = new Set(await page.evaluate(() => BFA.feed().map((x) => x.link)));
  const firstSeen = new Map(), late = [];
  const end = Date.now() + 30 * 60000;
  while (Date.now() < end) {
    await guard();
    const now = Date.now();
    for (const f of await page.evaluate(() => BFA.feed().filter((x) => x.inStock).map((x) => ({ link: x.link, price: x.price })))) {
      if (start.has(f.link) || firstSeen.has(f.link) || !(f.price >= 50 && f.price <= 159300)) continue;
      firstSeen.set(f.link, now);
    }
    const links = new Set(await H.storeLinks(frame));
    for (const [link, t] of firstSeen) if (t > 0 && links.has(link)) { if (now - t > 5000) late.push({ link, ms: now - t }); firstSeen.set(link, -1); }
    await page.waitForTimeout(1000);
  }
  console.log(`R5: ${[...firstSeen.values()].length} new listings seen; late: ${JSON.stringify(late)}`);
  expect(late).toEqual([]);
});
