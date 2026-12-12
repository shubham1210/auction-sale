// The live Browse store against the stand-in shop (specs/004-live-browse-store/contracts/browser-tests.md).
// Every request to the shop's address is answered by shop-stand-in.js; nothing reaches a real address.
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
  await boot(context, page);
  let frame = await H.openStore(page);
  await H.waitLive(frame, 120000);
  await page.reload();
  await page.evaluate(require('node:fs').readFileSync(require('node:path').join(H.ROOT, 'flash-sale-capture.js'), 'utf8'));
  await page.waitForSelector('#bfa-w', { state: 'attached' });
  const t0 = Date.now();
  frame = await H.openStore(page, { timeout: 10000 });
  const ms = Date.now() - t0;
  console.log(`T1: first card ${ms} ms after the click`);
  expect(ms).toBeLessThanOrEqual(2000);
});

test('T2 first visit: Updating, then the list matches the shop @long', async ({ context, page }) => {
  test.setTimeout(15 * 60000);
  let sold = [], added = [];
  const shop = await boot(context, page, {
    rows: 'all',
    before: (s) => { sold = s.list.slice(10, 15); sold.forEach((p) => s.sell(p.id)); added = s.add(3, { price: 777, title: 'Stand-in arrival steel kettle' }); },
  });
  const frame = await H.openStore(page);
  await H.waitHeader(frame, 'Updating from BuyFromAuction', 30000);
  await H.waitLive(frame, 14 * 60000);
  expect(await H.storeUnits(frame)).toBe(shop.inStockCount());
  const links = new Set(await H.storeLinks(frame));
  for (const p of sold) expect(links.has(shop.link(p)), `sold ${p.id} gone`).toBe(false);
  for (const id of added) expect(links.has(shop.link(shop.get(id))), `new ${id} in`).toBe(true);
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

test('T19 a listing skipped when pages shift during a read stays; a sold one becomes Sold out', async ({ context, page }) => {
  test.setTimeout(5 * 60000);
  const shop = await boot(context, page, { clock: true });
  const frame = await H.openStore(page);
  await H.waitLive(frame, 120000);
  const shift = shop.shiftDuringRead(3);
  const gone = shop.list[50];
  shop.sell(gone.id);
  await page.clock.fastForward('31:00');
  await expect.poll(() => shift.done, { timeout: 60000 }).toBe(true);
  await expect.poll(async () => (await H.liveState(frame)).reading, { timeout: 120000 }).toBe(false);
  const skipped = shop.get(shift.skipped);
  expect((await H.cardFor(frame, shop.link(skipped))).sold).toBe(false);
  expect(await H.storeLinks(frame)).toContain(shop.link(skipped));
  expect((await H.cardFor(frame, shop.link(gone)))?.sold ?? true).toBe(true);
  expect(await H.storeLinks(frame)).not.toContain(shop.link(gone));
});

test('T20 a read cut off halfway removes nothing', async ({ context, page }) => {
  const shop = await boot(context, page);
  shop.sell(shop.list[5].id);
  const frame = await H.openStore(page);
  const before = (await H.storeLinks(frame)).sort();
  await expect.poll(() => H.kinds(shop, ['full-read']).filter((e) => /orderby=id/.test(e.url)).length, { timeout: 60000 }).toBeGreaterThanOrEqual(2);
  shop.refuse({ status: 403, count: 1, kinds: ['full-read'] });
  await H.waitHeader(frame, 'Not live: the shop is refusing requests', 60000);
  expect((await H.storeLinks(frame)).sort()).toEqual(before);
});

test('T23 an old bfa-sync.js: not live, and Sync works as today', async ({ context, page }) => {
  await boot(context, page, { setup: { bfaSyncFrom: 'main' } });
  const frame = await H.openStore(page);
  await H.waitHeader(frame, 'Not live: this page’s files are out of step', 30000);
  await frame.locator('#syncBtn').click();
  await expect(frame.locator('#syncFull')).toHaveText('Full refresh');
  await frame.locator('#syncFull').click();
  await expect(frame.locator('#toast')).toContainText('Full refresh done', { timeout: 120000 });
});

// ---------------- User Story 2: new listings, price changes and sell-outs while browsing ----------------

const inFeed = (page, link) => page.evaluate((link) => BFA.feed().some((x) => x.link === link), link);
const firstTitle = (frame) => frame.locator('#grid .card .ct').first().textContent();
async function liveAndFast(context, page, opts = {}) {
  const shop = await boot(context, page, opts);
  const frame = await H.openStore(page);
  await H.waitLive(frame, 120000);
  await page.evaluate(() => BFA.interval(2));
  return { shop, frame };
}
/** The watcher reports a sell-out only for listings it asks for by ID: watch a word, sell, then Check now. */
async function sellViaWatcher(page, shop, id, word) {
  await page.locator('#bfa-w [data-tab="matches"]').click();
  await page.locator('#bfa-w form.addkw input.kw').fill(word);
  await page.locator('#bfa-w form.addkw button[type="submit"]').click();
  await page.waitForTimeout(500);
  shop.sell(id);
  await H.openControls(page);                            // on a computer the pane starts folded (feature 005)
  await page.locator('#bfa-w [data-a="scan"]').click();
  await page.locator('#bfa-w [data-tab="store"]').click();
}

test('T4 a new listing reaches the store within 5 s of New listings', async ({ context, page }) => {
  test.setTimeout(4 * 60000);
  const { shop, frame } = await liveAndFast(context, page);
  await frame.selectOption('#sort', 'new');
  await frame.evaluate(() => scrollTo(0, 0));
  const [id] = shop.add(1, { price: 888, title: 'Stand-in arrival T4 steel flask' });
  const link = shop.link(shop.get(id));
  let tFeed = 0, tStore = 0;
  const end = Date.now() + 60000;
  while (Date.now() < end && !(tFeed && tStore)) {
    if (!tFeed && await inFeed(page, link)) tFeed = Date.now();
    if (!tStore && ((await firstTitle(frame)) || '').includes('T4 steel flask')) tStore = Date.now();
    await page.waitForTimeout(100);
  }
  console.log(`T4: in New listings at +${tFeed ? tFeed - (end - 60000) : '-'} ms, in the store ${tStore - tFeed} ms later`);
  expect(tFeed).toBeGreaterThan(0);
  expect(tStore).toBeGreaterThan(0);
  expect(tStore - tFeed).toBeLessThanOrEqual(5000);
});

test('T5 scrolled down: arrivals wait behind a bar and nothing moves', async ({ context, page }) => {
  test.setTimeout(4 * 60000);
  const { shop, frame } = await liveAndFast(context, page);
  await frame.selectOption('#sort', 'new');
  await frame.evaluate(() => scrollTo(0, 1500));
  await page.waitForTimeout(300);
  const tops = await H.cardTops(frame);
  shop.add(3, { price: 888, title: 'Stand-in arrival T5 steel jug' });
  await expect(frame.locator('#liveMsg')).toHaveText('3 new listings fit your filters', { timeout: 30000 });
  await expect(frame.locator('#liveBar')).toBeVisible();
  const after = await H.cardTops(frame);
  for (const [i, top] of Object.entries(tops)) if (i in after) expect(Math.abs(after[i] - top), `card ${i}`).toBeLessThanOrEqual(1);
  expect(Object.keys(after)).toEqual(Object.keys(tops));
  await frame.locator('#liveGo').click();
  const titles = await frame.locator('#grid .card .ct').allTextContents();
  expect(titles.slice(0, 3).every((t) => t.includes('T5 steel jug'))).toBe(true);
  await expect(frame.locator('#liveBar')).toBeHidden();
});

test('T6 a sell-out the watcher sees: the card leaves at once; unticked, it shows marked Sold out', async ({ context, page }) => {
  test.setTimeout(4 * 60000);
  const { shop, frame } = await liveAndFast(context, page);
  await frame.selectOption('#sort', 'new');
  const [id] = shop.add(1, { price: 888, title: 'Stand-in zebrafish bowl' });
  const link = shop.link(shop.get(id));
  await expect.poll(async () => (await H.cardFor(frame, link))?.inGrid, { timeout: 30000 }).toBe(true);
  const count = async () => Number(((await frame.locator('#count').textContent()) || '').replace(/\D/g, ''));
  const c0 = await count();
  const i = (await H.cardFor(frame, link)).i;
  await sellViaWatcher(page, shop, id, 'zebrafish');
  await expect.poll(async () => (await H.cardFor(frame, link)).inGrid, { timeout: 30000 }).toBe(false);
  expect((await H.cardFor(frame, link)).sold).toBe(true);
  expect(await count()).toBe(c0 - 1);
  await frame.locator('#fSold').uncheck();
  await expect(frame.locator(`#grid article.card[data-i="${i}"] .b.sold`)).toHaveText('Sold out');
  await expect(frame.locator(`#grid article.card[data-i="${i}"]`)).toHaveClass(/sold/);
  expect(await count(), 'sold items are never counted').toBe(c0 - 1);
  await frame.locator('#fSold').check();
  await expect(frame.locator(`#grid article.card[data-i="${i}"]`)).toHaveCount(0);
  expect(await H.storeLinks(frame)).not.toContain(link);
});

test('T7 a price change shows on the card and in the detail panel within 5 s', async ({ context, page }) => {
  test.setTimeout(4 * 60000);
  const { shop, frame } = await liveAndFast(context, page);
  await frame.selectOption('#sort', 'new');
  const [id] = shop.add(1, { price: 1499, title: 'Stand-in arrival T7 steel tiffin' });
  const link = shop.link(shop.get(id));
  await expect.poll(async () => (await H.cardFor(frame, link))?.inGrid, { timeout: 30000 }).toBe(true);
  const i = (await H.cardFor(frame, link)).i;
  await frame.locator(`#grid article.card[data-i="${i}"] .ct button`).click();
  await expect(frame.locator('#dBody .dprice b')).toHaveText('₹1,499');
  shop.reprice(id, 1299);
  await expect(frame.locator('#dBody .dprice b')).toHaveText('₹1,299', { timeout: 15000 });
  await expect(frame.locator(`#grid article.card[data-i="${i}"] .pr b`)).toHaveText('₹1,299');
  expect((await H.cardFor(frame, link)).s).toBe(1299);
  expect(await frame.evaluate((i) => items[i].disc, i)).toBe(Math.round(100 * (1 - 1299 / 2998)));
});

test('T8 category and filter counts follow arrivals and sales', async ({ context, page }) => {
  test.setTimeout(5 * 60000);
  const { shop, frame } = await liveAndFast(context, page);
  const all = async () => Number(((await frame.locator('#cats .cat[data-cat=""] .c').textContent()) || '').replace(/\D/g, ''));
  const noPhoto = async () => Number(((await frame.locator('#photoOpts label:has(input[value="no"]) .c').textContent()) || '').replace(/\D/g, ''));
  const a0 = await all(), p0 = await noPhoto();
  const ids = shop.add(2, { price: 888, title: 'Stand-in arrival T8 walrus mug' });
  await expect.poll(all, { timeout: 30000 }).toBe(a0 + 2);
  await expect.poll(noPhoto, { timeout: 10000 }).toBe(p0 + 2);
  await sellViaWatcher(page, shop, ids[0], 'walrus');
  await expect.poll(all, { timeout: 30000 }).toBe(a0 + 1);
  await expect.poll(noPhoto, { timeout: 10000 }).toBe(p0 + 1);
});

test('T22 New since your last visit: only what arrived while you were away', async ({ context, page }) => {
  test.setTimeout(5 * 60000);
  const shop = await boot(context, page, { clock: true });
  const frame = await H.openStore(page);
  await H.waitLive(frame, 120000);
  await H.hideStoreBy(page, 'tab');
  await page.clock.fastForward('15:00');
  const ids = shop.add(2, { price: 888, title: 'Stand-in arrival T22 otter cup' });
  await expect.poll(() => Promise.all(ids.map((id) => inFeed(page, shop.link(shop.get(id))))).then((r) => r.every(Boolean)), { timeout: 60000 }).toBe(true);
  await page.waitForTimeout(1000);
  await H.showStoreAgain(page, 'tab');
  await expect(frame.locator('#updOpt')).toBeVisible({ timeout: 10000 });
  await expect(frame.locator('#updOpt')).toContainText('New since your last visit');
  await expect(frame.locator('#cUpd')).toHaveText('2', { timeout: 10000 });
  const marked = await frame.evaluate(() => items.filter((x) => x.upd && !x.sold).map((x) => x.t));
  expect(marked.sort()).toEqual(['Stand-in arrival T22 otter cup 1', 'Stand-in arrival T22 otter cup 2']);
});

// ---------------- User Story 3: what the user looks at is checked with the shop ----------------

/** The first row of cards starting at 1500 or below that fits on screen whole: its top, and its cards (feature 005:
 *  rows moved, and a row of cards with many spec chips can be taller than the frame in Big view). */
const rowBelow = (frame, oneUnit = false) => frame.evaluate((oneUnit) => {
  const cards = [...document.querySelectorAll('#grid article.card')].map((el) => { const r = el.getBoundingClientRect(); return { i: +el.dataset.i, y: Math.floor(r.top + scrollY), h: Math.ceil(r.height) }; });
  const tops = [...new Set(cards.map((c) => c.y))].filter((y) => y >= 1500).sort((a, b) => a - b);
  for (const y0 of tops) {
    const row = cards.filter((c) => c.y === y0);
    if (row.every((c) => c.h <= innerHeight)) return { y0, links: row.filter((c) => !oneUnit || items[c.i].us.length === 1).map((c) => items[c.i].us[0]) };
  }
  return { y0: 1500, links: [] };
}, oneUnit);

async function liveWithClock(context, page) {
  const shop = await boot(context, page, { clock: true });
  const frame = await H.openStore(page);
  await H.waitLive(frame, 120000);
  return { shop, frame };
}
const openByLink = (frame, link) => frame.evaluate((link) => { const g = items.find((x) => x.us.includes(link)); openItem(g.i); return g.i; }, link);

test('T9 opening a listing that sold says Sold within 5 s', async ({ context, page }) => {
  test.setTimeout(4 * 60000);
  const { shop, frame } = await liveWithClock(context, page);
  const target = shop.list[350];                         // the watcher asks for in-stock listings only: it can't see this sale
  shop.sell(target.id);
  await page.clock.fastForward('01:05');                 // past the 60 s an opened item counts as fresh
  await H.watcherIdle(page);                             // the jump makes the watcher run a full check; the store waits for it
  const t0 = Date.now();
  await openByLink(frame, shop.link(target));
  await expect(frame.locator('#dCheck')).toHaveText(/^Sold · checked with the shop/, { timeout: 5000 });
  console.log(`T9: Sold shown ${Date.now() - t0} ms after opening`);
  const i = (await H.cardFor(frame, shop.link(target))).i;
  expect(await frame.evaluate((i) => items[i].sold, i)).toBe(true);
});

test('T10 a new screen of results: sold ones say Sold out within 10 s, at most 6 checks a minute', async ({ context, page }) => {
  test.setTimeout(4 * 60000);
  const { shop, frame } = await liveWithClock(context, page);
  await page.clock.fastForward('02:05');                 // past the 2 min a listing counts as fresh
  await H.watcherIdle(page);
  // Three cards that will be fully in view once the frame (only about 500 px tall in Big view) scrolls to a whole row
  // at 1500 or below.
  const { y0, links } = await rowBelow(frame);
  const below = links.slice(0, 3);
  expect(below.length).toBe(3);
  for (const link of below) shop.sell(shop.list.find((p) => shop.link(p) === link).id);
  shop.resetLog();
  const t0 = Date.now();
  await frame.evaluate((y) => scrollTo(0, y), y0);
  for (const link of below) await expect.poll(async () => (await H.cardFor(frame, link)).sold, { timeout: 10000 }).toBe(true);
  console.log(`T10: all three Sold out ${Date.now() - t0} ms after scrolling`);
  await page.waitForTimeout(Math.max(0, 60000 - (Date.now() - t0)));
  const checks = H.kinds(shop, ['store-check'], t0).length;
  console.log(`T10: ${checks} store-check requests in the first minute`);
  expect(checks).toBeLessThanOrEqual(6);
});

test('T11 a check the shop doesn\'t answer: "Couldn’t check with the shop just now"', async ({ context, page }) => {
  test.setTimeout(4 * 60000);
  const { shop, frame } = await liveWithClock(context, page);
  await page.clock.fastForward('01:05');
  await H.watcherIdle(page);
  shop.slow(60000, ['store-check']);
  shop.resetLog();
  await openByLink(frame, shop.link(shop.list[350]));
  await expect(frame.locator('#dCheck')).toHaveText('Checking with the shop…', { timeout: 10000 });
  await expect.poll(() => H.kinds(shop, ['store-check']).length, { timeout: 30000 }).toBeGreaterThan(0);   // on its way to the shop
  await page.clock.fastForward('00:31');                 // the watcher's 30 s limit for a request
  await expect(frame.locator('#dCheck')).toHaveText(/^Couldn’t check with the shop just now · last checked /, { timeout: 10000 });
  shop.slow(0);
});

// ---------------- User Story 4: the store says how live it is, and never slows the watcher ----------------

const STORE_KINDS = ['full-read', 'dates', 'store-check'];
const readStarts = (shop, since = 0) => shop.log().filter((e) => e.kind === 'full-read' && /per_page=1&_fields=prices/.test(e.url) && e.at >= since).length;

test('T12 refused: not live with the reason, quiet during the back-off, then live again', async ({ context, page }) => {
  test.setTimeout(6 * 60000);
  const shop = await boot(context, page, { clock: true });
  const frame = await H.openStore(page);
  await expect.poll(() => H.kinds(shop, ['full-read']).filter((e) => /orderby=id/.test(e.url)).length, { timeout: 60000 }).toBeGreaterThanOrEqual(1);
  shop.refuse({ status: 403, ms: 3600000, kinds: ['full-read', 'store-check'] });
  await H.waitHeader(frame, 'Not live: the shop is refusing requests, trying again at', 60000);
  const refusedAt = Date.now();
  await page.clock.fastForward('00:09');
  await page.waitForTimeout(1500);
  expect(H.kinds(shop, STORE_KINDS, refusedAt + 200), 'no store requests during the back-off').toEqual([]);
  const odd = shop.log().filter((e) => e.kind === 'other' && e.url.startsWith('/wp-json/'));
  expect(odd, 'the store never tries another way of asking').toEqual([]);
  shop.stopRefusing();
  await page.clock.fastForward('10:00');
  await H.waitLive(frame, 120000);
});

test('T13 a security check: not live with that reason, and live again afterwards', async ({ context, page }) => {
  test.setTimeout(6 * 60000);
  const shop = await boot(context, page, { clock: true });
  const frame = await H.openStore(page);
  await expect.poll(() => H.kinds(shop, ['full-read']).length, { timeout: 60000 }).toBeGreaterThanOrEqual(1);
  shop.challenge(true, STORE_KINDS);
  await H.waitHeader(frame, 'Not live: the shop asked for a security check, trying again at', 60000);
  shop.challenge(false);
  await page.clock.fastForward('10:00');
  await H.waitLive(frame, 120000);
});

test('T14 the watcher\'s home-page timing is the same with the store open and reading @long', async ({ context, page }) => {
  test.setTimeout(30 * 60000);
  const shop = await boot(context, page);
  shop.slow(800, ['newest', 'watch-byid']);                    // so a listings request is "in flight" for a while
  const collect = async (ms) => {
    const seen = new Map(), end = Date.now() + ms;
    while (Date.now() < end) {
      for (const r of await page.evaluate(() => BFA.home().recent)) seen.set(r.started, r);
      await page.waitForTimeout(20000);
    }
    const s = [...seen.keys()].sort((a, b) => a - b), gaps = s.slice(1).map((v, i) => v - s[i]).sort((a, b) => a - b);
    return gaps[Math.floor(gaps.length / 2)];
  };
  const closed = await collect(10 * 60000);
  const frame = await H.openStore(page);
  await frame.locator('#syncBtn').click();
  const open = await collect(10 * 60000);
  console.log(`T14: median gap between home-page reads ${closed} ms with the store closed, ${open} ms open`);
  expect(Math.abs(open - closed)).toBeLessThanOrEqual(1000);
  const log = shop.log(), busy = log.filter((e) => ['newest', 'watch-byid'].includes(e.kind));
  const clash = log.filter((e) => STORE_KINDS.includes(e.kind) && busy.some((b) => e.at > b.at && e.at < b.at + 800));
  expect(clash, 'store requests while a listings request was in flight').toEqual([]);
});

test('T15 offline: Not live: no connection; back online: live again with no click', async ({ context, page }) => {
  await boot(context, page);
  const frame = await H.openStore(page);
  await H.waitLive(frame, 120000);
  await context.setOffline(true);
  await H.waitHeader(frame, 'Not live: no connection', 30000);
  await context.setOffline(false);
  await H.waitLive(frame, 60000);
});

test('T16 off screen: the store sends nothing of its own, but still takes in snapshots', async ({ context, page }) => {
  test.setTimeout(8 * 60000);
  const shop = await boot(context, page, { clock: true });
  const frame = await H.openStore(page);
  await H.waitLive(frame, 120000);
  await page.evaluate(() => BFA.interval(2));
  for (const how of ['tab', 'panel', 'browser']) {
    await H.hideStoreBy(page, how);
    const t0 = Date.now();
    await page.clock.fastForward('31:00');
    const [id] = shop.add(1, { price: 888, title: `Stand-in arrival T16 ${how} lamp` });
    await expect.poll(async () => (await H.storeLinks(frame)).includes(shop.link(shop.get(id))), { timeout: 60000 }).toBe(true);
    await page.waitForTimeout(5000);
    expect(H.kinds(shop, STORE_KINDS, t0), `store requests while hidden by ${how}`).toEqual([]);
    await H.showStoreAgain(page, how);
    await H.waitLive(frame, 180000);
    await expect.poll(async () => (await H.liveState(frame)).reading, { timeout: 180000 }).toBe(false);
  }
});

test('T17 two shop tabs share one whole-list read', async ({ context, page }) => {
  test.setTimeout(8 * 60000);
  const shop = createShop({ rows: 400 });
  ctx = await H.setup(context, shop, { dataRows: 400 });
  await context.clock.install();
  const page2 = await context.newPage();
  await H.startWatcher(page);
  await H.startWatcher(page2);
  const f1 = await H.openStore(page), f2 = await H.openStore(page2);
  await H.waitLive(f1, 180000);
  await H.waitLive(f2, 180000);
  await expect.poll(async () => (await H.liveState(f1)).reading || (await H.liveState(f2)).reading, { timeout: 120000 }).toBe(false);
  const t0 = Date.now();
  await context.clock.fastForward('31:00');
  await page.waitForTimeout(3000);
  await expect.poll(async () => (await H.liveState(f1)).reading || (await H.liveState(f2)).reading, { timeout: 180000 }).toBe(false);
  await page.waitForTimeout(3000);
  expect(readStarts(shop, t0), 'read sequences after 31 minutes').toBe(1);
  await expect.poll(async () => JSON.stringify((await H.storeLinks(f1)).sort()) === JSON.stringify((await H.storeLinks(f2)).sort()), { timeout: 30000 }).toBe(true);
});

test('T18 the re-read after 30 minutes happens on screen, not off screen', async ({ context, page }) => {
  test.setTimeout(6 * 60000);
  const shop = await boot(context, page, { clock: true });
  const frame = await H.openStore(page);
  await H.waitLive(frame, 120000);
  let t0 = Date.now();
  await page.clock.fastForward('31:00');
  await expect.poll(() => readStarts(shop, t0), { timeout: 60000 }).toBe(1);
  await expect.poll(async () => (await H.liveState(frame)).reading, { timeout: 120000 }).toBe(false);
  await H.hideStoreBy(page, 'tab');
  t0 = Date.now();
  await page.clock.fastForward('31:00');
  await page.waitForTimeout(5000);
  expect(readStarts(shop, t0)).toBe(0);
});

test('T24 request budget: 30 minutes on screen, 10 store requests a minute or fewer @long', async ({ context, page }) => {
  test.setTimeout(30 * 60000);
  const shop = await boot(context, page, { clock: true });
  const frame = await H.openStore(page);
  await H.waitLive(frame, 120000);
  shop.resetLog();
  for (let step = 0; step < 90; step++) {                  // 90 × 20 s = 30 minutes
    await frame.evaluate((y) => scrollTo(0, y), (step % 6) * 400);
    await page.clock.fastForward('00:20');
    await page.waitForTimeout(400);
  }
  await expect.poll(async () => (await H.liveState(frame)).reading, { timeout: 180000 }).toBe(false);
  const n = H.kinds(shop, STORE_KINDS).length;
  console.log(`T24: ${n} store requests in 30 minutes (${(n / 30).toFixed(1)} a minute)`);
  expect(n).toBeLessThanOrEqual(300);
});

// ---------------- User Story 5: the standalone page is live too, with a watcher tab ----------------

test('T21 standalone page: live with a watcher tab, back to today\'s ways without one', async ({ context, page }) => {
  test.setTimeout(8 * 60000);
  const shop = createShop({ rows: 400 });
  ctx = await H.setup(context, shop, { dataRows: 400 });
  await context.clock.install();
  await H.startWatcher(page);
  const popup = context.waitForEvent('page');
  await page.evaluate(() => BFA.finder());
  const finder = await popup;
  await finder.waitForSelector('#grid .card');
  const f = finder.mainFrame();
  await H.waitLive(f, 180000);
  await expect.poll(async () => (await H.liveState(f)).reading, { timeout: 120000 }).toBe(false);
  await page.close();
  await context.clock.fastForward('02:31');
  await H.waitHeader(f, 'Not live: the Deal watcher tab stopped answering', 60000);
  await context.clock.fastForward('03:01');
  await expect.poll(async () => (await H.liveState(f)).mode, { timeout: 60000 }).toBe('off');
  expect(await H.header(f)).not.toMatch(/Live|Not live|Deal watcher connected/);
  await finder.locator('#syncBtn').click();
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

test('T28 a slow bfa-sync.js (arrives after the list is shown): live, not "out of step"', async ({ context, page }) => {
  // A slower file host than GitHub Pages (found on the real shop with the branch's test link).
  await boot(context, page, {
    before: () => context.route('https://shubham1210.github.io/auction-sale/bfa-sync.js*', async (route) => {
      await new Promise((r) => setTimeout(r, 4000));
      await route.fallback();
    }),
  });
  const frame = await H.openStore(page);
  expect(await frame.evaluate(() => !!window.BFASync)).toBe(false);                 // the list is up before the file
  await expect.poll(() => H.header(frame), { timeout: 60000 }).toMatch(/^(Updating from|Live from) BuyFromAuction/);
  expect(await H.header(frame)).not.toContain('out of step');
  await H.waitHeader(frame, 'Live from BuyFromAuction', 120000);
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

test('T30 Browse store falls back to GitHub Pages inside the panel: live, photos as on GitHub Pages', async ({ context, page }) => {
  // The shop's page stops the store page from starting inside it (here: a security policy that blocks its scripts),
  // so after 12 s the watcher loads it from GitHub Pages instead. There it is on another address: the shop's
  // hotlink protection refuses its pictures, as on the standalone page today (T27).
  const shop = createShop({ rows: 400, hotlink: true, csp: "script-src 'self'" });
  ctx = await H.setup(context, shop, { dataRows: 400 });
  await H.startWatcher(page);
  const frame = await H.openStore(page, { timeout: 60000 });
  expect(frame.url()).toMatch(/^https:\/\/shubham1210\.github\.io\//);
  expect(await frame.evaluate(() => ON_SHOP)).toBe(false);
  await H.waitHeader(frame, 'Live from BuyFromAuction', 180000);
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

test('T37 sold listings on screen leave at once; unticked they show marked; Clear all ticks it again', async ({ context, page }) => {
  test.setTimeout(5 * 60000);
  const { shop, frame } = await liveWithClock(context, page);
  await page.clock.fastForward('02:05');                 // past the 2 min a listing counts as fresh
  await H.watcherIdle(page);
  await expect(frame.locator('#fSold')).toBeChecked();
  // A whole row at 1500 or below, fully on screen once scrolled there (one-unit items, so a sale empties them).
  const { y0, links: row } = await rowBelow(frame, true);
  expect(row.length, 'cards fully on screen once scrolled').toBeGreaterThanOrEqual(3);
  const num = async (sel) => Number(((await frame.locator(sel).textContent()) || '').replace(/\D/g, ''));
  const c0 = await num('#count'), a0 = await num('#cats .cat[data-cat=""] .c');
  for (const link of row) shop.sell(shop.list.find((p) => shop.link(p) === link).id);
  await frame.evaluate((y) => scrollTo(0, y), y0);
  for (const link of row) await expect.poll(async () => (await H.cardFor(frame, link)).inGrid, { timeout: 15000 }).toBe(false);
  expect(await num('#count')).toBe(c0 - row.length);
  await expect.poll(() => num('#cats .cat[data-cat=""] .c'), { timeout: 10000 }).toBe(a0 - row.length);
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

test('T38 the open item sells: the panel stays open, says Sold out, offers no cart; its card leaves', async ({ context, page }) => {
  test.setTimeout(4 * 60000);
  const { shop, frame } = await liveWithClock(context, page);
  await page.clock.fastForward('01:05');                 // past the 60 s an opened item counts as fresh
  await H.watcherIdle(page);
  // A one-unit item whose card is in the grid, so the sale empties it and its card has to go.
  const link = await frame.evaluate(() => [...document.querySelectorAll('#grid article.card')].map((el) => items[+el.dataset.i]).find((x) => x.us.length === 1).us[0]);
  const target = shop.list.find((p) => shop.link(p) === link);
  expect((await H.cardFor(frame, link)).inGrid).toBe(true);
  shop.sell(target.id);
  await openByLink(frame, link);
  await expect(frame.locator('#dCheck')).toHaveText(/^Sold · checked with the shop/, { timeout: 10000 });
  await expect(frame.locator('#drawer')).toHaveClass(/\bon\b/);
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
  await H.waitLive(frame, 180000);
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

test('T40 a list saved before grades: the shop is read at once, grades arrive, mixed groups split, single ones stay put', async ({ context, page }) => {
  test.setTimeout(8 * 60000);
  const shop = createShop({ rows: 400 });               // no grades yet
  ctx = await H.setup(context, shop, { dataRows: 400 });
  await H.startWatcher(page);
  let frame = await H.openStore(page);
  await H.waitLive(frame, 180000);
  await expect.poll(async () => (await H.liveState(frame)).reading, { timeout: 60000 }).toBe(false);
  // Reload, and before the store starts again (it saves its list when the tab goes), make the saved list look like
  // feature 004's: 15 fields a row, and no `graded`.
  await page.reload();
  const saved = await page.evaluate(() => new Promise((res, rej) => {
    const r = indexedDB.open('bfa-finder', 1);
    r.onerror = () => rej(r.error);
    r.onsuccess = () => {
      const tx = r.result.transaction('kv', 'readwrite'), kv = tx.objectStore('kv'), q = kv.get('dataset');
      let out = null;
      q.onsuccess = () => {
        const v = q.result;
        v.rows = v.rows.map((row) => row.slice(0, 15));
        delete v.src.graded;
        kv.put(v, 'dataset');
        const two = v.rows.findIndex((row) => Array.isArray(row[12]) && row[12].length === 2 && row[12].every(Boolean));
        const one = v.rows.findIndex((row) => Array.isArray(row[12]) && row[12].length === 1 && row[12][0]);
        out = { two: v.rows[two][12], oneId: v.rows[one][12][0], oneAt: one };
      };
      tx.oncomplete = () => res(out);
      tx.onerror = () => rej(tx.error);
    };
  }));
  expect(saved.two.length).toBe(2);
  shop.grades(true);
  shop.grade(saved.two[0], 'Prime > Superb Condition');
  shop.grade(saved.two[1], 'Prime > Good Condition');
  shop.grade(saved.oneId, 'Good Condition');
  await page.evaluate(require('node:fs').readFileSync(require('node:path').join(H.ROOT, 'flash-sale-capture.js'), 'utf8'));
  await page.waitForSelector('#bfa-w', { state: 'attached' });
  shop.resetLog();
  const t0 = Date.now();
  frame = await H.openStore(page);
  // The last complete read is minutes old, not 30: only the missing grades make it read again, at once. It starts at
  // once; its requests wait for gaps between the just-started watcher's own checks, as every store read does (004 R2).
  await expect.poll(() => frame.evaluate(() => !!live.reading), { timeout: 10000 }).toBe(true);
  await expect.poll(() => H.kinds(shop, ['full-read'], t0).length, { timeout: 90000 }).toBeGreaterThan(0);
  await expect.poll(() => frame.evaluate(() => !!SRC.graded && !live.reading), { timeout: 180000 }).toBe(true);
  const after = await frame.evaluate((ids) => {
    const of = (id) => items.filter((x) => !x.sold && x.ids.includes(id));
    return {
      wrong: items.filter((x) => !x.sold && x.ids.some(Boolean)).map((x) => ({ g: x.g, ids: x.ids })),
      two: [of(ids.two[0]), of(ids.two[1])].map((l) => l.map((x) => ({ i: x.i, g: x.g, n: x.us.length }))),
      one: of(ids.oneId).map((x) => ({ i: x.i, g: x.g })),
    };
  }, saved);
  for (const x of after.wrong) for (const id of x.ids.filter(Boolean)) expect(x.g, `listing ${id}`).toBe(shop.gradeOf(id));
  expect(after.two[0].length).toBe(1);
  expect(after.two[1].length).toBe(1);
  expect(after.two[0][0].i).not.toBe(after.two[1][0].i);
  expect(after.two.map((l) => l[0].g).sort()).toEqual(['Prime > Good Condition', 'Prime > Superb Condition']);
  expect(after.one).toEqual([{ i: saved.oneAt, g: 'Good Condition' }]);
  expect(await frame.evaluate(async () => (await IDB.get('dataset')).src.graded)).toBe(1);
  const odd = shop.log().filter((e) => e.kind === 'other' && e.url.startsWith('/wp-json/'));
  expect(odd, 'no new kinds of request').toEqual([]);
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
  await H.waitLive(frame, 180000);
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
  await H.waitLive(frame, 180000);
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
