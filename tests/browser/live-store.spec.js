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

test('T6 a sell-out the watcher sees: Sold out in place, gone after the next change', async ({ context, page }) => {
  test.setTimeout(4 * 60000);
  const { shop, frame } = await liveAndFast(context, page);
  await frame.selectOption('#sort', 'new');
  const [id] = shop.add(1, { price: 888, title: 'Stand-in zebrafish bowl' });
  const link = shop.link(shop.get(id));
  await expect.poll(async () => (await H.cardFor(frame, link))?.inGrid, { timeout: 30000 }).toBe(true);
  const i = (await H.cardFor(frame, link)).i;
  await sellViaWatcher(page, shop, id, 'zebrafish');
  await expect(frame.locator(`#grid article.card[data-i="${i}"] .b.sold`)).toHaveText('Sold out', { timeout: 30000 });
  await expect(frame.locator(`#grid article.card[data-i="${i}"]`)).toHaveClass(/sold/);
  await frame.selectOption('#sort', 'disc');
  expect(await H.storeLinks(frame)).not.toContain(link);
  await expect(frame.locator('#grid .card .ct', { hasText: 'zebrafish' })).toHaveCount(0);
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
  // Three cards that will be fully in view once the frame (only about 500 px tall in Big view) scrolls to 1500.
  const below = await frame.evaluate(() => [...document.querySelectorAll('#grid article.card')]
    .map((el) => { const r = el.getBoundingClientRect(); return { i: +el.dataset.i, y: r.top + scrollY, h: r.height }; })
    .filter((c) => c.y >= 1500 && c.y + c.h <= 1500 + innerHeight).slice(0, 3).map((c) => items[c.i].us[0]));
  expect(below.length).toBe(3);
  for (const link of below) shop.sell(shop.list.find((p) => shop.link(p) === link).id);
  shop.resetLog();
  const t0 = Date.now();
  await frame.evaluate(() => scrollTo(0, 1500));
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
