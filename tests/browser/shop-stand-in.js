// A stand-in for buyfromauction.in, for the browser tests only (specs/004-live-browse-store/contracts/
// browser-tests.md). Playwright routes every request for the shop's address here, in the test process, so a
// stand-in run never reaches the real shop. Its catalogue is data.json (public product data already in the
// repo): every unit is one listing, with made-up IDs from 1000001. Plain Node, no packages.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const SHOP = 'https://buyfromauction.in';
const GIF = Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64');
// A home page the watcher reads as the shop's (one product tag, outside every section) with no listings in it,
// and a viewport tag like the shop's, so a phone lays it out at the phone's width (feature 005):
// the real fixtures carry product IDs outside the catalogue, which would add stray listings.
const HOME = '<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>BuyFromAuction</title></head><body class="home page"><div id="content"><ul><li class="product type-product post-0 status-publish"></li></ul></div><!-- #content --></body></html>';
const CHALLENGE = '<!DOCTYPE html><html><head><title>Just a moment...</title></head><body><script src="/cdn-cgi/challenge-platform/h/b/orchestrate/jsch/v1"></script></body></html>';
// The store's checks by ID. Feature 005 adds `attributes` (the condition grade) to them.
const STORE_CHECK_FIELDS = /^id,prices,is_in_stock,is_purchasable(,attributes)?$/;
// grades: true gives listings a Condition attribute by ID (feature 005); off, `attributes` is [] as before.
const GRADES = ['Prime > Superb Condition', 'Prime > Good Condition', 'Good Condition', ''];

// hotlink: like the real shop, refuse pictures (403) unless they are asked for from the shop's own pages (Referer).
// csp: a Content-Security-Policy for the home page, e.g. one that stops the store page from starting inside it.
function createShop({ rows = 'all', hotlink = false, csp = '', grades = false } = {}) {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data.json'), 'utf8'));
  const take = rows === 'all' ? data.rows : data.rows.slice(0, rows);
  const list = [];
  let nextId = 1000001;
  for (const [t, s, r, , slug, img, , , pub, , ex] of take) {
    for (const sl of [slug, ...(Array.isArray(ex) ? ex : [])]) {
      list.push({
        id: nextId++, name: t, slug: String(sl).replace(/\/+$/, ''), s, r, img: img || '',
        date: `${pub || '2026-10-23'}T10:00:00`, inStock: true,
      });
    }
  }
  const byId = new Map(list.map((p) => [p.id, p]));
  const state = { refuse: null, challenge: false, slow: null, sellPlan: null, missing: new Set(), grades: !!grades, cart: [] };
  const gradeOf = (p) => (p.grade != null ? p.grade : state.grades ? GRADES[p.id % 4] : '');
  const entries = [];

  const kindOf = (u) => {
    const q = u.searchParams, p = u.pathname;
    if (p === '/' || p === '') return 'home';
    if (p === '/cart/' || p === '/cart') return 'cart';
    if (p.endsWith('/wp/v2/product')) return 'dates';
    if (p.endsWith('/wc/store/v1/products')) {
      if (q.get('include') && STORE_CHECK_FIELDS.test(q.get('_fields') || '')) return 'store-check';
      if (q.get('include')) return 'watch-byid';
      // A whole-shop read: by ID (feature 004's read, main's page) or by price (feature 006), and its connecting request.
      if ((['id', 'price'].includes(q.get('orderby')) && q.has('min_price')) || (q.get('per_page') === '1' && q.get('_fields') === 'prices')) return 'full-read';
      if (q.get('orderby') === 'date' && q.get('order') === 'desc') return 'newest';
    }
    return 'other';
  };
  const product = (p) => ({
    id: p.id, name: p.name, permalink: `${SHOP}/product/${p.slug}/`,
    prices: { price: String(p.s * 100), regular_price: String(p.r * 100), sale_price: String(p.s * 100), currency_minor_unit: 2, currency_code: 'INR' },
    images: p.img ? [{ src: `${SHOP}/wp-content/uploads/${p.img}`, thumbnail: `${SHOP}/wp-content/uploads/${p.img}` }] : [],
    is_in_stock: p.inStock, is_purchasable: p.inStock, categories: [],
    attributes: gradeOf(p) ? [{ id: 9, name: 'Condition', taxonomy: 'pa_condition', has_variations: false,
      terms: [{ id: 100 + GRADES.indexOf(gradeOf(p)), name: gradeOf(p), slug: gradeOf(p).toLowerCase().replace(/[^a-z]+/g, '-'), default: false }] }] : [],
  });
  const json = (status, body, headers = {}) => ({ status, headers: { 'content-type': 'application/json; charset=UTF-8', ...headers }, body: JSON.stringify(body) });

  // The products a products request matches, in its order (orderby=price: price, then ID, as WooCommerce sorts
  // min_price ASC, product_id ASC; both turned round for order=desc).
  function matching(u) {
    const q = u.searchParams;
    let out = list.slice();
    const stock = q.get('stock_status') || q.get('stock_status[]');
    if (stock === 'instock') out = out.filter((p) => p.inStock);
    if (q.has('min_price')) out = out.filter((p) => p.s * 100 >= Number(q.get('min_price')));
    if (q.has('max_price')) out = out.filter((p) => p.s * 100 <= Number(q.get('max_price')));
    if (q.get('include')) { const ids = new Set(q.get('include').split(',').map(Number)); out = out.filter((p) => ids.has(p.id)); }
    if (q.get('search')) { const term = q.get('search').toLowerCase(); out = out.filter((p) => p.name.toLowerCase().includes(term)); }
    if (q.get('before')) { const b = Date.parse(q.get('before')); out = out.filter((p) => Date.parse(p.date + 'Z') < b); }
    if (q.get('after')) { const a = Date.parse(q.get('after')); out = out.filter((p) => Date.parse(p.date + 'Z') > a); }
    const by = q.get('orderby') || 'date', desc = (q.get('order') || 'desc') === 'desc';
    out.sort((a, b) => (by === 'id' ? a.id - b.id : by === 'price' ? a.s - b.s || a.id - b.id : a.date.localeCompare(b.date) || a.id - b.id) * (desc ? -1 : 1));
    return out;
  }
  function products(u) {
    const q = u.searchParams;
    const out = matching(u);
    const per = Math.min(100, Math.max(1, Number(q.get('per_page')) || 10)), page = Math.max(1, Number(q.get('page')) || 1);
    const total = out.length, pages = Math.max(1, Math.ceil(total / per));
    if (page > pages && total) return json(400, { code: 'rest_post_invalid_page_number' });
    return json(200, out.slice((page - 1) * per, page * per).map(product), { 'x-wp-total': String(total), 'x-wp-totalpages': String(pages) });
  }

  async function handle({ method = 'GET', url, headers = {} }) {
    const u = new URL(url);
    const kind = kindOf(u);
    const entry = { at: Date.now(), kind, url: u.pathname + u.search, status: 0 };
    entries.push(entry);
    const finish = (res) => { entry.status = res.status; return res; };

    // A read in progress, for sellDuringRead(): before each page of a whole-shop read is answered, one listing in stock
    // sells, by turns on a page already read ("passed") and on a page not read yet ("ahead"), in the read's own order
    // (feature 006, research R13).
    const sp = state.sellPlan;
    if (sp && sp.left > 0 && kind === 'full-read' && u.searchParams.get('per_page') === '100' && u.searchParams.has('page')) {
      const page = Number(u.searchParams.get('page')), order = matching(u);
      const pageOf = (k) => Math.floor(k / 100) + 1;
      const passed = order.filter((p, k) => sp.asked.has(pageOf(k)));
      const ahead = order.filter((p, k) => !sp.asked.has(pageOf(k)) && pageOf(k) !== page);
      const want = sp.next === 'passed' ? [passed, ahead, 'passed', 'ahead'] : [ahead, passed, 'ahead', 'passed'];
      const [from, side] = want[0].length ? [want[0], want[2]] : [want[1], want[3]];
      if (from.length) {
        const p = from[Math.floor(from.length / 2)];
        p.inStock = false;
        sp[side].push(p.id);
        sp.left--;
        sp.next = side === 'passed' ? 'ahead' : 'passed';
      }
      sp.asked.add(page);
    }
    if (state.slow && (!state.slow.kinds || state.slow.kinds.includes(kind))) await new Promise((r) => setTimeout(r, state.slow.ms));
    const rf = state.refuse;
    if (rf && (!rf.kinds || rf.kinds.includes(kind)) && (rf.count == null || rf.count > 0) && (rf.until == null || Date.now() < rf.until)) {
      if (rf.count != null) rf.count--;
      return finish({ status: rf.status, headers: { 'content-type': 'text/html' }, body: `<html><head><title>${rf.status}</title></head><body>Refused</body></html>` });
    }
    if (state.challenge && kind !== 'home' && (!state.challengeKinds || state.challengeKinds.includes(kind))) return finish({ status: 403, headers: { 'content-type': 'text/html' }, body: CHALLENGE });

    if (method !== 'GET') return finish({ status: 405, headers: {}, body: '' });
    if (kind === 'home') return finish({ status: 200, headers: { 'content-type': 'text/html; charset=UTF-8', ...(csp ? { 'content-security-policy': csp } : {}) }, body: HOME });
    if (u.pathname.endsWith('/wc/store/v1/products')) return finish(products(u));
    if (u.pathname.endsWith('/wp/v2/product')) {
      const ids = String(u.searchParams.get('include') || '').split(',').map(Number).filter(Boolean);
      return finish(json(200, ids.map((id) => byId.get(id)).filter(Boolean).map((p) => ({ id: p.id, date_gmt: p.date }))));
    }
    if (u.pathname.startsWith('/product/')) {
      const slug = u.pathname.replace(/^\/product\/|\/$/g, '');
      const p = list.find((x) => x.slug === slug);
      if (!p) return finish({ status: 404, headers: { 'content-type': 'text/html' }, body: 'Not found' });
      return finish({ status: 200, headers: { 'content-type': 'text/html' }, body: `<html><body><p class="stock">${p.inStock ? 'In stock' : 'Out of stock'}</p></body></html>` });
    }
    // The cart (feature 005): ?add-to-cart=<id> puts one unit in, if it is in stock and not in the cart yet, as the
    // shop does for a listing with one unit. Either way the page lists the cart.
    if (kind === 'cart') {
      const id = Number(u.searchParams.get('add-to-cart')) || 0, p = byId.get(id);
      if (p && p.inStock && !state.cart.some((c) => c.id === id)) state.cart.push({ id, at: Date.now() });
      return finish({ status: 200, headers: { 'content-type': 'text/html; charset=UTF-8' },
        body: `<!DOCTYPE html><html><head><title>Cart</title></head><body class="woocommerce-cart"><ul class="cart">${state.cart.map((c) => `<li data-id="${c.id}">${c.id}</li>`).join('')}</ul></body></html>` });
    }
    if (u.pathname.startsWith('/wp-content/uploads/')) {
      if (state.missing.has(u.pathname)) return finish({ status: 404, headers: { 'content-type': 'text/html' }, body: 'Not found' });
      if (hotlink && !/^https:\/\/(www\.)?buyfromauction\.in\//.test(headers.referer || '')) return finish({ status: 403, headers: { 'content-type': 'text/html' }, body: '<h1>403 Forbidden</h1>' });
      return finish({ status: 200, headers: { 'content-type': 'image/gif' }, body: GIF });
    }
    return finish({ status: 404, headers: { 'content-type': 'text/plain' }, body: 'not found' });
  }

  return {
    handle,
    list,
    get(id) { return byId.get(id); },
    sell(id) { const p = byId.get(id); if (p) p.inStock = false; return p; },
    add(n = 1, { price = 999, title } = {}) {
      const ids = [];
      for (let i = 0; i < n; i++) {
        const id = nextId++;
        const p = { id, name: title ? (n > 1 ? `${title} ${i + 1}` : title) : `Stand-in arrival ${id} steel bottle`, slug: `stand-in-arrival-${id}`,
          s: price, r: price * 2, img: '', date: new Date().toISOString().slice(0, 19), inStock: true };
        list.push(p); byId.set(id, p); ids.push(id);
      }
      return ids;
    },
    reprice(id, s) { const p = byId.get(id); if (p) p.s = s; return p; },
    /** Turn the made-up grades on or off for every listing (feature 005). */
    grades(on = true) { state.grades = !!on; },
    /** One listing's grade: a text, or '' for none; null goes back to the made-up one. */
    grade(id, text) { const p = byId.get(id); if (p) p.grade = text; return p; },
    gradeOf(id) { const p = byId.get(id); return p ? gradeOf(p) : ''; },
    cart() { return state.cart.map((c) => ({ ...c })); },
    emptyCart() { state.cart.length = 0; },
    missingImage(path) { state.missing.add(path); },
    refuse({ status = 403, count = null, ms = null, kinds = null } = {}) {
      state.refuse = { status, count, until: ms == null ? null : Date.now() + ms, kinds };
    },
    stopRefusing() { state.refuse = null; },
    challenge(on = true, kinds = null) { state.challenge = !!on; state.challengeKinds = kinds; },
    slow(ms, kinds = null) { state.slow = ms ? { ms, kinds } : null; },
    /** Sell `count` listings during the next whole-shop read, one before each of its pages (see handle()). */
    sellDuringRead({ count = 30 } = {}) {
      state.sellPlan = { left: count, asked: new Set(), passed: [], ahead: [], next: 'ahead' };
      return state.sellPlan;
    },
    inStockCount({ min = 50, max = 159300 } = {}) { return list.filter((p) => p.inStock && p.s >= min && p.s <= max).length; },
    link(p) { return `${SHOP}/product/${p.slug}/`; },
    log() { return entries.slice(); },
    resetLog() { entries.length = 0; },
  };
}

module.exports = { createShop, SHOP };
