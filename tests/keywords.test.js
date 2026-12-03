// Offline checks for keyword watches (the Matches tab's keyword box): accessories are skipped unless the
// keyword names one. Run: node tests/keywords.test.js   (Node 18+, no packages)
'use strict';
const assert = require('node:assert');
const w = require('../flash-sale-capture.js');

const item = (name, brand = '') => ({
  id: 1, name, prices: { price: '1000000', regular_price: '2000000', currency_minor_unit: 2 },
  attributes: brand ? [{ taxonomy: 'pa_brand', terms: [{ name: brand }] }] : [],
  categories: [], is_in_stock: true, is_purchasable: true,
});
const hits = (keyword, name, brand) => !!w.evaluate(item(name, brand), w.keywordRule(keyword), { inStockOnly: true });

let failed = 0;
function check(name, fn) {
  try { fn(); console.log(`ok    ${name}`); } catch (e) { failed++; console.log(`FAIL  ${name}\n      ${e.message.split('\n').join('\n      ')}`); }
}

check('a brand keyword skips covers, remotes "compatible with" it, and "flip cover for" listings', () => {
  assert.ok(!hits('samsung', 'Private Lable Printed Back Cover for Samsung Galaxy purple Colour', 'Private Lable'));
  assert.ok(!hits('samsung', 'Private Lable Robustrion Cover for Samsung Galaxy Tab S9 FE black', 'Private Lable'));
  assert.ok(!hits('samsung', 'Samsung Hybite Air Conditioner Remote Compatible with Samsung', 'Samsung'));
  assert.ok(!hits('motorola', 'Private Lable Outlouders Flip Cover for Motorola Moto G67 Power 5G', 'Taha'));
  assert.ok(!hits('iphone', 'Tempered Glass Screen Guard For Iphone 15 Pro'));
  assert.ok(!hits('ipad', 'Smart Case For Ipad Air 5th Gen'));
});

check('…but still finds the products themselves, including ones sold with a remote, charger or stand', () => {
  assert.ok(hits('samsung', 'Samsung Galaxy S24 Ultra 12GB RAM 256GB Titanium Black', 'Samsung'));
  assert.ok(hits('samsung', 'Samsung 1 Point 5 Ton 3 Star Split AC with Remote', 'Samsung'));
  assert.ok(hits('motorola', 'Motorola Edge 50 Fusion 8GB 256GB with Charger'));
  assert.ok(hits('kenwood', 'Kenwood Stand Mixer 1000W'));
  assert.ok(hits('iphone', 'Apple iPhone 15 Pro 256GB Natural Titanium', 'Apple'));
});

check('typing an accessory word turns the skipping off for that keyword', () => {
  const r = w.keywordRule('iphone case');
  assert.strictEqual(r.skipsAccessories, false);
  assert.ok(hits('iphone case', 'Clear Silicone Case Cover for iPhone 15'));
  assert.ok(hits('screen protector', 'Tempered Glass Screen Protector For Iphone 15 Pro'));
});

check('your own -words still apply, and the keyword id is unchanged (saved keywords keep working)', () => {
  assert.ok(!hits('samsung -galaxy', 'Samsung Galaxy S24 Ultra 12GB RAM 256GB', 'Samsung'));
  assert.ok(!hits('samsung -private', 'Private Label Samsung Style Power Bank 10000mAh', 'Private Label'));
  assert.strictEqual(w.keywordRule('samsung').id, 'kw:samsung');
  assert.strictEqual(w.keywordRule('dyson -case').id, 'kw:dyson -case');
  assert.deepStrictEqual(w.keywordRule('dyson -case').not, ['case']);
  assert.strictEqual(w.keywordRule('x'), null);
});

console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
