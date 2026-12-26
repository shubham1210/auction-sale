// Browser tests for feature 006 (specs/006-sync-only-on-click/contracts/browser-tests.md): the Browse store reads
// the shop only when the user clicks Sync, reads it from the most expensive listing down as the whole truth,
// updates the screen once, and can be cleared. Every request to the shop's address is answered by
// shop-stand-in.js; nothing reaches a real address.
//   BFA_FROM_MAIN=yes  runs them against main's index.html and bfa-sync.js (the "red first" runs: they must fail).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { createShop } = require('./shop-stand-in');
const H = require('./helpers');

const FROM_MAIN = process.env.BFA_FROM_MAIN === 'yes';
const BUILD = FROM_MAIN ? { indexFrom: 'main', bfaSyncFrom: 'main' } : {};
const WATCHER = () => fs.readFileSync(path.join(H.ROOT, 'flash-sale-capture.js'), 'utf8');

let ctx = null;
test.afterEach(async () => {
  if (ctx) expect(ctx.blocked, 'requests to real addresses were blocked').toEqual([]);
  ctx = null;
});

async function boot(context, page, opts = {}) {
  const shop = createShop({ rows: opts.rows ?? 400, hotlink: !!opts.hotlink, grades: !!opts.grades });
  ctx = await H.setup(context, shop, { dataRows: opts.rows === 'all' ? null : (opts.rows ?? 400), ...BUILD, ...opts.setup });
  if (opts.clock) await page.clock.install();
  if (opts.before) await opts.before(shop);
  await H.startWatcher(page);
  return shop;
}
/** Close and reopen the shop tab: reload it and start the watcher again, as a console paste does. */
async function restart(page) {
  await page.reload();
  await page.evaluate(WATCHER());
  await page.waitForSelector('#bfa-w', { state: 'attached' });
}
const linkOf = (shop, id) => shop.link(shop.get(id));
const byLink = (shop, link) => shop.list.find((p) => shop.link(p) === link);
/** The links of the cards in #grid, in order. */
const gridLinks = (frame) => frame.evaluate(() => [...document.querySelectorAll('#grid article.card')].flatMap((el) => items[+el.dataset.i].us));

// The detail panel's check line (contract store-page.md, "Detail panel check line").
const TIME = String.raw`\d{1,2} \w{3}, \d{1,2}:\d{2} (am|pm)`;
const CHECK_LINES = [
  new RegExp(`^In stock when last read from the shop · ${TIME}$`, 'i'),
  new RegExp(String.raw`^In stock · price changed to ₹[\d,]+ \(was ₹[\d,]+\) at the last Sync · ` + TIME + '$', 'i'),
  new RegExp(`^Sold out · found at the Sync of ${TIME}$`, 'i'),
  /^From the built-in list of \d{1,2} \w{3} 2026 · click Sync to read the shop$/,
  /^From your own file · click Sync to read the shop$/,
];

// ---------------- User Story 1: the store never reads the shop or changes the list on its own ----------------

test('T47 nothing on its own: an hour of scrolling and idling sends nothing and changes nothing', async ({ context, page }) => {
  test.setTimeout(12 * 60000);
  const shop = await boot(context, page, { clock: true, rows: 400 });
  let frame = await H.openStore(page);
  await H.syncNow(frame);
  // The shop changes underneath: 40 sold, 20 new, 20 repriced. The watcher, sped up, reports them.
  const inStock = shop.list.filter((p) => p.inStock && p.s >= 100);
  inStock.slice(0, 40).forEach((p) => shop.sell(p.id));
  const added = shop.add(20, { price: 888, title: 'Stand-in arrival T47 steel cup' });
  inStock.slice(40, 60).forEach((p) => shop.reprice(p.id, p.s - 7));
  await restart(page);
  await page.evaluate(() => BFA.interval(2));
  frame = await H.openStore(page);
  shop.resetLog();
  const t0 = Date.now();
  const before = await H.screen(frame);
  for (let step = 0; step < 30; step++) {                   // 30 × 20 s = 10 minutes of scrolling
    await frame.evaluate(() => scrollBy(0, innerHeight));
    if (await frame.locator('#more').isVisible()) await frame.locator('#more').click();
    await page.clock.fastForward('00:20');
    await page.waitForTimeout(250);
  }
  await page.clock.fastForward('50:00');                    // then 50 minutes idle
  await page.waitForTimeout(3000);
  expect(H.storeCalls(shop, t0), 'store requests nobody asked for').toEqual([]);
  const after = await H.screen(frame);
  const now = new Map(after.cards.map((c) => [c.i, c]));
  for (const c of before.cards) expect(now.get(c.i), `card ${c.i}`).toEqual(c);
  expect({ count: after.count, cats: after.cats, filters: after.filters }).toEqual({ count: before.count, cats: before.cats, filters: before.filters });
  const s = await H.liveState(frame);
  expect([s.mode, s.reading]).toEqual(['live', false]);
  // The watcher did see the changes: its feed was on.
  await expect.poll(() => page.evaluate((links) => links.every((l) => BFA.feed().some((x) => x.link === l)), added.map((id) => linkOf(shop, id))), { timeout: 60000 }).toBe(true);
});

test('T52 opening an item sends nothing, and says when the list last read it', async ({ context, page }) => {
  test.setTimeout(8 * 60000);
  const shop = await boot(context, page, { rows: 400 });
  const frame = await H.openStore(page);
  const openTen = async () => {
    const t = Date.now(), lines = [];
    const idx = await frame.evaluate(() => [...document.querySelectorAll('#grid article.card')].slice(0, 10).map((el) => el.dataset.i));
    for (const i of idx) {
      await frame.locator(`#grid article.card[data-i="${i}"] .ct button`).click();
      await expect(frame.locator('#drawer')).toHaveClass(/\bon\b/);
      lines.push(((await frame.locator('#dCheck').textContent()) || '').trim());
      await frame.locator('#dClose').click();
      await expect(frame.locator('#drawer')).not.toHaveClass(/\bon\b/);
    }
    return { t, lines };
  };
  const expectLines = (lines) => { for (const l of lines) expect(CHECK_LINES.some((rx) => rx.test(l)), `check line "${l}"`).toBe(true); };
  // The built-in list.
  let r = await openTen();
  expect(H.storeCalls(shop, r.t)).toEqual([]);
  expectLines(r.lines);
  // A synced list, then a second Sync that finds two listings sold.
  await H.syncNow(frame);
  const two = await frame.evaluate(() => [...document.querySelectorAll('#grid article.card')].map((el) => items[+el.dataset.i]).filter((x) => x.us.length === 1).slice(0, 2).map((x) => x.us[0]));
  expect(two.length).toBe(2);
  for (const l of two) shop.sell(byLink(shop, l).id);
  await H.syncNow(frame);
  r = await openTen();
  expect(H.storeCalls(shop, r.t)).toEqual([]);
  expectLines(r.lines);
  // A listing found sold at the Sync, shown with Hide sold-out items unticked.
  await frame.locator('#fSold').uncheck();
  const t = Date.now();
  const i = await frame.evaluate((l) => items.find((x) => x.u === l || x.us.includes(l)).i, two[0]);
  await frame.locator(`#grid article.card[data-i="${i}"] .ct button`).click();
  await expect(frame.locator('#dCheck')).toHaveText(CHECK_LINES[2]);
  await expect(frame.locator('#dBody .cartbtn')).toHaveCount(0);
  expect(H.storeCalls(shop, t)).toEqual([]);
});

test('T56(a) nothing kept: the built-in list shows, and nothing is read for 31 minutes', async ({ context, page }) => {
  const shop = await boot(context, page, { clock: true });
  const frame = await H.openStore(page);
  await expect(frame.locator('#grid article.card').first()).toBeVisible();
  // A store request waits for a gap between the watcher's own checks (004 R2): let those finish before looking.
  await H.watcherIdle(page);
  await page.waitForTimeout(10000);
  await page.clock.fastForward('31:00');
  await H.watcherIdle(page);
  await page.waitForTimeout(10000);
  expect(H.storeCalls(shop)).toEqual([]);
});

test('T56(b) a list kept by main\'s page shows within 2 s, with no request', async ({ context, page }) => {
  test.setTimeout(6 * 60000);
  const shop = await boot(context, page, { setup: { indexFrom: 'main', bfaSyncFrom: 'main' } });
  let frame = await H.openStore(page);
  // main's page reads the whole shop by itself at opening, and keeps the result.
  await expect.poll(() => frame.evaluate(() => live.fullAt > 0 && !live.reading), { timeout: 180000 }).toBe(true);
  const kept = await frame.evaluate(async () => unpack((await IDB.get('dataset')).rows).flatMap((x) => x.us).sort());
  await context.unroute('https://shubham1210.github.io/**');
  await H.routeFinder(context, { dataRows: 400, ...BUILD });
  await restart(page);
  shop.resetLog();
  const t0 = Date.now();
  frame = await H.openStore(page, { timeout: 10000 });
  const ms = Date.now() - t0;
  console.log(`T56(b): first card ${ms} ms after the click`);
  expect(ms).toBeLessThanOrEqual(2000);
  expect((await H.storeLinks(frame)).sort()).toEqual(kept);
  await page.waitForTimeout(10000);
  expect(H.storeCalls(shop)).toEqual([]);
});

test('T56(c) opening draws the kept list first: no flash of the built-in list', async ({ context, page }) => {
  test.setTimeout(6 * 60000);
  const shop = await boot(context, page);
  let frame = await H.openStore(page);
  // The links on the built-in list's first screen leave the kept list: sold, then a Sync.
  const first = await gridLinks(frame);
  for (const l of first) { const p = byLink(shop, l); if (p) shop.sell(p.id); }
  await H.syncNow(frame);
  await expect.poll(async () => (await H.storeLinks(frame)).filter((l) => first.includes(l)), { timeout: 120000 }).toEqual([]);
  // Record the links of the first cards ever drawn in the store's frame (the one with #grid).
  await context.addInitScript(() => {
    const mo = new MutationObserver(() => {
      if (window.__first) return;
      const cards = document.querySelectorAll('#grid article.card');
      if (!cards.length) return;
      window.__first = [...cards].flatMap((c) => items[+c.dataset.i].us);
      mo.disconnect();
    });
    mo.observe(document, { childList: true, subtree: true });
  });
  await restart(page);
  frame = await H.openStore(page);
  const seen = await frame.evaluate(() => window.__first || null);
  expect(seen, 'the first cards drawn were recorded').not.toBeNull();
  const sold = new Set(first);
  expect(seen.filter((l) => sold.has(l)), 'sold links among the first cards drawn').toEqual([]);
});

// ---------------- User Story 2: Sync reads the whole shop, once, when the user clicks ----------------

/** Open the Sync panel and click Sync the whole shop, without waiting for the read. */
async function clickSync(frame) {
  if (!(await frame.locator('#syncPop').isVisible())) await frame.locator('#syncBtn').click();
  await frame.locator('#syncFull').click();
}
const readingNow = (frame) => frame.evaluate(() => !!live.reading);
async function readDone(frame, timeout = 180000) {
  await expect.poll(() => readingNow(frame), { timeout, intervals: [250, 500, 1000] }).toBe(false);
}
/** The first card overlapping the frame's viewport: its data-i and top. */
const topCard = (frame) => frame.evaluate(() => {
  for (const el of document.querySelectorAll('#grid article.card')) {
    const r = el.getBoundingClientRect();
    if (r.bottom > 0 && r.top < innerHeight) return { i: el.dataset.i, top: r.top };
  }
  return null;
});

test('T48 one Sync: nothing changes on screen while it reads, then the list changes once', async ({ context, page }) => {
  test.setTimeout(8 * 60000);
  const shop = await boot(context, page, { rows: 400 });
  const frame = await H.openStore(page);
  await H.syncNow(frame);
  const inStock = shop.list.filter((p) => p.inStock && p.s >= 100);
  const added = shop.add(50, { price: 999, title: 'Stand-in arrival T48 steel bowl' });
  const sold = inStock.slice(0, 40), repriced = inStock.slice(40, 60);
  sold.forEach((p) => shop.sell(p.id));
  repriced.forEach((p) => shop.reprice(p.id, p.s - 9));
  shop.slow(800, ['full-read']);
  const t0 = Date.now();
  const w1 = await H.watchScreen(frame);
  await clickSync(frame);
  await expect.poll(() => H.pageOrder(shop, t0).length, { timeout: 60000 }).toBeGreaterThanOrEqual(1);
  expect((await w1.stop()).callbacks, 'changes on screen while the user does nothing').toBe(0);
  // The user's own redraws while it reads (excluded): a search typed and cleared, and a scroll.
  await frame.locator('#q').fill('xyz');
  await page.waitForTimeout(400);
  await frame.locator('#q').fill('');
  await page.waitForTimeout(400);
  await frame.evaluate(() => scrollTo(0, 1500));
  await page.waitForTimeout(700);
  expect(await readingNow(frame), 'still reading').toBe(true);
  const anchor = await topCard(frame);
  const focused = await frame.evaluate(() => document.activeElement && document.activeElement.id);
  const w2 = await H.watchScreen(frame);
  await readDone(frame);
  expect((await w2.stop()).callbacks, 'one change on screen, at the end').toBe(1);
  shop.slow(0);
  expect(await H.storeUnits(frame)).toBe(shop.inStockCount());
  const links = new Set(await H.storeLinks(frame));
  for (const p of sold) expect(links.has(shop.link(p)), `sold ${p.id} gone`).toBe(false);
  for (const id of added) expect(links.has(linkOf(shop, id)), `new ${id} in`).toBe(true);
  for (const p of repriced) expect((await H.cardFor(frame, shop.link(p))).s, `repriced ${p.id}`).toBe(p.s);
  expect(H.kinds(shop, ['store-check'], t0)).toEqual([]);
  await expect(frame.locator('#toast')).toHaveText(/^Synced: [\d,]+ in stock, 50 new, 40 sold, 20 repriced\.$/);
  // The listing in view stays in view, unless it sold; the focus stays where it was.
  const g = await frame.evaluate((i) => ({ sold: !!items[+i].sold, el: !!document.querySelector(`#grid article.card[data-i="${i}"]`) }), anchor.i);
  if (!g.sold) {
    expect(g.el).toBe(true);
    const top = await frame.evaluate((i) => document.querySelector(`#grid article.card[data-i="${i}"]`).getBoundingClientRect().top, anchor.i);
    expect(Math.abs(top - anchor.top), 'the card at the top of the screen stays put').toBeLessThanOrEqual(2);
  }
  expect(await frame.evaluate(() => document.activeElement && document.activeElement.id)).toBe(focused);
});

test('T58 listings sell while a Sync reads: none that stayed in stock is lost, none sold ahead of the read is kept', async ({ context, page }) => {
  test.setTimeout(8 * 60000);
  const shop = await boot(context, page, { rows: 1800 });
  const frame = await H.openStore(page);
  await H.syncNow(frame);
  const plan = shop.sellDuringRead({ count: 30 });
  const t0 = Date.now();
  await H.syncNow(frame);
  console.log(`T58: ${plan.passed.length} sold on pages already read, ${plan.ahead.length} on pages not read yet`);
  expect(plan.ahead.length).toBeGreaterThan(0);
  const links = new Set(await H.storeLinks(frame));
  const missing = shop.list.filter((p) => p.inStock && p.s >= 50 && p.s <= 159300 && !links.has(shop.link(p))).map((p) => p.id);
  expect(missing, 'listings still in stock that the store lost').toEqual([]);
  for (const id of plan.ahead) expect(links.has(linkOf(shop, id)), `sold ahead of the read: ${id}`).toBe(false);
  expect(H.kinds(shop, ['store-check'], t0)).toEqual([]);
});

test('T59 most expensive first: last page to first, by price, in stock only, and the screen changes once', async ({ context, page }) => {
  test.setTimeout(8 * 60000);
  const shop = await boot(context, page, { rows: 1800 });
  const frame = await H.openStore(page);
  const P = Math.ceil(shop.inStockCount() / 100);
  shop.slow(200, ['full-read']);
  await frame.evaluate(() => {
    window.__prices = [];
    new MutationObserver(() => {
      const m = /now at ₹([\d,]+)/.exec(document.getElementById('syncStatus').textContent || '');
      if (m) window.__prices.push(Number(m[1].replace(/,/g, '')));
    }).observe(document.getElementById('syncStatus'), { childList: true, characterData: true, subtree: true });
  });
  const t0 = Date.now();
  const w = await H.watchScreen(frame);
  await H.syncNow(frame);
  expect((await w.stop()).callbacks, 'the screen changes once').toBe(1);
  expect(H.pageOrder(shop, t0)).toEqual(Array.from({ length: P }, (_, k) => P - k));
  const log = H.kinds(shop, ['full-read'], t0);
  const count = log.findIndex((e) => /[?&]_fields=id(&|$)/.test(e.url) && /[?&]per_page=1(&|$)/.test(e.url));
  const firstPage = log.findIndex((e) => /[?&]per_page=100(&|$)/.test(e.url));
  expect(count, 'one counting request before the first page').toBeGreaterThanOrEqual(0);
  expect(count).toBeLessThan(firstPage);
  for (const e of log.filter((x) => /[?&]per_page=100(&|$)/.test(x.url))) {
    const q = new URL(e.url, 'https://buyfromauction.in').searchParams;
    expect([q.get('orderby'), q.get('order'), q.get('stock_status')], e.url).toEqual(['price', 'asc', 'instock']);
  }
  const prices = await frame.evaluate(() => window.__prices);
  expect(prices.length).toBeGreaterThan(0);
  for (let k = 1; k < prices.length; k++) expect(prices[k], `price ${k}`).toBeLessThanOrEqual(prices[k - 1]);
});

test('T49 the whole catalogue: one Sync from the built-in list matches the shop @long', async ({ context, page }) => {
  test.setTimeout(30 * 60000);
  const shop = await boot(context, page, { rows: 'all' });
  const frame = await H.openStore(page);
  // (a) From the built-in list. It has no shop IDs, so every publish date is looked up, as after Clear (SC-010).
  const t0 = Date.now();
  await H.syncNow(frame, { timeout: 15 * 60000 });
  const first = (Date.now() - t0) / 1000;
  console.log(`T49(a): ${Math.round(first)} s for ${shop.inStockCount()} listings, ${H.storeCalls(shop, t0).length} store requests`);
  expect(await H.storeUnits(frame)).toBe(shop.inStockCount());
  expect(H.reads(shop, t0)).toBe(1);
  expect(first, 'a Sync from the built-in list, in seconds (SC-010)').toBeLessThanOrEqual(10 * 60);
  // A Sync of a list already synced (SC-003): sales, arrivals and new prices since.
  const inStock = shop.list.filter((p) => p.inStock && p.s >= 100);
  inStock.slice(0, 40).forEach((p) => shop.sell(p.id));
  inStock.slice(40, 60).forEach((p) => shop.reprice(p.id, p.s - 9));
  shop.add(30, { price: 999, title: 'Stand-in arrival T49 steel plate' });
  const t2 = Date.now();
  await H.syncNow(frame, { timeout: 15 * 60000 });
  const again = (Date.now() - t2) / 1000;
  console.log(`T49(a): a second Sync ${Math.round(again)} s, ${H.storeCalls(shop, t2).length} store requests`);
  expect(await H.storeUnits(frame)).toBe(shop.inStockCount());
  expect(again, 'a Sync of a list already synced, in seconds (SC-003)').toBeLessThanOrEqual(5 * 60);
  // (b) Clear, then one Sync: every publish date is looked up again.
  await H.clearStore(frame);
  const t1 = Date.now();
  await H.syncNow(frame, { timeout: 10 * 60000 });
  console.log(`T49(b): ${Math.round((Date.now() - t1) / 1000)} s after Clear`);
  expect(await H.storeUnits(frame)).toBe(shop.inStockCount());
  expect(H.reads(shop, t1)).toBe(1);
  expect(H.kinds(shop, ['dates'], t1).length).toBeGreaterThanOrEqual(Math.floor(shop.inStockCount() / 100));
});

/** A fresh shop tab with a synced store, in a context of its own (with the fake clock), for one case of T50. */
async function freshSynced(browser) {
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();
  const shop = createShop({ rows: 400 });
  const { blocked } = await H.setup(context, shop, { dataRows: 400, ...BUILD });
  await page.clock.install();
  await H.startWatcher(page);
  const frame = await H.openStore(page);
  await H.syncNow(frame);
  const before = await H.screen(frame);
  shop.resetLog();
  return { context, page, shop, frame, before, blocked };
}

test('T50 nine ways a Sync ends without changing the list, and nothing more is read by itself', async ({ browser }) => {
  test.setTimeout(30 * 60000);
  const cases = [
    ['1 cancel', async (s) => {
      s.shop.slow(800, ['full-read']);
      await clickSync(s.frame);
      await expect.poll(() => H.reads(s.shop), { timeout: 60000 }).toBe(1);
      await s.frame.locator('#syncCancel').click();
      await readDone(s.frame);
      await expect(s.frame.locator('#syncStatus')).toHaveText('Stopped. Nothing was changed.');
    }],
    ['2 tab closed mid-read', async (s) => {
      s.shop.slow(800, ['full-read']);
      await clickSync(s.frame);
      await expect.poll(() => H.reads(s.shop), { timeout: 60000 }).toBe(1);
      await restart(s.page);
      s.frame = await H.openStore(s.page);
    }],
    ['3 no connection', async (s) => {
      s.shop.slow(800, ['full-read']);
      await clickSync(s.frame);
      await expect.poll(() => H.reads(s.shop), { timeout: 60000 }).toBe(1);
      await s.context.setOffline(true);
      await readDone(s.frame);
      await s.context.setOffline(false);
      await expect.poll(async () => (await H.liveState(s.frame)).mode, { timeout: 30000 }).toBe('live');
    }],
    ['4 refused, then 8 a click during the wait', async (s) => {
      s.shop.refuse({ status: 403, count: 1, kinds: ['full-read'] });
      await clickSync(s.frame);
      await expect.poll(async () => (await H.liveState(s.frame)).reason, { timeout: 60000 }).toBe('refused');
      await readDone(s.frame);
      const t = Date.now();
      await clickSync(s.frame);
      await expect(s.frame.locator('#toast')).toHaveText(/try Sync again after \d{1,2}:\d{2} (am|pm)/i);
      await s.page.waitForTimeout(2000);
      expect(H.storeCalls(s.shop, t), 'nothing sent during the wait').toEqual([]);
    }],
    ['5 security check page', async (s) => {
      s.shop.challenge(true, ['full-read']);
      await clickSync(s.frame);
      await expect.poll(async () => (await H.liveState(s.frame)).reason, { timeout: 60000 }).toBe('challenge');
      await readDone(s.frame);
    }],
    ['6 cut off halfway', async (s) => {
      s.shop.slow(500, ['full-read']);
      await clickSync(s.frame);
      await expect.poll(() => H.pageOrder(s.shop).length, { timeout: 60000 }).toBeGreaterThanOrEqual(2);
      s.shop.refuse({ status: 403, count: 1, kinds: ['full-read'] });
      await readDone(s.frame);
    }],
    ['7 no listings at all', async (s) => {
      s.shop.list.forEach((p) => { p.inStock = false; });
      await clickSync(s.frame);
      await expect(s.frame.locator('#toast')).toHaveText('The shop returned no listings, so nothing was changed.', { timeout: 60000 });
      await readDone(s.frame);
    }],
    ['9 a second click while it reads', async (s) => {
      s.shop.slow(500, ['full-read']);
      await clickSync(s.frame);
      await expect.poll(() => H.reads(s.shop), { timeout: 60000 }).toBe(1);
      await s.frame.evaluate(() => startSync('full'));
      await expect(s.frame.locator('#toast')).toHaveText('A Sync is already running.');
      await readDone(s.frame);
      expect(H.reads(s.shop)).toBe(1);
    }],
  ];
  for (const [name, run] of cases) {
    await test.step(name, async () => {
      const s = await freshSynced(browser);
      try {
        await run(s);
        s.shop.slow(0);
        expect(await H.screen(s.frame), 'the list on screen is unchanged').toEqual(s.before);
        const n = H.reads(s.shop);
        await s.page.clock.fastForward('02:00:00');
        await s.page.waitForTimeout(3000);
        expect(H.reads(s.shop), 'no read of its own afterwards').toBe(n);
        expect(s.blocked, 'requests to real addresses were blocked').toEqual([]);
      } finally {
        await s.context.close();
      }
    });
  }
});

test('T53 two tabs: neither reads by itself; a Sync in one leaves the other alone; two clicks make one read', async ({ context, page }) => {
  test.setTimeout(10 * 60000);
  const shop = createShop({ rows: 400 });
  ctx = await H.setup(context, shop, { dataRows: 400, ...BUILD });
  await context.clock.install();
  const page2 = await context.newPage();
  await H.startWatcher(page);
  await H.startWatcher(page2);
  const f1 = await H.openStore(page);
  let f2 = await H.openStore(page2);
  // 1. Time passes: neither reads.
  let t = Date.now();
  await context.clock.fastForward('31:00');
  await page.waitForTimeout(3000);
  expect(H.reads(shop, t), 'reads of their own').toBe(0);
  // 2. A Sync in tab 1 only: tab 2's screen doesn't change until it is opened again.
  const gone = (await gridLinks(f1)).slice(0, 3);
  for (const l of gone) shop.sell(byLink(shop, l).id);
  const before2 = await H.screen(f2);
  await H.syncNow(f1);
  await page2.waitForTimeout(2000);
  expect(await H.screen(f2), 'tab 2 unchanged').toEqual(before2);
  await restart(page2);
  f2 = await H.openStore(page2);
  expect((await H.storeLinks(f2)).sort()).toEqual((await H.storeLinks(f1)).sort());
  // 3. Sync clicked in both at once: one read, and both end with the same list.
  shop.sell(byLink(shop, (await gridLinks(f1))[0]).id);
  for (const f of [f1, f2]) await f.locator('#syncBtn').click();
  t = Date.now();
  await Promise.all([f1.locator('#syncFull').click(), f2.locator('#syncFull').click()]);
  await page.waitForTimeout(1500);
  await readDone(f1);
  await readDone(f2);
  await expect.poll(async () => JSON.stringify((await H.storeLinks(f1)).sort()) === JSON.stringify((await H.storeLinks(f2)).sort()), { timeout: 30000 }).toBe(true);
  expect(H.reads(shop, t), 'one read for the two clicks').toBe(1);
  // 4. Clear in tab 1: tab 2's screen doesn't change until it is opened again; then it shows the empty store.
  const b2 = await H.screen(f2);
  await H.clearStore(f1);
  await page2.waitForTimeout(2000);
  expect(await H.screen(f2), 'tab 2 unchanged').toEqual(b2);
  await restart(page2);
  f2 = await H.openStore(page2, { empty: true });
  await expect(f2.locator('#grid')).toHaveText('The store is empty. Click Sync to read the whole shop.');
});

test('T55 off screen, a Sync waits; shown again, it finishes with one change on screen', async ({ context, page }) => {
  test.setTimeout(10 * 60000);
  const shop = await boot(context, page, { rows: 400 });
  const frame = await H.openStore(page);
  for (const how of ['tab', 'panel', 'browser']) {
    shop.slow(800, ['full-read']);
    const t0 = Date.now();
    await clickSync(frame);
    await expect.poll(() => H.reads(shop, t0), { timeout: 60000 }).toBe(1);
    await H.hideStoreBy(page, how);
    // A request the store handed to the watcher before it was hidden may still go out (the watcher queues it behind
    // its own checks): count from when none is outstanding. Nothing new is handed over while hidden.
    await expect.poll(() => frame.evaluate(() => WATCH.wait.size), { timeout: 60000 }).toBe(0);
    const t = Date.now();
    await page.waitForTimeout(5000);
    expect(H.storeCalls(shop, t), `store requests while hidden by ${how}`).toEqual([]);
    expect(await readingNow(frame), 'the Sync waits').toBe(true);
    expect(await H.header(frame)).toContain('paused until this tab is showing');
    await H.showStoreAgain(page, how);
    const w = await H.watchScreen(frame);
    await readDone(frame);
    expect((await w.stop()).callbacks, `one change on screen after ${how}`).toBe(1);
    shop.slow(0);
    if (await frame.locator('#syncPop').isVisible()) await frame.locator('#syncBtn').click();
  }
});

test('T54 grades come with the first Sync, not at opening', async ({ context, page }) => {
  test.setTimeout(8 * 60000);
  const shop = createShop({ rows: 400 });               // no grades yet
  ctx = await H.setup(context, shop, { dataRows: 400, ...BUILD });
  await H.startWatcher(page);
  let frame = await H.openStore(page);
  await H.syncNow(frame);
  // Reload, and make the kept list look like feature 004's: 15 fields a row, and no `graded`.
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
  shop.grades(true);
  shop.grade(saved.two[0], 'Prime > Superb Condition');
  shop.grade(saved.two[1], 'Prime > Good Condition');
  shop.grade(saved.oneId, 'Good Condition');
  await page.evaluate(WATCHER());
  await page.waitForSelector('#bfa-w', { state: 'attached' });
  shop.resetLog();
  frame = await H.openStore(page);
  // On opening: nothing is read, and there are no grades yet.
  await page.waitForTimeout(10000);
  expect(H.storeCalls(shop), 'store requests at opening').toEqual([]);
  await expect(frame.locator('#condGroup')).toBeHidden();
  await expect(frame.locator('#grid article.card .b.cond')).toHaveCount(0);
  // After a Sync: the Condition filter with its counts, a tag on each graded card, mixed groups split.
  await H.syncNow(frame);
  await expect(frame.locator('#condGroup')).toBeVisible();
  await expect(frame.locator('#condOpts label .c').first()).toHaveText(/^[\d,]+$/);
  const tags = await frame.evaluate(() => [...document.querySelectorAll('#grid article.card')].map((el) => ({ want: lvOf(items[+el.dataset.i]), has: (el.querySelector('.b.cond') || {}).textContent || '' })));
  for (const c of tags) expect(c.has).toBe(c.want);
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
});

// ---------------- User Story 3: the header, the Sync panel and the detail panel say what the list is ----------------

test('T51 the words: when the list was last read, and that only Sync changes it, in four states', async ({ context, page }) => {
  test.setTimeout(8 * 60000);
  const shop = await boot(context, page, { rows: 400 });
  const frame = await H.openStore(page);
  const FORBIDDEN = [/\b(live|updating)\b/i, /checked \d+ ?(s|min|h) ago/, /Checking with the shop/, /keeps itself/];
  const texts = async () => {
    const out = { sub: (await H.header(frame)) || '' };
    if (!(await frame.locator('#syncPop').isVisible())) await frame.locator('#syncBtn').click();
    out.info = (await frame.locator('#syncInfo').textContent()) || '';
    await frame.locator('#syncBtn').click();
    out.note = (await frame.locator('#srcNote').textContent()) || '';
    const i = await frame.evaluate(() => document.querySelector('#grid article.card').dataset.i);
    await frame.locator(`#grid article.card[data-i="${i}"] .ct button`).click();
    out.check = ((await frame.locator('#dCheck').textContent()) || '').trim();
    await frame.locator('#dClose').click();
    for (const [k, v] of Object.entries(out)) for (const rx of FORBIDDEN) expect(v, `${k}: "${v}"`).not.toMatch(rx);
    return out;
  };
  const INFO = 'Reads the whole shop, from the most expensive listing down, which takes a few minutes. This is the only time the store reads the shop: the list changes only when you click it.';
  const NOTE = 'Source: BuyFromAuction’s in-stock listings priced ₹50 to ₹1,59,300, as read from the shop at your last Sync.';
  await test.step('the built-in list', async () => {
    const t = await texts();
    expect(t.sub).toMatch(/^BuyFromAuction in-stock list, updated \d{1,2} \w{3} 2026 · changes only when you click Sync$/);
    expect(t.info).toBe(`${INFO} Not synced yet: the list is the built-in one.`);
    expect(t.note).toMatch(/^Source: BuyFromAuction’s full in-stock export/);
    expect(t.check).toMatch(CHECK_LINES[3]);
  });
  await H.syncNow(frame);
  await test.step('synced', async () => {
    const t = await texts();
    expect(t.sub).toMatch(new RegExp(`^Synced with BuyFromAuction ${TIME} · changes only when you click Sync$`, 'i'));
    expect(t.info).toMatch(new RegExp(`^${INFO.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} Last Sync ${TIME}\\.$`, 'i'));
    expect(t.note.startsWith(NOTE)).toBe(true);
    expect(t.check).toMatch(CHECK_LINES[0]);
  });
  await test.step('a Sync reading', async () => {
    shop.slow(1500, ['full-read']);
    await clickSync(frame);
    await H.waitHeader(frame, 'Syncing with BuyFromAuction', 60000);
    const t = await texts();
    expect(t.sub).toMatch(new RegExp(`^Syncing with BuyFromAuction · (Connecting to the shop|Reading from the most expensive|Reading publish dates)( \\(\\d+ of \\d+\\))? · showing the list from ${TIME}$`, 'i'));
    expect(t.info).toMatch(new RegExp(`Last Sync ${TIME}\\.$`, 'i'));
    expect(t.note.startsWith(NOTE)).toBe(true);
    expect(t.check).toMatch(CHECK_LINES[0]);
    await readDone(frame);
    shop.slow(0);
  });
  await test.step('a refused Sync', async () => {
    shop.refuse({ status: 403, count: 1, kinds: ['full-read'] });
    await clickSync(frame);
    await H.waitHeader(frame, 'Couldn’t sync: the shop is refusing requests', 60000);
    await readDone(frame);
    const t = await texts();
    expect(t.sub).toMatch(new RegExp(`^Couldn’t sync: the shop is refusing requests · try Sync again after \\d{1,2}:\\d{2} (am|pm) · showing the list from ${TIME}, unchanged$`, 'i'));
    expect(t.info).toMatch(/ The shop refused a moment ago\. You can try again after \d{1,2}:\d{2} (am|pm)\.$/i);
    expect(t.note.startsWith(NOTE)).toBe(true);
    expect(t.check).toMatch(CHECK_LINES[0]);
  });
});

// ---------------- User Story 4: Clear empties the store, so a Sync starts from nothing ----------------

const EMPTY = 'The store is empty. Click Sync to read the whole shop.';
async function expectEmpty(f) {
  await expect(f.locator('#grid')).toHaveText(EMPTY);
  await expect(f.locator('#grid article.card')).toHaveCount(0);
  await expect(f.locator('#count')).toHaveText('0 items');
  await expect(f.locator('#cats button')).toHaveCount(0);
  await expect(f.locator('#filters .fg:not([hidden])')).toHaveCount(0);
  await expect(f.locator('#sub')).toHaveText('The store is empty · click Sync to read the whole shop');
}

test('T57 Clear: after a confirm the store is empty, even after a reload, until a Sync fills it; the saved items stay', async ({ context, page, browser }) => {
  test.setTimeout(15 * 60000);
  const shop = await boot(context, page, { rows: 1800 });
  let frame = await H.openStore(page);
  await H.syncNow(frame);
  // Save 3 one-unit listings.
  const keep = await frame.evaluate(() => [...document.querySelectorAll('#grid article.card')].map((el) => items[+el.dataset.i]).filter((x) => x.us.length === 1).slice(0, 3).map((x) => x.i));
  for (const i of keep) await frame.locator(`#grid article.card[data-i="${i}"] .heart`).click();
  await expect(frame.locator('#savedN')).toHaveText('3');
  // 1. Keep: nothing changes.
  const before = await H.screen(frame);
  await H.clearStore(frame, { keep: true });
  expect(await H.screen(frame)).toEqual(before);
  // 2. Clear: the empty store, the saved items kept, nothing sent.
  shop.resetLog();
  await H.clearStore(frame);
  await expectEmpty(frame);
  await expect(frame.locator('#savedN')).toHaveText('3');
  await expect(frame.locator('#toast')).toHaveText(EMPTY);
  expect(await H.header(frame)).not.toMatch(/\b(live|updating)\b/i);
  expect(H.storeCalls(shop)).toEqual([]);
  expect(H.reads(shop)).toBe(0);
  await frame.locator('#syncBtn').click();
  await expect(frame.locator('#clearBtn')).toBeHidden();
  await frame.locator('#syncBtn').click();
  // 3. Reload, and a new tab: the empty store both times, and no card is ever drawn.
  await context.addInitScript(() => {
    window.__cardsSeen = 0;
    new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n.matches && n.matches('article.card')) window.__cardsSeen++; })
      .observe(document, { childList: true, subtree: true });
  });
  await restart(page);
  frame = await H.openStore(page, { empty: true });
  await expectEmpty(frame);
  await expect(frame.locator('#savedN')).toHaveText('3');
  expect(await frame.evaluate(() => window.__cardsSeen), 'cards drawn after the reload').toBe(0);
  const page2 = await context.newPage();
  await H.startWatcher(page2);
  const f2 = await H.openStore(page2, { empty: true });
  await expectEmpty(f2);
  expect(await f2.evaluate(() => window.__cardsSeen), 'cards drawn in a new tab').toBe(0);
  await page2.close();
  // 4. A Sync, cancelled: still empty.
  shop.slow(300, ['full-read']);
  await clickSync(frame);
  await expect.poll(() => H.reads(shop), { timeout: 60000 }).toBeGreaterThanOrEqual(1);
  await frame.locator('#syncCancel').click();
  await readDone(frame);
  if (await frame.locator('#syncPop').isVisible()) await frame.locator('#syncBtn').click();
  await expectEmpty(frame);
  // 5. A Sync to the end: one change on screen, the whole shop, the hearts back, nothing marked new.
  shop.slow(0);
  const w = await H.watchScreen(frame);
  await H.syncNow(frame);
  expect((await w.stop()).callbacks, 'one change on screen').toBe(1);
  expect(await H.storeUnits(frame)).toBe(shop.inStockCount());
  await expect(frame.locator('#toast')).toHaveText(`Synced: ${shop.inStockCount().toLocaleString('en-IN')} in stock.`);
  expect(await frame.evaluate(() => items.filter((x) => x.upd && !x.sold).length), 'marked new').toBe(0);
  await expect(frame.locator('#grid .b.upd')).toHaveCount(0);
  await frame.locator('#savedBtn').click();
  await expect(frame.locator('#grid article.card')).toHaveCount(3);
  await expect(frame.locator('#grid article.card .heart[aria-pressed="true"]')).toHaveCount(3);
  await frame.locator('#savedBtn').click();
  // 6. Clear again, then Go back to the built-in list.
  await H.clearStore(frame);
  await expectEmpty(frame);
  await frame.locator('#upBtn').click();
  await expect(frame.locator('#srcInfo')).toHaveText('The store is empty.');
  await frame.locator('#resetData').click();
  await expect(frame.locator('#grid article.card').first()).toBeVisible();
  expect(await frame.evaluate(() => SRC.kind)).toBe('builtin');
  // 7. The standalone page with no watcher tab: Clear, then Sync new items reads the whole shop.
  const s = await H.standalone(browser, { width: 1400, height: 900, dataRows: 1800 });
  try {
    await H.clearStore(s.frame);
    await expect(s.frame.locator('#grid')).toHaveText(EMPTY);
    s.shop.resetLog();
    await s.frame.locator('#syncBtn').click();
    await s.frame.locator('#syncNew').click();
    await expect(s.frame.locator('#toast')).toHaveText(/^Full refresh done: [\d,]+ items in stock\.$/, { timeout: 180000 });
    expect(H.reads(s.shop), 'a whole-shop read').toBe(1);
    expect(s.shop.log().filter((e) => /[?&]after=/.test(e.url)), 'no "new items only" request').toEqual([]);
    expect(await s.frame.evaluate(() => items.filter((x) => x.upd).length), 'marked new').toBe(0);
    expect(s.blocked).toEqual([]);
  } finally {
    await s.context.close();
  }
});
