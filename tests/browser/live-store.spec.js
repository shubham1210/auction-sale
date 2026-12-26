// The Browse store against the stand-in shop (specs/004-live-browse-store/contracts/browser-tests.md, with the changes
// of specs/006-sync-only-on-click/contracts/browser-tests.md). Every request to the shop's address is answered by
// shop-stand-in.js; nothing reaches a real address.
// Feature 006 removed the tests of the store reading the shop by itself. What covers each one now (sync-only.spec.js):
//   T2 (first visit)                    -> T49 and T56        T4, T5, T7, T8 (the watcher's feed)   -> T47 and T48
//   T6 (a sell-out the watcher saw)     -> T37 and T48        T9, T10, T11 (checks by ID)           -> T47 and T52
//   T12, T13 (refused, security check)  -> T50                T16 (off screen)                      -> T55
//   T17 (two tabs)                      -> T53                T18 (the 30-minute re-read)           -> T47
//   T19 (pages shift during a read)     -> T58                T20 (a read cut off halfway)          -> T50
//   T24 (the request budget)            -> T47                T40 (a list saved before grades)      -> T54
'use strict';
const { test, expect } = require('@playwright/test');
const { createShop } = require('./shop-stand-in');
const H = require('./helpers');

let ctx = null;
test.afterEach(async () => {
  if (ctx) expect(ctx.blocked, 'requests to real addresses were blocked').toEqual([]);
  ctx = null;
});

async function boot(context, page, opts = {}) {
  const shop = createShop({ rows: opts.rows ?? 400, hotlink: !!opts.hotlink });
  ctx = await H.setup(context, shop, { dataRows: opts.rows === 'all' ? null : (opts.rows ?? 400), ...opts.setup });
  if (opts.clock) await page.clock.install();
  if (opts.before) await opts.before(shop);
  await H.startWatcher(page);
  return shop;
}

test('T0 harness: the watcher starts on the stand-in and Browse store shows the page', async ({ context, page }) => {
  const shop = await boot(context, page);
  const frame = await H.openStore(page);
  await expect(frame.locator('#grid .card').first()).toBeVisible();
  await expect.poll(() => H.kinds(shop, ['home']).length).toBeGreaterThan(0);
  await expect.poll(() => H.kinds(shop, ['newest']).length, { timeout: 30000 }).toBeGreaterThan(0);
});

// ---------------- User Story 1: open Browse store and see what is in stock now ----------------

test('T1 Browse store shows the kept list within 2 s', async ({ context, page }) => {
  const shop = await boot(context, page);
  let frame = await H.openStore(page);
  await H.syncNow(frame);
  await page.reload();
  await page.evaluate(require('node:fs').readFileSync(require('node:path').join(H.ROOT, 'flash-sale-capture.js'), 'utf8'));
  await page.waitForSelector('#bfa-w', { state: 'attached' });
  const t0 = Date.now();
  frame = await H.openStore(page, { timeout: 10000 });
  const ms = Date.now() - t0;
  console.log(`T1: first card ${ms} ms after the click`);
  expect(ms).toBeLessThanOrEqual(2000);
  await page.waitForTimeout(5000);
  expect(H.storeCalls(shop, t0), 'no store request at reopening').toEqual([]);
});

test('T3 every filter, sort and category gives the same results as today\'s page', async ({ context, page }) => {
  test.setTimeout(5 * 60000);
  const shop = createShop({ rows: 400 });
  ctx = await H.setup(context, shop, { dataRows: 400 });
  const now = page, old = await context.newPage();
  await now.goto(H.FINDER);
  await old.goto(`${H.FINDER}?build=main`);
  for (const p of [now, old]) await p.waitForSelector('#grid .card');
  const cats = await now.evaluate(() => [...new Set(items.map((x) => x.c))]);
  const combos = [
    ...['disc', 'save', 'mkt', 'new', 'plo', 'phi'].map((sort) => ({ sort })),
    ...cats.map((cat) => ({ cat })),
    ...['t60', 't50', 't40'].map((t) => ({ tiers: [t] })),
    { pmin: 0, pmax: 500 }, { pmin: 500, pmax: 2000 }, { pmin: 2000, pmax: 10000 }, { pmin: 10000, pmax: Infinity },
    { days: 7 }, { brand: 'pl' }, { brand: 'brand' }, { photo: 'yes' }, { photo: 'no' },
    { mk: true }, { units: true }, { hide: true }, { q: 'steel' },
  ];
  const run = (p, c) => p.evaluate((c) => {
    clearAll();
    const o = { ...c };
    if (o.tiers) o.tiers = new Set(o.tiers);
    if (o.days) { o.dfrom = addDays(MAXD, -(o.days - 1)); o.dto = MAXD; delete o.days; }
    if (o.pmax === null) o.pmax = Infinity;
    Object.assign(st, o);
    buildCats(); buildFilters(); render(true);
    return {
      count: document.getElementById('count').textContent,
      titles: [...document.querySelectorAll('#grid .card .ct')].slice(0, 48).map((e) => e.textContent),
      counts: ['cats', 'discOpts', 'photoOpts', 'brandOpts', 'cMk', 'cUnits'].map((id) => document.getElementById(id).textContent),
    };
  }, c);
  for (const c of combos) {
    const a = await run(now, c), b = await run(old, c);
    expect(a, JSON.stringify(c)).toEqual(b);
  }
});

test('T23 an old bfa-sync.js (1.3): the store says its files are out of step, and Sync works as today', async ({ context, page }) => {
  await boot(context, page, { setup: { bfaSyncFrom: 'main' } });
  const frame = await H.openStore(page);
  await expect.poll(async () => { const s = await H.liveState(frame); return `${s.mode} ${s.reason}`; }, { timeout: 30000 }).toBe('notlive files');
  await frame.locator('#syncBtn').click();
  await expect(frame.locator('#syncFull')).toHaveText('Full refresh');
  await frame.locator('#syncFull').click();
  await expect(frame.locator('#toast')).toContainText('Full refresh done', { timeout: 120000 });
});

// ---------------- User Story 2: new listings, price changes and sell-outs while browsing ----------------


test('T22 New since your last visit: after a Sync, exactly the listings it brought in', async ({ context, page }) => {
  test.setTimeout(5 * 60000);
  const shop = await boot(context, page);
  const frame = await H.openStore(page);
  await H.syncNow(frame);
  shop.add(5, { price: 888, title: 'Stand-in arrival T22 otter cup' });
  await H.syncNow(frame);
  await expect(frame.locator('#updOpt')).toBeVisible();
  await expect(frame.locator('#updOpt')).toContainText('New since your last visit');
  await expect(frame.locator('#cUpd')).toHaveText('5');
  const marked = await frame.evaluate(() => items.filter((x) => x.upd && !x.sold).map((x) => x.t));
  expect(marked.sort()).toEqual([1, 2, 3, 4, 5].map((n) => `Stand-in arrival T22 otter cup ${n}`));
});

// ---------------- User Story 3: what the user looks at is checked with the shop ----------------


const openByLink = (frame, link) => frame.evaluate((link) => { const g = items.find((x) => x.us.includes(link)); openItem(g.i); return g.i; }, link);

// ---------------- User Story 4: the store says how live it is, and never slows the watcher ----------------


test('T14 the watcher\'s home-page timing is the same with the store closed, open and idle, and during a Sync @long', async ({ context, page }) => {
  test.setTimeout(45 * 60000);
  const shop = await boot(context, page);
  shop.slow(800, ['newest', 'watch-byid']);                    // so a listings request is "in flight" for a while
  const collect = async (ms, until = null) => {
    const seen = new Map(), end = Date.now() + ms;
    while (Date.now() < end && !(until && await until())) {
      for (const r of await page.evaluate(() => BFA.home().recent)) seen.set(r.started, r);
      await page.waitForTimeout(20000);
    }
    for (const r of await page.evaluate(() => BFA.home().recent)) seen.set(r.started, r);
    const s = [...seen.keys()].sort((a, b) => a - b), gaps = s.slice(1).map((v, i) => v - s[i]).sort((a, b) => a - b);
    return gaps[Math.floor(gaps.length / 2)];
  };
  const closed = await collect(10 * 60000);
  const frame = await H.openStore(page);
  const open = await collect(10 * 60000);
  // During a Sync started by a click, slowed so that it lasts minutes.
  shop.slow(15000, ['full-read']);
  await frame.locator('#syncBtn').click();
  await frame.locator('#syncFull').click();
  const reading = await collect(15 * 60000, async () => !(await frame.evaluate(() => !!live.reading)));
  shop.slow(800, ['newest', 'watch-byid']);
  console.log(`T14: median gap between home-page reads ${closed} ms closed, ${open} ms open, ${reading} ms during a Sync`);
  expect(Math.abs(open - closed)).toBeLessThanOrEqual(1000);
  expect(Math.abs(reading - closed)).toBeLessThanOrEqual(1000);
  const log = shop.log(), busy = log.filter((e) => ['newest', 'watch-byid'].includes(e.kind));
  const clash = log.filter((e) => H.STORE_KINDS.includes(e.kind) && busy.some((b) => e.at > b.at && e.at < b.at + 800));
  expect(clash, 'store requests while a listings request was in flight').toEqual([]);
});

test('T15 offline: the header says Sync can\'t reach the shop; back online, it goes back, and nothing is read', async ({ context, page }) => {
  const shop = await boot(context, page);
  const frame = await H.openStore(page);
  await H.waitHeader(frame, 'BuyFromAuction in-stock list, updated', 30000);
  const steady = await H.header(frame);
  const t0 = Date.now();
  await context.setOffline(true);
  await H.waitHeader(frame, 'No connection, so Sync can’t reach the shop', 30000);
  await context.setOffline(false);
  await expect.poll(() => H.header(frame), { timeout: 60000 }).toBe(steady);
  await page.waitForTimeout(3000);
  expect(H.reads(shop, t0), 'nothing read on its own').toBe(0);
});

// ---------------- User Story 5: the standalone page is live too, with a watcher tab ----------------

test('T21 standalone page: with a watcher tab it syncs on a click only; without one, today\'s Sync', async ({ context, page }) => {
  test.setTimeout(8 * 60000);
  const shop = createShop({ rows: 400 });
  ctx = await H.setup(context, shop, { dataRows: 400 });
  await context.clock.install();
  await H.startWatcher(page);
  const t0 = Date.now();
  const popup = context.waitForEvent('page');
  await page.evaluate(() => BFA.finder());
  const finder = await popup;
  await finder.waitForSelector('#grid .card');
  const f = finder.mainFrame();
  await expect.poll(async () => (await H.liveState(f)).mode, { timeout: 60000 }).toBe('live');
  await finder.waitForTimeout(5000);
  expect(H.storeCalls(shop, t0), 'no store request before the click').toEqual([]);
  await H.syncNow(f);
  expect(H.storeCalls(shop, t0).length).toBeGreaterThan(0);
  await page.close();
  await context.clock.fastForward('02:31');
  await expect.poll(async () => { const s = await H.liveState(f); return `${s.mode} ${s.reason}`; }, { timeout: 60000 }).toBe('notlive watcher');
  await context.clock.fastForward('03:01');
  await expect.poll(async () => (await H.liveState(f)).mode, { timeout: 60000 }).toBe('off');
  expect(await H.header(f)).not.toMatch(/Live from|Not live|Deal watcher connected|changes only when you click Sync/);
  await finder.locator('#syncBtn').click();
  await expect(finder.locator('#syncNew')).toBeVisible();
  await expect(finder.locator('#syncFull')).toHaveText('Full refresh');
  await finder.locator('#syncFull').click();
  // Today's Sync: it reads the shop directly (routed answers skip the browser's cross-site check, so here it
  // succeeds), or, where the browser blocks that, it shows the bookmark steps.
  await expect.poll(async () => (await finder.locator('#bridge').isVisible()) || /Full refresh done/.test((await finder.locator('#toast').textContent()) || ''), { timeout: 60000 }).toBe(true);
});

// ---------------- Photos (follow-up, 2026-12-10): the shop refuses pictures asked for without a referrer ----------------

const imgState = (frame) => frame.evaluate(() => ({
  imgOK, imgs: document.querySelectorAll('#grid .card .ph img').length, noimg: document.querySelectorAll('#grid .card .ph .noimg').length,
}));

test('T25 Browse store shows photos when the shop refuses pictures without a referrer', async ({ context, page }) => {
  const shop = await boot(context, page, { hotlink: true });
  const frame = await H.openStore(page);
  await expect.poll(async () => (await imgState(frame)).imgOK, { timeout: 15000 }).toBe(true);
  const st = await imgState(frame);
  console.log(`T25: ${st.imgs} pictures, ${st.noimg} placeholders`);
  expect(st.imgs).toBeGreaterThan(20);
  const pics = shop.log().filter((e) => e.url.startsWith('/wp-content/uploads/'));
  expect(pics.length).toBeGreaterThan(0);
  expect(pics.filter((e) => e.status === 403), 'pictures refused').toEqual([]);
});

test('T26 one missing picture doesn\'t turn off the others', async ({ context, page }) => {
  const shop = await boot(context, page, {
    hotlink: true,
    before: async (s) => {                              // the newest listing's picture is gone (404)
      const d = JSON.parse(require('node:fs').readFileSync(require('node:path').join(H.ROOT, 'data.json'), 'utf8'));
      const newest = d.rows.slice(0, 400).filter((r) => r[5]).sort((a, b) => String(b[8]).localeCompare(String(a[8])))[0];
      s.missingImage(`/wp-content/uploads/${newest[5]}`);
    },
  });
  const frame = await H.openStore(page);
  await expect.poll(async () => (await imgState(frame)).imgOK, { timeout: 15000 }).toBe(true);
  expect((await imgState(frame)).imgs).toBeGreaterThan(20);
});

test('T27 GitHub Pages: pictures asked for as before (no referrer)', async ({ context, page }) => {
  const shop = createShop({ rows: 400, hotlink: true });
  ctx = await H.setup(context, shop, { dataRows: 400 });
  await page.goto(H.FINDER);
  await page.waitForSelector('#grid .card');
  expect(await page.evaluate(() => IMG_REF)).toBe('no-referrer');
  await expect.poll(() => page.evaluate(() => imgOK), { timeout: 15000 }).toBe(false);   // today's behaviour there
});

test('T28 a slow bfa-sync.js (arrives after the list is shown): never "out of step", then the steady header', async ({ context, page }) => {
  // A slower file host than GitHub Pages (found on the real shop with the branch's test link).
  await boot(context, page, {
    before: () => context.route('https://shubham1210.github.io/auction-sale/bfa-sync.js*', async (route) => {
      await new Promise((r) => setTimeout(r, 4000));
      await route.fallback();
    }),
  });
  const frame = await H.openStore(page);
  expect(await frame.evaluate(() => !!window.BFASync)).toBe(false);                 // the list is up before the file
  const seen = new Set();
  const end = Date.now() + 8000;
  while (Date.now() < end) { seen.add((await H.header(frame)) || ''); await page.waitForTimeout(200); }
  expect([...seen].filter((h) => h.includes('out of step'))).toEqual([]);
  await H.waitHeader(frame, 'BuyFromAuction in-stock list, updated', 60000);
  expect(await H.header(frame)).toMatch(/ · changes only when you click Sync$/);
});

test('T29 an old list whose newest pictures are gone: the other photos still show', async ({ context, page }) => {
  // The built-in list is weeks old on the real shop: its newest listings have sold and their pictures are gone.
  await boot(context, page, {
    hotlink: true,
    before: async (s) => {
      const d = JSON.parse(require('node:fs').readFileSync(require('node:path').join(H.ROOT, 'data.json'), 'utf8'));
      const newest = d.rows.slice(0, 400).filter((r) => r[5]).sort((a, b) => String(b[8]).localeCompare(String(a[8]))).slice(0, 5);
      for (const r of newest) s.missingImage(`/wp-content/uploads/${r[5]}`);
    },
  });
  const frame = await H.openStore(page);
  await expect.poll(async () => (await imgState(frame)).imgOK, { timeout: 15000 }).toBe(true);
  expect((await imgState(frame)).imgs).toBeGreaterThan(20);
});

test('T30 Browse store falls back to GitHub Pages inside the panel: Sync on a click, photos as on GitHub Pages', async ({ context, page }) => {
  // The shop's page stops the store page from starting inside it (here: a security policy that blocks its scripts),
  // so after 12 s the watcher loads it from GitHub Pages instead. There it is on another address: the shop's
  // hotlink protection refuses its pictures, as on the standalone page today (T27).
  const shop = createShop({ rows: 400, hotlink: true, csp: "script-src 'self'" });
  ctx = await H.setup(context, shop, { dataRows: 400 });
  await H.startWatcher(page);
  const frame = await H.openStore(page, { timeout: 60000 });
  expect(frame.url()).toMatch(/^https:\/\/shubham1210\.github\.io\//);
  expect(await frame.evaluate(() => ON_SHOP)).toBe(false);
  await H.syncNow(frame);
  await H.waitSynced(frame, 10000);
  await expect.poll(() => frame.evaluate(() => imgOK), { timeout: 15000 }).toBe(false);
  const s = await imgState(frame);
  expect(s.imgs).toBe(0);
  await expect(frame.locator('#grid .noimg').filter({ hasText: 'Photo opens on the site' }).first()).toBeVisible();
});

// =====================================================================================================
// Feature 005 (specs/005-store-layout-cart/contracts/browser-tests.md)
// =====================================================================================================

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

// ---------------- User Story 1: the store uses the whole window, on any screen ----------------

test('T31 2,560 px: full width, 8 or more per row, no market row; 1,440 × 900: results near the top', async ({ browser }) => {
  const s = await H.standalone(browser, { width: 2560, height: 1200 });
  ctx = s;
  const L = await H.layout(s.frame);
  for (const k of ['bar', 'page', 'footer']) {
    expect(L[k].left, `${k} left`).toBeLessThanOrEqual(24);
    expect(L[k].right, `${k} right`).toBeLessThanOrEqual(24);
  }
  expect(L.cols).toBeGreaterThanOrEqual(8);
  expect(await s.frame.locator('#rail, #mkh').count()).toBe(0);
  await s.page.setViewportSize({ width: 1440, height: 900 });
  const M = await H.layout(s.frame);
  expect(M.firstCardTop).toBeLessThan(900);
  expect(M.firstCardBottom, 'the first row shows whole').toBeLessThanOrEqual(900);
  await s.context.close();
});

test('T32 cards are 200–280 px wide beside the filters; a few results keep that size', async ({ browser }) => {
  const s = await H.standalone(browser, { width: 960, height: 900 });
  ctx = s;
  for (const w of [960, 1000, 1173, 1440, 2560, 3000]) {
    await s.page.setViewportSize({ width: w, height: 900 });
    const L = await H.layout(s.frame);
    for (const cw of L.cardWidths) { expect(cw, `card at ${w}`).toBeGreaterThanOrEqual(200); expect(cw, `card at ${w}`).toBeLessThanOrEqual(280); }
  }
  await s.page.setViewportSize({ width: 2560, height: 900 });
  // A word that is in exactly 3 titles.
  const word = await s.frame.evaluate(() => {
    const n = new Map();
    for (const x of items) for (const w of new Set(x.lt.split(/[^a-z0-9]+/))) if (w.length > 4) n.set(w, (n.get(w) || 0) + 1);
    return [...n].find(([, k]) => k === 3)?.[0];
  });
  expect(word, 'a word in exactly 3 titles').toBeTruthy();
  await s.frame.locator('#q').fill(word);
  await expect(s.frame.locator('#grid article.card')).toHaveCount(3);
  const L = await H.layout(s.frame);
  for (const cw of L.cardWidths) { expect(cw).toBeGreaterThanOrEqual(200); expect(cw).toBeLessThanOrEqual(280); }
  expect(L.firstCardLeft).toBe(L.gridLeft);
  await s.context.close();
});

test('T33 320 to 3,000 px: nothing scrolls sideways, and the header and filters are in reach', async ({ browser }) => {
  const blocked = [];
  for (const [w, phone] of [[320, true], [375, true], [430, true], [700, false], [1000, false], [1440, false], [2560, false], [3000, false]]) {
    const s = await H.standalone(browser, { width: w, height: phone ? 800 : 900, phone });
    blocked.push(...s.blocked);
    const L = await H.layout(s.frame);
    expect(L.docScroll, `page width at ${w}`).toBe(L.docClient);
    expect(L.filtersScroll, `filters at ${w}`).toBeLessThanOrEqual(L.filtersClient);
    for (const sel of ['#q', '#syncBtn', '#upBtn', '#savedBtn', '#sort', ...(w < 960 ? ['#fopen'] : [])]) {
      await expect(s.frame.locator(sel), `${sel} at ${w}`).toBeVisible();
      const b = await s.frame.locator(sel).boundingBox();
      expect(b.x >= 0 && b.x + b.width <= L.docClient + 0.5, `${sel} inside the window at ${w}`).toBe(true);
    }
    await s.context.close();
  }
  ctx = { blocked };
});

test('T34 resizing keeps the search, filters, scroll position and the open item', async ({ browser }) => {
  const s = await H.standalone(browser, { width: 1440, height: 900, dataRows: 2000 });
  ctx = s;
  const f = s.frame;
  await f.locator('#q').fill('e');
  await f.locator('#cats .cat').nth(1).click();
  // The price preset with the most results in that category, so there is a long list to scroll.
  const best = await f.evaluate(() => PRESETS.map(([l, a, b]) => [l, a, b, items.filter((x) => !x.sold && x.c === st.cat && x.lt.includes('e') && x.s >= a && x.s <= b).length]).sort((p, q) => q[3] - p[3])[0]);
  expect(best[3], 'results to scroll through').toBeGreaterThanOrEqual(40);
  await f.locator('#presets button', { hasText: best[0] }).click();
  const cat = await f.evaluate(() => st.cat);
  await f.evaluate(() => scrollTo(0, 1200));
  expect(await f.evaluate(() => scrollY), 'the results are long enough to scroll').toBeGreaterThan(0);
  // A card that is on screen, so clicking it doesn't scroll the page.
  const i = await f.evaluate(() => [...document.querySelectorAll('#grid article.card')].find((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }).dataset.i);
  await f.locator(`#grid article.card[data-i="${i}"] .ct button`).click();
  await expect(f.locator('#drawer')).toHaveClass(/\bon\b/);
  for (const w of [700, 1440]) {
    await s.page.setViewportSize({ width: w, height: 900 });
    await s.page.waitForTimeout(300);
    expect(await f.locator('#q').inputValue()).toBe('e');
    expect(await f.evaluate(() => [st.cat, st.pmin, st.pmax === Infinity ? null : st.pmax])).toEqual([cat, best[1], best[2]]);
    await expect(f.locator('#drawer')).toHaveClass(/\bon\b/);
    expect(await f.evaluate(() => scrollY), `scroll after resizing to ${w}`).toBeGreaterThan(0);
  }
  await s.context.close();
});

async function phoneChecks(frame, where) {
  const L = await H.layout(frame);
  expect(L.cols, `${where}: cards per row`).toBe(2);
  expect(L.docScroll, `${where}: no sideways scroll`).toBe(L.docClient);
  expect(L.minButton, `${where}: smallest button (${L.minButtonAt})`).toBeGreaterThanOrEqual(40);
  expect(L.minFont, `${where}: smallest text (${L.minFontAt})`).toBeGreaterThanOrEqual(12);
  expect(L.minInputFont, `${where}: text in boxes`).toBeGreaterThanOrEqual(16);
}

test('T35 a phone: 2 per row, big enough to tap and read, categories first in the Filters sheet', async ({ browser }) => {
  const s = await H.standalone(browser, { width: 375, height: 812, phone: true });
  const blocked = [...s.blocked];
  const f = s.frame;
  await phoneChecks(f, 'standalone');
  await f.locator('#fopen').click();
  await expect(f.locator('#filters')).toHaveClass(/\bon\b/);
  expect(await f.evaluate(() => document.querySelector('#filters .fg').id)).toBe('catGroup');
  const cat = f.locator('#cats .cat').nth(1);
  const name = (await cat.evaluate((b) => b.dataset.cat));
  await cat.click();
  await expect(f.locator('#filters')).toHaveClass(/\bon\b/);
  await expect(f.locator('#active .achip', { hasText: name })).toHaveCount(1);
  await f.locator('#fclose').click();
  await f.locator('#grid article.card .ph').first().click();
  await expect(f.locator('#drawer')).toHaveClass(/\bon\b/);
  await expect.poll(() => f.evaluate(() => Math.round(document.getElementById('drawer').getBoundingClientRect().width))).toBe(await f.evaluate(() => document.documentElement.clientWidth));
  await s.context.close();
  // Browse store in the watcher's phone layout.
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, userAgent: IPHONE_UA });
  const shop = createShop({ rows: 400 });
  const c = await H.setup(context, shop, { dataRows: 400 });
  const page = await context.newPage();
  await H.startWatcher(page);
  const frame = await H.openStore(page);
  await phoneChecks(frame, 'Browse store');
  blocked.push(...c.blocked);
  await context.close();
  ctx = { blocked };
});

test('T36 the categories are at the top of the filter column, 8 at first', async ({ browser }) => {
  const s = await H.standalone(browser, { width: 1440, height: 900 });
  ctx = s;
  const f = s.frame;
  expect(await f.evaluate(() => !!document.querySelector('#filters #cats') && document.querySelector('#filters .fg').id === 'catGroup')).toBe(true);
  const n = await f.locator('#cats .cat').count();
  expect(n, 'more than 8 categories to show').toBeGreaterThan(9);
  await expect(f.locator('#cats .cat:visible')).toHaveCount(8);
  await expect(f.locator('#catMore')).toHaveText(`Show all ${n}`);
  await f.locator('#catMore').click();
  await expect(f.locator('#cats .cat:visible')).toHaveCount(n);
  await expect(f.locator('#catMore')).toHaveText('Show fewer');
  const k = Math.min(14, n - 1);
  await f.locator('#cats .cat').nth(k).click();
  await f.locator('#catMore').click();
  await expect(f.locator('#cats .cat').nth(k)).toBeVisible();
  await expect(f.locator('#cats .cat').nth(k)).toHaveAttribute('aria-pressed', 'true');
  await expect(f.locator('#cats .cat:visible')).toHaveCount(9);
  await s.context.close();
});

// ---------------- User Story 2: sold items don't show ----------------

test('T37 sold listings leave in the Sync\'s one update; unticked they show marked; Clear all ticks it again', async ({ context, page }) => {
  test.setTimeout(5 * 60000);
  const shop = await boot(context, page);
  const frame = await H.openStore(page);
  await H.syncNow(frame);
  await expect(frame.locator('#fSold')).toBeChecked();
  // One-unit items on screen, so a sale empties them.
  const row = await frame.evaluate(() => [...document.querySelectorAll('#grid article.card')].map((el) => items[+el.dataset.i]).filter((x) => x.us.length === 1).slice(0, 4).map((x) => x.us[0]));
  expect(row.length).toBe(4);
  const num = async (sel) => Number(((await frame.locator(sel).textContent()) || '').replace(/\D/g, ''));
  const c0 = await num('#count'), a0 = await num('#cats .cat[data-cat=""] .c');
  for (const link of row) shop.sell(shop.list.find((p) => shop.link(p) === link).id);
  await H.syncNow(frame);
  for (const link of row) expect((await H.cardFor(frame, link)).inGrid, link).toBe(false);
  expect(await num('#count')).toBe(c0 - row.length);
  expect(await num('#cats .cat[data-cat=""] .c')).toBe(a0 - row.length);
  await frame.locator('#fSold').uncheck();
  await expect(frame.locator('#grid article.card.sold')).toHaveCount(row.length);
  await expect(frame.locator('#active .achip', { hasText: 'Sold-out items shown' })).toHaveCount(1);
  expect(await num('#count'), 'sold items are never counted').toBe(c0 - row.length);
  await frame.locator('#fSold').check();
  await expect(frame.locator('#grid article.card.sold')).toHaveCount(0);
  await frame.locator('#fSold').uncheck();
  await frame.evaluate(() => clearAll());
  await expect(frame.locator('#fSold')).toBeChecked();
  await expect(frame.locator('#grid article.card.sold')).toHaveCount(0);
});

test('T38 the open item sells and a Sync runs: the panel stays open, says Sold out, offers no cart; its card leaves', async ({ context, page }) => {
  test.setTimeout(4 * 60000);
  const shop = await boot(context, page);
  const frame = await H.openStore(page);
  await H.syncNow(frame);
  // A one-unit item whose card is in the grid, so the sale empties it and its card has to go.
  const link = await frame.evaluate(() => [...document.querySelectorAll('#grid article.card')].map((el) => items[+el.dataset.i]).find((x) => x.us.length === 1).us[0]);
  expect((await H.cardFor(frame, link)).inGrid).toBe(true);
  shop.sell(shop.list.find((p) => shop.link(p) === link).id);
  await openByLink(frame, link);
  await expect(frame.locator('#drawer')).toHaveClass(/\bon\b/);
  // The Sync, as its button starts it (the open panel stays as it is).
  const before = await frame.evaluate(() => live.fullAt);
  await frame.evaluate(() => startSync('full'));
  await expect.poll(() => frame.evaluate((b) => !live.reading && live.fullAt > b, before), { timeout: 120000 }).toBe(true);
  await expect(frame.locator('#drawer')).toHaveClass(/\bon\b/);
  await expect(frame.locator('#dCheck')).toHaveText(/^Sold out · found at the Sync of /);
  await expect(frame.locator('#dBody .dmeta .b.sold')).toHaveText('Sold out');
  await expect(frame.locator('#dBody .cartbtn')).toHaveCount(0);
  expect((await H.cardFor(frame, link)).inGrid).toBe(false);
});

// ---------------- User Story 3: filter by condition ----------------

test('T39 the Condition filter: levels with counts, a tag on every card, the whole grade in the panel', async ({ context, page }) => {
  test.setTimeout(6 * 60000);
  const shop = createShop({ rows: 400, grades: true });
  ctx = await H.setup(context, shop, { dataRows: 400 });
  await H.startWatcher(page);
  const frame = await H.openStore(page);
  await H.syncNow(frame);
  await expect(frame.locator('#condGroup')).toBeVisible();
  const want = await frame.evaluate(() => { const m = {}; for (const x of items) if (!x.sold) m[lvOf(x)] = (m[lvOf(x)] || 0) + 1; return m; });
  expect(Object.keys(want).sort()).toEqual(['', 'Good', 'Superb']);
  for (const [lv, n] of Object.entries(want)) {
    await expect(frame.locator(`#condOpts label:has(input[data-cond="${lv}"]) .c`)).toHaveText(n.toLocaleString('en-IN'));
  }
  await expect(frame.locator('#condOpts label:has(input[data-cond=""])')).toContainText('No grade');
  await frame.locator('#condOpts input[data-cond="Superb"]').check();
  await expect(frame.locator('#count')).toHaveText(`${want.Superb.toLocaleString('en-IN')} items`);
  const cards = await frame.locator('#grid article.card').count();
  const tags = await frame.locator('#grid article.card .b.cond').allTextContents();
  expect(tags.length).toBe(cards);
  expect(tags.every((t) => t === 'Superb')).toBe(true);
  await expect(frame.locator('#active .achip', { hasText: 'Condition: Superb' })).toHaveCount(1);
  await frame.locator('#grid article.card .ct button').first().click();
  await expect(frame.locator('#dBody .dmeta .b.cond')).toHaveText('Prime > Superb Condition');
});

// ---------------- User Story 4: add to cart from the store ----------------

/** Click a cart button and return the new tab, once it has reached the shop's address. */
async function cartClick(context, btn, urlRx = /^https:\/\/buyfromauction\.in\//) {
  const [tab] = await Promise.all([context.waitForEvent('page'), btn.click()]);
  await tab.waitForURL(urlRx, { timeout: 15000 });
  return tab;
}

test('T41 Add to cart: a new tab with one unit in the cart, the store stays put, then View cart', async ({ context, page, browser }) => {
  test.setTimeout(6 * 60000);
  const shop = await boot(context, page);
  const frame = await H.openStore(page);
  await H.syncNow(frame);
  const state = () => frame.evaluate(() => JSON.stringify([st.q, st.cat, [...st.tiers], st.sort]));
  const st0 = await state();
  // Five one-unit items with an ID, among the first cards.
  const five = await frame.evaluate(() => cur.slice(0, 24).filter((x) => x.us.length === 1 && idsOf(x)[0]).slice(0, 5).map((x) => ({ i: x.i, id: idsOf(x)[0] })));
  expect(five.length).toBe(5);
  for (const { i, id } of five) {
    const btn = frame.locator(`#grid article.card[data-i="${i}"] .cartbtn`);
    await expect(btn).toHaveText('Add to cart');
    await btn.scrollIntoViewIfNeeded();
    const y = await frame.evaluate(() => scrollY);
    const tab = await cartClick(context, btn, /\/cart\//);
    expect(tab.url()).toBe(`https://buyfromauction.in/cart/?add-to-cart=${id}`);
    await tab.close();
    expect(await frame.evaluate(() => scrollY), 'the store doesn\'t move').toBe(y);
    await expect(btn).toHaveText('In cart · View cart');
  }
  expect(shop.cart().map((c) => c.id).sort()).toEqual(five.map((f) => f.id).sort());
  expect(await state(), 'filters and sort unchanged').toBe(st0);
  // View cart: the cart, nothing added.
  const again = await cartClick(context, frame.locator(`#grid article.card[data-i="${five[0].i}"] .cartbtn`), /\/cart\//);
  expect(again.url()).toBe('https://buyfromauction.in/cart/');
  await again.close();
  expect(shop.cart().length).toBe(5);
  // A two-unit item adds one unit; the detail panel's button does the same as the card's.
  const two = await frame.evaluate(() => { const x = items.find((y) => !y.sold && y.us.length === 2 && idsOf(y).every(Boolean)); return x && { i: x.i, id: x.ids[0] }; });
  expect(two, 'a two-unit item').toBeTruthy();
  await frame.evaluate((i) => openItem(i), two.i);
  const panelBtn = frame.locator('#dBody .acts .cartbtn');
  await expect(panelBtn).toHaveText('Add to cart');
  await (await cartClick(context, panelBtn, /\/cart\//)).close();
  await expect.poll(() => shop.cart().length).toBe(6);
  expect(shop.cart().at(-1).id).toBe(two.id);
  await expect(panelBtn).toHaveText('In cart · View cart');
  // The built-in list has no IDs: Open to add opens the listing's own page.
  const s = await H.standalone(browser, { width: 1440, height: 900 });
  const x = await s.frame.evaluate(() => { const y = cur[0]; return { i: y.i, u: y.u }; });
  const open = s.frame.locator(`#grid article.card[data-i="${x.i}"] .cartbtn`);
  await expect(open).toHaveText('Open to add');
  const tab = await cartClick(s.context, open, /\/product\//);
  expect(tab.url()).toBe(x.u);
  expect(s.blocked).toEqual([]);
  await s.context.close();
});

test('T42 a blocked tab: the store says so, and nothing goes into the cart', async ({ context, page }) => {
  test.setTimeout(4 * 60000);
  const shop = await boot(context, page);
  const frame = await H.openStore(page);
  await H.syncNow(frame);
  await frame.evaluate(() => { window.open = () => null; });
  const i = await frame.evaluate(() => cur.find((x) => idsOf(x).some(Boolean)).i);
  await frame.locator(`#grid article.card[data-i="${i}"] .cartbtn`).click();
  await expect(frame.locator('#toast')).toHaveText('Your browser blocked the new tab. Allow pop-ups for this page and try again.');
  expect(shop.cart()).toEqual([]);
  await expect(frame.locator(`#grid article.card[data-i="${i}"] .cartbtn`)).toHaveText('Add to cart');
});

// ---------------- User Story 5: the watcher's controls take less room (computers only) ----------------

const P = (page, sel) => page.locator(`#bfa-w ${sel}`);
const WATCHER_SRC = () => require('node:fs').readFileSync(require('node:path').join(H.ROOT, 'flash-sale-capture.js'), 'utf8');
async function restartWatcher(page) {
  await page.reload();
  await page.evaluate(WATCHER_SRC());
  await page.waitForSelector('#bfa-w', { state: 'attached' });
}

test('T43 folded at first on a computer; Controls opens it, with the alert by Check now; remembered; same timing', async ({ context, page }) => {
  test.setTimeout(6 * 60000);
  const shop = await boot(context, page);
  await P(page, '[data-a="big"]').click();
  await expect(P(page, '.panel')).toHaveClass(/\bfold\b/);
  await expect(P(page, '.status')).toBeHidden();
  await expect(P(page, '.sum')).toHaveText(/^Watching · home \d+(\.\d)? s · listings \d+ s/, { timeout: 30000 });
  await expect(P(page, '[data-a="fold"]')).toHaveAttribute('aria-expanded', 'false');
  await P(page, '[data-a="fold"]').click();
  await expect(P(page, '.status')).toBeVisible();
  await expect(P(page, '[data-a="fold"]')).toHaveAttribute('aria-expanded', 'true');
  await expect(P(page, '.sum')).toHaveText('');
  await expect(P(page, '.controls .alerts .msg')).toHaveText(/^(Alerts on|Desktop alerts off|Sound muted|Pop-ups blocked|Alerts off in SETTINGS)$/);
  const a = await P(page, '.controls .alerts .btn').boundingBox(), b = await P(page, '[data-a="scan"]').boundingBox();
  expect(Math.abs(a.y - b.y), 'the alert button is in the row with Check now').toBeLessThanOrEqual(4);
  expect(await page.evaluate(() => [...document.getElementById('bfa-w').shadowRoot.querySelectorAll('.alerts')].filter((x) => !x.closest('.controls')).length)).toBe(0);
  await restartWatcher(page);
  await expect(P(page, '.status')).toBeVisible();
  await P(page, '[data-a="fold"]').click();
  await restartWatcher(page);
  await expect(P(page, '.status')).toBeHidden();
  // SC-012: the watcher's listing checks keep their pace, folded or open.
  await page.evaluate(() => BFA.interval(2));
  const gap = async () => {
    const t0 = Date.now();
    await page.waitForTimeout(30000);
    const ts = H.kinds(shop, ['newest'], t0).map((e) => e.at);
    return ts.length > 1 ? (ts.at(-1) - ts[0]) / (ts.length - 1) : Infinity;
  };
  const folded = await gap();
  await P(page, '[data-a="fold"]').click();
  const open = await gap();
  console.log(`T43: listing checks every ${(folded / 1000).toFixed(2)} s folded, ${(open / 1000).toFixed(2)} s open`);
  expect(Math.abs(folded - open)).toBeLessThanOrEqual(1000);
});

test('T44 folded: every problem shows in the top bar, in amber, as soon as the pane would show it', async ({ context, page }) => {
  test.setTimeout(8 * 60000);
  const shop = await boot(context, page);
  await expect(P(page, '.panel')).toHaveClass(/\bfold\b/);
  await page.evaluate(() => { BFA.interval(2); BFA.homeInterval(2); });
  const state = () => P(page, '.state').textContent();
  const sum = () => P(page, '.sum');
  // The alerts: whatever the test browser allows, a warning shows as its short label.
  if (await page.evaluate(() => !!document.getElementById('bfa-w').shadowRoot.querySelector('.alerts.off'))) {
    const label = await P(page, '.alerts .msg').textContent();
    await expect(sum()).toContainText(label);
    await expect(sum()).toHaveClass(/\bwarn\b/);
  }
  // Every request refused (refusing only some lets the watcher try its other ways of asking).
  shop.refuse({ status: 403 });
  await expect.poll(state, { timeout: 90000 }).toBe('The shop is refusing requests');
  await expect(sum()).toContainText('The shop is refusing requests', { timeout: 2000 });
  await expect(sum()).toHaveClass(/\bwarn\b/);
  shop.stopRefusing();
  await expect.poll(state, { timeout: 120000 }).toMatch(/^Watching/);
  // The home page refused.
  shop.refuse({ status: 403, kinds: ['home'] });
  await expect.poll(() => P(page, '.sub').textContent(), { timeout: 90000 }).toMatch(/Home page refused/);
  await expect(sum()).toContainText('Home page refused', { timeout: 2000 });
  await expect(sum()).toHaveClass(/\bwarn\b/);
  shop.stopRefusing();
  // The security check page (the stand-in sends it for everything but the home page).
  shop.challenge(true);
  await expect.poll(async () => (await state()) !== '' && !(await state()).startsWith('Watching'), { timeout: 120000 }).toBe(true);
  const title = await state();
  await expect(sum()).toContainText(title, { timeout: 2000 });
  await expect(sum()).toHaveClass(/\bwarn\b/);
  shop.challenge(false);
});

test('T45 folded, Big view, 1,440 × 900: the store\'s first row of results shows whole without scrolling', async ({ context, page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await boot(context, page);
  const frame = await H.openStore(page);
  await expect(P(page, '.panel')).toHaveClass(/\bfold\b/);
  await expect(P(page, '.panel')).toHaveClass(/\bbig\b/);
  const L = await H.layout(frame);
  expect(L.firstCardBottom).toBeLessThanOrEqual(await frame.evaluate(() => innerHeight));
});

test('T46 a phone: the watcher\'s panel is as before, and Browse store fits the screen', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: IPHONE_UA });
  const shop = createShop({ rows: 400 });
  const c = await H.setup(context, shop, { dataRows: 400 });
  const page = await context.newPage();
  await H.startWatcher(page);
  await expect(P(page, '.panel')).toHaveClass(/\bphone\b/);
  await expect(P(page, '.panel')).not.toHaveClass(/\bfold\b/);
  await expect(P(page, '[data-a="fold"]')).toBeHidden();
  expect(await page.evaluate(() => !!document.getElementById('bfa-w').shadowRoot.querySelector('.controls .alerts'))).toBe(false);
  await P(page, '[data-a="opts"]').click();
  await expect(P(page, '.panel')).toHaveClass(/\bopts\b/);
  await P(page, '[data-a="opts"]').click();
  await expect(P(page, '.panel')).not.toHaveClass(/\bopts\b/);
  const frame = await H.openStore(page);
  const L = await H.layout(frame);
  expect(L.docScroll).toBe(L.docClient);
  expect(L.cols).toBe(2);
  ctx = c;
  await context.close();
});
