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

check('BFASync.live exists, version 1.2', () => {
  assert.strictEqual(B.version, '1.2');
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

check('afterFullRead: missing with an ID → confirm; without → drop; checked since the start → neither', () => {
  const u = units(
    unit({ id: 1, u: 'a', ck: 10 }),            // in the read
    unit({ id: 2, u: 'b', ck: 10 }),            // missing, has an ID
    unit({ id: 0, u: 'c', ck: 10 }),            // missing, no ID
    unit({ id: 4, u: 'd', ck: 1000 }),          // missing, but checked after the read started
    unit({ id: 5, u: 'e', ck: 10, inStock: false }),   // already gone
    unit({ id: 0, u: 'f', ck: 10 }),            // no ID, but its link is in the read
  );
  const r = L.afterFullRead(u, new Set([1, 'f']), 500);
  assert.deepStrictEqual(r.confirm, [2]);
  assert.deepStrictEqual(r.drop, ['c']);
});

check('afterFullRead: at most 1,000 to confirm', () => {
  const list = Array.from({ length: 1500 }, (_, i) => unit({ id: i + 1, u: `u${i}`, ck: 1 }));
  assert.strictEqual(L.afterFullRead(units(...list), new Set(), 100).confirm.length, 1000);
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
    if (u.searchParams.get('per_page') === '1') return json([products[0]]);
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

Promise.all(pending).then(() => {
  console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
  process.exit(failed ? 1 : 0);
});
