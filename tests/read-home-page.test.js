// Offline checks for readHomePage(html) in flash-sale-capture.js: guarantees G1–G8 in
// specs/001-homepage-deals-feed/contracts/home-page-reader.md.
// Run: node tests/read-home-page.test.js   (Node 18+, no packages)
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const w = require('../flash-sale-capture.js');

const fixture = (name) => path.join(__dirname, 'fixtures', name);
const read = (name) => fs.readFileSync(fixture(name), 'utf8');
const saved = read('home-saved.html');
const noDeals = read('home-no-deals.html');
const cf403 = read('cf-403.html');
const ids = (list) => list.map((p) => p.id);
const titlesOf = (r) => r.sections.filter((s) => s.key !== 'deals').map((s) => s.title);

let failed = 0;
function check(name, fn) {
  try {
    const note = fn();
    console.log(note === 'skip' ? `skip  ${name}` : `ok    ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}\n      ${String(e && e.message || e).split('\n').join('\n      ')}`);
  }
}

check('readHomePage is exported', () => {
  assert.strictEqual(typeof w.readHomePage, 'function');
});

check('G1 saved page: 12 deals, Hotwav in stock with prices and category, MacBook sold out, countdown and type', () => {
  const r = w.readHomePage(saved);
  assert.strictEqual(r.kind, 'home', `kind was ${r.kind} (${r.why})`);
  assert.strictEqual(r.deals.length, 12);
  assert.strictEqual(new Set(ids(r.deals)).size, 12, 'deals are not unique');
  const hot = r.deals.find((p) => p.id === 5174425);
  assert.ok(hot, 'deal 5174425 missing');
  assert.ok(hot.name.startsWith('Hotwav model Tab R9 Pro'), `name was ${hot.name}`);
  assert.strictEqual(hot.is_in_stock, true);
  assert.strictEqual(hot.prices.price, '3529600');
  assert.strictEqual(hot.prices.regular_price, '5430100');
  assert.strictEqual(hot.prices.currency_minor_unit, 2);
  assert.ok(hot.categories.some((c) => c.slug === 'smartphones'), 'no smartphones category');
  assert.match(hot.permalink, /^https:\/\/buyfromauction\.in\/product\//);
  assert.deepStrictEqual(hot._home, { section: 'deals', pos: r.deals.indexOf(hot) });
  const mac = r.deals.find((p) => p.id === 5174429);
  assert.ok(mac, 'deal 5174429 missing');
  assert.strictEqual(mac.is_in_stock, false);
  assert.strictEqual(r.expireSec, 83433);
  assert.strictEqual(r.dealsType, 'sale');
  assert.strictEqual(r.newestId, Math.max(...ids(r.deals), ...ids(r.others)));
});

check('G2 saved page: other sections are Home, Electronics, Groceries, Hot New Arrivals; 5174423 only in deals', () => {
  const r = w.readHomePage(saved);
  assert.deepStrictEqual(titlesOf(r), ['Home', 'Electronics', 'Groceries', 'Hot New Arrivals']);
  assert.deepStrictEqual(r.sections.map((s) => s.key), ['deals', 'tabs:Home', 'tabs:Electronics', 'tabs:Groceries', 'list:Hot New Arrivals']);
  assert.ok(ids(r.deals).includes(5174423), '5174423 not in deals');
  assert.ok(!ids(r.others).includes(5174423), '5174423 also in others');
  assert.strictEqual(new Set(ids(r.others)).size, r.others.length, 'others are not unique');
  // Products per section as the page shows them (research.md "What the saved page held"); many of the
  // Hot New Arrivals are also in a category tab, so they are listed once, with the tab.
  assert.deepStrictEqual(r.sections.map((s) => s.count), [12, 6, 6, 6, 8]);
  assert.strictEqual(r.others.length, 19);
  assert.ok(r.others.every((p) => p._home.section !== 'deals'));
});

check('G3 placeholder picture (5174417) gives images: []', () => {
  const p = w.readHomePage(saved).deals.find((x) => x.id === 5174417);
  assert.ok(p, 'deal 5174417 missing');
  assert.deepStrictEqual(p.images, []);
});

check('G3b real pictures come from data-src / data-srcset, never data: or saved-page paths', () => {
  const r = w.readHomePage(saved);
  for (const p of [...r.deals, ...r.others]) {
    for (const im of p.images) {
      assert.match(im.src, /^https:\/\//, `${p.id} src ${im.src}`);
      assert.ok(!/woocommerce-placeholder/.test(im.src), `${p.id} kept the placeholder`);
    }
  }
  // A lazy-loaded picture: the real address is in data-src, src holds an inline SVG placeholder.
  const realme = r.deals.find((x) => x.id === 5174413);
  assert.deepStrictEqual(realme.images.map((im) => im.src), ['https://buyfromauction.in/wp-content/uploads/2026/12/MUM1007260221.jpg']);
  // In this saved copy the browser rewrote the first slides' src to local files ("./Buy From Auction_files/…"),
  // so those have no usable picture; the server's own HTML (G7) has the shop's address there.
  assert.ok([...r.deals, ...r.others].filter((p) => p.images.length).length >= 15, 'too few pictures');
});

check('G4 Cloudflare 403 page is notShop / Cloudflare challenge', () => {
  const r = w.readHomePage(cf403);
  assert.strictEqual(r.kind, 'notShop');
  assert.strictEqual(r.why, 'Cloudflare challenge');
  assert.deepStrictEqual(r.deals, []);
  assert.deepStrictEqual(r.others, []);
  assert.strictEqual(r.expireSec, null);
});

check('G4b a 200 "Just a moment..." challenge page without products is a Cloudflare challenge', () => {
  const page = '<!DOCTYPE html><html><head><title>Just a moment...</title></head><body class="no-js">'
    + '<div class="main-wrapper"><noscript>Enable JavaScript and cookies to continue</noscript></div>'
    + '<script src="/cdn-cgi/challenge-platform/h/b/orchestrate/chl_page/v1?ray=8f00000000000000"></script></body></html>';
  const r = w.readHomePage(page);
  assert.strictEqual(r.kind, 'notShop');
  assert.strictEqual(r.why, 'Cloudflare challenge');
  // The shop's own pages carry Cloudflare's beacon script too: on its own it doesn't make a page a challenge.
  const normal = saved.replace('</body>', '<script src="/cdn-cgi/challenge-platform/scripts/jsd/main.js"></script></body>');
  assert.strictEqual(w.readHomePage(normal).kind, 'home');
});

check('trimHomePage: keeps the sections, drops the header, scripts, nonces and logged-in (BFA.saveHome)', () => {
  const full = fixture('_source/home-saved-full.html');
  const src = fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : saved;
  const t = w.trimHomePage(src);
  for (const bad of ['logged-in', 'mini_cart_item', 'logout', '<script', '<style', '_wpnonce=']) assert.ok(!t.includes(bad), `still has ${bad}`);
  assert.ok(!/nonce["']?\s*[:=]\s*["']?[0-9a-f]{6,}/i.test(t), 'a nonce value is left');
  assert.ok(!/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(t.replace(/@\d+x\./g, '')), 'an e-mail address is left');
  const a = w.readHomePage(src), b = w.readHomePage(t);
  assert.deepStrictEqual([b.kind, ids(b.deals), ids(b.others), b.expireSec, b.dealsType], [a.kind, ids(a.deals), ids(a.others), a.expireSec, a.dealsType]);
  if (!fs.existsSync(full)) return 'skip';
});

check('G5 page without the Deals widget: deals [], expireSec null, other sections still read', () => {
  const a = w.readHomePage(saved), b = w.readHomePage(noDeals);
  assert.strictEqual(b.kind, 'home', `kind was ${b.kind} (${b.why})`);
  assert.deepStrictEqual(b.deals, []);
  assert.strictEqual(b.expireSec, null);
  assert.strictEqual(b.dealsType, null);
  assert.deepStrictEqual(titlesOf(b), titlesOf(a));
  // Same products, except that a listing that was also a deal (5174423) is now kept in its own section.
  const extra = ids(b.others).filter((id) => !ids(a.others).includes(id));
  assert.deepStrictEqual(extra, [5174423]);
  assert.ok(ids(a.others).every((id) => ids(b.others).includes(id)), 'a product went missing');
});

check('G6 empty, null and non-shop pages give notShop without throwing', () => {
  for (const x of ['', null, undefined, 42, '<html><body>hi</body></html>', '<html><body class="home">no products</body></html>']) {
    const r = w.readHomePage(x);
    assert.strictEqual(r.kind, 'notShop', `for ${JSON.stringify(x)}`);
    assert.ok(r.why, `no why for ${JSON.stringify(x)}`);
    assert.deepStrictEqual([r.deals, r.others, r.sections], [[], [], []]);
  }
});

check('G6b a shop page that is not the home page is notShop', () => {
  const r = w.readHomePage(saved.replace(/<body class="home /, '<body class="archive '));
  assert.strictEqual(r.kind, 'notShop');
  assert.strictEqual(r.why, 'not the home page');
});

check('G6c products outside the sections (e.g. the header mini-cart) are ignored', () => {
  const li = '<li class="product type-product post-99 instock purchasable"><a data-product_id="99" href="https://buyfromauction.in/product/x/">x</a>'
    + '<span class="price"><span class="woocommerce-Price-amount amount"><bdi>₹1.00</bdi></span></span>'
    + '<h2 class="woo-loop-product__title"><a href="https://buyfromauction.in/product/x/">X</a></h2></li>';
  const html = saved.replace('<div id="content"', `<ul class="mini-cart">${li}</ul><div id="content"`);
  const r = w.readHomePage(html);
  assert.ok(![...r.deals, ...r.others].some((p) => p.id === 99));
});

check('G7 raw server HTML (tests/fixtures/home-raw.html), when captured', () => {
  if (!fs.existsSync(fixture('home-raw.html'))) return 'skip';
  const r = w.readHomePage(read('home-raw.html'));
  assert.strictEqual(r.kind, 'home', `kind was ${r.kind} (${r.why})`);
  assert.ok(r.deals.length > 0 && r.deals.length <= 50, `${r.deals.length} deals`);
  assert.strictEqual(new Set(ids(r.deals)).size, r.deals.length);
  assert.strictEqual(typeof r.expireSec, 'number');
  assert.strictEqual(typeof r.dealsType, 'string');
  console.log(`      raw page: ${r.deals.length} deals, dealsType ${r.dealsType}, expireSec ${r.expireSec}, `
    + `sections ${r.sections.map((s) => `${s.title} (${s.count})`).join(', ')}`);
});

check('G8 every product fits evaluate(): digit-string prices, attributes array, numeric id, name', () => {
  const pages = [saved, noDeals];
  if (fs.existsSync(fixture('home-raw.html'))) pages.push(read('home-raw.html'));
  for (const html of pages) {
    const r = w.readHomePage(html);
    for (const p of [...r.deals, ...r.others]) {
      assert.match(p.prices.price, /^\d+$/, `${p.id} price ${p.prices.price}`);
      assert.match(p.prices.regular_price, /^\d+$/, `${p.id} regular ${p.prices.regular_price}`);
      assert.ok(Array.isArray(p.attributes), `${p.id} attributes`);
      assert.ok(Number.isInteger(p.id) && p.id > 0, `id ${p.id}`);
      assert.ok(p.name && typeof p.name === 'string', `${p.id} name`);
      assert.ok(Array.isArray(p.images) && Array.isArray(p.categories));
      assert.strictEqual(typeof p.is_in_stock, 'boolean');
      assert.strictEqual(typeof p.is_purchasable, 'boolean');
      assert.ok(p.permalink === '' || /^https:\/\/(www\.)?buyfromauction\.in\//.test(p.permalink), `${p.id} link ${p.permalink}`);
    }
  }
});

check('home products work with the existing matcher (keyword "hotwav")', () => {
  const hot = w.readHomePage(saved).deals.find((p) => p.id === 5174425);
  assert.ok(w.evaluate(hot, { type: 'words', words: ['hotwav'] }, { inStockOnly: true }));
  const mac = w.readHomePage(saved).deals.find((p) => p.id === 5174429);
  assert.ok(!w.evaluate(mac, { type: 'words', words: ['apple'] }, { inStockOnly: true }), 'an out-of-stock deal matched');
});

check('reading a ~260 KB page takes 50 ms or less', () => {
  w.readHomePage(saved);                       // warm up
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < 5; i++) w.readHomePage(saved);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 5;
  console.log(`      ${ms.toFixed(1)} ms per read`);
  assert.ok(ms <= 50, `${ms.toFixed(1)} ms`);
});

console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
