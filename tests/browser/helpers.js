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

/** Click Browse store and wait for the page to show cards. Returns the frame. */
async function openStore(page, { timeout = 30000 } = {}) {
  await page.locator('#bfa-w [data-tab="store"]').click();
  await expect.poll(() => !!storeFrame(page), { timeout }).toBe(true);
  const frame = storeFrame(page);
  await frame.waitForSelector('#grid .card', { timeout });
  return frame;
}

const header = (frame) => frame.locator('#sub').textContent();
async function waitHeader(frame, start, timeout = 120000) {
  await expect.poll(async () => (await header(frame)) || '', { timeout, intervals: [250, 500, 1000] }).toMatch(new RegExp(`^${start.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
}
const waitLive = (frame, timeout) => waitHeader(frame, 'Live from BuyFromAuction', timeout);
const liveState = (frame) => frame.evaluate(() => ({ mode: live.mode, reason: live.reason, fullAt: live.fullAt, reading: !!live.reading, pending: live.pending.size }));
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

module.exports = {
  ROOT, FINDER, setup, routeFinder, startWatcher, storeFrame, openStore, header, waitHeader, waitLive, liveState,
  storeLinks, storeUnits, cardTops, cardFor, hideStoreBy, showStoreAgain, kinds, fromMain, watcherIdle,
};
