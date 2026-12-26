// Offline checks for the live Browse store's rules (BFASync.live in bfa-sync.js) and run()'s knownDates
// option. See specs/004-live-browse-store/contracts/bfa-sync.md. Run: node tests/live-list.test.js
// (Node 18+, no packages)
'use strict';
const assert = require('node:assert');
const B = require('../bfa-sync.js');
const L = B.live || {};

let failed = 0;
const pending = [];
function check(name, fn) {
  const done = (e) => {
    if (e) { failed++; console.log(`FAIL  ${name}\n      ${String(e && e.message || e).split('\n').join('\n      ')}`); }
    else console.log(`ok    ${name}`);
  };
  try {
    const r = fn();
    if (r && typeof r.then === 'function') pending.push(r.then(() => done(), done));
    else done();
  } catch (e) { done(e); }
}

const unit = (o) => ({ id: 0, u: '', t: 'x', s: 100, r: 200, img: '', pub: '', ck: 0, inStock: true, ...o });
const units = (...list) => new Map(list.map((x) => [x.u, x]));
const row = (o) => ({ id: 0, t: 'x', s: 100, r: 200, u: '', img: '', pub: '', ...o });
const item = (id, price, inStock = true, regular = price * 2) => ({
  id, prices: { price: String(price), regular_price: String(regular), currency_minor_unit: 2 },
  is_in_stock: inStock, is_purchasable: inStock,
});

check('BFASync.live exists, version 1.4 (feature 006: read by price, last page first)', () => {
  assert.strictEqual(B.version, '1.4');
  for (const f of ['gradeOf', 'levelOf']) assert.strictEqual(typeof B[f], 'function', `${f} missing`);
  for (const f of ['newer', 'fromRows', 'fromGone', 'byIdAnswer', 'afterFullRead', 'backoffMs', 'visit']) {
    assert.strictEqual(typeof L[f], 'function', `${f} missing`);
  }
});

check('newer: only news after the last confirmation counts', () => {
  assert.strictEqual(L.newer(unit({ ck: 50 }), { at: 100 }), true);
  assert.strictEqual(L.newer(unit({ ck: 100 }), { at: 50 }), false);
  assert.strictEqual(L.newer(unit({ ck: 100 }), { at: 100 }), false);
  assert.strictEqual(L.newer(unit({}), { at: 1 }), true);           // never confirmed: any news is newer
});

check('fromRows: new links are added, newer price changes count, older ones are ignored', () => {
  const u = units(unit({ id: 1, u: 'a', s: 100, r: 200, ck: 100 }), unit({ id: 2, u: 'b', s: 300, r: 400, ck: 100 }));
  const r = L.fromRows(u, [
    row({ id: 3, u: 'c', s: 500, r: 900 }),          // new
    row({ id: 1, u: 'a', s: 90, r: 200, at: 150 }),   // cheaper, newer
    row({ id: 2, u: 'b', s: 250, r: 400, at: 50 }),   // cheaper, but older than the last check
  ], 0);
  assert.deepStrictEqual(r.added.map((x) => x.u), ['c']);
  assert.deepStrictEqual(r.priced.map((x) => [x.u, x.s, x.r, x.at]), [['a', 90, 200, 150]]);
  assert.deepStrictEqual(r.back, []);
  assert.ok(r.seen.some((x) => x.u === 'a'), 'a newer row confirms the listing');
  assert.ok(!r.seen.some((x) => x.u === 'b'), 'an older row confirms nothing');
});

check('fromRows: a listing that left comes back only with newer news', () => {
  const u = units(unit({ id: 1, u: 'a', ck: 100, inStock: false }), unit({ id: 2, u: 'b', ck: 100, inStock: false }));
  const r = L.fromRows(u, [row({ id: 1, u: 'a', at: 150 }), row({ id: 2, u: 'b', at: 90 })], 0);
  assert.deepStrictEqual(r.back.map((x) => x.u), ['a']);
  assert.deepStrictEqual(r.added, []);
});

check('fromRows: rows outside ₹50 to ₹1,59,300 are ignored; a row\'s own at wins over the argument', () => {
  const r = L.fromRows(units(), [row({ u: 'low', s: 40 }), row({ u: 'high', s: 160000, r: 170000 }), row({ u: 'ok', s: 50 })], 10);
  assert.deepStrictEqual(r.added.map((x) => x.u), ['ok']);
  const u = units(unit({ id: 1, u: 'a', s: 100, ck: 100 }));
  assert.deepStrictEqual(L.fromRows(u, [row({ u: 'a', s: 80, at: 50 })], 500).priced, [], 'the row\'s own at (50) is older');
  assert.strictEqual(L.fromRows(u, [row({ u: 'a', s: 80 })], 500).priced.length, 1, 'no own at: the argument (500) is newer');
});

check('fromGone: only sell-outs newer than the last confirmation count', () => {
  const u = units(unit({ u: 'a', ck: 100 }), unit({ u: 'b', ck: 100 }), unit({ u: 'c', ck: 100, inStock: false }));
  const r = L.fromGone(u, [{ u: 'a', at: 150 }, { u: 'b', at: 50 }, { u: 'c', at: 200 }, { u: 'zz', at: 200 }]);
  assert.deepStrictEqual(r, [{ u: 'a', at: 150 }]);
});

check('byIdAnswer: missing and out-of-stock IDs are sold; prices come from minor units', () => {
  const r = L.byIdAnswer([1, 2, 3], [item(1, 129900, true, 199900), item(2, 50000, false)], 77);
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual([...r.inStock.entries()], [[1, { s: 1299, r: 1999 }]]);
  assert.deepStrictEqual(r.sold.sort(), [2, 3]);
});

check('byIdAnswer: an answer with IDs not asked for proves nothing', () => {
  const r = L.byIdAnswer([1, 2], [item(1, 1000), item(9, 1000)], 77);
  assert.strictEqual(r.ok, false);
  assert.deepStrictEqual(r.sold, []);
  assert.strictEqual(L.byIdAnswer([1], { code: 'oops' }, 1).ok, false, 'not a list: proves nothing');
});

check('byIdAnswer: the regular price is never below the price', () => {
  const r = L.byIdAnswer([5], [item(5, 200000, true, 150000)], 1);
  assert.deepStrictEqual(r.inStock.get(5), { s: 2000, r: 2000 });
});

check('afterFullRead: missing → drop, with or without an ID; checked since the start → kept; nothing to confirm (feature 006)', () => {
  const u = units(
    unit({ id: 1, u: 'a', ck: 10 }),            // in the read
    unit({ id: 2, u: 'b', ck: 10 }),            // missing, has an ID
    unit({ id: 0, u: 'c', ck: 10 }),            // missing, no ID
    unit({ id: 4, u: 'd', ck: 1000 }),          // missing, but checked after the read started
    unit({ id: 5, u: 'e', ck: 10, inStock: false }),   // already gone
    unit({ id: 0, u: 'f', ck: 10 }),            // no ID, but its link is in the read
  );
  const r = L.afterFullRead(u, new Set([1, 'f']), 500);
  assert.deepStrictEqual(r.confirm, []);
  assert.deepStrictEqual(r.drop.sort(), ['b', 'c']);
});

check('afterFullRead: no cap (feature 006): 1,500 missing give 1,500 to drop', () => {
  const list = Array.from({ length: 1500 }, (_, i) => unit({ id: i + 1, u: `u${i}`, ck: 1 }));
  const r = L.afterFullRead(units(...list), new Set(), 100);
  assert.strictEqual(r.drop.length, 1500);
  assert.deepStrictEqual(r.confirm, []);
});

check('backoffMs: 10 s doubling to 30 min, and never sooner than the watcher allows', () => {
  assert.strictEqual(L.backoffMs(0, 0, 1000), 10000);
  assert.strictEqual(L.backoffMs(3, 0, 1000), 80000);
  assert.strictEqual(L.backoffMs(20, 0, 1000), 1800000);
  assert.strictEqual(L.backoffMs(0, 1000 + 120000, 1000), 120000);
  assert.ok(L.backoffMs(0, -5, 1000) >= 0);
});

check('visit: first run marks nothing; a short gap keeps the visit; over 10 min starts a new one', () => {
  const first = L.visit(null, 1000);
  assert.strictEqual(first.cutoff, 1000);
  const keep = L.visit({ start: 0, seen: 1000, cutoff: 0 }, 1000 + 5 * 60000);
  assert.strictEqual(keep.cutoff, 0);
  assert.strictEqual(keep.record.seen, 1000 + 5 * 60000);
  const fresh = L.visit({ start: 0, seen: 1000, cutoff: 0 }, 1000 + 11 * 60000);
  assert.strictEqual(fresh.cutoff, 1000);
  assert.strictEqual(fresh.record.start, 1000 + 11 * 60000);
});

check('run({ knownDates }): publish dates are asked for only the unknown IDs', async () => {
  const urls = [];
  const products = [1, 2, 3].map((id) => ({
    id, name: `Item ${id}`, permalink: `https://buyfromauction.in/product/item-${id}/`,
    prices: { price: '100000', regular_price: '200000', sale_price: '100000', currency_minor_unit: 2 }, images: [],
  }));
  const fake = async (url) => {
    urls.push(url);
    const u = new URL(url);
    const json = (data, headers = {}) => new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json', ...headers } });
    if (u.pathname.endsWith('/wp/v2/product')) {
      return json(u.searchParams.get('include').split(',').map((id) => ({ id: Number(id), date_gmt: '2026-12-03T10:00:00' })));
    }
    if (u.searchParams.get('per_page') === '1') return json([products[0]], { 'x-wp-total': '3' });
    return json(products, { 'x-wp-total': '3', 'x-wp-totalpages': '1' });
  };
  const res = await B.run({ fetch: fake, knownDates: new Map([[1, '2026-12-01'], [2, '2026-12-02']]), retries: 0 });
  const dateCalls = urls.filter((x) => x.includes('/wp/v2/product'));
  assert.strictEqual(dateCalls.length, 1);
  assert.strictEqual(new URL(dateCalls[0]).searchParams.get('include'), '3');
  const pub = Object.fromEntries(res.rows.map((r) => [r.id, r.pub.slice(0, 10)]));
  assert.deepStrictEqual(pub, { 1: '2026-12-01', 2: '2026-12-02', 3: '2026-12-03' });
});

check('run() without knownDates asks for every date, as before', async () => {
  const urls = [];
  const fake = async (url) => {
    urls.push(url);
    const u = new URL(url);
    const p = { id: 7, name: 'Seven', permalink: 'https://buyfromauction.in/product/seven/', prices: { price: '100000', regular_price: '100000', currency_minor_unit: 2 }, images: [] };
    const body = u.pathname.endsWith('/wp/v2/product') ? [{ id: 7, date_gmt: '2026-12-04T00:00:00' }] : [p];
    return new Response(JSON.stringify(body), { status: 200, headers: { 'x-wp-total': '1', 'x-wp-totalpages': '1' } });
  };
  const res = await B.run({ fetch: fake, retries: 0 });
  assert.strictEqual(urls.filter((x) => x.includes('/wp/v2/product')).length, 1);
  assert.strictEqual(res.rows[0].pub, '2026-12-04T00:00:00Z');
});

// ---------------- feature 006: the read by price, last page first (specs/006-sync-only-on-click, research R13) ----------------
// A fake shop of `n` in-stock products that sorts and pages as WooCommerce does for orderby=price (price, then ID).
// beforePage(page, sorted): called before each 100-product page is answered (to sell during the read).
// header: false leaves out x-wp-total. It counts the products requests in flight at once.
function fakeShop(n, { header = true, beforePage = null } = {}) {
  const list = Array.from({ length: n }, (_, i) => ({ id: i + 1, price: 100 + ((i * 7919) % 9000), inStock: true }));
  const urls = [];
  let inFlight = 0, most = 0;
  const sorted = (order) => list.filter((p) => p.inStock).sort((a, b) => (a.price - b.price || a.id - b.id) * (order === 'desc' ? -1 : 1));
  const prod = (p) => ({ id: p.id, name: `Item ${p.id}`, permalink: `https://buyfromauction.in/product/item-${p.id}/`,
    prices: { price: String(p.price * 100), regular_price: String(p.price * 200), sale_price: String(p.price * 100), currency_minor_unit: 2 }, images: [] });
  const json = (data, headers = {}) => new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json', ...headers } });
  const fetch = async (url) => {
    const u = new URL(url), q = u.searchParams;
    urls.push(url);
    if (u.pathname.endsWith('/wp/v2/product')) return json(q.get('include').split(',').map((id) => ({ id: Number(id), date_gmt: '2026-12-03T10:00:00' })));
    inFlight++; most = Math.max(most, inFlight);
    try {
      await new Promise((r) => setTimeout(r, 2));
      const per = Number(q.get('per_page')) || 10, page = Number(q.get('page')) || 1;
      if (per === 100 && beforePage) beforePage(page, sorted(q.get('order')));
      const all = sorted(q.get('order'));
      const headers = header ? { 'x-wp-total': String(all.length), 'x-wp-totalpages': String(Math.max(1, Math.ceil(all.length / per))) } : {};
      if (all.length && (page - 1) * per >= all.length) return new Response('{"code":"rest_post_invalid_page_number"}', { status: 400 });
      return json(all.slice((page - 1) * per, page * per).map(prod), headers);
    } finally { inFlight--; }
  };
  return { list, urls, fetch, most: () => most, pages: () => urls.filter((x) => x.includes('/wc/store/v1/products') && new URL(x).searchParams.get('per_page') === '100') };
}

check('(a) run() reads by price, last page first, one page at a time', async () => {
  const shop = fakeShop(250);
  const res = await B.run({ fetch: shop.fetch, retries: 0 });
  const pages = shop.pages().map((x) => new URL(x).searchParams);
  assert.deepStrictEqual(pages.map((q) => q.get('page')), ['3', '2', '1']);
  for (const q of pages) assert.deepStrictEqual([q.get('orderby'), q.get('order')], ['price', 'asc']);
  assert.strictEqual(shop.most(), 1, 'never two products requests in flight at once');
  const count = shop.urls.findIndex((x) => new URL(x).searchParams.get('_fields') === 'id');
  assert.ok(count >= 0 && count < shop.urls.indexOf(shop.pages()[0]), 'one counting request before the first page');
  assert.strictEqual(res.rows.length, 250);
});

check('(b) run(): a sale between pages loses no listing still in stock, and reads none twice', async () => {
  const shop = fakeShop(450, {
    beforePage: (page, sorted) => { const p = sorted[(page - 1) * 100 - 50]; if (page > 1 && p) p.inStock = false; },   // ahead of the read
  });
  const res = await B.run({ fetch: shop.fetch, retries: 0 });
  const ids = res.rows.map((r) => r.id);
  assert.strictEqual(new Set(ids).size, ids.length, 'no ID twice');
  const got = new Set(ids);
  const missing = shop.list.filter((p) => p.inStock && !got.has(p.id)).map((p) => p.id);
  assert.deepStrictEqual(missing, [], 'every listing still in stock is read');
  assert.ok(shop.list.some((p) => !p.inStock), 'some sold during the read');
});

check('(c) run() asks only about listings in stock', async () => {
  const shop = fakeShop(120);
  await B.run({ fetch: shop.fetch, retries: 0 });
  const store = shop.urls.filter((x) => x.includes('/wc/store/v1/products'));
  assert.ok(store.length >= 3);
  for (const x of store) assert.strictEqual(new URL(x).searchParams.get('stock_status'), 'instock', x);
});

check('(d) run() progress gives the price reached, which never rises', async () => {
  const shop = fakeShop(350), seen = [];
  await B.run({ fetch: shop.fetch, retries: 0, onProgress: (p) => { if (typeof p.price === 'number') seen.push(p.price); } });
  assert.strictEqual(seen.length, 4, 'one price per page');
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i] <= seen[i - 1], `${seen[i]} after ${seen[i - 1]}`);
});

check('(e) run() without x-wp-total reads forwards, most expensive first, until a short page', async () => {
  const shop = fakeShop(250, { header: false });
  const res = await B.run({ fetch: shop.fetch, retries: 0 });
  const pages = shop.pages().map((x) => new URL(x).searchParams);
  assert.deepStrictEqual(pages.map((q) => q.get('page')), ['1', '2', '3']);
  for (const q of pages) assert.deepStrictEqual([q.get('orderby'), q.get('order')], ['price', 'desc']);
  assert.strictEqual(res.rows.length, 250);
});

check('(f) run() with a count of 0 returns no rows and asks for no page', async () => {
  const shop = fakeShop(0);
  const res = await B.run({ fetch: shop.fetch, retries: 0 });
  assert.strictEqual(res.rows.length, 0);
  assert.deepStrictEqual(shop.pages(), []);
});

// ---------------- feature 005: condition grades (specs/005-store-layout-cart/contracts/bfa-sync.md) ----------------
const W = require('../flash-sale-capture.js');
const cond = (name, how = 'taxonomy') => ({ id: 9, name: 'Condition', ...(how === 'taxonomy' ? { taxonomy: 'pa_condition' } : {}), has_variations: false, terms: [{ id: 1, name, slug: 'x', default: false }] });

check('L12 gradeOf reads the grade as the watcher\'s conditionOf does', () => {
  const products = [
    { attributes: [] },
    {},
    { attributes: [cond('Prime &gt; Good Condition')] },
    { attributes: [cond('Brand:Interio By GodrejCondition:Prime > Good Condition', 'name')] },
    { attributes: [{ taxonomy: 'pa_brand', name: 'Brand', terms: [{ name: 'Sony' }] }] },
    { attributes: [{ taxonomy: 'pa_brand', name: 'Brand', terms: [{ name: 'Sony' }] }, cond('Prime >  Superb   Condition')] },
  ];
  for (const p of products) assert.strictEqual(B.gradeOf(p), W.conditionOf(p), JSON.stringify(p));
  assert.strictEqual(B.gradeOf(products[2]), 'Prime > Good Condition');
  assert.strictEqual(B.gradeOf(products[3]), 'Prime > Good Condition');
  assert.strictEqual(B.gradeOf(products[0]), '');
});

check('L13 levelOf: the quality word the Condition filter lists', () => {
  const table = [
    ['Prime > Good Condition', 'Good'], ['Prime > Superb Condition', 'Superb'], ['Good Condition', 'Good'],
    ['like new', 'Like new'], ['Superb', 'Superb'], ['', ''], [undefined, ''],
  ];
  for (const [g, lv] of table) assert.strictEqual(B.levelOf(g), lv, String(g));
});

check('L14 fromRows reports the listings whose known grade changed, and never an unknown one', () => {
  const us = units(unit({ u: 'a', g: '' }), unit({ u: 'b', g: 'Good Condition' }), unit({ u: 'c', g: 'Good Condition' }), unit({ u: 'd' }));
  const rs = [row({ u: 'a', g: 'Prime > Superb Condition' }), row({ u: 'b', g: 'Good Condition' }), row({ u: 'c' }), row({ u: 'd', g: '' })];
  const ch = L.fromRows(us, rs, 1000);
  assert.deepStrictEqual(ch.graded, [{ u: 'a', g: 'Prime > Superb Condition' }]);
});

check('L15 byIdAnswer gives each in-stock listing its grade when the answer carries attributes', () => {
  const a = { ...item(1, 100000), attributes: [cond('Prime > Superb Condition')] }, b = item(2, 100000);
  const ans = L.byIdAnswer([1, 2], [a, b], 1000);
  assert.strictEqual(ans.ok, true);
  assert.strictEqual(ans.inStock.get(1).g, 'Prime > Superb Condition');
  assert.strictEqual('g' in ans.inStock.get(2), false);
});

check('L16 the watcher passes on a grade only for listings it has read through the listings API', () => {
  const feed = [
    { id: 1, link: 'https://buyfromauction.in/product/a/', name: 'A', price: 100, mrp: 200, inStock: true, cond: 'Good Condition' },
    { id: 2, link: 'https://buyfromauction.in/product/b/', name: 'B', price: 100, mrp: 200, inStock: true, pend: 1 },
    { id: 3, link: 'https://buyfromauction.in/product/c/', name: 'C', price: 100, mrp: 200, inStock: true },
  ];
  const { rows } = W.finderSnapshot(feed, []);
  assert.strictEqual(rows[0].g, 'Good Condition');
  assert.strictEqual('g' in rows[1], false);
  assert.strictEqual(rows[2].g, '');
});

Promise.all(pending).then(() => {
  console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
  process.exit(failed ? 1 : 0);
});
