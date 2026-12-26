// Helpers for the browser tests (specs/004-live-browse-store/contracts/browser-tests.md).
// setup() routes the shop's address to the stand-in and the GitHub Pages address to the repo's own files,
// and aborts everything else, so a stand-in run never reaches a real address. No hooks live in the code
// under test: the page and the watcher see the real addresses.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { expect } = require('@playwright/test');

const ROOT = path.join(__dirname, '..', '..');
const FINDER = 'https://shubham1210.github.io/auction-sale/';
const SHOP_RX = /^https:\/\/(www\.)?buyfromauction\.in\//;
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const fromMain = (f) => execFileSync('git', ['show', `main:${f}`], { cwd: ROOT, encoding: 'utf8' });
const WATCHER = () => read('flash-sale-capture.js');

/** Route the shop to `shop`, GitHub Pages to the repo's files, and abort the rest (recorded in `blocked`). */
async function setup(context, shop, { dataRows = null, bfaSyncFrom = 'repo', indexFrom = 'repo' } = {}) {
  const blocked = [];
  await context.route('**/*', (route) => {
    const u = route.request().url();
    if (!/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)) blocked.push(u);
    return route.abort().catch(() => {});
  });
  await routeFinder(context, { dataRows, bfaSyncFrom, indexFrom });
  await context.route(SHOP_RX, async (route) => {
    const r = route.request();
    const res = await shop.handle({ method: r.method(), url: r.url(), headers: r.headers() });
    await route.fulfill({ status: res.status, headers: res.headers, body: res.body }).catch(() => {});
  });
  return { blocked };
}

/** Answer the GitHub Pages address (Clearance finder) with the repo's own files. The real-shop run uses only this. */
async function routeFinder(context, { dataRows = null, bfaSyncFrom = 'repo', indexFrom = 'repo' } = {}) {
  await context.route('https://shubham1210.github.io/**', async (route) => {
    const u = new URL(route.request().url());
    const file = u.pathname.replace(/^\/auction-sale\/?/, '') || 'index.html';
    let body = null, type = 'text/plain';
    if (file === 'index.html') {
      body = indexFrom === 'main' || u.searchParams.get('build') === 'main' ? fromMain('index.html') : read('index.html');
      type = 'text/html; charset=utf-8';
    } else if (file === 'bfa-sync.js') {
      body = bfaSyncFrom === 'main' ? fromMain('bfa-sync.js') : read('bfa-sync.js');
      type = 'application/javascript; charset=utf-8';
    } else if (file === 'data.json') {
      const d = JSON.parse(read('data.json'));
      if (dataRows) d.rows = d.rows.slice(0, dataRows);
      body = JSON.stringify(d);
      type = 'application/json';
    }
    await route.fulfill(body == null ? { status: 404, body: 'not found' } : { status: 200, headers: { 'content-type': type }, body }).catch(() => {});
  });
}

/** Open the shop's home page and start the watcher, as a console paste does. */
async function startWatcher(page) {
  await page.goto('https://buyfromauction.in/');
  await page.evaluate(WATCHER());
  await page.waitForSelector('#bfa-w', { state: 'attached' });
  return page;
}

/** The Clearance finder frame inside the watcher's panel. */
function storeFrame(page) {
  return page.frames().find((f) => f !== page.mainFrame() && (f.url() === 'about:srcdoc' || f.url().startsWith(FINDER))) || null;
}

/** Click Browse store and wait for the page to show cards (or, with `empty`, the empty store too). Returns the frame. */
async function openStore(page, { timeout = 30000, empty = false } = {}) {
  await page.locator('#bfa-w [data-tab="store"]').click();
  await expect.poll(() => !!storeFrame(page), { timeout }).toBe(true);
  const frame = storeFrame(page);
  await frame.waitForSelector(empty ? '#grid .card, #grid .empty' : '#grid .card', { timeout });
  return frame;
}

const header = (frame) => frame.locator('#sub').textContent();
async function waitHeader(frame, start, timeout = 120000) {
  await expect.poll(async () => (await header(frame)) || '', { timeout, intervals: [250, 500, 1000] }).toMatch(new RegExp(`^${start.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
}
const liveState = (frame) => frame.evaluate(() => ({ mode: live.mode, reason: live.reason, fullAt: live.fullAt, reading: !!live.reading }));
const storeLinks = (frame) => frame.evaluate(() => items.filter((x) => !x.sold).flatMap((x) => x.us));
const storeUnits = (frame) => frame.evaluate(() => items.reduce((a, x) => a + (x.sold ? 0 : x.us.length), 0));
async function cardTops(frame, n = 12) {
  return frame.evaluate((n) => {
    const out = {};
    [...document.querySelectorAll('#grid article.card')].slice(0, 60).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight && Object.keys(out).length < n) out[el.dataset.i] = Math.round(r.top);
    });
    return out;
  }, n);
}
/** The store's card for a listing link, or null. */
const cardFor = (frame, link) => frame.evaluate((link) => {
  const g = items.find((x) => x.us.includes(link) || x.u === link);
  return g ? { i: g.i, sold: !!g.sold, s: g.s, inGrid: !!document.querySelector(`#grid article.card[data-i="${g.i}"]`) } : null;
}, link);

/** Take the store off screen: another panel tab, the panel hidden, or the browser tab hidden. */
async function hideStoreBy(page, how) {
  if (how === 'tab') await page.locator('#bfa-w [data-tab="matches"]').click();
  else if (how === 'panel') await page.locator('#bfa-w [data-a="min"]').click();
  else if (how === 'browser') {
    const hide = () => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); };
    await page.evaluate(hide);
    const f = storeFrame(page);
    if (f) await f.evaluate(hide);
  }
}
async function showStoreAgain(page, how) {
  if (how === 'tab') await page.locator('#bfa-w [data-tab="store"]').click();
  else if (how === 'panel') await page.locator('#bfa-w [data-a="min"]').click();
  else if (how === 'browser') {
    const show = () => { delete document.visibilityState; delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); };
    await page.evaluate(show);
    const f = storeFrame(page);
    if (f) await f.evaluate(show);
  }
}

/** Wait until the watcher isn't in the middle of a listings check (its status line says "Checking now…" then). */
async function watcherIdle(page, timeout = 90000) {
  await expect.poll(() => page.evaluate(() => /Checking now/.test(document.getElementById('bfa-w').shadowRoot.textContent || '')), { timeout, intervals: [250, 500] }).toBe(false);
}
/** Requests of the given kinds in the stand-in's log, optionally since a time. */
const kinds = (shop, ks, since = 0) => shop.log().filter((e) => ks.includes(e.kind) && e.at >= since);

// ---------------- feature 006 (specs/006-sync-only-on-click/contracts/browser-tests.md) ----------------

/** The store's own requests, told apart from the watcher's (home, newest, watch-byid). */
const STORE_KINDS = ['full-read', 'dates', 'store-check'];
const storeCalls = (shop, since = 0) => kinds(shop, STORE_KINDS, since);
/** Whole-shop reads started: each begins with the connecting request. */
const reads = (shop, since = 0) => shop.log().filter((e) => e.kind === 'full-read' && /per_page=1&_fields=prices/.test(e.url) && e.at >= since).length;
/** The page numbers of a whole-shop read's 100-listing requests, in the order sent. */
const pageOrder = (shop, since = 0) => shop.log()
  .filter((e) => e.kind === 'full-read' && /[?&]per_page=100(&|$)/.test(e.url) && e.at >= since)
  .map((e) => Number(new URL(e.url, 'https://buyfromauction.in').searchParams.get('page')));
/** Click Sync the whole shop and wait for that read to end. It doesn't read the header, so it works on main's page too. */
async function syncNow(frame, { timeout = 300000 } = {}) {
  await expect.poll(() => frame.evaluate(() => liveLv()), { timeout: 60000 }).toBe(true);
  const before = await frame.evaluate(() => live.fullAt);
  if (!(await frame.locator('#syncPop').isVisible())) await frame.locator('#syncBtn').click();
  await frame.locator('#syncFull').click({ timeout });
  await expect.poll(() => frame.evaluate((b) => !live.reading && live.fullAt > b, before), { timeout, intervals: [250, 500, 1000] }).toBe(true);
  if (await frame.locator('#syncPop').isVisible()) await frame.locator('#syncBtn').click();
}
/** Clear the store from the Sync panel; with `keep`, answer Keep instead. */
async function clearStore(frame, { keep = false } = {}) {
  if (!(await frame.locator('#syncPop').isVisible())) await frame.locator('#syncBtn').click();
  await frame.locator('#clearBtn').click();
  await frame.locator(keep ? '#clearNo' : '#clearYes').click();
  if (await frame.locator('#syncPop').isVisible()) await frame.locator('#syncBtn').click();
}
const waitSynced = (frame, timeout) => waitHeader(frame, 'Synced with BuyFromAuction', timeout);
/** What the user can see: the cards in #grid, and the text of the count, categories, filters and chips.
 *  The Photo counts are left out: a picture that fails to load may change them (spec FR-002's photo exception). */
const screen = (frame) => frame.evaluate(() => {
  const txt = (id) => { const el = document.getElementById(id); return el ? el.textContent : ''; };
  const f = document.getElementById('filters');
  let filters = '';
  if (f) { const c = f.cloneNode(true); const p = c.querySelector('#photoOpts'); if (p) p.remove(); filters = c.textContent; }
  return {
    cards: [...document.querySelectorAll('#grid article.card')].map((el) => ({
      i: el.dataset.i, title: (el.querySelector('h3') || {}).textContent || '', price: (el.querySelector('.pr') || {}).textContent || '',
      labels: (el.querySelector('.bd') || {}).textContent || '', sold: el.classList.contains('sold'),
    })),
    count: txt('count'), cats: txt('cats'), filters, active: txt('active'),
  };
});
/** Count the screen's changes from now on: callbacks of one observer on the results, count, categories, filters and
 *  chips (not the header, the Sync panel or the messages). A picture swapped for "No photo", and the Photo counts,
 *  don't count (spec FR-002). stop() returns { callbacks, records }. */
async function watchScreen(frame) {
  await frame.evaluate(() => {
    const W = window.__bfaWatch = { callbacks: 0, records: 0, obs: null };
    const skip = (m) => {
      const t = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      if (t && t.closest && t.closest('#photoOpts')) return true;
      if (m.type === 'childList' && m.removedNodes.length && [...m.removedNodes].every((n) => n.nodeName === 'IMG')
        && [...m.addedNodes].every((n) => n.nodeType === 1 && n.classList.contains('noimg'))) return true;
      return false;
    };
    W.obs = new MutationObserver((ms) => { const n = ms.filter((m) => !skip(m)).length; if (n) { W.callbacks++; W.records += n; } });
    for (const id of ['grid', 'cats', 'filters', 'count', 'active']) {
      const el = document.getElementById(id);
      if (el) W.obs.observe(el, { childList: true, subtree: true, characterData: true, attributes: true });
    }
  });
  return {
    stop: () => frame.evaluate(() => {
      const W = window.__bfaWatch;
      W.obs.disconnect();
      return { callbacks: W.callbacks, records: W.records };
    }),
  };
}

// ---------------- feature 005 (specs/005-store-layout-cart/contracts/browser-tests.md) ----------------

/** On a computer the watcher's status, speed boxes and buttons start folded: open them (nothing to do if open). */
async function openControls(page) {
  const folded = await page.evaluate(() => !!document.getElementById('bfa-w')?.shadowRoot?.querySelector('.panel.fold'));
  if (!folded) return;
  await page.locator('#bfa-w [data-a="fold"]').click();
  await expect(page.locator('#bfa-w .status')).toBeVisible();
}

/** The GitHub Pages copy of the page in a context of its own (a phone when `phone`). `frame` is its main frame. */
async function standalone(browser, { width = 1440, height = 900, phone = false, ua = null, shop = null, dataRows = 400 } = {}) {
  const context = await browser.newContext({
    viewport: { width, height }, ...(phone ? { isMobile: true, hasTouch: true } : {}), ...(ua ? { userAgent: ua } : {}),
  });
  shop = shop || require('./shop-stand-in').createShop({ rows: dataRows });
  const { blocked } = await setup(context, shop, { dataRows });
  const page = await context.newPage();
  await page.goto(FINDER);
  await page.waitForSelector('#grid .card');
  return { context, page, frame: page.mainFrame(), shop, blocked };
}

/** What the layout tests measure, in one go. Only what is on screen counts for fonts and buttons. */
const layout = (frame) => frame.evaluate(() => {
  const W = innerWidth, de = document.documentElement;
  const onScreen = (el) => {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < W;
  };
  const margins = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    return { left: Math.round(r.left + parseFloat(cs.paddingLeft)), right: Math.round(W - r.right + parseFloat(cs.paddingRight)) };
  };
  const f = document.getElementById('filters'), grid = document.getElementById('grid');
  const cards = [...grid.querySelectorAll('article.card')];
  let minFont = 99, minFontAt = '', minButton = 99, minButtonAt = '', minInputFont = 99;
  const name = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : '');
  for (const el of document.body.querySelectorAll('*')) {
    if (!onScreen(el)) continue;
    const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (ownText && !el.closest('.sr')) { const fs = parseFloat(getComputedStyle(el).fontSize); if (fs < minFont) { minFont = fs; minFontAt = name(el); } }
    // Text styled as a link (a card's title, "Show all", "Clear all") isn't a button to tap at 40 px.
    if (el.matches('button, select, .achip') && !el.matches('.ct button, .linkbtn, .clearall')) {
      const h = el.getBoundingClientRect().height;
      if (h < minButton) { minButton = h; minButtonAt = name(el); }
    }
    if (el.matches('input:not([type="checkbox"]):not([type="radio"]), select')) minInputFont = Math.min(minInputFont, parseFloat(getComputedStyle(el).fontSize));
  }
  return {
    W, docScroll: de.scrollWidth, docClient: de.clientWidth,
    filtersScroll: f ? f.scrollWidth : 0, filtersClient: f ? f.clientWidth : 0,
    bar: margins('.bar'), page: margins('.page'), footer: margins('footer'),
    cols: getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length,
    cardWidths: cards.slice(0, 24).map((c) => Math.round(c.getBoundingClientRect().width)),
    gridLeft: Math.round(grid.getBoundingClientRect().left), firstCardLeft: cards[0] ? Math.round(cards[0].getBoundingClientRect().left) : null,
    firstCardTop: cards[0] ? Math.round(cards[0].getBoundingClientRect().top) : null,
    firstCardBottom: cards[0] ? Math.round(cards[0].getBoundingClientRect().bottom) : null,
    minFont, minFontAt, minButton: Math.round(minButton * 10) / 10, minButtonAt, minInputFont,
  };
});

module.exports = {
  ROOT, FINDER, setup, routeFinder, startWatcher, storeFrame, openStore, header, waitHeader, liveState,
  storeLinks, storeUnits, cardTops, cardFor, hideStoreBy, showStoreAgain, kinds, fromMain, watcherIdle,
  openControls, standalone, layout,
  STORE_KINDS, storeCalls, reads, pageOrder, syncNow, clearStore, waitSynced, screen, watchScreen,
};
