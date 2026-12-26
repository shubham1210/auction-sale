// The Browse store on the REAL shop (specs/006-sync-only-on-click/contracts/browser-tests.md, "real-shop.spec.js").
// It runs only when you start it:   BFA_REAL_SHOP=yes npm run test:real            (R1 and R2, about 15 minutes)
// The real proof is the user's hand check in their everyday Chrome (quickstart step 5): the shop refuses an
// automated browser (004, Clarifications 2026-12-11).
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
  if ((['id', 'price'].includes(q.get('orderby')) && q.has('min_price')) || (q.get('per_page') === '1' && q.get('_fields') === 'prices')) return 'full-read';
  return '';
};
let frame = null;

test('R1 Browse store open for 5 minutes of scrolling: the store sends nothing', async () => {
  test.setTimeout(15 * 60000);
  await startWatcher();
  frame = await H.openStore(page, { timeout: 60000 });
  const sent = [];
  const count = (r) => { if (SHOP_RX.test(r.url()) && storeKind(r.url())) sent.push(r.url()); };
  page.on('request', count);
  for (let step = 0; step < 30; step++) {                   // 30 × 10 s = 5 minutes
    await guard();
    await frame.evaluate((y) => scrollTo(0, y), (step % 10) * 600);
    await page.waitForTimeout(10000);
  }
  page.off('request', count);
  console.log(`R1: ${sent.length} store requests in 5 minutes of scrolling`);
  expect(sent).toEqual([]);
});

test('R2 one Sync: the count is within 1% of the shop\'s own, and the pages went from the last to the first', async () => {
  test.setTimeout(30 * 60000);
  const pages = [];
  const note = (r) => {
    if (!SHOP_RX.test(r.url()) || storeKind(r.url()) !== 'full-read') return;
    const q = new URL(r.url()).searchParams;
    if (q.get('per_page') === '100') pages.push(Number(q.get('page')));
  };
  page.on('request', note);
  await frame.locator('#syncBtn').click();
  await frame.locator('#syncFull').click();
  await expect.poll(async () => { await guard(); return frame.evaluate(() => !live.reading && live.fullAt > 0); }, { timeout: 25 * 60000, intervals: [5000] }).toBe(true);
  page.off('request', note);
  const shopPage = await context.newPage();
  await shopPage.goto('https://buyfromauction.in/shop/?min_price=50&max_price=159300&filter_stock_status=instock');
  await guard();
  const text = await shopPage.locator('.woocommerce-result-count').first().textContent();
  await shopPage.close();
  const theirs = Number((String(text).match(/of\s+([\d,]+)/i) || String(text).match(/([\d,]+)\s+results?/i) || [])[1]?.replace(/,/g, ''));
  const ours = await H.storeUnits(frame);
  console.log(`R2: the shop says ${theirs}, the store has ${ours}; pages ${pages.join(', ')}`);
  expect(theirs).toBeGreaterThan(0);
  expect(Math.abs(ours - theirs) / theirs).toBeLessThanOrEqual(0.01);
  expect(pages.length).toBeGreaterThan(0);
  expect(pages).toEqual(Array.from({ length: pages.length }, (_, k) => pages.length - k));
});
