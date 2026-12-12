// ==UserScript==
// @name         BuyFromAuction Deal Watcher
// @namespace    bfa-deal-watcher
// @version      2.11.0
// @description  Reads BuyFromAuction's home page every 5 seconds for Deals of the Day and checks its newest listings every 10 seconds (you can change both), shows them in a live feed, alerts with sound and a desktop pop-up when a watched product is in stock, and opens checkout in one click. A Browse store tab shows the Clearance finder page, kept live from the shop, with a Condition filter and Add to cart; Controls folds the status away.
// @match        https://buyfromauction.in/*
// @match        https://www.buyfromauction.in/*
// @match        http://buyfromauction.in/*
// @noframes
// @grant        none
// @run-at       document-idle
// ==/UserScript==
//
// Two ways to run it:
//   A) Tampermonkey/Violentmonkey: install this file; it starts whenever a buyfromauction.in tab is open.
//   B) Quick test: open buyfromauction.in, press F12 > Console, paste this whole file, press Enter.
// Keep one buyfromauction.in tab open (a background tab is fine). Only one tab checks at a time. With
// Tampermonkey, every other buyfromauction.in tab shows the same results, so a second tab or window
// with the panel expanded works as a second screen.
//
// The panel:
//   Matches        watched products in stock. "Buy now" puts the item in your cart and opens checkout
//                  in a new tab, so this tab keeps watching. Clicking a desktop alert does the same.
//                  Type keywords above the list ("air fryer, dyson -refurbished") to watch for them too: each
//                  is searched for in every full check, and every new listing is checked against it.
//                  Covers, cases, protectors and the like are skipped unless the keyword names one ("iphone case").
//                  What's already in stock when you add one shows without an alert. Nothing goes into
//                  your cart on its own (SETTINGS.autoCart.enabled is false): a new match beeps and pops up,
//                  and you click Buy now. Built-in watches can be paused there.
//   New listings   every listing the watcher sees arrive that is still in stock, newest at the top.
//                  Earlier ones stay where they are, so you can scroll back through the day. Search,
//                  sort (newest, price, discount), a Condition box ("good, superb"), a Photo filter
//                  (with / without) and a Brand filter (Private label / other brands) sit above the list.
//   Each listing and alert shows the shop's condition grade (e.g. "Prime > Good Condition").
//   Big view       fills the screen with large pictures (Esc goes back to the small panel).
//   Check every … sec   how often to check the newest listings (10 by default, 1 at the fastest). This browser
//                  remembers what you type.
//   Home page every … sec   how often to read the shop's home page for Deals of the Day (5 by default, 1 at the
//                  fastest), on its own pace beside the checks. Below 5 the shop's bot check is more likely
//                  to block you; after a refusal the wait still starts at 10 s and doubles. The status line starts with how its last
//                  read went. A listing it finds first gets its condition grade at the next check.
//                  BFA.probeHome() in the console compares its ways of reading the page at busy times.
//   Browse store   the Clearance finder page (SETTINGS.finderUrl, the same index.html you can open on
//                  its own) inside the panel, in Big view. Its Sync button reads the shop directly and
//                  the synced list is kept for next time. A banner there offers to add the new listings
//                  the watcher has seen since your last sync.
//   On a phone     (the device decides, not the window size) the panel fills the screen and the list gets
//                  the room; the speed boxes wait behind Settings, and the filter row and keyword chips swipe
//                  sideways. Computers and tablets keep the panel above. Phone browsers show no pop-ups for a
//                  page, so there the sound and the panel alert you.

(function () {
  'use strict';
  if (typeof window !== 'undefined') console.log('[BFA watcher] script loaded on', location.href);

  // ===================================================================
  // 1. WATCHLIST — add a product by adding one object to this array.
  // ===================================================================
  // For simple word searches you don't need to edit this: type keywords above the Matches list in the
  // panel. This browser keeps them. The rules below are for specs (RAM, storage, screen size) and the like.
  //
  // type 'keyword' : match on product name + brand.
  //   search   : terms sent to the site's search (one request per term, every full check)
  //   any      : product matches if its text contains ANY of these
  //   all      : ...and ALL of these (optional, to narrow)
  //
  // type 'device'  : phones, tablets, laptops… matched by brand + minimum specs read from the title.
  //   minRam / minStorage (GB) / minScreen (inches) : rule-wide minimums
  //   brands     : watched brands; each can override the minimums and add `aliases`
  //   requireAny : title must contain one of these words (e.g. 'tab', 'ipad') to count as this device
  //   modelHints : fill in specs the title leaves out, e.g. { 'tab s12 ultra': { screen: 14.6 } }
  //   allowUnknownRam / allowUnknownScreen : accept a listing whose title doesn't state that spec
  //   query / queries / search : extra API requests made every full check for this rule
  //
  // Optional on any rule: exclude: ['refurbished'], minPrice: 8000, maxPrice: 40000, minDiscount: 30 (%),
  //   categorySlugs: ['tablets'] (only listings in these site categories)
  //
  // Words that mark accessories rather than the device itself. Built from the shop's own
  // titles (catalogue export of 19,290 listings): "Back Cover For Iphone 15", "Clear Case",
  // "Camera Lens Glass Protector For Moto Edge 60", "Usb C Adaptor", "Compatible With Ipad"…
  // Whole words only. Not listed on purpose: glass (Gorilla Glass), battery (5000mAh Battery),
  // pencil and pen (bundles), magsafe.
  const ACCESSORY_WORDS = [
    'case', 'cover', 'back cover', 'flip', 'bumper', 'skin', 'sticker', 'pouch', 'sleeve', 'wallet',
    'tempered glass', 'screen guard', 'screen protector', 'protector', 'lens protector', 'camera lens',
    'charger', 'charging', 'adapter', 'adaptor', 'connector', 'cable', 'converter', 'dock',
    'holder', 'stand', 'mount', 'bracket', 'tripod', 'grip', 'ring holder', 'lanyard', 'strap', 'charm',
    'keyboard', 'folio', 'mouse pad', 'stylus', 'nibs', 'pen tips', 'magnifier', 'cleaning kit',
    'compatible', 'compatible with', 'replacement', 'spare', 'housing', 'toy', 'dummy', 'empty box',
    'for iphone', 'for apple', 'for ipad', 'for samsung', 'for galaxy', 'for oneplus', 'for one plus',
    'for moto', 'for motorola', 'for tab',
    'remote', 'mug', 'lamp', 'projector', 'night light',
    'private label', 'private lable', 'praivet lable',   // the shop's unbranded goods, never a real device
  ];

  // Keywords typed in the Matches tab skip listings for accessories of a product rather than the product:
  // "Back Cover for Samsung Galaxy", "AC Remote Compatible with Samsung". Shorter than ACCESSORY_WORDS, whose
  // charger, remote, stand, lamp… are right for phones but would hide real goods ("Split AC with Remote").
  // Typing one of these words in the keyword ("iphone case") turns the skipping off for that keyword.
  const KEYWORD_SKIP = [
    'case', 'cover', 'back cover', 'flip cover', 'bumper', 'skin', 'sticker', 'pouch', 'sleeve',
    'tempered glass', 'screen guard', 'screen protector', 'protector', 'lens protector',
    'compatible', 'compatible with', 'replacement', 'spare', 'housing', 'dummy', 'empty box',
    'for iphone', 'for apple', 'for ipad', 'for samsung', 'for galaxy', 'for oneplus', 'for one plus',
    'for moto', 'for motorola', 'for tab', 'for redmi', 'for vivo', 'for oppo', 'for realme', 'for pixel',
  ];

  const WATCHLIST = [
    {
      id: 'rosier-ghee',
      label: 'Rosier ghee',
      type: 'keyword',
      search: ['rosier'],
      any: ['rosier', 'rozier'],
      all: ['ghee'],      // Rosier also sells tumblers etc.; only ghee listings count
    },
    {
      id: 'phones',
      label: 'Phones',
      type: 'device',
      query: { category: '56631' },          // Smartphones category on the site
      categorySlugs: ['smartphones'],          // ignore tablets etc.
      minRam: 8, minStorage: 256,
      minPrice: 8000,                          // no qualifying phone costs less; accessories cost ₹50–500
      brands: {
        apple:    { minStorage: 128, allowUnknownRam: true, aliases: ['iphone'] },
        oneplus:  { aliases: ['one plus'] },
        samsung:  { aliases: ['galaxy'] },
        motorola: { aliases: ['moto'] },
        // google: { aliases: ['pixel'] },
      },
      // Add 'refurbished' here to skip refurbished phones.
      exclude: [...ACCESSORY_WORDS],
    },
    {
      id: 'big-tablets',
      label: 'Tablets 13"+',
      type: 'device',
      // Tablets category plus searches, in case a tablet is filed under another category.
      query: { category: '56632' },
      search: ['galaxy tab', 'oneplus pad', 'ipad'],
      requireAny: ['tab', 'tablet', 'pad', 'ipad'],
      minRam: 12, minStorage: 256, minScreen: 13,
      minPrice: 10000,
      brands: {
        samsung: { aliases: ['galaxy'] },
        oneplus: { aliases: ['one plus'] },
        // iPad titles almost never state RAM; the 13" iPad Pro has 12 GB from the M5 onward.
        apple:   { allowUnknownRam: true, aliases: ['ipad'] },
      },
      // Screen sizes for models whose titles often skip "inch". Add new models here.
      modelHints: {
        'tab s9 ultra': { screen: 14.6 }, 'tab s10 ultra': { screen: 14.6 },
        'tab s11 ultra': { screen: 14.6 }, 'tab s12 ultra': { screen: 14.6 },
        'tab s10 fe+': { screen: 13.1 }, 'tab s10 fe plus': { screen: 13.1 },
        'tab s11 fe+': { screen: 13.1 }, 'tab s11 fe plus': { screen: 13.1 },
        'oneplus pad 3': { screen: 13.2 }, 'oneplus pad 4': { screen: 13.2 },
        'ipad pro 13': { screen: 13 }, 'ipad air 13': { screen: 13 },
      },
      exclude: [...ACCESSORY_WORDS, 'book cover', 'paper feel', 'writing tablet', 'lcd writing', 'drawing'],
    },
    // Example — add more like this:
    // { id: 'airfryer', label: 'Philips air fryer', type: 'keyword',
    //   search: ['air fryer'], any: ['philips'], all: ['fryer'], maxPrice: 6000 },
  ];

  const SETTINGS = {
    // Seconds between checks. This is the default: change it in the panel ("Check every … sec"),
    // which this browser remembers. Empty that box to come back to this value.
    intervalSec: 10,
    // When to watch, in your computer's local time (24-hour clock). Empty: all day. To watch only part of
    // the day, e.g. activeHours: [{ from: '12:00', to: '19:00' }]; outside those hours the watcher sleeps
    // and sends no requests ("Check now" still works).
    activeHours: [],
    latestMax: 200,         // most newest listings read in one check when they're all new (page after page)
    fullScanEveryMin: 10,   // category + search requests for every rule run this often (and on "Check now")
    perPage: 20,            // listings asked for per request (20, 40 or 100; change it in the panel's "Read … per request").
                            // Smaller answers come back faster when the shop is busy; bursts are read page after page.
    feedSize: 500,          // the "New listings" screen keeps this many of the latest arrivals
    inStockOnly: true,      // only alert on items you can actually buy
    sound: true,
    soundSec: 2,            // how long the alert sound keeps beeping
    desktopNotify: true,
    requestGapMs: 1500,     // pause between API calls so the site's firewall doesn't see a burst
    maxBackoffMin: 30,      // if the site refuses everything, wait up to this long between retries
    requestTimeoutSec: 30,  // give up on a request that hasn't answered in this long
    // The shop's home page carries Deals of the Day (its newest listings) in the page itself, and often
    // answers faster than the listings requests at busy times, so it is read on its own pace too.
    homeIntervalSec: 5,     // seconds between home-page reads; change it in the panel ("Home page every … sec")
    homeTimeoutSec: 150,    // wait up to this long for a home-page read; the shop's network gives up first, after 125 s (HTTP 524)
    homeParallel: 1,        // home-page reads allowed out at once (1–3; the panel's "… at a time"). With 2, a read
                            // starts every half of the Home page delay, so a slow answer doesn't hold up the next.
    homeStaleSec: 60,       // a home-page copy older than this counts as out of date
    homeStyles: ['you', 'fresh', 'plain'],   // the order to try ways of reading the home page; see BFA.probeHome()
    reloadEveryHours: 4,    // Tampermonkey only: reload the idle watcher tab this often to refresh login and the site's checks
    autoCart: {
      // false: no watch puts anything in your cart. A new match beeps and pops up; "Buy now" (or clicking
      // the pop-up) puts it in your cart and opens checkout. true: new matches from the built-in watches,
      // and from keywords with 🛒 on, go into your cart on their own (🛒 shows on the chips only then).
      enabled: false,
      maxPerCheck: 5,       // safety cap: at most this many items added in one check
      maxPrice: null,       // e.g. 60000 to never auto-add anything above ₹60,000
    },
    // A rule can opt out with autoCart: false (it will still alert you).
    // The Clearance finder page (index.html on your GitHub Pages site), shown in the "Browse store" tab.
    // '' hides the tab. The page still works on its own, without this script.
    finderUrl: 'https://shubham1210.github.io/auction-sale/',
    finderOrigins: [],      // other addresses the page is opened from, e.g. ['http://localhost:8000']
  };

  // ===================================================================
  // 2. Matching (pure functions — no DOM)
  // ===================================================================
  const ENTITIES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', ldquo: '"', rdquo: '"', lsquo: "'", rsquo: "'", times: '×' };
  const decode = (s) => String(s || '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
  const norm = (s) => decode(s).toLowerCase().replace(/\s+/g, ' ');

  const brandOf = (p) =>
    (p.attributes || []).find((a) => a.taxonomy === 'pa_brand')?.terms?.map((t) => t.name).join(' ') || '';
  const textOf = (p) => norm(`${p.name} ${brandOf(p)}`);
  // The shop's Condition attribute (pa_condition) reads like "Brand:Interio By GodrejCondition:Prime > Good Condition";
  // keep what follows the last "Condition:" ("Prime > Good Condition").
  const conditionOf = (p) => {
    const a = (p.attributes || []).find((x) => x.taxonomy === 'pa_condition' || /^condition$/i.test(x.name || ''));
    const raw = decode((a?.terms || []).map((t) => t.name).join(', '));
    return raw.split(/condition\s*:/i).pop().replace(/\s+/g, ' ').trim();
  };
  const money = (p, key) => Number(p.prices?.[key] || 0) / 10 ** (p.prices?.currency_minor_unit ?? 2);
  const discountPct = (p) => {
    const mrp = money(p, 'regular_price'), price = money(p, 'price');
    return mrp > 0 ? Math.round((1 - price / mrp) * 100) : 0;
  };

  // Pull RAM/storage out of messy titles like
  // "Samsung Galaxy A37 5G 12Gb Ram 256 Gb Storage Imei No 3574...", "OnePlus Nord 5 (8+256)", "8/256GB".
  // Only real phone sizes count, so IMEIs, model numbers and "5G" are ignored. Skipped:
  // virtual/boosted RAM ("+6GB virtual", "12GB with RAM Plus") and card limits ("expandable up to 2TB").
  const RAM_SIZES = new Set([2, 3, 4, 6, 8, 10, 12, 16, 18, 24]);
  const STORAGE_SIZES = new Set([32, 64, 128, 256, 512, 1024, 2048]);
  function parseSpecs(name) {
    // The shop writes decimals as "Point": "14 Point6 Inch", "10Point1", "1 Point 5 Ton".
    const s = norm(name).replace(/(\d)\s*point\s*(\d)/g, '$1.$2');
    const ram = [], storage = [];
    // Combined forms: "8+256", "8gb/256gb", "12 | 512gb", "(8+256)"
    for (const m of s.matchAll(/(?<![\d.])(\d{1,2})\s*(?:gb)?\s*[+/|]\s*(\d{1,4})\s*(gb|tb)?(?![\d.])/g)) {
      const r = +m[1], st = m[3] === 'tb' ? +m[2] * 1024 : +m[2];
      if (RAM_SIZES.has(r) && STORAGE_SIZES.has(st)) { ram.push(r); storage.push(st); }
    }
    // Separate forms: "12GB RAM", "256 GB", "1TB"
    for (const m of s.matchAll(/(?<![\d.])(\d{1,4})\s*(gb|tb)\b/g)) {
      const gb = m[2] === 'tb' ? +m[1] * 1024 : +m[1];
      const before = s.slice(Math.max(0, m.index - 16), m.index);
      const after = s.slice(m.index + m[0].length, m.index + m[0].length + 24);
      if (STORAGE_SIZES.has(gb) && (m[2] === 'tb' || gb >= 32)) {
        if (/(up\s*to|upto|expand\w*|extend\w*)\s*$/.test(before)) continue;           // card limit
        if (/^\s*(micro\s*sd|sd\b|memory card|card)/.test(after)) continue;
        storage.push(gb);
      } else if (RAM_SIZES.has(gb) && m[2] === 'gb') {
        if (/((?<![a-z0-9.])\d{1,2}\s*(gb)?\s*(ram)?\s*\+|up\s*to|upto)\s*$/.test(before)) continue;      // "8GB + 8GB virtual", "up to 16GB"
        if (/^\s*(virtual|extended|expand|boost|ram\s*(plus|boost|ext))/.test(after)) continue;
        if (/^\s*with\s*ram\s*(plus|boost|ext)/.test(after)) continue;
        ram.push(gb);
      }
    }
    // Screen: "14.6 inch", "13-inch", '13.2"', "13 in", "36.99 cm (14.6 inch)"
    const screens = [];
    // Not screens: dimensions ("12X8 Inches") and ranges ("for 14 to 32 Inch TVs").
    const notScreen = (m) => /(x|to)\s*$/.test(s.slice(Math.max(0, m.index - 4), m.index));
    for (const m of s.matchAll(/(?<![\d.])(\d{1,2}(?:\.\d{1,2})?)\s*-?\s*(?:inches|inch|in\b|"|''|”|″)/g)) if (!notScreen(m)) screens.push(+m[1]);
    for (const m of s.matchAll(/(?<![\d.])(\d{2}(?:\.\d{1,2})?)\s*cm\b/g)) if (!notScreen(m)) screens.push(Math.round((+m[1] / 2.54) * 10) / 10);
    const okScreens = screens.filter((v) => v >= 5 && v <= 20);
    return {
      ram: ram.length ? Math.max(...ram) : null,
      storage: storage.length ? Math.max(...storage) : null,
      screen: okScreens.length ? Math.max(...okScreens) : null,
    };
  }

  const escRe = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Whole-word match; plural=true also accepts "covers", "cases", "chargers"…
  const hasWord = (text, w, plural = false) =>
    new RegExp(`(^|[^a-z0-9])${escRe(norm(w).trim())}${plural ? '(?:e?s)?' : ''}($|[^a-z0-9])`).test(text);
  // A typed word matches the start of a word: "fryer" finds "Fryers", "pad" doesn't find "iPad".
  const startsWord = (text, w) => new RegExp(`(^|[^a-z0-9])${escRe(w)}`).test(text);

  // A keyword typed in the Matches tab. "dyson -case -cover": the name or brand must have a word
  // starting with "dyson", and listings mentioning case(s) or cover(s) are skipped.
  function parseKeyword(text) {
    const label = decode(text).replace(/["“”]/g, '').replace(/\s+/g, ' ').trim();
    const words = [], not = [];
    for (const tok of norm(label).split(' ')) {
      if (tok.startsWith('-')) { if (tok.length > 2) not.push(tok.slice(1)); }
      else if (tok.length > 1 || /\d/.test(tok)) words.push(tok);
    }
    return words.length ? { label, key: [...words, ...not.map((w) => '-' + w)].join(' '), words, not } : null;
  }

  // The watch rule for a keyword: its words, your "-word" exclusions and, unless the keyword itself names an
  // accessory, the accessory words (KEYWORD_SKIP). The id depends only on what you typed, so it never changes.
  function keywordRule(text) {
    const p = parseKeyword(text);
    if (!p) return null;
    const typed = p.words.join(' ');
    const accessories = KEYWORD_SKIP.some((w) => hasWord(typed, w, true));
    return {
      id: 'kw:' + p.key, label: p.label, type: 'words', words: p.words, not: p.not, skipsAccessories: !accessories,
      exclude: accessories ? p.not : [...p.not, ...KEYWORD_SKIP], search: [typed],
    };
  }

  // The Condition box in New listings. "good, superb" keeps listings whose condition mentions either;
  // "-used" drops the ones that mention it. Empty: every listing.
  function condTerms(text) {
    const any = [], not = [];
    for (const raw of norm(text).split(',')) {
      const t = raw.trim();
      if (t.startsWith('-')) { if (t.slice(1).trim()) not.push(t.slice(1).trim()); } else if (t) any.push(t);
    }
    return { any, not };
  }
  function condMatches(cond, terms) {
    const c = norm(cond);
    if (terms.not.some((t) => c.includes(t))) return false;
    return !terms.any.length || terms.any.some((t) => c.includes(t));
  }

  // The shop's unbranded goods: brand or title "Private Label", often spelt "Private Lable" (a third
  // of the 23 October export).
  const PRIVATE_LABEL = /(^|[^a-z])pr(?:i|ai)v(?:a|e)te?\s*la?b(?:el|le|e|l)?(?![a-z])/;
  const isPrivateLabel = (name, brand = '') => PRIVATE_LABEL.test(norm(`${brand} ${name}`));

  const MATCHERS = {
    keyword(p, rule) {
      const t = textOf(p);
      const any = (rule.any || []).map(norm);
      const all = (rule.all || []).map(norm);
      if (any.length && !any.some((k) => t.includes(k))) return null;
      if (!all.every((k) => t.includes(k))) return null;
      return brandOf(p) || 'match';
    },
    device(p, rule) {
      if (rule.categorySlugs && !(p.categories || []).some((c) => rule.categorySlugs.includes(c.slug))) return null;
      const t = textOf(p);
      if (rule.requireAny && !rule.requireAny.some((w) => hasWord(t, w))) return null;
      // Brand: trust the listing's brand field; if it doesn't name a watched brand, look only at
      // the first two words of the title ("Apple iPhone", "Samsung Galaxy", "iPhone 15"), so
      // "Redmi … Samsung display", "Lighthouse Lamp Galaxy Projector" or "Private Label iPhone" don't count.
      const words = (b) => [b, ...(rule.brands[b].aliases || [])];
      const keys = Object.keys(rule.brands);
      const attr = norm(brandOf(p));
      const head = norm(p.name).split(' ').slice(0, 2).join(' ');
      const brand = keys.find((b) => words(b).some((w) => hasWord(attr, w)))
        || keys.find((b) => words(b).some((w) => hasWord(head, w)));
      if (!brand) return null;
      const req = {
        minRam: rule.minRam ?? 0, minStorage: rule.minStorage ?? 0, minScreen: rule.minScreen ?? 0,
        allowUnknownRam: !!rule.allowUnknownRam, allowUnknownScreen: !!rule.allowUnknownScreen,
        ...rule.brands[brand],
      };
      const spec = parseSpecs(p.name);
      for (const [model, hint] of Object.entries(rule.modelHints || {})) {
        if (hasWord(t, model)) for (const k of Object.keys(hint)) spec[k] = spec[k] ?? hint[k];
      }
      if (req.minStorage && (spec.storage == null || spec.storage < req.minStorage)) return null;
      if (req.minRam && (spec.ram == null ? !req.allowUnknownRam : spec.ram < req.minRam)) return null;
      if (req.minScreen && (spec.screen == null ? !req.allowUnknownScreen : spec.screen < req.minScreen)) return null;
      const parts = [];
      if (spec.ram) parts.push(`${spec.ram} GB RAM`);
      else if (req.minRam) parts.push('RAM not stated');
      if (spec.storage) parts.push(spec.storage >= 1024 ? `${spec.storage / 1024} TB` : `${spec.storage} GB`);
      if (spec.screen) parts.push(`${spec.screen}"`);
      return parts.join(', ') || 'match';
    },
    // Keywords typed in the Matches tab (see parseKeyword); rule.exclude holds the "-word" ones.
    // Several words also match written as one: "air fryer" finds "Airfryer", "power bank" "Powerbank".
    words(p, rule) {
      const t = textOf(p), w = rule.words || [];
      const hit = w.length && (w.every((x) => startsWord(t, x)) || (w.length > 1 && startsWord(t, w.join(''))));
      return hit ? brandOf(p) || 'match' : null;
    },
  };
  MATCHERS.phone = MATCHERS.device;   // older rules written with type 'phone' keep working

  function evaluate(p, rule, settings) {
    const matcher = MATCHERS[rule.type];
    if (!matcher) return null;
    if (settings.inStockOnly && !(p.is_in_stock && p.is_purchasable)) return null;
    const t = textOf(p);
    if ((rule.exclude || []).some((k) => hasWord(t, k, true))) return null;
    if (rule.maxPrice != null && money(p, 'price') > rule.maxPrice) return null;
    if (rule.minPrice != null && money(p, 'price') < rule.minPrice) return null;
    if (rule.minDiscount != null && discountPct(p) < rule.minDiscount) return null;
    return matcher(p, rule);
  }

  // ---------- watch hours ----------
  const toMin = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + (m || 0); };
  const atMinute = (d, min) => { const t = new Date(d); t.setHours(0, 0, 0, 0); t.setMinutes(min); return t; };
  // The watch window covering time d, { end: null } when watching all day, or null outside watch hours.
  function windowAt(d = new Date(), settings = SETTINGS) {
    const hrs = settings.activeHours || [];
    if (!hrs.length) return { end: null };
    const m = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
    const w = hrs.find((x) => m >= toMin(x.from) && m < toMin(x.to));
    return w ? { ...w, end: atMinute(d, toMin(w.to)) } : null;
  }
  // Start of the next watch window after time d (later today, or tomorrow).
  function nextWindowStart(d = new Date(), settings = SETTINGS) {
    const starts = (settings.activeHours || []).map((x) => toMin(x.from)).sort((a, b) => a - b);
    if (!starts.length) return d;
    const m = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
    const next = starts.find((x) => x > m);
    if (next != null) return atMinute(d, next);
    const t = atMinute(d, starts[0]); t.setDate(t.getDate() + 1); return t;
  }
  const hoursSummary = (settings = SETTINGS) => {
    const hrs = settings.activeHours || [];
    if (!hrs.length) return 'all day';
    const f = (min) => new Date(2000, 0, 1, 0, min).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return `${f(Math.min(...hrs.map((x) => toMin(x.from))))}–${f(Math.max(...hrs.map((x) => toMin(x.to))))}`;
  };

  // ---------- new-listings feed ----------
  // Which of the newest listings (newest first) just arrived. Listings above the last one already
  // known are new; unknown listings below it are older ones that moved up the list because something
  // sold, so they aren't news. When none of them is known yet, they all count.
  function feedArrivals(items, known) {
    let last = -1;
    items.forEach((p, i) => { if (known.has(p.id)) last = i; });
    const seen = new Set();
    return (last < 0 ? items : items.slice(0, last)).filter((p) => {
      if (known.has(p.id) || seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }

  // A listing kept in New listings, in the shape evaluate() reads, so the watches can be checked against
  // listings the latest request didn't return. Items saved before 2.7 have no brand or categories.
  const cents = (n) => String(Math.round((Number(n) || 0) * 100));
  const asProduct = (f) => ({
    id: f.id, name: f.name, permalink: f.link,
    prices: { price: cents(f.price), regular_price: cents(f.mrp || f.price), currency_minor_unit: 2 },
    attributes: f.br ? [{ taxonomy: 'pa_brand', terms: [{ name: f.br }] }] : [],
    categories: (f.cat || []).map((slug) => ({ slug })),
    is_in_stock: !!f.inStock, is_purchasable: !!f.inStock,
  });

  // ---------- the shop's home page ----------
  // The home page carries Deals of the Day (the shop's newest listings) and a few category sections in
  // the page itself. readHomePage() reads those products out of its HTML, in the shape the Store API
  // gives, so the watches, alerts, Buy now and auto-cart work on them unchanged. Plain text work: no page
  // is built and nothing on it loads or runs. Deals come first; a product is listed once, where it first
  // appears. Never throws. (specs/001-homepage-deals-feed/contracts/home-page-reader.md)
  const HOME_SECTIONS = {             // Elementor widget (Martfury theme) -> section kind
    'martfury-product-deals-carousel': 'deals',
    'martfury-product-tabs-carousel': 'tabs',
    'martfury-products-list': 'list',
  };
  const SHOP_LINK = /^https:\/\/(www\.)?buyfromauction\.in\//i;
  const classesOf = (tag) => (/\sclass\s*=\s*"([^"]*)"/i.exec(tag)?.[1] || '').split(/\s+/).filter(Boolean);
  const attrOf = (tag, name) => { const m = new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`, 'i').exec(tag); return m ? decode(m[1]) : ''; };
  const textIn = (html) => decode(String(html).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
  // The first WooCommerce amount in this bit of HTML, in paise: "₹11,050.00" -> "1105000".
  function amountIn(html) {
    const i = html.search(/woocommerce-Price-amount/);
    if (i < 0) return null;
    const m = /(\d[\d,]*)(?:\.(\d+))?/.exec(textIn(html.slice(html.indexOf('>', i) + 1, i + 400)));
    if (!m) return null;
    return String(Number(m[1].replace(/,/g, '')) * 100 + Number(((m[2] || '') + '00').slice(0, 2)));
  }
  function homeProduct(chunk, liTag, section, pos) {
    const cls = classesOf(liTag);
    const id = Number(/\sdata-product_id\s*=\s*"(\d+)"/i.exec(chunk)?.[1] || cls.find((c) => /^post-\d+$/.test(c))?.slice(5) || 0);
    const title = /<(h\d)\b[^>]*\bwoo-loop-product__title\b[^>]*>([\s\S]*?)<\/\1>/i.exec(chunk);
    const name = (title && decode(title[2].replace(/<[^>]*>/g, '')).trim()) || attrOf(chunk, 'data-title').trim();
    // Price: the sale amount (<ins>) or the only amount; the original price (<del>), else the same.
    const p0 = chunk.search(/\sclass="(?:[^"]*\s)?price(?:\s[^"]*)?"/i);
    let region = '';
    if (p0 >= 0) { const rest = chunk.slice(p0); const stop = rest.slice(1).search(/<(?:h\d|div|li|\/li|a)\b/i); region = stop < 0 ? rest : rest.slice(0, stop + 1); }
    const ins = /<ins\b[^>]*>([\s\S]*?)<\/ins>/i.exec(region), del = /<del\b[^>]*>([\s\S]*?)<\/del>/i.exec(region);
    const price = ins ? amountIn(ins[1]) : amountIn(region.replace(/<del\b[\s\S]*?<\/del>/gi, ''));
    if (!(id > 0) || !name || price == null) return null;
    const link = (title && attrOf(/<a\b[^>]*>/i.exec(title[2])?.[0] || '', 'href')) || attrOf(/<a\b[^>]*>/i.exec(chunk)?.[0] || '', 'href');
    // Picture: the lazy-load attributes hold the real address; inline placeholders and the shop's
    // "no picture" image don't count (so the Photo filter says No photo, as for the Store API).
    const img = /<img\b[^>]*>/i.exec(chunk)?.[0] || '';
    const pick = (...names) => names.map((n) => attrOf(img, n)).find((v) => /^https?:\/\//i.test(v)) || '';
    const src = pick('data-src', 'data-lazy-src', 'src');
    const srcset = pick('data-srcset', 'data-lazy-srcset', 'srcset');
    const placeholder = classesOf(img).includes('woocommerce-placeholder') || /woocommerce-placeholder/i.test(src);
    return {
      id, name, permalink: SHOP_LINK.test(link) ? link : '',
      prices: { price, regular_price: (del && amountIn(del[1])) || price, currency_minor_unit: 2 },
      images: src && !placeholder ? [{ src, thumbnail: src, srcset }] : [],
      categories: cls.filter((c) => c.startsWith('product_cat-') && c.length > 12).map((c) => ({ slug: c.slice(12) })),
      attributes: [],                 // brand and condition aren't on the home page; a regular check adds them
      is_in_stock: cls.includes('instock'),        // no stock class: treated as sold out
      is_purchasable: cls.includes('purchasable'),
      sku: attrOf(chunk, 'data-product_sku'),
      _home: { section, pos },
    };
  }
  function readHomePage(html) {
    const out = { kind: 'notShop', why: '', deals: [], others: [], sections: [], expireSec: null, dealsType: null, newestId: null };
    try {
      if (typeof html !== 'string' || !html.trim()) { out.why = 'empty page'; return out; }
      // Every product in the page: <li class="… product type-product post-N …">.
      const items = [];
      for (const m of html.matchAll(/<li\b[^>]*>/gi)) {
        const c = classesOf(m[0]);
        if (c.includes('product') && c.includes('type-product')) items.push({ at: m.index, tag: m[0] });
      }
      if (!items.length) {
        const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || '';
        const challenge = /just a moment|error 403 forbidden|attention required|access denied/i.test(title) || html.includes('/cdn-cgi/challenge-platform/');
        out.why = challenge ? 'Cloudflare challenge' : 'no WooCommerce product markup';
        return out;
      }
      if (!classesOf(/<body\b[^>]*>/i.exec(html)?.[0] || '').includes('home')) { out.why = 'not the home page'; return out; }
      out.kind = 'home';
      // The page's own content (#content), so the header's mini-cart and the footer are left out.
      const cStart = Math.max(0, html.search(/<div\b[^>]*\sid="content"/i));
      let cEnd = html.indexOf('<!-- #content -->', cStart);
      if (cEnd < 0) { const f = html.slice(cStart).search(/<footer\b|\sid="site-footer"/i); cEnd = f < 0 ? html.length : cStart + f; }
      // Sections run from their widget to the next widget.
      const widgets = [];
      for (const m of html.slice(cStart, cEnd).matchAll(/<div\b[^>]*\belementor-widget-[^>]*>/gi)) {
        const type = classesOf(m[0]).find((c) => c.startsWith('elementor-widget-') && c !== 'elementor-widget-container');
        if (type) widgets.push({ at: cStart + m.index, kind: HOME_SECTIONS[type.slice(17)] });
      }
      const inDeals = new Set(), inOthers = new Set();
      const others = [];
      widgets.forEach((wd, i) => {
        if (!wd.kind) return;
        const end = i + 1 < widgets.length ? widgets[i + 1].at : cEnd;
        const seg = html.slice(wd.at, end);
        const heading = /\sclass="(?:[^"]*\s)?cat-title(?:\s[^"]*)?"[^>]*>([\s\S]*?)<\/(?:h\d|a)>/i.exec(seg);
        const title = (heading && textIn(heading[1])) || (wd.kind === 'deals' ? 'Deals of the Day' : wd.kind);
        const key = wd.kind === 'deals' ? 'deals' : `${wd.kind}:${title}`;
        // Category tabs: only the "New Arrivals" panel is filled in by the server.
        let from = wd.at, to = end;
        if (wd.kind === 'tabs') {
          const panels = [...seg.matchAll(/<div\b[^>]*\btabs-panel\b[^>]*>/gi)].map((m) => ({ at: wd.at + m.index, c: classesOf(m[0]) }));
          const k = panels.findIndex((p) => p.c.includes('tabs-panel') && p.c.includes('tabs-recent'));
          if (k >= 0) { from = panels[k].at; to = k + 1 < panels.length ? panels[k + 1].at : end; }
        }
        if (wd.kind === 'deals') {
          if (out.expireSec == null) {
            const n = parseInt(attrOf(/<[a-z]+\b[^>]*\bmartfury-countdown\b[^>]*>/i.exec(seg)?.[0] || '', 'data-expire'), 10);
            if (Number.isFinite(n)) out.expireSec = n;
          }
          if (out.dealsType == null) {
            const t = classesOf(/<div\b[^>]*\bmf-product-deals-day\b[^>]*>/i.exec(seg)?.[0] || '').map((c) => /^deals-([a-z]+)$/.exec(c)?.[1]).find(Boolean);
            if (t) out.dealsType = t;
          }
        }
        const mine = items.filter((x) => x.at >= from && x.at < to);
        const seen = new Set();
        mine.forEach((x, j) => {
          const p = homeProduct(html.slice(x.at, j + 1 < mine.length ? mine[j + 1].at : to), x.tag, key, 0);
          if (!p || seen.has(p.id)) return;          // carousels repeat items as slides; the first one counts
          seen.add(p.id);
          if (wd.kind === 'deals') {
            if (!inDeals.has(p.id)) { inDeals.add(p.id); p._home.pos = out.deals.length; out.deals.push(p); }
          } else if (!inOthers.has(p.id)) { inOthers.add(p.id); others.push(p); }
        });
        out.sections.push({ key, title, count: seen.size });
      });
      // A product that is also a deal is listed with the deals only.
      out.others = others.filter((p) => !inDeals.has(p.id));
      const pos = {};
      for (const p of out.others) p._home.pos = (pos[p._home.section] = (pos[p._home.section] ?? -1) + 1);
      const all = [...out.deals, ...out.others].map((p) => p.id);
      out.newestId = all.length ? Math.max(...all) : null;
      return out;
    } catch (e) {
      return { kind: 'notShop', why: `could not read the page (${e && e.message})`, deals: [], others: [], sections: [], expireSec: null, dealsType: null, newestId: null };
    }
  }

  // A copy of the home page safe to keep in the public repository as a test page (BFA.saveHome): the
  // <body> tag and the page's own content (#content) only, so the header with your name, cart and
  // logout link is gone, and no scripts, styles or one-time security codes (nonces).
  function trimHomePage(html) {
    const s = String(html || '');
    const title = /<title[^>]*>[\s\S]*?<\/title>/i.exec(s)?.[0] || '<title>Buy From Auction</title>';
    const cls = classesOf(/<body\b[^>]*>/i.exec(s)?.[0] || '').filter((c) => c !== 'logged-in');
    const a = s.search(/<div\b[^>]*\sid="content"/i);
    let content = '';
    if (a >= 0) {
      const mark = '<!-- #content -->', e = s.indexOf(mark, a);
      const f = s.slice(a).search(/<footer\b|\sid="site-footer"/i);
      content = e >= 0 ? s.slice(a, e + mark.length) : s.slice(a, f < 0 ? s.length : a + f);
    }
    content = content
      .replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<style\b[\s\S]*?<\/style>/gi, '')
      .replace(/(nonce["']?\s*(?:[:=]|%3D)\s*["']?)[0-9a-f]{6,}/gi, '$1')
      .replace(/(name=["'][^"']*nonce["']\s+value=["'])[0-9a-f]{6,}/gi, '$1')
      .replace(/(value=["'])[0-9a-f]{6,}(["'][^>]*\sname=["'][^"']*nonce)/gi, '$1$2');
    return `<!DOCTYPE html>\n<html lang="en-US">\n<head>\n<meta charset="UTF-8">\n${title}\n</head>\n`
      + `<body class="${cls.join(' ')}">\n${content}\n</body>\n</html>\n`;
  }

  // ---------- what the Clearance finder page gets ----------
  // Listings in stock, in bfa-sync.js's row shape ({ id, t: title, s: price, r: MRP, u: link, img, pub }),
  // and the links of listings seen sold out. `at` is when the watcher last saw the listing change (arrive,
  // change price or sell out), so the page can ignore what its own list is newer than. `pub` is the day
  // the watcher first saw it; the page replaces it with the shop's publish date when it can.
  function finderSnapshot(feed, matches) {
    const rows = [], gone = [], seen = new Set();
    for (const x of [...feed, ...matches]) {
      if (seen.has(x.id) || !/^https:\/\//i.test(x.link || '')) continue;
      seen.add(x.id);
      const first = x.t || x.found || 0, at = Math.max(x.at || 0, first);
      if (!x.inStock) { gone.push({ u: x.link, at }); continue; }
      rows.push({
        id: x.id, t: x.name, s: x.price, r: Math.max(x.mrp || 0, x.price), u: x.link, img: x.big || x.img || '',
        pub: first ? new Date(first).toISOString().slice(0, 10) : '', at,
        ...(x.pend ? {} : { g: x.cond || '' }),      // the condition grade, once a listings read has shown it (feature 005)
      });
    }
    return { rows, gone };
  }

  // Node test hook: `node -e "const w=require('./flash-sale-capture.js')"`
  if (typeof window === 'undefined') {
    module.exports = {
      parseSpecs, evaluate, feedArrivals, conditionOf, finderSnapshot, WATCHLIST, SETTINGS, MATCHERS, windowAt, nextWindowStart,
      parseKeyword, keywordRule, KEYWORD_SKIP, condTerms, condMatches, isPrivateLabel, asProduct, readHomePage, trimHomePage,
    };
    return;
  }

  // ===================================================================
  // 3. Polling, state, alerts (browser only)
  // ===================================================================
  if (window.BFA) window.BFA.stop();            // pasted twice? replace the old copy

  const API = '/wp-json/wc/store/v1/products';
  const STORE = 'bfaWatcher.v1';
  const VIEW = 'bfaWatcher.view.v1';     // matches + new-listings feed; other tabs show it too
  const PREFS = 'bfaWatcher.ui.v1';      // panel layout in this browser
  const LOCK = 'bfaWatcher.lock';
  const LOADS = 'bfaWatcher.loads.v1';   // normal loads of the home page in this browser, newest first (BFA.home().normalLoads)
  const TAB = Math.random().toString(36).slice(2);
  const DEFAULT_INTERVAL_SEC = SETTINGS.intervalSec;
  const MIN_INTERVAL_SEC = 1;            // "Check every" and "Home page every" go down to 1 s
  const BACKOFF_BASE_SEC = 5;            // after refusals the wait doubles from at least this, however fast the boxes are set

  const load = (key, empty) => {
    try { return { ...empty, ...JSON.parse(localStorage.getItem(key) || '{}') }; } catch { return { ...empty }; }
  };
  const store = (key, value) => {
    try { localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value)); return true; } catch { return false; }
  };
  // How long the shop took when the home page was opened or reloaded the ordinary way in a tab where the
  // watcher runs, to compare with its own reads. Taken from the browser's record of that load: no request.
  const normalLoads = () => {
    try { const l = JSON.parse(localStorage.getItem(LOADS) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; }
  };
  function noteNormalLoad() {
    if (location.pathname !== '/') return;
    const e = performance.getEntriesByType?.('navigation')?.[0];
    // A load or reload the shop answered: not back/forward, a prerender or the browser's cache.
    if (!e || !['navigate', 'reload'].includes(e.type) || !(e.transferSize > 0) || !(e.responseEnd > 0)) return;
    const first = e.finalResponseHeadersStart > 0 ? e.finalResponseHeadersStart : e.responseStart;   // after any 103 Early Hints
    const load = { at: Math.round(performance.timeOrigin + e.requestStart), ttfbMs: Math.round(first - e.requestStart), ms: Math.round(e.responseEnd - e.requestStart), type: e.type };
    store(LOADS, [load, ...normalLoads().filter((x) => x.at !== load.at)].slice(0, 10));
  }

  const state = load(STORE, { alerted: {}, carted: {}, extraRules: [] });
  const save = () => store(STORE, state);
  const VERSION = '2.1.0';          // 2.1.0: request styles changed (in-stock filter kept longer), so start from the first again
  if (state.ver !== VERSION) { state.level = 0; delete state.levelAt; delete state.botParams; delete state.homeStyle; state.ver = VERSION; save(); }
  if ('tuning' in state) { delete state.tuning; save(); }       // settings of the old "Pace" panel
  if (state.intervalSec >= MIN_INTERVAL_SEC && state.intervalSec <= 3600) SETTINGS.intervalSec = state.intervalSec;
  const PAGE_SIZES = [20, 40, 100];
  const DEFAULT_PAGE_SIZE = PAGE_SIZES.includes(SETTINGS.perPage) ? SETTINGS.perPage : 20;
  const pageSize = () => (PAGE_SIZES.includes(state.perPage) ? state.perPage : DEFAULT_PAGE_SIZE);

  let view = load(VIEW, { matches: [], feed: [] });
  // New listings started empty (first run, or BFA.clearFeed()): the first listings check is a starting
  // point even when the home page already put listings there.
  let apiFed = view.feed.length > 0;
  let viewJson = '';
  const saveView = () => { const j = JSON.stringify(view); if (j !== viewJson && store(VIEW, j)) viewJson = j; };
  // fold: on a computer the status, speed boxes and buttons start folded into the top bar (feature 005).
  const prefs = load(PREFS, { tab: 'matches', min: false, big: false, fold: true, feedSeen: 0, feedSort: 'new', feedCondQ: '', feedPics: '', feedBrand: '' });
  const savePrefs = () => store(PREFS, prefs);
  // Up to 2.5, New listings had a Condition menu (one exact condition) and an "In stock" tick box. It now
  // always shows what's in stock, and the condition is typed.
  if ('feedCond' in prefs || 'feedStock' in prefs) {
    if (prefs.feedCond && !prefs.feedCondQ) prefs.feedCondQ = prefs.feedCond;
    delete prefs.feedCond; delete prefs.feedStock; savePrefs();
  }

  // Keywords typed in the Matches tab ({ q, cart, ready }), and the built-in watches paused there (ids).
  // Kept apart from STORE so a keyword added in any tab reaches the checking tab (storage event) and isn't
  // overwritten by its next save. `ready`: a full check has searched for it, so later finds are news.
  const WATCH_KEY = 'bfaWatcher.watch.v1';
  const readWatch = () => {
    const w = load(WATCH_KEY, {});
    return { kw: Array.isArray(w.kw) ? w.kw : [], off: Array.isArray(w.off) ? w.off : [] };
  };
  let watching = readWatch();
  function changeWatch(fn) { const w = readWatch(); fn(w); store(WATCH_KEY, w); watching = w; }
  function kwRule(k) {
    const r = keywordRule(k.q);
    return r && { ...r, autoCart: !!k.cart, kw: true, ready: !!k.ready };
  }
  const onCartPage = /^\/(cart|checkout)(\/|$)/.test(location.pathname);
  let minimized = !!prefs.min || onCartPage;    // on cart/checkout, start small so the order form stays visible

  const builtinRules = () => [...WATCHLIST, ...state.extraRules];
  const rules = () => [...builtinRules().filter((r) => !watching.off.includes(r.id)), ...watching.kw.map(kwRule).filter(Boolean)];
  let timer = null, stopped = false, running = false, blockedStreak = 0, nextAt = null, pendingFull = false;
  let tickStarted = 0, lastDone = Date.now(), pausedNote = '', pausedUntil = 0, lastInput = Date.now();
  const setNote = (text, minutes = 60) => { pausedNote = text; pausedUntil = Date.now() + minutes * 60000; };
  const pageStarted = Date.now();
  let status = { last: null, errors: 0, standby: false, blocked: false, offline: false };
  const skipUntil = {};            // query key -> timestamp; queries the site keeps refusing
  let lastSeenIds = new Set();     // listings read from the newest-listings feed in the last check
  let lastFull = 0;                // time of the last full check
  let byIdOffUntil = 0;            // the shop refused a by-ID request: don't ask that way until then
  let byIdTurn = 0;                // where the next full check starts when there are more to ask for than it asks
  const intervalMs = () => SETTINGS.intervalSec * 1000;

  // One tab checks, the others stand by. The checking tab refreshes the lock with every request, so
  // a long full check doesn't look abandoned; a lock nobody touched for a minute is free to take.
  const lockStaleMs = () => Math.max(60000, intervalMs() * 3);
  function haveLock() {
    const now = Date.now();
    let l = null;
    try { l = JSON.parse(localStorage.getItem(LOCK) || 'null'); } catch {}
    if (!l || l.tab === TAB || now - l.ts > lockStaleMs()) {
      store(LOCK, { tab: TAB, ts: now });
      return true;
    }
    return false;
  }
  function touchLock() {
    try { if (JSON.parse(localStorage.getItem(LOCK) || 'null')?.tab === TAB) store(LOCK, { tab: TAB, ts: Date.now() }); } catch {}
  }
  addEventListener('beforeunload', () => {
    try { if (JSON.parse(localStorage.getItem(LOCK) || '{}').tab === TAB) localStorage.removeItem(LOCK); } catch {}
  });

  // The site's firewall answers 403 to some query shapes. Try progressively plainer
  // requests (the last one mirrors the URL that worked when opened directly) and
  // remember the first style that succeeds; the best one is tried again every 30 minutes,
  // so one refusal at a busy moment doesn't settle it for good. The first two ask the shop
  // for listings in stock only (stock_status[]=instock, then the same written plainly), so
  // sold-out ones don't come back at all; in-stock filtering also happens locally.
  // Page size is the panel's "Read … per request" (pageSize); the plainer styles never ask for more than 50.
  const VARIANTS = [
    { name: 'newest first, in stock only', q: (p) => ({ per_page: pageSize(), orderby: 'date', order: 'desc', ...p, 'stock_status[]': 'instock' }) },
    { name: 'newest first, in stock only (plain form)', q: (p) => ({ per_page: pageSize(), orderby: 'date', order: 'desc', ...p, stock_status: 'instock' }) },
    { name: 'newest first', q: (p) => ({ per_page: pageSize(), orderby: 'date', order: 'desc', ...p }) },
    { name: 'up to 50 per page, newest first', q: (p) => ({ per_page: Math.min(pageSize(), 50), orderby: 'date', order: 'desc', ...p }) },
    { name: 'up to 50 per page, site default order', q: (p) => ({ per_page: Math.min(pageSize(), 50), ...p }) },
  ];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let lastReq = 0;

  // No cookies (same as bfa-sync.js): requests carrying the shop's cookies trip its bot
  // check and get 403, while anonymous API reads are served normally.
  // Every request gets a time limit, so one that never answers can't stall the watcher.
  async function fetchT(url, opts = {}, ms = SETTINGS.requestTimeoutSec * 1000) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try { return await fetch(url, { ...opts, signal: ctl.signal }); }
    finally { clearTimeout(t); }
  }

  const FETCH_OPTS = { cache: 'no-store', credentials: 'omit', headers: { Accept: 'application/json' } };
  // Only the fields the watcher uses — smaller, faster responses.
  const FIELDS = 'id,name,permalink,prices,images,categories,attributes,is_in_stock,is_purchasable';

  async function get(params) {
    const wait = lastReq + SETTINGS.requestGapMs * (1 + Math.random() / 3) - Date.now();
    if (wait > 0) await sleep(wait);
    lastReq = Date.now();
    touchLock();
    const url = new URL(API, location.origin);
    for (const [k, v] of Object.entries({ ...params, _fields: FIELDS })) if (v != null) url.searchParams.set(k, v);
    const t0 = Date.now();
    const res = await fetchT(url, FETCH_OPTS);
    return { res, url, t0, via: res.ok ? 'ok' : 'refused' };
  }

  // One read of the shop's home page: its HTML as text, never shown, so none of its pictures, scripts or
  // styles load. Ways to ask (SETTINGS.homeStyles, tried in that order; research R1):
  //   you    this tab's cookies, like pressing reload (a logged-in page skips the shop's saved copies)
  //   fresh  no cookies, and a one-off address (?_bfa=…) so no saved copy can answer
  //   plain  no cookies, the plain address (may be a saved copy; the out-of-date check notices)
  // Nothing is made to look like anything else. The time limit covers the whole page, not just its
  // first byte. It doesn't wait for the listings requests' gap, but the next one keeps its gap after it.
  // Never throws: { aborted } means the time limit was hit, { error } that there was no answer.
  const HOME_STYLES = {
    you: { credentials: 'include' },
    fresh: { credentials: 'omit', bust: true },
    plain: { credentials: 'omit' },
  };
  async function homeFetch(style) {
    const how = HOME_STYLES[style] || HOME_STYLES.you;
    const url = new URL('/', location.origin);
    if (how.bust) url.searchParams.set('_bfa', String(Date.now()));
    const t0 = Date.now();
    lastReq = t0;
    touchLock();
    const out = { style, url: url.pathname + url.search, t0, status: null, ms: null, ttfbMs: null, bytes: 0, html: '', headers: {}, aborted: false, error: '' };
    const ctl = new AbortController();
    const limit = setTimeout(() => ctl.abort(), SETTINGS.homeTimeoutSec * 1000);
    try {
      const res = await fetch(url, { credentials: how.credentials, cache: 'no-store', headers: { Accept: 'text/html' }, signal: ctl.signal });
      out.ttfbMs = Date.now() - t0;
      out.status = res.status;
      const h = (k) => res.headers.get(k) || '';
      out.headers = { cfCache: h('cf-cache-status'), age: h('age'), xCache: h('x-cache') || h('x-varnish') || h('x-proxy-cache') || h('x-litespeed-cache'), cfMitigated: h('cf-mitigated') };
      // On www. while the shop lives on the bare address (or the other way round): the browser can't read it.
      if (res.redirected && new URL(res.url).origin !== location.origin) { out.error = 'the home page is on another address'; return out; }
      if (res.body?.getReader) {
        // Chunk by chunk, so a read the time limit cuts still says how much of the page had arrived.
        // Only a whole page goes into out.html.
        const reader = res.body.getReader(), dec = new TextDecoder();
        let html = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          out.bytes += value.byteLength;
          html += dec.decode(value, { stream: true });
        }
        out.html = html + dec.decode();
      } else { out.html = await res.text(); out.bytes = out.html.length; }
      out.ms = Date.now() - t0;
    } catch (e) {
      if (e?.name === 'AbortError') out.aborted = true;
      else out.error = String(e?.message || e || 'no answer');
    } finally { clearTimeout(limit); }
    return out;
  }

  async function fetchProducts(params) {
    const key = JSON.stringify(params);
    if (skipUntil[key] > Date.now()) return { items: [], perPage: 0, skipped: true };
    let lastStatus, lastQ = '';
    let from = Math.min(state.level || 0, VARIANTS.length - 1);
    if (from > 0 && Date.now() - (state.levelAt || 0) >= 30 * 60000) { from = 0; state.levelAt = Date.now(); save(); }   // try the best style again
    for (let i = from; i < VARIANTS.length; i++) {
      const q = VARIANTS[i].q(params);
      if (JSON.stringify(q) === lastQ) continue;      // with small pages two styles ask the same thing
      lastQ = JSON.stringify(q);
      const { res, t0 } = await get(q);
      if (res.ok) {
        if ((state.level || 0) !== i) {
          state.level = i; state.levelAt = Date.now(); save();
          console.info(`[BFA watcher] switched to request style: ${VARIANTS[i].name}`);
        }
        const data = await res.json();
        return { items: Array.isArray(data) ? data : [], perPage: q.per_page, list: Array.isArray(data), ms: Date.now() - t0 };
      }
      lastStatus = res.status;
      if (res.status !== 403 && res.status !== 400) break;
    }
    const err = new Error(`${lastStatus} for ${key}`);
    err.status = lastStatus;
    throw err;
  }

  function queriesFor(rule) {
    return [
      ...(rule.query ? [rule.query] : []),
      ...(rule.queries || []),
      ...(rule.search || []).map((term) => ({ search: term })),
    ];
  }

  // A sharper picture for Big view: the smallest size in the listing's srcset that is at least 480 px
  // wide (thumbnails are about 300 px), else the full image. Only loaded while Big view is on.
  function bigImage(im) {
    if (!im) return '';
    const sizes = String(im.srcset || '').split(',')
      .map((s) => s.trim().split(/\s+/)).filter(([u, w]) => u && /^\d+w$/.test(w || ''))
      .map(([u, w]) => ({ u, w: parseInt(w, 10) })).sort((a, b) => a.w - b.w);
    return (sizes.find((s) => s.w >= 480) || sizes[sizes.length - 1])?.u || im.src || '';
  }
  // The few fields the panel needs: small enough to keep in this browser and share with other tabs.
  // Brand and category slugs let the watches be checked again later against what New listings keeps (asProduct).
  const slim = (p) => {
    const img = p.images?.[0]?.thumbnail || p.images?.[0]?.src || '', big = bigImage(p.images?.[0]), cond = conditionOf(p);
    const br = brandOf(p), cat = (p.categories || []).map((c) => c.slug).filter(Boolean);
    return {
      id: p.id, name: decode(p.name), price: money(p, 'price'), mrp: money(p, 'regular_price'),
      img, ...(big && big !== img ? { big } : {}), ...(cond ? { cond } : {}), link: p.permalink || '',
      ...(br ? { br: decode(br) } : {}), ...(cat.length ? { cat } : {}),
      ...(isPrivateLabel(p.name, br) ? { pl: 1 } : {}),
      inStock: !!(p.is_in_stock && p.is_purchasable),
    };
  };

  // A read refreshes a listing's price, stock, name, link and picture. It never erases what an earlier
  // read knew (condition, brand, sharper picture, categories, when it was found…). The home page shows no
  // condition or brand, so what it reads never blanks them, and it adds categories only when there are none.
  function mergeListing(f, s, source) {
    if (source !== 'home') { Object.assign(f, s); return; }
    for (const [k, v] of Object.entries(s)) {
      if (v === '' || v == null || (k === 'cat' && f.cat?.length)) continue;
      f[k] = v;
    }
  }

  // Put this check's arrivals on top of the feed. Listings already there keep their place; their
  // price and stock are refreshed whenever a request reads them again.
  //   Listings requests ('api'): see feedArrivals. The very first check is what's listed, not arrivals.
  //   Home page ('home'): any listing in stock that isn't here yet arrived (its sections mix categories,
  //   so their order says nothing). Its first read after this page opened is a starting point: only deals
  //   newer than every listing here are news. Until a listings request reads them, their condition and
  //   brand are unknown (pend), and the Condition box lets them through.
  function updateFeed(latest, pool, now, { source = 'api', first = false, dealIds = null } = {}) {
    const known = new Map(view.feed.map((f) => [f.id, f]));
    for (const p of pool.values()) {
      const f = known.get(p.id);
      if (!f) continue;
      const before = `${f.price}|${f.inStock}`;
      mergeListing(f, slim(p), source);
      if (source === 'api') delete f.pend;                     // condition and brand are known now
      if (`${f.price}|${f.inStock}` !== before) f.at = now;     // last price or stock change (see finderSnapshot)
    }
    let rows;
    if (source === 'home') {
      const newest = view.feed.length ? Math.max(...view.feed.map((f) => f.id)) : Infinity;
      first = first || !view.feed.length;
      const seen = new Set();
      rows = latest.filter((p) => {
        if (known.has(p.id) || seen.has(p.id) || !(p.is_in_stock && p.is_purchasable)) return false;
        seen.add(p.id);
        return true;
      }).map((p) => ({ ...slim(p), t: now, src: 'home', pend: 1, ...(first && !(dealIds?.has(p.id) && p.id > newest) ? { base: 1 } : {}) }));
      rows.sort((a, b) => !!a.base - !!b.base);               // news first, the starting point under it
    } else {
      const baseline = !view.feed.length || !apiFed;      // first check ever: what's listed now, not arrivals
      apiFed = true;
      rows = feedArrivals(latest, known).map((p) => ({ ...slim(p), t: now, src: 'api', ...(baseline ? { base: 1 } : {}) }));
    }
    if (rows.length) view.feed = [...rows, ...view.feed].slice(0, SETTINGS.feedSize);
    const base = rows.filter((r) => r.base).length;
    return { added: rows.length - base, baseline: base, deals: dealIds ? rows.filter((r) => !r.base && dealIds.has(r.id)).length : 0 };
  }
  // The "Match:" tag on New listings rows says what the Matches tab lists, so the two always agree.
  function tagFeed() {
    const hit = new Map(view.matches.map((m) => [m.id, m.rule]));
    for (const f of view.feed) { if (hit.has(f.id)) f.match = hit.get(f.id); else delete f.match; }
  }

  // Quick check (every interval): newest listings only — every new listing appears there first.
  // Full check (every fullScanEveryMin, and on "Check now"): also each rule's category/search
  // requests, which find older in-stock items and refresh stock for everything in the panel, and
  // the watches are checked against everything New listings keeps, so both tabs show the same matches.
  async function tick({ full = false } = {}) {
    if (running) { if (full) pendingFull = true; return; }      // e.g. a keyword added mid-check: the next one is full
    full = full || pendingFull || !lastFull || Date.now() - lastFull >= SETTINGS.fullScanEveryMin * 60000;
    if (!haveLock()) { status.standby = true; render(); return; }
    status.standby = false;
    running = true;
    pendingFull = false;
    tickStarted = Date.now();
    const rs = rules();          // the same watches for the whole check, even if one is added meanwhile
    render();
    const pool = new Map();
    let errors = 0, ok = 0, requests = 0, netErrors = 0, timeouts = 0, answerMs = null;
    const grab = async (params, { skipOnFail = false } = {}) => {
      try {
        const r = await fetchProducts(params);
        if (!r.skipped) { ok++; requests++; }
        r.items.forEach((p) => pool.set(p.id, p));
        return r;
      } catch (e) {
        errors++; requests++;
        if (!e.status) netErrors++;            // no answer at all (offline, timeout) rather than a refusal
        if (e.name === 'AbortError') timeouts++;
        console.warn('[BFA watcher]', e.name === 'AbortError' ? `no answer within ${SETTINGS.requestTimeoutSec} s for ${JSON.stringify(params)}` : e.message);
        // A search/category query the site refuses: stop asking for 30 min. The latest-listings
        // feed is still checked against every rule, so nothing is missed, just found via the feed.
        if (skipOnFail && ok > 0) skipUntil[JSON.stringify(params)] = Date.now() + 30 * 60000;
        return null;
      }
    };
    try {
      // Read the next page only if every listing on this one is new since the last check (compared
      // by listing, not by ID number — the shop's IDs don't always follow publish order), up to
      // latestMax listings. After a reload, the saved feed says what was already seen.
      const prevSeen = lastSeenIds.size ? lastSeenIds : new Set(view.feed.map((f) => f.id));
      const seenNow = new Set(), latest = [];
      for (let page = 1; page <= 50; page++) {
        const r = await grab({ page });
        if (page === 1 && r) answerMs = r.ms;
        if (!r || !r.items.length) break;
        latest.push(...r.items);
        const fresh = r.items.filter((p) => !prevSeen.has(p.id)).length;
        r.items.forEach((p) => seenNow.add(p.id));
        if (r.items.length < r.perPage || latest.length >= SETTINGS.latestMax) break;
        if (prevSeen.size && fresh < r.items.length) break;  // reached listings already checked
        if (prevSeen.size) console.info(`[BFA watcher] all ${fresh} listings on page ${page} are new since the last check; reading page ${page + 1}`);
      }
      if (seenNow.size) lastSeenIds = seenNow;
      if (ok === 0) {
        // No answers at all = connection problem: keep retrying (and immediately when the browser
        // reports it's back online). Refusals (403) back off further each time.
        const offline = errors > 0 && netErrors === errors;
        blockedStreak = offline ? 1 : blockedStreak + 1;
        status = { ...status, last: new Date(), errors, blocked: !offline, offline, slow: offline && timeouts === errors, standby: false };
        return;
      }
      blockedStreak = 0;
      const firstHit = (p) => {
        for (const rule of rs) { const note = evaluate(p, rule, SETTINGS); if (note) return { rule, note }; }
        return null;
      };
      const soldOut = [], unread = [], old = new Set();      // old: listings asked for by ID, already in New listings
      if (full) {
        for (const rule of rs) for (const q of queriesFor(rule)) await grab(q, { skipOnFail: true });
        lastFull = Date.now();
        const searched = new Set(rs.filter((r) => r.kw && !r.ready).map((r) => r.id));
        if (searched.size) changeWatch((w) => w.kw.forEach((k) => { if (searched.has(kwRule(k)?.id)) k.ready = true; }));
        // Listings in New listings that match a watch but that none of these requests returned (older than
        // the newest listings, and not in the shop's answer to the watch's search): ask for them by ID, so
        // Matches lists the same listings as New listings, with their stock as it is now.
        const want = view.feed.filter((f) => f.inStock && !pool.has(f.id) && firstHit(asProduct(f)));
        want.forEach((f) => old.add(f.id));
        // At most two requests of up to one page each; when there are more, the next full check carries on
        // from where this one stopped. per_page is the number of IDs, so a short answer means sold.
        const asked = new Set(), each = Math.min(pageSize(), 50), n = Math.min(want.length, 2 * each);
        const start = want.length > n ? byIdTurn % want.length : 0;
        const pick = Array.from({ length: n }, (_, i) => want[(start + i) % want.length]);
        byIdTurn = start + n;
        for (let i = 0; i < pick.length && Date.now() >= byIdOffUntil; i += each) {
          const ids = pick.slice(i, i + each).map((f) => f.id);
          const r = await grab({ include: ids.join(','), per_page: ids.length });
          // Listings other than the ones asked for: the shop ignored the IDs, so the answer says nothing about them.
          if (r?.list && r.items.every((p) => ids.includes(p.id))) ids.forEach((id) => asked.add(id));
          else if (!r) byIdOffUntil = Date.now() + 30 * 60000;      // refused: list them as New listings has them
        }
        for (const f of want) if (!pool.has(f.id)) (asked.has(f.id) ? soldOut : unread).push(f);
      }

      const feed = ingest({ pool, latest, rs, full, soldOut, unread, old, firstHit, source: 'api', started: tickStarted });
      status = { last: new Date(), errors, refused: errors - netErrors, timeouts, requests, full, ms: answerMs, added: feed.added, baseline: feed.baseline, standby: false, blocked: false, offline: false };
    } finally {
      running = false;
      lastDone = Date.now();
      render();
    }
  }

  // What both the listings checks and the home-page reads do with the products they got (`pool`, by ID;
  // `latest`, the newest listings in order): Matches, New listings, alerts and auto-cart. One runs at a time
  // (JavaScript does one thing at once), so the two never change the lists under each other.
  //   full     a full check: the match list is rebuilt from what it read
  //   soldOut  listings asked for by ID and not returned; unread: ones it couldn't ask for; old: asked for by ID
  //   source   'api' (listings requests) or 'home' (the home page; first: its first read since this page opened)
  //   started  when the check or read started
  function ingest({ pool, latest, rs, full = false, soldOut = [], unread = [], old = new Set(), firstHit, source = 'api', started = Date.now(), first = false, dealIds = null }) {
    firstHit = firstHit || ((p) => {
      for (const rule of rs) { const note = evaluate(p, rule, SETTINGS); if (note) return { rule, note }; }
      return null;
    });
    const now = Date.now();
    // Asked for by ID and not returned in stock: sold out (or taken down). New listings drops them too.
    for (const f of soldOut) { f.inStock = false; f.at = now; }
    const found = [];
    for (const p of pool.values()) { const hit = firstHit(p); if (hit) found.push({ p, ...hit }); }
    const fresh = found.filter((m) => !state.alerted[m.p.id]);
    fresh.forEach((m) => { state.alerted[m.p.id] = now; });
    // A keyword's first search finds what is already in stock: shown under Matches, but no alert and
    // nothing put in the cart. Listings that turn up after that are news. Listings already in New listings
    // (asked for by ID) aren't news either.
    const loud = fresh.filter((m) => !(m.rule.kw && !m.rule.ready) && !old.has(m.p.id));
    // A full check replaces the match list (keeping matches the home page found while it ran). A quick one
    // and a home-page read only refresh the listings they re-read, so matches from the last full check stay
    // until the next one (sold items drop out then at the latest).
    const before = new Map(view.matches.map((m) => [m.id, m]));
    const inFeed = new Map(view.feed.map((f) => [f.id, f]));
    const byId = new Map(full ? view.matches.filter((m) => (m.found || 0) > started).map((m) => [m.id, m]) : before);
    for (const id of pool.keys()) byId.delete(id);
    for (const { p, rule, note } of found) {
      // The home page doesn't show condition or brand: keep what an earlier read knew.
      const item = slim(p), had = before.get(p.id), f = inFeed.get(p.id);
      for (const k of ['cond', 'br', 'big']) if (!item[k] && (had?.[k] || f?.[k])) item[k] = had?.[k] || f?.[k];
      // via: which check first found it ('home' page or 'api' listings check), as New listings has it.
      byId.set(p.id, { ...item, rule: rule.label, rid: rule.id, note, found: state.alerted[p.id], via: had?.via || f?.src || source });
    }
    // Matches from New listings that couldn't be asked for by ID: listed as New listings has them, never
    // alerted (they aren't new; their stock is as last seen).
    for (const f of unread) {
      const hit = firstHit(asProduct(f));
      if (!hit || byId.has(f.id)) continue;
      state.alerted[f.id] = state.alerted[f.id] || now;
      const { t, base, match, at, src, pend, ...item } = f;
      byId.set(f.id, { ...item, rule: hit.rule.label, rid: hit.rule.id, note: hit.note, found: state.alerted[f.id], via: before.get(f.id)?.via || src || 'api' });
    }
    view.matches = [...byId.values()].sort((a, b) => (b.found || 0) - (a.found || 0) || b.id - a.id);
    const feed = updateFeed(latest, pool, now, { source, first, dealIds });
    tagFeed();
    saveView();
    sendLive();
    state.lastCheck = now; save();
    if (loud.length) {
      alertUser(loud);                        // alert first: adding to the cart can take a while
      autoCart(loud).catch((e) => console.warn('[BFA watcher] auto-cart stopped:', e));
    }
    return { ...feed, found, loud };
  }

  // ---------- the home-page check ----------
  // Its own loop beside the listings checks, with its own timer, "reading" flag and back-off, so a slow
  // listings request never holds up the deals and the other way round (research R6). It shares the watch
  // hours, the one-checking-tab lock and "Check now". Paced from the start of one read to the start of the
  // next. "… at a time" (1 by default, 3 at most) lets that many reads be out at once, their starts spread
  // evenly over the Home page delay; after a refusal it is one at a time until the shop answers normally.
  // Deals of the Day are handled before the page's other sections.
  const MIN_HOME_SEC = 1, MAX_HOME_PAR = 3;
  const DEFAULT_HOME_SEC = Math.min(3600, Math.max(MIN_HOME_SEC, Math.round(SETTINGS.homeIntervalSec) || MIN_HOME_SEC));
  if ('homeSec' in state && !(state.homeSec >= MIN_HOME_SEC && state.homeSec <= 3600)) { delete state.homeSec; save(); }
  const DEFAULT_HOME_PAR = Math.min(MAX_HOME_PAR, Math.max(1, Math.round(SETTINGS.homeParallel) || 1));
  if ('homePar' in state && !(state.homePar >= 1 && state.homePar <= MAX_HOME_PAR)) { delete state.homePar; save(); }
  let homeTimer = null, homeNextAt = null, homeInFlight = 0, homeDue = false, homeStarted = false, homeProbing = false, homeLastStart = 0;
  let homeNewest = 0;                    // when the shop answered the newest read that reached the lists (answers can arrive out of order)
  let homeOkAt = 0, homeBadAt = 0;       // when the shop answered the newest good and the newest refused read: an older answer can't undo a newer one
  let homeStreak = 0, homeSlowStreak = 0, homeLast = null;
  const homeOut = [];                    // start times of the home-page reads in progress (the oldest gives "reading… N s")
  let homeProducts = [];                 // what the last good read took from the page (BFA.homeProducts())
  const SOURCE_NAME = { home: 'home page', api: 'listings check' };
  const homeRecent = [];                 // the last 60 reads, for BFA.home() and the status line
  // Out-of-date check (research R2): the Deals countdown says how long until the shop's midnight, worked
  // out when the page was made. A current copy keeps (when the shop answered + countdown) steady; a saved copy
  // is later by its age.
  let minEndAt = Infinity, endDay = '', staleSince = 0, behind = [], notedNoDeals = false, noDealsNoteUntil = 0;
  const homeIntervalMs = () => (state.homeSec || DEFAULT_HOME_SEC) * 1000;
  // After refusals the wait doubles, up to a minute, so reads come back within a minute of the shop
  // answering normally again (SC-006). It doubles from at least 5 s (10, 20, 40, 60 s), even at a 1 s pace.
  const homeDelay = () => (homeStreak
    ? Math.max(homeIntervalMs(), Math.min(SETTINGS.maxBackoffMin * 60000, 60000, Math.max(homeIntervalMs(), BACKOFF_BASE_SEC * 1000) * 2 ** homeStreak))
    : homeIntervalMs());
  const homeStyle = () => (SETTINGS.homeStyles.includes(state.homeStyle) ? state.homeStyle : SETTINGS.homeStyles[0]) || 'you';
  const homePar = () => (homeStreak ? 1 : state.homePar || DEFAULT_HOME_PAR);
  // Time from one start to the next: the delay shared out among the reads allowed at once.
  const homeGap = () => (homeStreak ? homeDelay() : homeIntervalMs() / homePar());
  // Don't run past the end of watch hours.
  function homeWait(ms) {
    const w = windowAt();
    if (w?.end && Date.now() + ms > w.end.getTime()) {
      const after = new Date(w.end.getTime() + 1000);
      return windowAt(after) ? after - Date.now() : nextWindowStart(after) - Date.now() + 1000;
    }
    return ms;
  }

  function homeSchedule(ms, { force = false } = {}) {
    if (stopped) return;
    clearTimeout(homeTimer);
    homeNextAt = Date.now() + ms;
    homeTimer = setTimeout(() => {
      if (!force && !windowAt()) { homeSleepUntilWindow(); return; }
      // As many out as allowed: this start waits for one of them to end, then goes at once.
      if (homeInFlight >= homePar() || homeProbing) { homeDue = true; return; }
      homeTick();                                 // not awaited: the next start doesn't wait for this answer
      if (!stopped) homeSchedule(Math.max(250, homeWait(homeGap())));
    }, ms);
  }
  function homeSleepUntilWindow() { homeSchedule(Math.max(1000, nextWindowStart() - Date.now() + 1000)); }
  // "Check now": a read straight away (even outside watch hours), but never sooner than 1 s after the last one started.
  function homeNow() {
    if (stopped) return;
    if (homeInFlight >= homePar()) { homeDue = true; return; }
    homeSchedule(Math.max(0, homeLastStart + Math.min(homeGap(), MIN_HOME_SEC * 1000) - Date.now()), { force: true });
  }

  async function homeTick() {
    if (homeInFlight >= homePar() || homeProbing || stopped) return;
    if (!haveLock()) { status.standby = true; render(); return; }
    status.standby = false;
    homeInFlight++;
    const started = homeLastStart = Date.now(), streak = homeStreak;
    homeOut.push(started);
    render();
    try {
      const r = await homeFetch(homeStyle());
      takeHomeRead(r, r.html ? readHomePage(r.html) : null);
    } catch (e) {
      console.warn('[BFA watcher] home-page read failed:', e);
    } finally {
      const k = homeOut.indexOf(started);
      if (k >= 0) homeOut.splice(k, 1);
      homeInFlight--;
      if (!stopped && homeTimer) {
        // Refused, or answering again after refusals: the next start follows the new pace from this one.
        if (homeStreak !== streak) { if (started === homeLastStart) { homeDue = false; homeSchedule(Math.max(250, homeWait(started + homeGap() - Date.now()))); } }
        else if (homeDue) { homeDue = false; homeSchedule(0); }      // a start was waiting for this one to end
      }
      render();
    }
  }

  // What a read's answer means (data-model §2), what it changes, and what the status line says.
  // Only an answer that is the shop's home page reaches the lists; nothing else changes any listing.
  function takeHomeRead(r, page, { test = false } = {}) {
    const h = r.headers || {}, st = r.status;
    const read = {
      started: r.t0, at: r.ttfbMs != null ? r.t0 + r.ttfbMs : r.t0, ms: r.ms, ttfbMs: r.ttfbMs, bytes: r.bytes ?? 0, style: r.style, status: st, outcome: 'ok', why: '',
      deals: page?.deals.length || 0, others: page?.others.length || 0, added: 0, addedDeals: 0,
      expireSec: page?.expireSec ?? null, dealsType: page?.dealsType ?? null, endAt: null, ageSec: null, stale: false,
      cache: [h.cfCache && `cf ${h.cfCache}`, h.age && `age ${h.age}`, h.xCache && `x-cache ${h.xCache}`].filter(Boolean).join(', '),
      newestId: page?.newestId ?? null, ...(test ? { test: true } : {}),
    };
    if (r.aborted) {
      read.outcome = 'slow';
      read.why = r.ttfbMs != null ? `page incomplete after ${SETTINGS.homeTimeoutSec} s (${Math.round((r.bytes || 0) / 1024)} KB arrived)`
        : `no answer within ${SETTINGS.homeTimeoutSec} s`;
    }
    else if (r.error) { read.outcome = 'offline'; read.why = r.error; }
    else if ([403, 429, 503].includes(st) || h.cfMitigated) { read.outcome = 'refused'; read.why = page?.why === 'Cloudflare challenge' ? page.why : `HTTP ${st}`; }
    else if (st >= 500) { read.outcome = 'slow'; read.why = [504, 524].includes(st) ? `the shop timed out (HTTP ${st})` : `the shop answered HTTP ${st}`; }     // overloaded
    else if (!page || page.kind !== 'home') { read.outcome = 'notShop'; read.why = page?.why || `HTTP ${st}`; }
    else if (!page.sections.some((s) => s.key === 'deals')) read.outcome = 'noDeals';
    const o = read.outcome;
    if ((o === 'refused' || o === 'notShop') && (test || read.at >= homeOkAt)) {
      homeStreak++;
      homeBadAt = Math.max(homeBadAt, read.at);
      // Try the next way of asking (as the listings requests do), and stay with whichever works.
      const i = SETTINGS.homeStyles.indexOf(homeStyle());
      if (!test && read.style === homeStyle() && i >= 0 && i + 1 < SETTINGS.homeStyles.length) {
        state.homeStyle = SETTINGS.homeStyles[i + 1]; save();
        console.info(`[BFA watcher] home page: switched to read style ${state.homeStyle} (${o}: ${read.why})`);
      }
    } else if ((o === 'ok' || o === 'noDeals') && (test || read.at >= homeBadAt)) {
      homeStreak = 0; homeSlowStreak = 0; homeOkAt = Math.max(homeOkAt, read.at);
    } else if (o === 'slow' && read.at >= homeOkAt) homeSlowStreak++;
    // An answer the shop gave before one already used (several reads out at once) only adds listings that
    // aren't here yet; it can't undo the newer answer's stock or prices.
    const older = !test && read.at < homeNewest;
    if (o === 'ok' && !test && !older) homeFreshness(read, Number(h.age) || 0);
    if (o === 'ok' || o === 'noDeals') {
      if (!test && !older) homeNewest = read.at;
      const res = homeIngest(page, read.started, { stale: read.stale || older, test });
      read.added = res.added; read.addedDeals = res.deals; read.baseline = res.baseline;
      const titles = Object.fromEntries(page.sections.map((x) => [x.key, x.title]));
      homeProducts = [...page.deals, ...page.others].map((p) => ({
        section: p._home.section === 'deals' ? 'Deals of the Day' : titles[p._home.section] || p._home.section, place: p._home.pos + 1,
        id: p.id, name: p.name, price: money(p, 'price'), mrp: money(p, 'regular_price'), inStock: !!(p.is_in_stock && p.is_purchasable),
        picture: p.images.length > 0, category: p.categories.map((c) => c.slug).join(', '),
      }));
      if (o === 'noDeals' && !notedNoDeals) { notedNoDeals = true; noDealsNoteUntil = Date.now() + 10 * 60000; }
    }
    if (o !== 'ok' && o !== 'noDeals') console.warn(`[BFA watcher] home page ${o}: ${read.why}`);
    if (!homeLast || read.at >= homeLast.at || test) homeLast = read;
    homeRecent.push(read);
    if (homeRecent.length > 60) homeRecent.shift();
    return read;
  }

  function homeFreshness(read, headerAge = 0) {
    let age = null;
    if (read.expireSec != null) {
      read.endAt = read.at + read.expireSec * 1000;
      const day = new Date(read.started).toDateString();
      // A new deal period (the countdown passed midnight, +24 h) or a new day starts the comparison again.
      if (day !== endDay || read.endAt > minEndAt + 12 * 3600000) { minEndAt = Infinity; endDay = day; }
      minEndAt = Math.min(minEndAt, read.endAt);
      age = (read.endAt - minEndAt) / 1000;
    }
    if (headerAge > (age ?? 0)) age = headerAge;          // a saved copy's own age, when the shop says it
    read.ageSec = age == null ? null : Math.round(age);
    // Second sign: for 3 reads in a row over 30 s, the listings check knows a listing in stock that is
    // newer than anything on this copy (only listings it found in the 15 minutes before the read started count).
    let apiNewest = 0;
    for (const f of view.feed) if (f.src === 'api' && f.inStock && f.t < read.started && read.started - f.t < 15 * 60000 && f.id > apiNewest) apiNewest = f.id;
    if (read.newestId != null && apiNewest > read.newestId) behind.push(read.started); else behind = [];
    const lagging = behind.length >= 3 && behind[behind.length - 1] - behind[0] >= 30000;
    read.stale = (read.ageSec != null && read.ageSec > SETTINGS.homeStaleSec) || lagging;
    staleSince = read.stale ? staleSince || read.started : 0;
  }

  // The page's products into the lists: deals first. The home page shows no brand or condition, so the
  // ones an earlier read knew are used for matching. An out-of-date copy only adds listings that aren't
  // here yet: it doesn't change the price or stock of the ones that are.
  function homeIngest(page, started, { stale = false, test = false } = {}) {
    const feedById = new Map(view.feed.map((f) => [f.id, f])), matchById = new Map(view.matches.map((m) => [m.id, m]));
    let list = [...page.deals, ...page.others];
    if (stale) list = list.filter((p) => !feedById.has(p.id) && !matchById.has(p.id));
    for (const p of list) {
      const k = feedById.get(p.id) || matchById.get(p.id);
      p.attributes = [
        ...(k?.br ? [{ taxonomy: 'pa_brand', terms: [{ name: k.br }] }] : []),
        ...(k?.cond ? [{ taxonomy: 'pa_condition', terms: [{ name: k.cond }] }] : []),
      ];
    }
    const first = !homeStarted;
    if (!test) homeStarted = true;
    return ingest({
      pool: new Map(list.map((p) => [p.id, p])), latest: list, rs: rules(), source: 'home', started,
      first, dealIds: new Set(page.deals.map((p) => p.id)),
    });
  }

  // ---------- add to cart ----------
  // A cart needs your login cookies, which the site's bot check sometimes blocks, so three methods
  // are tried in order and the first that works is remembered:
  //  1. WooCommerce's own AJAX add-to-cart (what the shop's buttons call)
  //  2. The Store API cart endpoint
  //  3. Loading /cart/?add-to-cart=ID in a hidden frame, like opening the link yourself
  // Adding to a cart does not hold stock: whoever checks out first gets the item.
  const SOLD_RE = /sold|out of stock|not enough|cannot be purchased|could not be added|no longer available/i;
  const IN_CART_RE = /already (have|in)|cannot add another/i;      // "…you already have 1 in your cart"

  // A cart or checkout page: null while it isn't one yet (e.g. the site's check page), otherwise
  // whether the shop showed an error.
  function readCartPage(d) {
    if (!d?.querySelector?.('.woocommerce, .wc-block-cart, .wc-block-checkout, body.woocommerce-cart, body.woocommerce-checkout')) return null;
    const err = d.querySelector('.woocommerce-error, .wc-block-components-notice-banner.is-error');
    const why = err ? err.textContent.trim().replace(/\s+/g, ' ').slice(0, 160) : '';
    return !why || IN_CART_RE.test(why) ? { ok: true } : { ok: false, why };
  }

  const CART_METHODS = {
    async ajax(id) {
      const tpl = window.wc_add_to_cart_params?.wc_ajax_url || '/?wc-ajax=%%endpoint%%';
      const res = await fetchT(tpl.replace('%%endpoint%%', 'add_to_cart'), {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' },
        body: new URLSearchParams({ product_id: id, quantity: 1 }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || data.error) return { ok: false, why: data?.error ? 'shop said it could not be added (likely sold)' : `HTTP ${res.status}` };
      // Refresh the shop's mini-cart / cart count if the theme listens for it
      try { window.jQuery?.(document.body).trigger('added_to_cart', [data.fragments, data.cart_hash]); } catch {}
      return { ok: true };
    },
    async store(id) {
      const base = '/wp-json/wc/store/v1/cart';
      let nonce = window.wcSettings?.storeApiNonce || window.wcBlocksMiddlewareConfig?.storeApiNonce;
      if (!nonce) {
        const r = await fetchT(base, { credentials: 'include', cache: 'no-store' });
        if (!r.ok) return { ok: false, why: `HTTP ${r.status} reading cart` };
        nonce = r.headers.get('Nonce') || r.headers.get('X-WC-Store-API-Nonce');
      }
      const res = await fetchT(base + '/add-item', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json', Nonce: nonce || '', 'X-WC-Store-API-Nonce': nonce || '' },
        body: JSON.stringify({ id: Number(id), quantity: 1 }),
      });
      if (res.ok) return { ok: true };
      const err = await res.json().catch(() => null);
      return { ok: false, why: err?.message ? decode(err.message) : `HTTP ${res.status}` };
    },
    frame(id) {
      return new Promise((resolve) => {
        const f = document.createElement('iframe');
        f.style.cssText = 'position:absolute;width:1px;height:1px;left:-9999px;border:0';
        f.setAttribute('aria-hidden', 'true');
        const done = (r) => { clearTimeout(t); f.remove(); resolve(r); };
        const t = setTimeout(() => done({ ok: false, why: 'cart page did not load in 25 s' }), 25000);
        f.onload = () => {
          let r = null;
          try { r = readCartPage(f.contentDocument); } catch { /* not readable yet */ }
          if (r) done(r);               // null: the site's check page; wait for its redirect
        };
        f.src = `/cart/?add-to-cart=${encodeURIComponent(id)}`;
        document.body.appendChild(f);
      });
    },
  };

  const cartInfo = {};           // product id -> { s: 'queued' | 'adding' | 'checkout' | 'fail' | 'sold' | 'skip', why }
  const cartJobs = new Map();    // product id -> add in progress: { promise, handoff }

  // One add per item at a time: auto-cart and "Buy now" share it instead of adding the item twice.
  function addToCart(p) {
    let job = cartJobs.get(p.id);
    if (job) return job.promise;
    job = { handoff: false };
    cartInfo[p.id] = { s: 'adding' };
    job.promise = runCartMethods(p, job).then((r) => {
      cartJobs.delete(p.id);
      if (r.ok) delete cartInfo[p.id];
      else if (!job.handoff) cartInfo[p.id] = { s: r.sold ? 'sold' : 'fail', why: r.why };
      render();
      return r;
    });
    cartJobs.set(p.id, job);
    render();
    return job.promise;
  }

  async function runCartMethods(p, job) {
    const order = Object.keys(CART_METHODS);
    if (state.cartMethod && order.includes(state.cartMethod)) order.unshift(...order.splice(order.indexOf(state.cartMethod), 1));
    let last = 'no method worked', sold = false;
    for (const m of order) {
      if (job.handoff) { last = 'handed over to the checkout page'; break; }   // "Buy now" adds it there instead
      try {
        const r = await CART_METHODS[m](p.id);
        if (r.ok || IN_CART_RE.test(r.why)) {
          if (state.cartMethod !== m) { state.cartMethod = m; console.info(`[BFA watcher] add-to-cart works via: ${m}`); }
          state.carted[p.id] = Date.now(); save();
          return { ok: true, method: m };
        }
        last = `${m}: ${r.why}`;
        if (SOLD_RE.test(r.why)) { sold = true; break; }      // the item is gone; other methods won't help
      } catch (e) { last = `${m}: ${e.name === 'AbortError' ? 'no answer in time' : e.message}`; }
    }
    console.warn(`[BFA watcher] could not add ${p.id} to cart (${last})`);
    return { ok: false, sold, why: last };
  }

  async function autoCart(fresh) {
    const cfg = SETTINGS.autoCart || {};
    if (!cfg.enabled) return;
    // Queue them all first so every match shows its cart status straight away, then add one at a time.
    const queue = [];
    for (const m of fresh) {
      const id = m.p.id;
      if (m.rule.autoCart === false || state.carted[id] || cartInfo[id]) continue;   // opted out, or already handled
      if (cfg.maxPrice != null && money(m.p, 'price') > cfg.maxPrice) { cartInfo[id] = { s: 'skip', why: 'above your auto-cart price limit' }; continue; }
      cartInfo[id] = { s: 'queued' };
      queue.push(m);
    }
    render();
    let added = 0;
    for (const m of queue) {
      const id = m.p.id;
      if (cartInfo[id]?.s !== 'queued') continue;           // "Buy now" took it over
      if (added >= (cfg.maxPerCheck ?? 5)) { cartInfo[id] = { s: 'skip', why: 'auto-cart limit for one check reached' }; continue; }
      const r = await addToCart(m.p);
      if (r.ok) added++;
      await sleep(800);
    }
    render();
  }

  // ---------- one-click buy ----------
  // "Buy now", and clicking a desktop alert, open checkout in a new tab with the item in your cart,
  // so this tab keeps watching:
  //  - already in the cart: straight to checkout
  //  - an auto-add still running: wait for it rather than adding the item twice
  //  - otherwise the tab opens /checkout/?add-to-cart=ID and the shop adds the item while it builds
  //    the checkout page: one slow page load instead of two
  const checkoutUrl = (id) => new URL(id == null ? '/checkout/' : `/checkout/?add-to-cart=${encodeURIComponent(id)}`, location.origin).href;
  const lastBuy = {};

  function buyNow(item) {
    const id = item.id;
    if (Date.now() - (lastBuy[id] || 0) < 3000) return;          // double click
    lastBuy[id] = Date.now();
    // Open the tab now, inside the click: browsers block tabs opened after a wait.
    let w = null;
    try { w = window.open('', '_blank'); } catch {}
    const go = (url) => {
      if (!w) { window.focus(); location.href = url; return; }   // pop-ups blocked: use this tab
      if (w.closed) return;                                      // you closed it
      try { w.location.replace(url); } catch { try { w.location.href = url; } catch {} }
    };
    if (state.carted[id] || cartInfo[id]?.s === 'checkout') {
      holdingPage(w, 'Opening checkout…', item.name);
      go(checkoutUrl());
      return;
    }
    holdingPage(w, 'Adding to your cart…', item.name);
    const viaCheckout = () => {
      cartInfo[id] = { s: 'checkout' };
      go(checkoutUrl(id));
      if (w) watchCheckoutTab(w, id);
      render();
    };
    const job = cartJobs.get(id);
    if (!job) { viaCheckout(); return; }
    job.handoff = true;                     // let it finish the attempt in flight, then stop
    job.promise.then((r) => (r.ok ? go(checkoutUrl()) : viaCheckout()));
  }

  // What the new tab shows while the shop answers.
  function holdingPage(w, title, name) {
    try {
      const d = w.document;
      d.title = title;
      d.body.style.cssText = 'margin:0;font:18px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1E2A44;background:#fff';
      d.body.innerHTML = '<div style="padding:56px 28px;max-width:680px"><div style="font-size:26px;font-weight:700"></div>'
        + '<div style="margin-top:8px"></div><div style="margin-top:20px;color:#5B6477;font-size:15px">'
        + 'When the shop is busy this takes a few seconds. This tab moves on to checkout by itself.</div></div>';
      const [h, n] = d.body.firstElementChild.children;
      h.textContent = title;
      n.textContent = name || '';
    } catch {}
  }

  // Watch the checkout tab until the shop has answered: note whether the item went in, and drop
  // ?add-to-cart= from the address so reloading checkout doesn't add it again.
  function watchCheckoutTab(w, id) {
    const t0 = Date.now();
    const giveUp = () => { clearInterval(iv); if (cartInfo[id]?.s === 'checkout') delete cartInfo[id]; render(); };
    const iv = setInterval(() => {
      let d;
      try {
        if (w.closed || Date.now() - t0 > 3 * 60000) return giveUp();
        if (w.location.href === 'about:blank') return;          // still loading
        d = w.document;
      } catch { return giveUp(); }                              // left the site (payment page or error)
      if (d.readyState === 'loading') return;
      const r = readCartPage(d);
      if (!r) return;                                           // the site's check page: wait
      clearInterval(iv);
      try { stripAddToCart(w); } catch {}
      if (r.ok) { state.carted[id] = Date.now(); save(); delete cartInfo[id]; }
      else cartInfo[id] = { s: SOLD_RE.test(r.why) ? 'sold' : 'fail', why: r.why };
      render();
    }, 500);
  }
  function stripAddToCart(win) {
    const u = new URL(win.location.href);
    if (!u.searchParams.has('add-to-cart')) return;
    u.searchParams.delete('add-to-cart');
    u.searchParams.delete('quantity');
    win.history.replaceState(win.history.state, '', u.href);
  }

  // ---------- alerts ----------
  let audio;
  // Short two-tone beeps that keep going for `sec` seconds (SETTINGS.soundSec).
  function beep(sec = SETTINGS.soundSec ?? 2) {
    if (!SETTINGS.sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
      const start = audio.currentTime + 0.05;
      for (let i = 0; i * 0.25 < sec; i++) {
        const t = start + i * 0.25;
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = 'square';
        o.frequency.value = i % 2 ? 1320 : 880;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.1, t + 0.01);
        g.gain.setValueAtTime(0.1, t + 0.14);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
        o.connect(g).connect(audio.destination);
        o.start(t); o.stop(t + 0.18);
      }
    } catch {}
  }

  let flash;
  function flashTitle(n) {
    clearInterval(flash);
    const orig = document.title.replace(/^\(\d+ new\) /, '');
    let on = false;
    flash = setInterval(() => { document.title = (on = !on) ? `(${n} new) ${orig}` : orig; }, 1000);
    const stopFlash = () => { clearInterval(flash); document.title = orig; removeEventListener('focus', stopFlash); };
    addEventListener('focus', stopFlash);
  }

  // Phone browsers don't show pop-ups for a page: Safari on iPhone has no Notification at all, and Chrome on
  // Android (phone or tablet) has it but refuses to make one (only installed apps can). There the sound and the
  // panel alert you. A browser that refuses the first pop-up is treated the same from then on.
  let popupsFailed = false;
  const popupsWork = () => 'Notification' in window && !popupsFailed && !navigator.userAgentData?.mobile && !/Android/i.test(navigator.userAgent || '');
  const canNotify = () => SETTINGS.desktopNotify && popupsWork() && Notification.permission === 'granted';

  function alertUser(fresh) {
    beep();
    flashTitle(fresh.length);
    console.log(`%c[BFA watcher] ${fresh.length} new match(es)`, 'font-weight:bold;color:#C8372D');
    console.table(fresh.map(({ p, rule, note }) => ({
      watch: rule.label, name: decode(p.name), condition: conditionOf(p), price: money(p, 'price'),
      mrp: money(p, 'regular_price'), off: discountPct(p) + '%', detail: note, link: p.permalink,
    })));
    if (minimized) setMin(false);                 // bring the match into view
    if (prefs.tab !== 'matches') showTab('matches');
    if (!canNotify()) return;
    const show = fresh.slice(0, 4);
    for (const { p, rule, note } of show) {
      const item = slim(p);
      try {
        const n = new Notification(`${rule.label}: ₹${inr(item.price)} (${discountPct(p)}% off)`, {
          body: `${item.name.slice(0, 110)}\n${[note === 'match' ? '' : note, item.cond].filter(Boolean).map((s) => s + '\n').join('')}`
            + 'Click to buy: puts it in your cart and opens checkout.',
          icon: item.img || undefined, tag: 'bfa-' + p.id, requireInteraction: true,
        });
        n.onclick = (e) => { e.preventDefault(); n.close(); buyNow(item); };
      } catch (e) { if (e?.name === 'TypeError') popupsFailed = true; console.warn('[BFA watcher] desktop alert failed:', e); }
    }
    if (fresh.length > show.length) {
      try { new Notification(`BuyFromAuction: ${fresh.length - show.length} more match(es)`, { body: 'Open the watcher panel to see them all.', tag: 'bfa-more' }); } catch {}
    }
  }

  function testAlert() {
    beep();
    if (!canNotify()) return;
    try {
      const n = new Notification('Test alert: Deal watcher', {
        body: 'A real alert looks like this. Clicking it puts the item in your cart and opens checkout.', tag: 'bfa-test',
      });
      n.onclick = () => { window.focus(); n.close(); };
    } catch (e) { if (e?.name === 'TypeError') popupsFailed = true; console.warn('[BFA watcher] desktop alert failed:', e); }
  }

  // ---------- Clearance finder link ----------
  // The Clearance finder page (index.html) shows in the panel's "Browse store" tab (see below). It can
  // also be open on its own, in a tab that opened this one (its Sync panel's "Open the shop tab"). Either
  // way it talks to this tab over postMessage:
  //   page -> here  hello                  here -> page  hello, then live
  //   page -> here  fetch { id, url }      here -> page  fetched { id, status, headers, body }
  //                                        here -> page  live { rows, gone } whenever matches or the feed change
  // A page on another site isn't allowed to read the shop's API, so it asks this tab to. Only the shop's
  // public product lists can be fetched this way, and without cookies, so the page can read what anyone
  // can and nothing more. Neither side needs the other: with no page open nothing is sent, and the page
  // without this tab syncs the way it always has.
  const FINDER_ORIGINS = (() => {
    const set = new Set([location.origin]);         // the Browse store tab runs the page on the shop's own address
    for (const u of [SETTINGS.finderUrl, ...(SETTINGS.finderOrigins || [])]) { try { if (u) set.add(new URL(u).origin); } catch {} }
    return [...set];
  })();
  const PROXY_PATH = /^\/wp-json\/(wc\/store\/v1\/products|wp\/v2\/product)\/?$/;
  const finders = new Map();        // window of a connected finder page -> its origin
  let finderWin = null, finderSent = null;

  const tell = (w, origin, msg) => {
    try { w.postMessage({ source: 'bfa-watcher', v: 1, ...msg }, origin); return true; } catch { return false; }
  };
  const finderOpen = () => [finderWin, ...finders.keys()].find((w) => w && !w.closed) || null;

  // Send what the watcher has seen: to one page that just said hello, or to every page when it changed.
  function sendLive(only) {
    const targets = only ? [only] : [...finders];
    if (!targets.length || (!only && finderSent === viewJson)) return;
    if (!only) finderSent = viewJson;
    const snap = finderSnapshot(view.feed, view.matches);
    for (const [w, origin] of targets) if (w.closed || !tell(w, origin, { type: 'live', ...snap })) finders.delete(w);
  }

  // The store's requests wait in a queue and go out one at a time, only between the watcher's own checks
  // (none running, the usual gap since the last request, the watcher's or the store's, and the next check not
  // due within 2 s, or a fifth of "Check every" when that is shorter), so the store never delays a check. While the watcher backs off after refusals, they are answered `paused` and nothing is
  // sent. They never move lastReq, so the watcher's own pace is unchanged (specs/004 research R2).
  let storeQueue = [], storeBusy = false, storeTimer = null, storeLast = 0;
  function proxyFetch(w, origin, d) {
    const reply = (m) => tell(w, origin, { type: 'fetched', id: d.id, ...m });
    let url = null;
    try { url = new URL(String(d.url || ''), location.origin); } catch {}
    if (!url || !/^(www\.)?buyfromauction\.in$/i.test(url.hostname) || !PROXY_PATH.test(url.pathname)) {
      reply({ status: 0, error: "only the shop's product lists can be read through the watcher" });
      return;
    }
    if (storeQueue.length >= 300) { reply({ status: 0, error: 'busy' }); return; }
    storeQueue.push({ w, origin, id: d.id, url, reply });
    storeNext();
  }
  function storeNext() {
    clearTimeout(storeTimer); storeTimer = null;
    if (stopped || storeBusy) return;
    storeQueue = storeQueue.filter((q) => !q.w.closed);
    if (!storeQueue.length) return;
    if (blockedStreak > 0) {
      const until = nextAt || Date.now() + nextDelay();
      for (const q of storeQueue.splice(0)) q.reply({ status: 0, paused: true, until });
      return;
    }
    if (running || Date.now() - Math.max(lastReq, storeLast) < SETTINGS.requestGapMs || (nextAt && nextAt - Date.now() <= Math.min(2000, intervalMs() / 5))) {
      storeTimer = setTimeout(storeNext, 250);
      return;
    }
    const q = storeQueue.shift();
    storeBusy = true;
    storeLast = Date.now();
    (async () => {
      try {
        const res = await fetchT(new URL(q.url.pathname + q.url.search, location.origin), FETCH_OPTS);
        const headers = {};
        for (const k of ['content-type', 'x-wp-total', 'x-wp-totalpages']) { const v = res.headers.get(k); if (v != null) headers[k] = v; }
        q.reply({ status: res.status, headers, body: await res.text() });
      } catch (e) {
        q.reply({ status: 0, error: e.name === 'AbortError' ? 'the shop took too long to answer' : String(e.message || e) });
      } finally {
        storeBusy = false;
        storeNext();
      }
    })();
  }
  // Whether the Browse store is on screen: its tab chosen, the panel not hidden, this browser tab visible.
  // Sent to the store page when it changes, so it reads nothing of its own while it can't be seen.
  let storeShown = null;
  function tellStoreShown() {
    const w = storeFrame?.contentWindow;
    if (!w) return;
    const on = !!ui?.store && !ui.store.hidden && !minimized && document.visibilityState === 'visible';
    if (on === storeShown) return;
    const origin = finders.get(w);
    if (origin && tell(w, origin, { type: 'shown', on })) storeShown = on;
  }

  addEventListener('message', (e) => {
    const d = e.data;
    if (stopped || !d || d.source !== 'bfa-finder' || !e.source || !FINDER_ORIGINS.includes(e.origin)) return;
    finders.set(e.source, e.origin);
    if (storeFrame && e.source === storeFrame.contentWindow) storeSaid = true;
    if (d.type === 'hello') {
      tell(e.source, e.origin, { type: 'hello', reply: true });
      sendLive([e.source, e.origin]);
      if (storeFrame && e.source === storeFrame.contentWindow) { storeShown = null; tellStoreShown(); }
    } else if (d.type === 'fetch') proxyFetch(e.source, e.origin, d);
    else if (d.type === 'cancel') storeQueue = storeQueue.filter((q) => !(q.w === e.source && q.id === d.id));
  });

  // Last resort when the Browse store tab can't show the page: open it in a tab of its own.
  function openFinder() {
    if (!SETTINGS.finderUrl) return;
    const open = finderOpen();
    if (open && open !== storeFrame?.contentWindow) { try { open.focus(); } catch {} return; }
    finderWin = window.open(SETTINGS.finderUrl, 'bfa-finder');
    if (!finderWin) { setNote('Your browser blocked the Clearance finder tab. Allow pop-ups for buyfromauction.in and try again.', 5); render(); }
  }

  // ---------- Browse store tab ----------
  // Shows the Clearance finder page (SETTINGS.finderUrl: the same index.html you can open on its own)
  // inside the panel. Its HTML is fetched and run as part of this page, so it is on the shop's own
  // address: its Sync button reads the shop directly, and what it syncs stays in this browser's storage
  // for the shop, ready the next time you open the tab. The last copy of the HTML is kept too, so the tab
  // still opens if GitHub Pages doesn't answer.
  // If the page doesn't start that way within a few seconds (a shop security setting can block it), the
  // tab loads it from its own address instead, and it syncs through this tab. If that fails too, the tab
  // offers to open it in a tab of its own.
  const PAGE_CACHE = 'bfaWatcher.storePage.v1';
  let storeFrame = null, storeStage = '', storeSaid = false;

  async function openStore() {
    if (!SETTINGS.finderUrl || !ui?.store || storeFrame?.isConnected || storeStage === 'loading' || storeStage === 'failed') return;
    const box = ui.store;
    storeStage = 'loading';
    box.innerHTML = '<div class="store-msg">Loading the store…</div>';
    let html = '';
    try {
      const res = await fetchT(SETTINGS.finderUrl, { cache: 'no-cache', credentials: 'omit' });
      if (res.ok) { html = await res.text(); store(PAGE_CACHE, html); }
    } catch {}
    if (!html) { try { html = localStorage.getItem(PAGE_CACHE) || ''; } catch {} }
    if (!ui || ui.store !== box) { storeStage = ''; return; }        // the panel was rebuilt meanwhile
    const f = document.createElement('iframe');
    f.className = 'store-frame';
    f.title = 'Browse store';
    storeFrame = f;
    // A click, key or scroll in the store counts as using this tab (see maybeReload).
    f.addEventListener('load', () => {
      try { for (const ev of ['pointerdown', 'keydown', 'scroll', 'wheel']) f.contentWindow.addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true, capture: true }); } catch {}
    });
    if (html) {
      // Relative addresses in the page (data.json, bfa-sync.js) still point at its own site.
      const base = `<base href="${new URL('.', SETTINGS.finderUrl).href.replace(/"/g, '&quot;')}">`;
      f.srcdoc = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + base) : base + html;
      storeWait(f, 'inline', 12000);
    } else {
      f.src = SETTINGS.finderUrl;
      storeWait(f, 'remote', 15000);
    }
    box.replaceChildren(f);
  }
  // The page says hello as soon as it starts. No hello after `ms`: try the next way of showing it.
  function storeWait(f, stage, ms) {
    storeStage = stage;
    storeSaid = false;
    f.addEventListener('load', () => setTimeout(() => {
      if (storeFrame !== f || storeStage !== stage || storeSaid) return;
      if (stage === 'inline') {
        console.warn('[BFA watcher] the store page did not start inside the shop page; loading it from its own address instead');
        f.src = SETTINGS.finderUrl;
        f.removeAttribute('srcdoc');                 // navigates to src
        storeWait(f, 'remote', 15000);
      } else storeFailed();
    }, ms), { once: true });
  }
  function storeFailed() {
    storeFrame?.remove();
    storeFrame = null;
    storeStage = 'failed';
    if (!ui?.store) return;
    ui.store.innerHTML = '<div class="store-msg"><b>The store page couldn\'t open inside the panel.</b>'
      + `The shop's settings may block it, or ${esc(new URL(SETTINGS.finderUrl).host)} didn't answer.`
      + '<div class="store-acts"><button class="btn primary" data-a="finder" type="button">Open it in its own tab</button>'
      + '<button class="btn" data-a="store-retry" type="button">Try again</button></div></div>';
  }

  // ===================================================================
  // 4. On-page panel (in a shadow root, so the shop's styles can't reach it)
  // ===================================================================
  const css = `
  :host{all:initial}
  [hidden]{display:none!important}
  *,*::before,*::after{box-sizing:border-box}
  .panel{--ink:#1E2A44;--paper:#FFFFFF;--soft:#F2F4F8;--line:#DCE1EA;--muted:#556074;--accent:#C8372D;--accent-text:#B3261E;
    --good:#1B6E3F;--bad:#B42318;--warn-bg:#FFF3D1;--warn-ink:#704600;--head:#1E2A44;--head-ink:#FFFFFF;--hit:rgba(200,55,45,.10);
    position:fixed;right:16px;bottom:16px;z-index:2147483647;display:flex;flex-direction:column;
    width:min(420px,calc(100vw - 32px));max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);overflow:hidden;
    font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--ink);background:var(--paper);
    border:1px solid var(--line);border-radius:12px;box-shadow:0 12px 36px rgba(15,23,42,.28);text-align:left;-webkit-font-smoothing:antialiased;
    color-scheme:light}
  @media (prefers-color-scheme:dark){.panel{--ink:#E8ECF4;--paper:#151C2A;--soft:#1E2738;--line:#2E3A50;--muted:#A3AEC2;--accent-text:#FF8A80;
    --good:#62D394;--bad:#FF8A80;--warn-bg:#3A2E12;--warn-ink:#F4CD72;--head:#0C121E;--head-ink:#E8ECF4;--hit:rgba(255,138,128,.14);color-scheme:dark}}
  .panel.big{top:16px;left:16px;width:auto}
  .panel.min{width:min(340px,calc(100vw - 32px))}
  .panel.min .body{display:none}
  .body{display:flex;flex-direction:column;flex:1 1 auto;min-height:0}
  header{display:flex;align-items:center;gap:8px;padding:9px 10px 9px 14px;background:var(--head);color:var(--head-ink)}
  .title{font-weight:700;white-space:nowrap}
  .sum{flex:1;min-width:0;font-size:13px;opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .dot{flex:none;width:10px;height:10px;border-radius:50%;background:#9AA3B2}
  .dot.live{background:#3DD68C;box-shadow:0 0 0 3px rgba(61,214,140,.22)}
  .dot.warn{background:#F0B429}
  .dot.bad{background:#FF5A4E}
  .dot.busy{animation:pulse .9s ease-in-out infinite}
  @keyframes pulse{50%{opacity:.3}}
  @media (prefers-reduced-motion:reduce){.dot.busy{animation:none}}
  .hbtn{font:inherit;font-size:13px;font-weight:600;color:inherit;background:transparent;border:1px solid rgba(255,255,255,.4);border-radius:7px;padding:3px 10px;cursor:pointer}
  .hbtn:hover{background:rgba(255,255,255,.12)}
  /* Feature 005, computers only: Controls folds the status, speed boxes and buttons into the top bar, whose line turns
     amber on a problem; the alert line sits in the row with Check now. The phone layout doesn't change. */
  .panel.fold:not(.phone) .status{display:none}
  .phone .foldbtn{display:none}
  .sum.warn{color:#F0B429;opacity:1;font-weight:600}
  .panel:not(.phone) .controls .alerts{display:inline-flex;align-items:center;gap:8px;padding:0;border:0;background:none;font-size:13px;font-weight:400;color:var(--muted)}
  .panel:not(.phone) .controls .alerts .msg{flex:none;white-space:nowrap}
  .panel:not(.phone) .controls .alerts.off .msg{background:var(--warn-bg);color:var(--warn-ink);font-weight:600;border-radius:999px;padding:2px 8px}
  /* Big view: the status text keeps room; the longer controls row wraps instead of squeezing it. */
  .panel.big:not(.phone) .status{grid-template-columns:minmax(480px,1fr) auto}
  .panel.big:not(.phone) .controls{justify-content:flex-end}
  .status{padding:12px 14px;border-bottom:1px solid var(--line)}
  .state{font-size:17px;font-weight:700;line-height:1.3}
  .sub{margin-top:3px;font-size:14px;color:var(--muted)}
  .controls{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:10px}
  .pace{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin-right:auto}
  .every{display:inline-flex;align-items:center;gap:6px;font-size:14px;white-space:nowrap}
  .every input,.every select{width:66px;font:inherit;font-size:15px;font-weight:700;text-align:center;color:var(--ink);background:var(--paper);
    border:1px solid var(--line);border-radius:7px;padding:4px 6px}
  .every select{width:auto;padding:4px 4px 4px 8px;cursor:pointer}
  .every input.ok,.every select.ok{border-color:var(--good);box-shadow:0 0 0 3px rgba(27,110,63,.2)}
  .btn{display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:14px;font-weight:600;line-height:1.2;white-space:nowrap;
    color:var(--ink);background:var(--soft);border:1px solid var(--line);border-radius:8px;padding:7px 12px;cursor:pointer;text-decoration:none}
  .btn:hover{border-color:var(--muted)}
  .btn.primary{color:#fff;background:var(--accent);border-color:var(--accent)}
  .btn.primary:hover{filter:brightness(1.1)}
  .btn.big{font-size:15px;padding:9px 16px}
  .btn.sm{font-size:13px;padding:5px 10px}
  .btn.armed{color:#fff;background:var(--accent);border-color:var(--accent)}
  .optsbtn{display:none}
  :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
  .alerts{display:flex;align-items:center;gap:10px;padding:8px 14px;font-size:13px;color:var(--muted);border-bottom:1px solid var(--line)}
  .alerts .msg{flex:1}
  .alerts.off{background:var(--warn-bg);color:var(--warn-ink);font-weight:600}
  .note{padding:8px 14px;font-size:13px;font-weight:600;white-space:pre-line;background:var(--warn-bg);color:var(--warn-ink);border-bottom:1px solid var(--line)}
  .bar{display:flex;flex-direction:column;border-bottom:1px solid var(--line)}
  .tabs{display:flex}
  .tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 14px;border-top:1px solid var(--line)}
  .tools .q,.tools .condq,.addkw .kw{min-width:0;font:inherit;font-size:14px;color:var(--ink);background:var(--paper);border:1px solid var(--line);border-radius:8px;padding:6px 10px}
  .tools .q{flex:1 1 150px}
  .tools .condq{flex:1 1 120px}
  .tools select{font:inherit;font-size:14px;color:var(--ink);background:var(--paper);border:1px solid var(--line);border-radius:8px;padding:5px 6px}
  .tag.cond{color:var(--muted);background:transparent;box-shadow:inset 0 0 0 1px var(--line);font-weight:600}
  .watch{display:flex;flex-direction:column;gap:8px;padding:8px 14px;border-top:1px solid var(--line)}
  .addkw{display:flex;gap:8px;margin:0}
  .addkw .kw{flex:1 1 auto}
  .chips{display:flex;flex-wrap:wrap;gap:6px}
  .chip{display:inline-flex;align-items:center;font-size:13px;line-height:1.2;color:var(--ink);background:var(--soft);border:1px solid var(--line);border-radius:999px;overflow:hidden}
  .chip>*{font:inherit;color:inherit;background:transparent;border:0;padding:4px 8px}
  .chip>button{cursor:pointer}
  .chip>button:hover{background:var(--line)}
  .chip .lbl{font-weight:600;padding-left:10px}
  .chip>.lbl:last-child{padding-right:10px}
  .chip .n{margin-left:2px;font-size:12px;font-weight:700;color:var(--muted)}
  .chip.kw{background:var(--paper)}
  .chip.off .lbl{color:var(--muted);text-decoration:line-through}
  .chip .cartb{padding:4px 5px}
  .chip .cartb[aria-pressed="false"]{opacity:.4;filter:grayscale(1)}
  .chip .cartb[aria-pressed="true"]{background:var(--accent)}
  .chip .cartb[aria-pressed="true"]:hover{background:var(--accent);filter:brightness(1.1)}
  .chip .del{padding:4px 9px 4px 3px;font-size:15px;color:var(--muted)}
  .shown{font-size:12px;color:var(--muted);white-space:nowrap}
  .panel:not(.big) .shown{display:none}
  .tab{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;font:inherit;font-size:14px;font-weight:600;color:var(--muted);
    background:transparent;border:0;border-bottom:3px solid transparent;padding:10px 8px 8px;cursor:pointer}
  .tab[aria-selected="true"]{color:var(--ink);border-bottom-color:var(--accent)}
  .count{font-size:12px;font-weight:700;color:var(--ink);background:var(--soft);border-radius:999px;padding:1px 8px}
  .count.hot{color:#fff;background:var(--accent)}
  .count:empty{display:none}
  .lists{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:0}
  .list{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;overflow-anchor:none}
  .panel:not(.big) .list{max-height:min(50vh,460px);max-height:min(50dvh,460px)}
  .list[data-list="store"]{display:flex;flex-direction:column;overflow:hidden}
  .panel:not(.big) .list[data-list="store"]{height:min(75vh,680px);max-height:none}
  .store-frame{flex:1 1 auto;display:block;width:100%;min-height:0;border:0;background:#EEF1F4}
  .store-msg{padding:18px 14px;font-size:14px;color:var(--muted)}
  .store-msg b{display:block;margin-bottom:4px;color:var(--ink)}
  .store-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
  .empty{padding:18px 14px;font-size:14px;color:var(--muted)}
  .empty b{display:block;margin-bottom:4px;color:var(--ink)}
  .empty .tags{margin-top:8px}
  .jump{position:absolute;top:36px;left:50%;transform:translateX(-50%);z-index:3;font:inherit;font-size:13px;font-weight:700;color:#fff;
    background:var(--accent);border:0;border-radius:999px;padding:5px 14px;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer}
  .card{display:grid;grid-template-columns:72px 1fr;gap:12px;padding:14px;border-bottom:1px solid var(--line)}
  .card.new{background:linear-gradient(90deg,var(--hit),transparent 70%);box-shadow:inset 4px 0 0 var(--accent)}
  .thumb{display:block;width:72px;height:72px;object-fit:contain;border-radius:8px;background:#fff;color:transparent;box-shadow:inset 0 0 0 1px var(--line)}
  .thumb.none{display:flex;align-items:center;justify-content:center;font-size:11px;line-height:1.2;text-align:center;color:#556074}
  .row .thumb{width:52px;height:52px}
  .info{min-width:0}
  .tags{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:12px;color:var(--muted)}
  .tags:empty{display:none}
  .card .tags{margin-bottom:4px}
  .row .tags{margin-top:4px}
  .tag{font-weight:700;color:var(--ink);background:var(--soft);border-radius:999px;padding:1px 8px}
  .tag.new{color:#fff;background:var(--accent)}
  .tag.hit{color:var(--accent-text);background:var(--hit)}
  .tag.in{color:var(--good)}
  .tag.warn{color:var(--warn-ink);background:var(--warn-bg)}
  .tag.bad{color:var(--bad)}
  .nm{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:15px;font-weight:600;line-height:1.35}
  .row .nm{font-size:14px;font-weight:500}
  .pr{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px;margin-top:3px}
  .pr b{font-size:20px}
  .row .pr b{font-size:16px}
  .pr s{font-size:13px;color:var(--muted)}
  .off{font-size:13px;font-weight:700;color:var(--good)}
  .cart{margin-top:6px;font-size:13px;font-weight:600;color:var(--muted)}
  .cart.in{color:var(--good)}
  .cart.warn{color:var(--warn-ink)}
  .cart.bad{color:var(--bad)}
  .act{display:flex;align-items:center;gap:14px;margin-top:10px}
  .act a{font-size:13px;color:var(--muted);white-space:nowrap}
  .act .found{margin-left:auto;font-size:12px;color:var(--muted);white-space:nowrap}
  .batch{position:sticky;top:0;z-index:2;padding:6px 14px;font-size:12px;font-weight:700;color:var(--muted);background:var(--soft);border-bottom:1px solid var(--line)}
  .row{display:grid;grid-template-columns:52px 1fr auto;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--line)}
  .row.recent{box-shadow:inset 4px 0 0 var(--accent)}
  .row.gone{opacity:.55}
  .side{display:flex;flex-direction:column;align-items:flex-end;gap:6px;font-size:12px}
  .side a{color:var(--muted)}
  .seen{font-weight:600}
  /* Big view: the whole screen, status in one row, tabs and search side by side, grids of large pictures. */
  .panel.big .status{display:grid;grid-template-columns:1fr auto;column-gap:24px;align-items:center}
  .panel.big .controls{grid-column:2;grid-row:1/span 2;margin-top:0}
  .panel.big .bar{flex-direction:row;align-items:stretch}
  .panel.big .tab{flex:0 0 auto;padding:12px 20px 9px}
  .panel.big .tools{flex:1;justify-content:flex-end;border-top:0;padding:8px 14px}
  .panel.big .tools .q{flex:0 1 320px}
  .panel.big .tools .condq{flex:0 1 220px}
  .panel.big .watch{flex:1;flex-direction:row;flex-wrap:wrap;align-items:center;border-top:0}
  .panel.big .addkw{flex:0 1 420px}
  .panel.big .chips{flex:1 1 300px}
  .panel.big .list{max-height:none;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px;padding:14px;align-content:start}
  .panel.big .list[data-list="matches"]{grid-template-columns:repeat(auto-fill,minmax(280px,1fr))}
  .panel.big .list[data-list="store"]{display:flex;padding:0;gap:0}
  .panel.big .empty,.panel.big .batch{grid-column:1/-1}
  .panel.big .batch{margin:0 -14px;padding:8px 14px;font-size:13px;top:-14px}
  .panel.big .batch:first-child{margin-top:-14px}
  .panel.big .row,.panel.big .card{display:flex;flex-direction:column;align-items:stretch;gap:8px;padding:10px;
    border:1px solid var(--line);border-radius:12px;background:var(--paper)}
  .panel.big .thumb{width:100%;height:auto;aspect-ratio:1/1;border-radius:8px}
  .panel.big .row .nm{font-size:14px}
  .panel.big .row .side{flex-direction:row;align-items:center;justify-content:space-between;margin-top:auto;font-size:13px}
  .panel.big .row.recent,.panel.big .card.new{box-shadow:0 0 0 2px var(--accent)}
  .panel.big .card.new{background:var(--paper)}
  .panel.big .act{margin-top:auto}
  /* Phone layout, only on a phone (the device decides, see isPhone): computers and tablets keep the panel above,
     however narrow the window. The panel fills the screen and the list gets the room. The speed boxes and the
     alert line wait behind Settings; the filters and the keyword chips are one row you swipe sideways. If the
     screen is too short for the list (a phone on its side), the whole panel scrolls. Hide leaves a bar at the
     bottom. Bigger buttons, and 16 px text in the boxes so the phone doesn't zoom in when you type. */
  .panel.phone,.panel.phone.big{top:0;right:0;bottom:0;left:0;width:auto;max-height:none;border:0;border-radius:0;box-shadow:none;
    padding-bottom:env(safe-area-inset-bottom)}
  .panel.phone.min{top:auto;right:8px;bottom:calc(8px + env(safe-area-inset-bottom));left:8px;width:auto;padding-bottom:0;
    border:1px solid var(--line);border-radius:12px;box-shadow:0 8px 24px rgba(15,23,42,.3)}
  .phone .btn{min-height:40px}
  .phone .btn.sm{min-height:36px}
  .phone .hbtn{padding:7px 12px}
  .phone .chip>*{padding:7px 10px}
  .phone .chip .del{padding:7px 12px 7px 4px}
  .phone .every input,.phone .every select,.phone .tools .q,.phone .tools .condq,.phone .tools select,.phone .addkw .kw{font-size:16px}
  .phone header{padding-top:calc(8px + env(safe-area-inset-top));padding-bottom:8px}
  .phone .body{overflow-y:auto;overscroll-behavior:contain}
  .phone .status,.panel.phone.big .status{display:block;padding:8px 12px}
  .phone .state{font-size:15px}
  .phone .sub{margin-top:2px;font-size:12px}
  .panel.phone:not(.opts) .sub{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .phone .controls,.panel.phone.big .controls{margin-top:8px}
  .phone .controls>.btn{flex:1 1 auto;justify-content:center}
  .phone .optsbtn{display:inline-flex}
  .phone .optsbtn[aria-expanded="true"]{color:var(--accent-text);border-color:var(--accent)}
  .phone .pace{display:none;order:1;width:100%;margin:4px 0 0}
  .panel.phone.opts .pace{display:flex}
  .panel.phone:not(.opts) .alerts:not(.off){display:none}
  .phone .alerts,.phone .note{padding:8px 12px}
  .phone .bar,.panel.phone.big .bar{flex-direction:column;align-items:stretch}
  .phone .tabs{overflow-x:auto}
  .phone .tab,.panel.phone.big .tab{flex:1 0 auto;padding:11px 6px 9px;white-space:nowrap}
  .phone .tools,.panel.phone.big .tools{flex:none;flex-wrap:nowrap;justify-content:flex-start;overflow-x:auto;border-top:1px solid var(--line);padding:8px 12px}
  .phone .tools>*{flex:none}
  .phone .tools .q,.panel.phone.big .tools .q,.phone .tools .condq,.panel.phone.big .tools .condq{flex:0 0 170px}
  .phone .watch,.panel.phone.big .watch{flex:none;flex-direction:column;flex-wrap:nowrap;align-items:stretch;border-top:1px solid var(--line);padding:8px 12px}
  .panel.phone.big .addkw{flex:none}
  .phone .chips,.panel.phone.big .chips{flex:none;flex-wrap:nowrap;overflow-x:auto}
  .phone .chip{flex:none}
  .phone .lists{min-height:240px}
  .panel.phone:not(.big) .list{max-height:none}
  .panel.phone:not(.big) .list[data-list="store"]{height:auto}
  .phone .card{grid-template-columns:64px 1fr;gap:10px;padding:12px}
  .panel.phone:not(.big) .card .thumb{width:64px;height:64px}
  .phone .row{padding:10px 12px}
  .phone .act{flex-wrap:wrap;gap:8px 14px}
  .phone .act .found{flex-basis:100%;margin-left:0;white-space:normal}
  .panel.phone.big .list:not([data-list="store"]){grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;padding:10px}
  .panel.phone.big .list[data-list="matches"]{grid-template-columns:1fr}
  .panel.phone.big .batch{margin:0 -10px;padding:8px 12px;top:-10px}
  .panel.phone.big .batch:first-child{margin-top:-10px}`;

  const PANEL_HTML = `
  <div class="panel" role="complementary" aria-label="Deal watcher">
    <header>
      <span class="dot" aria-hidden="true"></span>
      <span class="title">Deal watcher</span>
      <span class="sum"></span>
      <button class="hbtn foldbtn" data-a="fold" type="button" aria-expanded="false" title="Show or hide the status, the speed boxes and the buttons">Controls ▾</button>
      <button class="hbtn" data-a="big" type="button">Big view</button>
      <button class="hbtn" data-a="min" type="button">Hide</button>
    </header>
    <div class="body">
      <section class="status">
        <div class="state"></div>
        <div class="sub"></div>
        <div class="controls">
          <div class="pace">
            <label class="every">Check every <input type="number" min="${MIN_INTERVAL_SEC}" max="3600" step="1" inputmode="numeric"
              title="Seconds between checks (${MIN_INTERVAL_SEC} at the fastest; below 5 the shop's bot check is more likely to block you). Empty it for the default, ${DEFAULT_INTERVAL_SEC}."> sec</label>
            <label class="every">Home page every <input data-f="home" type="number" min="${MIN_HOME_SEC}" max="3600" step="1" inputmode="numeric"
              title="Seconds between reads of the shop's home page (${MIN_HOME_SEC} at the fastest; below 5 the shop's bot check is more likely to block you). Empty it for the default, ${DEFAULT_HOME_SEC}."> sec</label>
            <label class="every"><select data-f="homepar" title="Home-page reads allowed out at once. With 2, a read starts every half of the Home page delay, so a slow answer doesn't hold up the next. More reads put more load on the shop and make its security check likelier.">${Array.from({ length: MAX_HOME_PAR }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('')}</select> at a time</label>
            <label class="every">Read <select data-f="per" title="Listings asked for per request. Fewer come back faster when the shop is busy; a burst of new listings is read page after page.">${PAGE_SIZES.map((n) => `<option value="${n}">${n}</option>`).join('')}</select> per request</label>
          </div>
          <button class="btn" data-a="scan" type="button">Check now</button>
          <a class="btn" href="/checkout/" target="_blank" rel="noopener">Checkout</a>
          <button class="btn optsbtn" data-a="opts" type="button" aria-expanded="false" title="The speed boxes and the alert test">Settings</button>
        </div>
      </section>
      <div class="alerts"><span class="msg"></span><button class="btn sm" data-a="alerts" type="button"></button></div>
      <div class="note" hidden></div>
      <div class="bar">
        <div class="tabs" role="tablist">
          <button class="tab" role="tab" data-tab="matches" type="button">Matches <span class="count"></span></button>
          <button class="tab" role="tab" data-tab="feed" type="button">New listings <span class="count"></span></button>
          ${SETTINGS.finderUrl ? '<button class="tab" role="tab" data-tab="store" type="button" title="The Clearance finder page: browse everything in stock">Browse store</button>' : ''}
        </div>
        <div class="watch" hidden>
          <form class="addkw">
            <input class="kw" type="search" placeholder="Watch for… e.g. air fryer, dyson -case" aria-label="Keywords to watch for" autocomplete="off" enterkeyhint="done"
              title="Words the listing's name must have. Separate keywords with commas; put - before a word to skip listings that have it.">
            <button class="btn sm primary" type="submit">Watch</button>
          </form>
          <div class="chips" aria-label="What the watcher looks for"></div>
        </div>
        <div class="tools" hidden>
          <input class="q" type="search" placeholder="Search new listings" aria-label="Search new listings" autocomplete="off">
          <select class="sort" aria-label="Sort new listings">
            <option value="new">Newest first</option>
            <option value="low">Price: low to high</option>
            <option value="high">Price: high to low</option>
            <option value="off">Biggest discount</option>
          </select>
          <input class="condq" type="search" list="bfa-conds" placeholder="Condition: good, superb" aria-label="Condition" autocomplete="off"
            title="Conditions to show, separated by commas, e.g. good, like new. Put - before one to hide it, e.g. -used.">
          <datalist id="bfa-conds"></datalist>
          <select class="pics" aria-label="Photos">
            <option value="">Any photo</option>
            <option value="yes">With photo</option>
            <option value="no">No photo</option>
          </select>
          <select class="brand" aria-label="Brand">
            <option value="">Any brand</option>
            <option value="pl">Private label</option>
            <option value="other">Other brands</option>
          </select>
          <button class="btn sm clearfeed" data-a="clear-feed" type="button"
            title="Empty New listings (Matches stay). Click twice: once to arm, again to clear.">Clear list</button>
          <span class="shown"></span>
        </div>
      </div>
      <div class="lists">
        <div class="list" data-list="matches" role="tabpanel" aria-label="Matches"></div>
        <div class="list" data-list="feed" role="tabpanel" aria-label="New listings" hidden></div>
        ${SETTINGS.finderUrl ? '<div class="list" data-list="store" role="tabpanel" aria-label="Browse store" hidden></div>' : ''}
        <button class="jump" data-a="top" type="button" hidden></button>
      </div>
    </div>
  </div>`;

  const esc = (s) => decode(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '');
  const inr = (n) => Number(n || 0).toLocaleString('en-IN');
  const offPct = (x) => (x.mrp > x.price && x.mrp > 0 ? Math.round((1 - x.price / x.mrp) * 100) : 0);
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const clock = (t, sec = false) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', ...(sec ? { second: '2-digit' } : {}) });
  const when = (t, sec = false) => (new Date(t).toDateString() === new Date().toDateString()
    ? clock(t, sec)
    : new Date(t).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }));
  const untilTxt = (t) => {
    const s = Math.round((t - Date.now()) / 1000);
    return s <= 1 ? 'now' : s < 90 ? `in ${s} s` : s < 3600 ? `in ${Math.round(s / 60)} min` : `at ${clock(t)}`;
  };
  const agoTxt = (t) => {
    const s = Math.max(0, Math.round((Date.now() - t) / 1000));
    return s < 90 ? `${s} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : `at ${clock(t)}`;
  };
  const secsTxt = (ms) => `${(ms / 1000).toFixed(ms < 9950 ? 1 : 0)} s`;
  const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  const isNewMatch = (m) => m.found && Date.now() - m.found < 10 * 60000;
  const isBig = () => !!prefs.big && !minimized;
  // The small panel uses the ~300 px thumbnail; Big view the sharper picture.
  const thumb = (x, big = false) => {
    const src = (big && safeUrl(x.big)) || safeUrl(x.img);
    return src ? `<img class="thumb" src="${esc(src)}" alt="" loading="lazy" decoding="async">` : '<div class="thumb none">No picture</div>';
  };

  // A phone, not a tablet or a computer: the device says so (Chrome and Samsung Internet directly; other
  // browsers in their user-agent text: iPhone, or Android with "Mobile"). The window's width doesn't count,
  // so a narrow desktop window keeps the desktop panel. "Desktop site" on a phone gets the desktop panel too.
  const isPhone = () => (typeof navigator.userAgentData?.mobile === 'boolean' && navigator.userAgentData.mobile)
    || /iPhone|iPod|Android.*Mobile|Windows Phone|IEMobile|Opera Mini/i.test(navigator.userAgent || '');

  let host = null, ui = null, savedFlash = null;
  function mount() {
    document.getElementById('bfa-w')?.remove();
    host = document.createElement('div');
    host.id = 'bfa-w';
    host.setAttribute('style', 'all:initial !important');
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${css}</style>${PANEL_HTML}`;
    const $ = (s) => root.querySelector(s);
    ui = {
      panel: $('.panel'), dot: $('.dot'), sum: $('.sum'), state: $('.state'), sub: $('.sub'), sec: $('.every input'), per: $('.every select[data-f="per"]'),
      homeSec: $('.every input[data-f="home"]'), homePar: $('.every select[data-f="homepar"]'),
      alerts: $('.alerts'), alertsMsg: $('.alerts .msg'), alertsBtn: $('.alerts .btn'), note: $('.note'),
      tabs: [...root.querySelectorAll('.tab')], matches: $('[data-list="matches"]'), feed: $('[data-list="feed"]'),
      jump: $('.jump'), bigBtn: $('[data-a="big"]'), minBtn: $('[data-a="min"]'), optsBtn: $('[data-a="opts"]'), foldBtn: $('[data-a="fold"]'),
      tools: $('.tools'), q: $('.tools .q'), sort: $('.tools .sort'), shown: $('.shown'),
      condq: $('.tools .condq'), conds: $('#bfa-conds'), pics: $('.tools .pics'), brand: $('.tools .brand'), clearBtn: $('.tools .clearfeed'),
      watch: $('.watch'), addkw: $('.addkw'), kw: $('.addkw .kw'), chips: $('.chips'), store: $('[data-list="store"]'),
    };
    ui.panel.classList.toggle('phone', isPhone());
    // On a computer the alert line joins the row with Check now (feature 005); on a phone it keeps its own row.
    if (!isPhone()) $('.controls').insertBefore(ui.alerts, $('.controls [data-a="scan"]'));
    storeFrame = null; storeStage = '';
    matchesHtml = null; condOptions = null; chipsHtml = null;
    if (!Object.hasOwn(SORTS, prefs.feedSort)) prefs.feedSort = 'new';
    if (!['', 'yes', 'no'].includes(prefs.feedPics)) prefs.feedPics = '';
    if (!['', 'pl', 'other'].includes(prefs.feedBrand)) prefs.feedBrand = '';
    ui.sort.value = prefs.feedSort;
    ui.q.value = feedQuery;
    ui.condq.value = prefs.feedCondQ || '';
    ui.pics.value = prefs.feedPics;
    ui.brand.value = prefs.feedBrand;
    ui.sec.value = SETTINGS.intervalSec;
    root.addEventListener('click', onPanelClick);
    ui.sec.addEventListener('change', () => setIntervalSec(ui.sec.value));
    ui.sec.addEventListener('keydown', (e) => { if (e.key === 'Enter') ui.sec.blur(); });
    ui.homeSec.value = state.homeSec || DEFAULT_HOME_SEC;
    ui.homeSec.addEventListener('change', () => setHomeSec(ui.homeSec.value));
    ui.homeSec.addEventListener('keydown', (e) => { if (e.key === 'Enter') ui.homeSec.blur(); });
    ui.homePar.value = String(state.homePar || DEFAULT_HOME_PAR);
    ui.homePar.addEventListener('change', () => setHomePar(ui.homePar.value));
    ui.per.value = String(pageSize());
    ui.per.addEventListener('change', () => setPageSize(ui.per.value));
    let typing = 0, typingCond = 0, raf = 0;
    ui.q.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => { feedQuery = ui.q.value; feedFromTop(); }, 150); });
    ui.condq.addEventListener('input', () => {
      clearTimeout(typingCond);
      typingCond = setTimeout(() => { prefs.feedCondQ = ui.condq.value; savePrefs(); feedFromTop(); }, 150);
    });
    ui.sort.addEventListener('change', () => { prefs.feedSort = ui.sort.value; savePrefs(); feedFromTop(); });
    ui.pics.addEventListener('change', () => { prefs.feedPics = ui.pics.value; savePrefs(); feedFromTop(); });
    ui.brand.addEventListener('change', () => { prefs.feedBrand = ui.brand.value; savePrefs(); feedFromTop(); });
    ui.addkw.addEventListener('submit', (e) => { e.preventDefault(); addKeywords(ui.kw.value); });
    ui.kw.addEventListener('input', () => ui.kw.setCustomValidity(''));
    ui.feed.addEventListener('scroll', () => {
      if (ui.feed.scrollTop < 8) awayAt = 0; else if (!awayAt) awayAt = Date.now();
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; renderJump(); });
    }, { passive: true });
    document.body.appendChild(host);
    applyLayout();
    showTab(prefs.tab, true);
  }

  function onPanelClick(e) {
    const el = e.target.closest('[data-a], [data-tab]');
    if (!el) return;
    if (el.dataset.tab) {
      showTab(el.dataset.tab);
      if (el.dataset.tab === 'store' && !prefs.big) setBig(true);     // a whole shopping page: give it the screen
      return;
    }
    switch (el.dataset.a) {
      case 'scan': tick({ full: true }); homeNow(); break;
      case 'min': setMin(!minimized); break;
      case 'big': setBig(!prefs.big); break;
      case 'opts': ui.optsBtn.setAttribute('aria-expanded', String(ui.panel.classList.toggle('opts'))); break;     // the phone layout only
      case 'fold': prefs.fold = !prefs.fold; savePrefs(); applyLayout(); render(); break;                         // computers only
      case 'alerts': alertsAction(el.dataset.kind); break;
      case 'top': ui.feed.scrollTo({ top: 0, behavior: 'smooth' }); break;     // reaching the top clears the pill
      case 'finder': openFinder(); break;
      case 'store-retry': storeStage = ''; openStore(); break;
      case 'buy': { const item = findItem(el.dataset.id); if (item) buyNow(item); break; }
      case 'kw-del': removeWatch(el.dataset.id); break;
      case 'kw-cart': changeWatch((w) => { const k = w.kw.find((x) => kwRule(x)?.id === el.dataset.id); if (k) k.cart = !k.cart; }); render(); break;
      case 'rule-pause': pauseRule(el.dataset.id); break;
      case 'clear-filters': clearFeedFilters(); break;
      case 'clear-feed': clearFeedClick(); break;
    }
  }

  // ---------- keywords (Matches tab) ----------
  // Adding one searches the shop for it straight away (a full check). The checking tab hears about it
  // through the storage event, so this works from any buyfromauction.in tab.
  function addKeywords(text) {
    const parts = String(text).split(',').map(parseKeyword).filter(Boolean);
    if (!parts.length) {
      // Only "-words": they say what to skip, not what to look for.
      const words = norm(text).split(/[\s,]+/).filter(Boolean);
      ui.kw.setCustomValidity(words.length && words.every((x) => x.startsWith('-'))
        ? `${words.join(' ')} only says what to skip. Put it after a word to look for, e.g. samsung ${words[0]}. Covers, cases and protectors are already skipped.`
        : 'Type a word of at least 2 letters, e.g. air fryer.');
      ui.kw.reportValidity();
      return;
    }
    changeWatch((w) => {
      for (const p of parts) if (!w.kw.some((k) => kwRule(k)?.id === 'kw:' + p.key)) w.kw.push({ q: p.label, cart: false, at: Date.now() });
    });
    ui.kw.value = '';
    render();
    tick({ full: true });
  }
  // Matches listed for a watch you removed or paused leave the list now, not at the next full check.
  function dropMatches(rule) {
    const n = view.matches.length;
    view.matches = view.matches.filter((m) => (m.rid ? m.rid !== rule.id : m.rule !== rule.label));
    if (view.matches.length !== n) { tagFeed(); saveView(); sendLive(); }
  }
  function removeWatch(id) {
    const rule = rules().find((r) => r.id === id);
    changeWatch((w) => { w.kw = w.kw.filter((k) => kwRule(k)?.id !== id); });
    if (rule) dropMatches(rule);
    render();
  }
  // The watches built into the script (WATCHLIST) can't be removed here, only paused and resumed.
  function pauseRule(id) {
    const rule = builtinRules().find((r) => r.id === id);
    if (!rule) return;
    const pause = !watching.off.includes(id);
    changeWatch((w) => { w.off = pause ? [...w.off.filter((x) => x !== id), id] : w.off.filter((x) => x !== id); });
    if (pause) dropMatches(rule); else tick({ full: true });
    render();
  }
  function clearFeedFilters() {
    feedQuery = ''; prefs.feedCondQ = ''; prefs.feedPics = ''; prefs.feedBrand = ''; savePrefs();
    ui.q.value = ''; ui.condq.value = ''; ui.pics.value = ''; ui.brand.value = '';
    feedFromTop();
  }
  // Empty New listings (the "Clear list" button and BFA.clearFeed()). Matches are left as they are. The
  // next listings check and the next home-page read are each a starting point again, as when the page
  // opened (whichever answers first), so what's already listed goes under "Already listed" instead of
  // coming back as new. Other tabs get the empty list through the storage event.
  function clearFeed() {
    view.feed = []; apiFed = false; homeStarted = false; saveView(); sendLive();
    if (ui) feedFromTop();
    render();
  }
  // Two clicks, so a stray click doesn't wipe the day's listings: the first arms the button for 4 s.
  let clearArmed = 0, clearDisarm = null;
  function clearFeedClick() {
    clearTimeout(clearDisarm);
    if (Date.now() - clearArmed > 4000) {
      clearArmed = Date.now();
      ui.clearBtn.textContent = 'Click again to clear'; ui.clearBtn.classList.add('armed');
      clearDisarm = setTimeout(() => { clearArmed = 0; if (ui) { ui.clearBtn.textContent = 'Clear list'; ui.clearBtn.classList.remove('armed'); } }, 4000);
      return;
    }
    clearArmed = 0; ui.clearBtn.textContent = 'Clear list'; ui.clearBtn.classList.remove('armed');
    clearFeed();
  }
  const findItem = (id) => view.matches.find((m) => String(m.id) === id) || view.feed.find((f) => String(f.id) === id);

  // The seconds box: applies at once, and the next check moves to the new pace.
  function setIntervalSec(raw) {
    const n = Math.round(Number(raw));
    const sec = String(raw).trim() === '' || !(n > 0) ? DEFAULT_INTERVAL_SEC : Math.min(3600, Math.max(MIN_INTERVAL_SEC, n));
    SETTINGS.intervalSec = sec;
    if (sec === DEFAULT_INTERVAL_SEC) delete state.intervalSec; else state.intervalSec = sec;
    save();
    if (ui) {
      ui.sec.value = sec;
      ui.sec.classList.add('ok');
      clearTimeout(savedFlash);
      savedFlash = setTimeout(() => ui?.sec.classList.remove('ok'), 1500);
    }
    if (!running && !stopped && windowAt()) schedule(Math.max(250, nextDelay() - (Date.now() - lastDone)));
    render();
  }

  // The "Home page every … sec" box: applies from the next read (a read in progress carries on).
  let homeFlash = null;
  function setHomeSec(raw) {
    const n = Math.round(Number(raw));
    const sec = String(raw).trim() === '' || !(n > 0) ? DEFAULT_HOME_SEC : Math.min(3600, Math.max(MIN_HOME_SEC, n));
    if (sec === DEFAULT_HOME_SEC) delete state.homeSec; else state.homeSec = sec;
    save();
    if (ui) {
      ui.homeSec.value = sec;
      ui.homeSec.classList.add('ok');
      clearTimeout(homeFlash);
      homeFlash = setTimeout(() => ui?.homeSec.classList.remove('ok'), 1500);
    }
    if (!homeProbing && !stopped && homeTimer && windowAt()) homeSchedule(Math.max(250, homeLastStart + homeGap() - Date.now()));
    render();
  }

  // The "… at a time" box: how many home-page reads may be out at once.
  let parFlash = null;
  function setHomePar(raw) {
    const n = Math.round(Number(raw));
    if (!(n >= 1 && n <= MAX_HOME_PAR)) return;
    if (n === DEFAULT_HOME_PAR) delete state.homePar; else state.homePar = n;
    save();
    if (ui) {
      ui.homePar.value = String(n);
      ui.homePar.classList.add('ok');
      clearTimeout(parFlash);
      parFlash = setTimeout(() => ui?.homePar.classList.remove('ok'), 1500);
    }
    if (!homeProbing && !stopped && homeTimer && windowAt()) homeSchedule(Math.max(250, homeLastStart + homeGap() - Date.now()));
    render();
  }

  // The "Read … per request" box: applies from the next request.
  let perFlash = null;
  function setPageSize(raw) {
    const n = Number(raw);
    if (!PAGE_SIZES.includes(n)) return;
    if (n === DEFAULT_PAGE_SIZE) delete state.perPage; else state.perPage = n;
    save();
    if (ui) {
      ui.per.value = String(n);
      ui.per.classList.add('ok');
      clearTimeout(perFlash);
      perFlash = setTimeout(() => ui?.per.classList.remove('ok'), 1500);
    }
    render();
  }

  function applyLayout() {
    if (!ui) return;
    ui.panel.classList.toggle('min', minimized);
    ui.panel.classList.toggle('big', !!prefs.big && !minimized);
    ui.minBtn.textContent = minimized ? 'Show' : 'Hide';
    ui.bigBtn.textContent = prefs.big ? 'Small view' : 'Big view';
    ui.bigBtn.hidden = minimized;
    const fold = !!prefs.fold && !isPhone();
    ui.panel.classList.toggle('fold', fold);
    ui.foldBtn.textContent = fold ? 'Controls ▾' : 'Controls ▴';
    ui.foldBtn.setAttribute('aria-expanded', String(!fold));
    ui.foldBtn.hidden = minimized;
  }
  function setBig(big) {
    prefs.big = big; savePrefs();
    applyLayout();
    render();             // the lists redraw with the matching picture size
  }
  function setMin(min) {
    if (min) rememberFeedPlace();
    minimized = min; prefs.min = min; savePrefs();
    applyLayout();
    if (!min) restoreFeedPlace();
    render();
    tellStoreShown();
  }
  function showTab(tab, initial = false) {
    if (!ui) return;
    if (tab !== 'feed' && !(tab === 'store' && ui.store)) tab = 'matches';
    if (!initial && tab !== 'feed') rememberFeedPlace();
    prefs.tab = tab; savePrefs();
    ui.tabs.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    ui.matches.hidden = tab !== 'matches';
    ui.feed.hidden = tab !== 'feed';
    if (ui.store) ui.store.hidden = tab !== 'store';
    ui.tools.hidden = tab !== 'feed';
    ui.watch.hidden = tab !== 'matches';
    if (tab === 'feed') restoreFeedPlace();
    if (tab === 'store') openStore();
    render();
    tellStoreShown();
  }

  // ---------- rendering ----------
  function render() {
    if (!ui) return;
    if (feedShown() && !document.hidden && view.feed[0]?.t > prefs.feedSeen) { prefs.feedSeen = view.feed[0].t; savePrefs(); }
    renderStatus();
    renderAlerts();
    renderNote();
    renderWatch();
    renderMatches();
    renderFeed();
    renderTabs();
    renderJump();
  }

  function renderStatus() {
    const win = windowAt();
    const next = nextAt ? untilTxt(nextAt) : 'soon';
    const home = homeTxt(), withHome = (s) => (home ? `${home} · ${s}` : s);
    let tone = 'live', title, sub, short;
    if (status.standby) {
      tone = 'idle'; title = 'Standing by';
      sub = 'Another buyfromauction.in tab is doing the checks; this one shows the same results.';
    } else if (!win && !running && !homeInFlight) {
      tone = 'idle'; title = `Asleep until ${new Date(nextAt || nextWindowStart()).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`;
      sub = `Watch hours are ${hoursSummary()}. "Check now" still works.`;
    } else if (status.offline && status.slow && !running) {
      tone = 'warn'; title = 'The shop is slow to answer';
      sub = withHome(`No answer within ${SETTINGS.requestTimeoutSec} s. Trying again ${next}.${pageSize() > 20 ? ' Reading 20 per request may help.' : ''}`);
    } else if (status.offline && !running) {
      tone = 'warn'; title = 'No connection to the shop';
      sub = withHome(`Trying again ${next}, or as soon as the connection is back.`);
    } else if (status.blocked && !running) {
      tone = 'bad'; title = 'The shop is refusing requests';
      sub = withHome(`It answered HTTP 403. Trying again ${next}. BFA.probe() in the console shows what it allows.`);
    } else {
      if (homeFailing()) tone = 'warn';
      const gapSec = homeGap() / 1000, every = homeCopyEverySec();
      const homeNote = [homePar() > 1 && `${homePar()} at a time`,
        every != null && every > gapSec * 1.25 && every - gapSec > 2 && `a new copy about every ${Math.round(every)} s`].filter(Boolean).join('; ');
      title = `Watching · home page every ${+gapSec.toFixed(1)} sec${homeNote ? ` (${homeNote})` : ''} · listings every ${SETTINGS.intervalSec} sec`;
      sub = withHome(`${running ? 'Checking now…' : `Next check ${next}`}${status.last ? ` · ${lastCheckTxt()}` : ''}`);
      short = `Watching · home ${+gapSec.toFixed(1)} s · listings ${SETTINGS.intervalSec} s${homeFailing() && home ? ` · ${home}` : ''}`;
    }
    ui.dot.className = `dot ${tone}${running ? ' busy' : ''}`;
    setText(ui.state, title);
    setText(ui.sub, sub);
    const nl = normalLoads()[0];
    ui.sub.title = [status.last && `Last check at ${clock(status.last, true)}`,
      nl && `normal home page load at ${clock(nl.at)}: the shop answered in ${secsTxt(nl.ttfbMs)}, the page in ${secsTxt(nl.ms)}`].filter(Boolean).join(' · ');
    const unread = feedUnread();
    const counts = [view.matches.length && plural(view.matches.length, 'match', 'matches'), unread && `${unread} new`].filter(Boolean);
    // Folded (feature 005): the top bar carries the status, amber on any problem the pane would show.
    const al = alertsInfo(), folded = !minimized && ui.panel.classList.contains('fold');
    setText(ui.sum, minimized ? counts.join(' · ') || title : folded ? (short || title) + (al.off ? ` · ${al.short}` : '') : '');
    ui.sum.classList.toggle('warn', folded && (tone === 'warn' || tone === 'bad' || al.off));
  }
  function lastCheckTxt() {
    const s = status;
    const what = s.baseline ? `loaded the ${s.baseline} newest listings`
      : `last check found ${s.added ? plural(s.added, 'new listing') : 'no new listings'}`;
    return `${what}${s.refused ? `, ${plural(s.refused, 'request')} refused` : ''}`
      + `${s.timeouts ? `, ${plural(s.timeouts, 'request')} timed out` : ''}${s.ms != null ? ` · the shop answered in ${secsTxt(s.ms)}` : ''}`;
  }
  // The home-page part of the status line (contracts/watcher-interfaces.md §1.2).
  function homeTxt() {
    const r = homeLast;
    if (status.standby) return '';
    const waited = homeOut.length ? Math.round((Date.now() - Math.min(...homeOut)) / 1000) : 0;   // the oldest read out
    if (!r) return homeInFlight ? `Home page: reading… ${waited} s` : '';
    // The last answer stays in view while the next read is out, so a slow or refused one can be seen.
    const t = homeResultTxt(r);
    return homeInFlight ? `${t} · ${homeInFlight > 1 ? `${homeInFlight} reads out, oldest ${waited} s` : `reading… ${waited} s`}` : t;
  }
  // About how often a new copy of the home page actually arrives: the median gap between the arrival times of
  // answered reads in the last 10 minutes (null with fewer than 3).
  function homeCopyEverySec() {
    const since = Date.now() - 10 * 60000;
    const t = homeRecent.filter((r) => (r.outcome === 'ok' || r.outcome === 'noDeals') && r.ms != null && !r.test)
      .map((r) => r.started + r.ms).filter((x) => x >= since).sort((a, b) => a - b);
    if (t.length < 3) return null;
    const gaps = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b);
    return gaps[Math.floor(gaps.length / 2)] / 1000;
  }
  function homeResultTxt(r) {
    const next = homeNextAt ? untilTxt(homeNextAt) : 'soon';
    switch (r.outcome) {
      case 'slow': return homeSlowStreak >= 3 ? `Home page slow: ${r.why}` : `Home page: ${r.why}; next read ${next}`;
      case 'refused': return `Home page refused (HTTP ${r.status ?? '?'}); next try ${next}`;
      case 'notShop': return r.why === 'Cloudflare challenge'
        ? `Home page sent a security check page; next try ${next}`
        : `Home page: the answer wasn't the shop's home page (${r.why}); next try ${next}`;
      case 'offline': return r.why === 'the home page is on another address' ? `Home page: ${r.why}; open buyfromauction.in` : 'Home page: no connection';
      default: {
        if (staleSince) return r.ageSec > SETTINGS.homeStaleSec ? `Home page copy looks about ${staleMin(r)} min old` : 'Home page copy looks out of date';
        const took = r.ms != null ? ` (answered in ${secsTxt(r.ms)})` : '';
        if (r.added) return `Home page: ${plural(r.added, r.addedDeals === r.added ? 'new deal' : 'new listing')} ${agoTxt(r.started + (r.ms || 0))}${took}`;
        return `Home page: nothing new ${agoTxt(r.started + (r.ms || 0))}${took}`;
      }
    }
  }
  const staleMin = (r) => Math.max(1, Math.round((r.ageSec || 0) / 60));
  const homeFailing = () => !!homeLast && (['refused', 'notShop', 'offline'].includes(homeLast.outcome)
    || (homeLast.outcome === 'slow' && homeSlowStreak >= 3) || !!staleSince);

  function alertsInfo() {
    const perm = popupsWork() ? Notification.permission : 'unsupported';
    const muted = SETTINGS.sound && navigator.userActivation && !navigator.userActivation.hasBeenActive;
    if (SETTINGS.desktopNotify && perm === 'default')
      return { off: true, kind: 'perm', btn: 'Turn on alerts', short: 'Desktop alerts off', msg: 'Desktop alerts are off. Turn them on so a match pops up even when this tab is hidden.' };
    if (muted)
      return { off: true, kind: 'sound', btn: 'Turn on sound', short: 'Sound muted', msg: 'The alert sound stays muted until you click this page once (a browser rule).' };
    if (SETTINGS.desktopNotify && perm === 'denied')
      return { off: true, kind: 'test', btn: 'Test sound', short: 'Pop-ups blocked', msg: 'Desktop alerts are blocked for this site. Allow notifications from the icon left of the address bar.' };
    const parts = [SETTINGS.sound && `${SETTINGS.soundSec ?? 2}-second sound`, canNotify() && 'desktop pop-up'].filter(Boolean);
    const noPopups = SETTINGS.desktopNotify && !popupsWork() ? " This browser can't show pop-ups, so keep this tab open in front." : '';
    return { off: false, kind: 'test', btn: 'Test alert', short: parts.length ? 'Alerts on' : 'Alerts off in SETTINGS', msg: parts.length ? `Alerts on: ${parts.join(' + ')}.${noPopups}` : 'Sound and desktop alerts are switched off in SETTINGS.' };
  }
  function renderAlerts() {
    const a = alertsInfo();
    ui.alerts.classList.toggle('off', a.off);
    // On a computer the line sits beside Check now: a short label, with the full message on hover (feature 005).
    const phone = isPhone();
    setText(ui.alertsMsg, phone ? a.msg : a.short);
    if (!phone) ui.alertsMsg.title = ui.alertsBtn.title = a.msg;
    setText(ui.alertsBtn, a.btn);
    ui.alertsBtn.dataset.kind = a.kind;
  }
  function alertsAction(kind) {
    if (kind === 'perm') { beep(0.5); Notification.requestPermission().then(render, render); }
    else if (kind === 'sound') beep(0.5);        // the click itself unmutes; this confirms it
    else testAlert();
    setTimeout(render, 50);
  }

  function renderNote() {
    const notes = [];
    if (pausedNote && Date.now() < pausedUntil) notes.push(pausedNote);
    if (document.body && !document.body.classList.contains('logged-in'))
      notes.push("You're not logged in, so Buy now puts items into a guest cart. Log in to buyfromauction.in in this tab.");
    if (Date.now() < noDealsNoteUntil)
      notes.push("The shop's home page has no Deals of the Day section right now; using its other sections and the regular checks.");
    if (staleSince && homeLast) {
      notes.push(homeLast.ageSec > SETTINGS.homeStaleSec
        ? `The home page the watcher gets looks out of date (about ${staleMin(homeLast)} min old). Deals from it are still shown and alerted.`
        : 'The home page the watcher gets looks out of date (it lacks listings the regular checks found). Deals from it are still shown and alerted.');
    }
    ui.note.hidden = !notes.length;
    setText(ui.note, notes.join('\n'));
  }

  function feedUnread() {
    let n = 0;
    for (const f of view.feed) { if (f.t <= prefs.feedSeen) break; if (!f.base && f.inStock) n++; }
    return n;
  }
  function renderTabs() {
    const [mc, fc] = ui.tabs.map((b) => b.querySelector('.count'));
    setText(mc, view.matches.length ? String(view.matches.length) : '');
    mc.classList.toggle('hot', view.matches.some(isNewMatch));
    const unread = feedUnread();
    setText(fc, unread ? `${unread} new` : '');
    fc.classList.toggle('hot', unread > 0);
  }

  // Cart status, one line under a match.
  function cartLine(id) {
    if (state.carted[id]) return '<div class="cart in">✓ In your cart</div>';
    const c = cartInfo[id];
    if (!c) return '';
    const tip = c.why ? ` title="${esc(c.why)}"` : '';
    switch (c.s) {
      case 'queued': return '<div class="cart">Waiting to go into your cart…</div>';
      case 'adding': return '<div class="cart">Adding to your cart…</div>';
      case 'checkout': return '<div class="cart">Checkout opened in a new tab.</div>';
      case 'skip': return `<div class="cart"${tip}>Not added automatically (${esc(c.why)}). Buy now adds it.</div>`;
      case 'sold': return `<div class="cart bad"${tip}>The shop wouldn't add it; it has probably sold.</div>`;
      default: return `<div class="cart warn"${tip}>Couldn't add it automatically. Buy now adds it on the checkout page.</div>`;
    }
  }
  // The same, as a small tag on a feed row.
  function cartTag(id) {
    if (state.carted[id]) return '<span class="tag in">✓ In your cart</span>';
    const c = cartInfo[id];
    if (!c) return '';
    const tip = c.why ? ` title="${esc(c.why)}"` : '';
    return {
      queued: '<span class="tag">Adding to cart…</span>',
      adding: '<span class="tag">Adding to cart…</span>',
      checkout: '<span class="tag">Checkout opened</span>',
      skip: `<span class="tag"${tip}>Not auto-added</span>`,
      sold: `<span class="tag bad"${tip}>Probably sold</span>`,
      fail: `<span class="tag warn"${tip}>Couldn't auto-add</span>`,
    }[c.s] || '';
  }

  function matchCard(m, big) {
    const off = offPct(m), id = esc(String(m.id)), fresh = isNewMatch(m);
    return `<div class="card${fresh ? ' new' : ''}">${thumb(m, big)}<div class="info">`
      + `<div class="tags">${fresh ? '<span class="tag new">NEW</span>' : ''}<span class="tag">${esc(m.rule)}</span>`
      + `${m.note && m.note !== 'match' ? `<span>${esc(m.note)}</span>` : ''}${m.cond ? `<span class="tag cond">${esc(m.cond)}</span>` : ''}</div>`
      + `<div class="nm">${esc(m.name)}</div>`
      + `<div class="pr"><b>₹${inr(m.price)}</b>${off ? `<s>₹${inr(m.mrp)}</s><span class="off">${off}% off</span>` : ''}</div>`
      + cartLine(m.id)
      + `<div class="act"><button class="btn primary big" data-a="buy" data-id="${id}" type="button">${state.carted[m.id] ? 'Go to checkout' : 'Buy now'}</button>`
      + `${safeUrl(m.link) ? `<a href="${esc(m.link)}" target="_blank" rel="noopener">View listing</a>` : ''}`
      + `${m.found ? `<span class="found">Found ${esc(when(m.found))}${m.via ? ` · ${m.via === 'home' ? 'home page' : 'listings check'}` : ''}</span>` : ''}</div>`
      + '</div></div>';
  }

  let matchesHtml = null;
  function renderMatches() {
    const big = isBig();
    const html = view.matches.length
      ? view.matches.map((m) => matchCard(m, big)).join('')
      : `<div class="empty"><b>Nothing in stock matches yet.</b>${rules().length
        ? 'Every check looks for the watches above. When one is in stock it shows here and the alert goes off.'
        : 'Type what to look for above, e.g. air fryer, and click Watch.'}</div>`;
    if (html !== matchesHtml) { ui.matches.innerHTML = html; matchesHtml = html; }
  }

  // The watches above the Matches list: the built-in ones (click to pause) and your keywords, each with
  // its number of matches, an auto-cart switch and a remove button.
  let chipsHtml = null;
  function renderWatch() {
    const count = new Map();
    for (const m of view.matches) { const k = m.rid || 'label:' + m.rule; count.set(k, (count.get(k) || 0) + 1); }
    const n = (r) => (count.get(r.id) || 0) + (count.get('label:' + r.label) || 0);
    const num = (c) => (c ? ` <span class="n">${c}</span>` : '');
    const cartOn = !!SETTINGS.autoCart?.enabled;
    const html = builtinRules().map((r) => {
      const off = watching.off.includes(r.id);
      return `<span class="chip${off ? ' off' : ''}"><button class="lbl" type="button" data-a="rule-pause" data-id="${esc(r.id)}" aria-pressed="${!off}"`
        + ` title="${off ? 'Paused. Click to watch for it again.' : 'Built into the script. Click to pause it.'}">${esc(r.label)}${off ? '' : num(n(r))}</button></span>`;
    }).concat(watching.kw.map(kwRule).filter(Boolean).map((r) => {
      const what = `Listings whose name has words starting with ${r.words.map((w) => `"${w}"`).join(' and ')}${r.words.length > 1 ? ` (or "${r.words.join('')}")` : ''}${r.not.length ? `, unless it has ${r.not.map((w) => `"${w}"`).join(' or ')}` : ''}.${r.skipsAccessories ? ' Covers, cases, protectors and other accessories are skipped; type one of those words in the keyword to include them.' : ''}`;
      return `<span class="chip kw"><span class="lbl" title="${esc(what)}">${esc(r.label)}${r.ready ? num(n(r)) : ' <span class="n">searching…</span>'}</span>`
        + (cartOn ? `<button class="cartb" type="button" data-a="kw-cart" data-id="${esc(r.id)}" aria-pressed="${r.autoCart}" aria-label="Auto-add to cart"`
          + ` title="${r.autoCart ? 'New matches go into your cart automatically. Click to stop.' : 'Click to put new matches into your cart automatically.'}">🛒</button>` : '')
        + `<button class="del" type="button" data-a="kw-del" data-id="${esc(r.id)}" aria-label="Stop watching ${esc(r.label)}" title="Stop watching">×</button></span>`;
    })).join('');
    if (html !== chipsHtml) { ui.chips.innerHTML = html; chipsHtml = html; }
  }

  // ---------- new-listings screen ----------
  // Search, sort and the in-stock filter work on the listings kept in this browser. Items are matched
  // up by listing, so a redraw only touches items that are new or changed (the rest keep their loaded
  // pictures), and the list stays on what you were reading while new listings arrive above it.
  const SORTS = {
    new: null,                                  // check by check, newest first, under time headings
    low: (a, b) => a.price - b.price,
    high: (a, b) => b.price - a.price,
    off: (a, b) => offPct(b) - offPct(a),
  };
  let feedQuery = '', feedPlace = null, awayAt = 0, condOptions = null;
  const feedShown = () => !!ui && !minimized && prefs.tab === 'feed';

  // Only listings in stock. Search looks at the name and the condition; the Condition box takes words
  // like "good, superb" (see condTerms); Photo and Brand narrow further.
  const privateLabel = (f) => !!(f.pl || isPrivateLabel(f.name));       // items saved before 2.6 have no pl flag
  function feedItems() {
    const words = norm(feedQuery).split(' ').filter(Boolean), cond = condTerms(prefs.feedCondQ || '');
    // A listing the home page found isn't hidden for its condition until a listings check has read it.
    const items = view.feed.filter((f) => f.inStock && (f.pend || condMatches(f.cond || '', cond))
      && (!prefs.feedPics || (prefs.feedPics === 'no') === !f.img)
      && (!prefs.feedBrand || (prefs.feedBrand === 'pl') === privateLabel(f))
      && words.every((w) => norm(`${f.name} ${f.cond || ''}`).includes(w)));
    const by = SORTS[prefs.feedSort];
    return by ? items.sort((a, b) => by(a, b) || b.t - a.t) : items;
  }

  function feedRow(f, big, grouped) {
    const off = offPct(f), id = esc(String(f.id));
    const recent = !f.base && Date.now() - f.t < 5 * 60000;
    return `<div class="row${recent ? ' recent' : ''}${f.inStock ? '' : ' gone'}" data-key="p${id}" data-id="${id}" data-t="${f.t}">${thumb(f, big)}`
      + `<div class="info"><div class="nm">${esc(f.name)}</div>`
      + `<div class="pr"><b>₹${inr(f.price)}</b>${off ? `<s>₹${inr(f.mrp)}</s><span class="off">${off}% off</span>` : ''}</div>`
      + `<div class="tags">${f.match ? `<span class="tag hit">Match: ${esc(f.match)}</span>` : ''}${f.cond ? `<span class="tag cond">${esc(f.cond)}</span>` : ''}`
      + `${f.inStock ? '' : '<span class="tag">Sold out</span>'}${cartTag(f.id)}`
      + `${grouped || f.base ? '' : `<span class="seen">${esc(when(f.t))}</span>`}</div></div>`
      + `<div class="side">${f.inStock ? `<button class="btn primary sm" data-a="buy" data-id="${id}" type="button">Buy now</button>` : ''}`
      + `${safeUrl(f.link) ? `<a href="${esc(f.link)}" target="_blank" rel="noopener">View</a>` : ''}</div></div>`;
  }
  // A heading above each check's batch: "2:41:05 PM · 3 new".
  const batchRow = (f, n) => `<div class="batch" data-key="b${f.t}${f.base ? 'x' : ''}">`
    + `${esc(f.base ? `Already listed at ${when(f.t)}, when watching started` : `${when(f.t, true)} · ${n} new`)}</div>`;

  // Suggestions under the Condition box: each part of the conditions in stock ("Prime > Good Condition"
  // gives "Prime" and "Good Condition"), most common first. Rebuilt only when they change, so an open
  // suggestion list isn't disturbed by each check.
  function renderCondOptions() {
    const counts = new Map();
    for (const f of view.feed) {
      if (!f.inStock || !f.cond) continue;
      for (const part of new Set(f.cond.split(/\s*[>,]\s*/).filter(Boolean))) counts.set(part, (counts.get(part) || 0) + 1);
    }
    const list = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const sig = list.map(([c, k]) => `${c}:${k}`).join('\n');
    if (sig === condOptions) return;
    condOptions = sig;
    ui.conds.innerHTML = list.map(([c, k]) => `<option value="${esc(c)}" label="${k} in stock"></option>`).join('');
  }

  function renderFeed() {
    renderCondOptions();
    const box = ui.feed, big = isBig(), items = feedItems(), grouped = prefs.feedSort === 'new';
    const nodes = [];
    if (!view.feed.length) {
      nodes.push({ key: 'empty', html: '<div class="empty" data-key="empty"><b>No listings yet.</b>Each check adds the listings that just arrived at the top. '
        + 'The ones already here stay put, so you can scroll back through the day.</div>' });
    } else if (!items.length) {
      const q = feedQuery.trim();
      const tips = [
        (prefs.feedCondQ || '').trim() && 'empty the Condition box', prefs.feedPics && 'choose Any photo',
        prefs.feedBrand && 'choose Any brand', q && 'try another search',
      ].filter(Boolean);
      nodes.push({ key: 'none', html: tips.length
        ? `<div class="empty" data-key="none"><b>Nothing in stock here${q ? ` matches "${esc(q)}"` : ''}.</b>`
          + `${esc(tips.join(', ').replace(/^./, (c) => c.toUpperCase()).replace(/, ([^,]*)$/, ' or $1'))}.`
          + '<div class="tags"><button class="btn sm" data-a="clear-filters" type="button">Clear filters</button></div></div>'
        : '<div class="empty" data-key="none"><b>Nothing in stock here right now.</b>The listings seen so far have sold. New ones show up here as they arrive.</div>' });
    } else {
      items.forEach((f, i) => {
        const prev = items[i - 1];
        if (grouped && (!prev || prev.t !== f.t || !!prev.base !== !!f.base)) {
          let n = 0;
          while (items[i + n] && items[i + n].t === f.t && !!items[i + n].base === !!f.base) n++;
          nodes.push({ key: `b${f.t}${f.base ? 'x' : ''}`, html: batchRow(f, n) });
        }
        nodes.push({ key: `p${f.id}`, html: feedRow(f, big, grouped) });
      });
    }
    const anchor = feedShown() ? getAnchor(box) : null;
    reconcile(box, nodes);
    if (anchor) restoreAnchor(box, anchor);
    const inStock = view.feed.reduce((n, f) => n + (f.inStock ? 1 : 0), 0);
    setText(ui.shown, items.length === inStock ? `${plural(inStock, 'listing')} in stock` : `${items.length} of ${inStock} in stock`);
  }
  // A new search, sort or filter starts at the top.
  function feedFromTop() {
    renderFeed();
    ui.feed.scrollTop = 0;
    awayAt = 0;
    renderJump();
  }

  // Make `box` show `nodes` ([{ key, html }]) in this order, keeping elements whose HTML hasn't changed.
  function reconcile(box, nodes) {
    const old = new Map();
    for (const el of [...box.children]) { if (el.dataset.key) old.set(el.dataset.key, el); else el.remove(); }
    const tpl = document.createElement('template');
    const els = nodes.map(({ key, html }) => {
      const el = old.get(key);
      if (el && el._html === html) { old.delete(key); return el; }
      tpl.innerHTML = html;
      const fresh = tpl.content.firstElementChild;
      fresh._html = html;
      return fresh;
    });
    for (const el of old.values()) el.remove();
    els.forEach((el, i) => { if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null); });
  }

  // Where you are in the feed: the first item in view and how far it sits from the top. Null at the
  // very top, so new listings simply appear there.
  function getAnchor(box) {
    if (box.scrollTop < 8) return null;
    const top = box.getBoundingClientRect().top;
    for (const el of box.querySelectorAll('.row')) {
      const r = el.getBoundingClientRect();
      if (r.bottom > top + 30) return { key: el.dataset.key, off: r.top - top };
    }
    return null;
  }
  function restoreAnchor(box, a) {
    const el = a && box.querySelector(`[data-key="${CSS.escape(a.key)}"]`);
    if (el) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - a.off;
  }
  // A hidden list forgets its scroll position, so note the item you were on before hiding it.
  function rememberFeedPlace() { if (feedShown()) feedPlace = getAnchor(ui.feed); }
  function restoreFeedPlace() {
    if (!feedShown()) return;
    restoreAnchor(ui.feed, feedPlace);
    feedPlace = null;
    renderJump();
  }
  // "↑ 3 new listings above": what arrived since you scrolled down and now sits above what you're reading.
  function renderJump() {
    if (!ui) return;
    const box = ui.feed;
    let n = 0;
    if (feedShown() && awayAt && box.scrollTop >= 8) {
      const top = box.getBoundingClientRect().top;
      for (const el of box.querySelectorAll('.row')) {
        if (el.getBoundingClientRect().bottom > top + 30) break;
        if (+el.dataset.t > awayAt) n++;
      }
    }
    ui.jump.hidden = !n;
    if (n) setText(ui.jump, `↑ ${plural(n, 'new listing')} above`);
  }

  // ===================================================================
  // 5. Console controls — window.BFA
  // ===================================================================
  window.BFA = {
    /** Add a rule at runtime (saved in this browser). Same shape as WATCHLIST entries. */
    watch(rule) {
      if (!rule?.id || !MATCHERS[rule.type]) throw new Error('Rule needs an id and type: ' + Object.keys(MATCHERS).join(' | '));
      state.extraRules = state.extraRules.filter((r) => r.id !== rule.id).concat(rule);
      save(); tick({ full: true }); return rules().map((r) => r.id);
    },
    unwatch(id) { state.extraRules = state.extraRules.filter((r) => r.id !== id); save(); tick({ full: true }); return rules().map((r) => r.id); },
    rules,
    matches: () => view.matches.map((m) => ({ watch: m.rule, from: SOURCE_NAME[m.via] || 'before 2.9', found: m.found ? new Date(m.found).toLocaleString() : '', name: m.name, price: m.price, detail: m.note, link: m.link })),
    // from: which check first found it (home page, listings check, or before 2.9); already listed: there when watching started.
    feed: () => view.feed.map((f) => ({ seen: new Date(f.t).toLocaleString(), from: SOURCE_NAME[f.src] || 'before 2.9', alreadyListed: !!f.base, name: f.name, condition: f.cond || '', price: f.price, inStock: f.inStock, match: f.match || '', link: f.link })),
    /** Empty the "New listings" screen; the next check starts it again from what's listed then. */
    clearFeed,
    scanNow: () => { homeNow(); return tick({ full: true }); },
    /** Open the Clearance finder page (SETTINGS.finderUrl) in a tab of its own. */
    finder: openFinder,
    /** Read or change the seconds between checks, e.g. BFA.interval(15). */
    interval(sec) { if (sec !== undefined) setIntervalSec(sec); return SETTINGS.intervalSec; },
    /** Read or change the seconds between home-page reads, e.g. BFA.homeInterval(8). */
    homeInterval(sec) { if (sec !== undefined) setHomeSec(sec); return homeIntervalMs() / 1000; },
    /** Read or change how many home-page reads may be out at once (1–3), e.g. BFA.homeParallel(2). */
    homeParallel(n) { if (n !== undefined) setHomePar(n); return state.homePar || DEFAULT_HOME_PAR; },
    /** The home-page check: request style, next read, back-off, the last read and the last 60. */
    home: () => ({ style: homeStyle(), next: homeNextAt, running: homeInFlight > 0, inFlight: homeInFlight, atATime: homePar(), everySec: homeGap() / 1000, streak: homeStreak, last: homeLast, recent: [...homeRecent], normalLoads: normalLoads(), outSince: homeOut.length ? Math.min(...homeOut) : null }),
    /** Every product the last home-page read took from the page, section by section (Deals of the Day first). */
    homeProducts() {
      if (!homeProducts.length) { console.info('[BFA watcher] no home-page read has reached the lists yet'); return []; }
      const by = {};
      for (const x of homeProducts) by[x.section] = (by[x.section] || 0) + 1;
      console.info(`[BFA watcher] last home-page read (${homeLast ? when(homeLast.started, true) : ''}): ${Object.entries(by).map(([k, n]) => `${k} ${n}`).join(', ')}`);
      console.table(homeProducts);
      return homeProducts.map((x) => ({ ...x }));
    },
    /** Peak-time measurement: `rounds` reads in each request style, one at a time and at least 5 s apart.
     *  Doesn't touch the lists. Compare with BFA.probe() (the listings requests) at the same moment. */
    async probeHome({ rounds = 3 } = {}) {
      homeProbing = true;
      try {
        while (homeInFlight) await sleep(200);
        const rows = [];
        let last = 0, n = 0;
        const total = SETTINGS.homeStyles.length * rounds;
        for (const style of SETTINGS.homeStyles) {
          for (let i = 0; i < rounds; i++) {
            const wait = last + 5000 - Date.now();              // a measurement: 5 s apart, whatever the box says
            if (wait > 0) await sleep(wait);
            last = Date.now();
            const r = await homeFetch(style);
            // A line per read as it ends: at a slow moment each can take up to the time limit.
            console.info(`[BFA watcher] probeHome ${++n} of ${total} (${style}): ${r.status != null ? `HTTP ${r.status}` : r.aborted ? 'no answer' : r.error || 'no answer'} in ${((Date.now() - r.t0) / 1000).toFixed(1)} s`);
            const page = r.html ? readHomePage(r.html) : null;
            rows.push({
              style, status: r.status ?? (r.aborted ? `no answer in ${SETTINGS.homeTimeoutSec} s` : r.error || 'no answer'),
              ttfbMs: r.ttfbMs, ms: r.ms, bytes: r.bytes, kind: page ? (page.kind === 'home' ? 'home page' : `not the home page: ${page.why}`) : '',
              deals: page?.deals.length ?? '', newestId: page?.newestId ?? '', expireSec: page?.expireSec ?? '',
              ageSec: '', cfCache: r.headers.cfCache || '', age: r.headers.age || '', xCache: r.headers.xCache || '',
              _endAt: page?.expireSec != null ? r.t0 + (r.ttfbMs ?? 0) + page.expireSec * 1000 : null,   // from when the shop answered
            });
          }
        }
        // How old each copy looks: its countdown's end against the earliest end seen in this probe.
        const ends = rows.map((x) => x._endAt).filter((x) => x != null);
        const minEnd = ends.length ? Math.min(...ends) : null;
        for (const x of rows) {
          const a = Math.max(x._endAt != null && minEnd != null ? (x._endAt - minEnd) / 1000 : 0, Number(x.age) || 0);
          x.ageSec = x._endAt != null || x.age ? Math.round(a) : '';
          delete x._endAt;
        }
        console.table(rows);
        const median = (v) => { const s = v.filter((n) => n != null).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
        console.table(SETTINGS.homeStyles.map((style) => {
          const mine = rows.filter((x) => x.style === style), good = mine.filter((x) => x.status === 200 && x.kind === 'home page');
          return { style, homePages: `${good.length} of ${mine.length}`, medianMs: median(good.map((x) => x.ms)), maxAgeSec: good.length ? Math.max(...good.map((x) => Number(x.ageSec) || 0)) : '' };
        }));
        const loads = normalLoads();
        if (loads.length) {
          console.info('[BFA watcher] latest normal loads of the home page in this browser:');
          console.table(loads.slice(0, 5).map((x) => ({ at: clock(x.at, true), type: x.type, ttfbMs: x.ttfbMs, ms: x.ms })));
        }
        return rows;
      } finally {
        homeProbing = false;
        if (homeDue && !stopped) { homeDue = false; homeSchedule(0); }     // a read fell due during the probe
      }
    },
    /** Download the home page as the server sends it, trimmed of your name, cart and security codes:
     *  the test page tests/fixtures/home-raw.html. */
    async saveHome() {
      const r = await homeFetch(homeStyle());
      if (!r.html) { console.warn('[BFA watcher] saveHome: no page', r.aborted ? `(no answer within ${SETTINGS.homeTimeoutSec} s)` : r.error || r.status); return null; }
      const page = readHomePage(r.html), html = trimHomePage(r.html);
      const d = new Date(), two = (n) => String(n).padStart(2, '0');
      const file = `home-raw-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.html`;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
      a.download = file;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      console.info(`[BFA watcher] saved ${file}: HTTP ${r.status}, ${page.kind}, ${page.deals.length} deals (${page.dealsType}), `
        + `${page.others.length} others. Check it has no name, e-mail or cart before committing it.`);
      return { file, status: r.status, kind: page.kind, deals: page.deals.length, dealsType: page.dealsType, expireSec: page.expireSec, bytes: html.length };
    },
    /** Run a saved home page (its HTML as text) through the same steps as a real read, without the network:
     *  Matches, New listings, alerts, Buy now and the status line. Only in the checking tab. */
    testHome(html) {
      if (!haveLock()) { console.info('[BFA watcher] testHome runs only in the tab doing the checks (this one is standing by).'); return null; }
      const page = readHomePage(String(html ?? ''));
      const read = takeHomeRead({ t0: Date.now(), ms: 0, ttfbMs: 0, style: 'test', status: 200, headers: {} }, page, { test: true });
      if (homeTimer && !homeProbing) homeSchedule(Math.max(250, homeGap()));       // a refusal backs off like a real one
      render();
      return read;
    },
    perPage(n) { if (n !== undefined) setPageSize(n); return pageSize(); },
    testAlert,
    // Test add-to-cart with any product id (it really adds it; remove it from the cart after).
    addToCart: (id) => addToCart({ id: Number(id) || id }),
    test: (name) => parseSpecs(name),
    // Re-alert on everything currently matching and retry the richest request style.
    reset() {
      state.alerted = {}; state.level = 0; delete state.homeStyle; homeStreak = 0;
      for (const k of Object.keys(cartInfo)) delete cartInfo[k];
      save(); tick({ full: true }); homeNow();
    },
    // Shows which request shapes the site accepts right now.
    async probe() {
      const tests = [
        ['same as opening the URL directly', { per_page: 50 }],
        ...VARIANTS.map((v) => [v.name, v.q({})]),
        ['search "rosier"', { per_page: 50, search: 'rosier' }],
        ['smartphones category', { per_page: 50, category: '56631' }],
      ];
      const rows = [];
      for (const [test, q] of tests) {
        // ms: until the whole answer arrived, to compare with BFA.probeHome().
        try {
          const { res, url, via, t0 } = await get(q);
          await res.text();
          rows.push({ test, status: res.status, via, ms: Date.now() - t0, url: url.pathname + url.search });
        } catch (e) {
          rows.push({ test, status: e.name === 'AbortError' ? `no answer in ${SETTINGS.requestTimeoutSec} s` : String(e.message || e), via: 'none', ms: null, url: '' });
        }
      }
      console.table(rows);
      return rows;
    },
    stop() { stopped = true; clearTimeout(timer); timer = null; clearTimeout(homeTimer); homeTimer = null; host?.remove(); host = null; ui = null; },
    // The home page first, so the listings request keeps its gap after it.
    start() { if (!timer) { stopped = false; mount(); homeSchedule(0); schedule(0); } },
    settings: SETTINGS,
  };

  const nextDelay = () => (blockedStreak
    ? Math.min(SETTINGS.maxBackoffMin * 60000, Math.max(intervalMs(), BACKOFF_BASE_SEC * 1000) * 2 ** blockedStreak)
    : intervalMs());
  // Outside watch hours: no requests until the next window opens.
  function sleepUntilWindow() {
    schedule(Math.max(1000, nextWindowStart() - Date.now() + 1000));
    render();
  }
  function schedule(ms, opts = {}) {
    if (stopped) return;
    clearTimeout(timer);
    nextAt = Date.now() + ms;
    timer = setTimeout(async () => {
      if (!windowAt()) { sleepUntilWindow(); return; }
      const started = Date.now();
      try { await tick(opts); } finally {
        if (!stopped) {
          // Paced from start to start; at least 0.25 s between the end of one check and the next.
          let wait = Math.max(250, nextDelay() - (blockedStreak ? 0 : Date.now() - started));
          const w = windowAt();
          // Don't run past the end of watch hours.
          if (w?.end && Date.now() + wait > w.end.getTime()) {
            const after = new Date(w.end.getTime() + 1000);
            wait = windowAt(after) ? after - Date.now() : nextWindowStart(after) - Date.now() + 1000;
          }
          schedule(Math.max(250, wait)); render();
        }
      }
    }, ms);
  }

  // ---------- staying alive over long sessions ----------
  // A frozen tab, a sleeping computer or a lost connection pauses the watcher silently. These
  // checks notice when a scheduled check is overdue and catch up straight away with a full check.
  const fmtDur = (ms) => { const m = Math.round(ms / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
  // A full check can legitimately run for minutes (one request per rule query, each retried
  // through every variant), so only call it stalled well past that worst case.
  const stallMs = () => Math.max(5 * 60000, SETTINGS.requestTimeoutSec * 1000 * VARIANTS.length * 3);
  const overdueMs = () => Math.max(60000, nextDelay() * 3);
  function catchUp(reason) {
    homeCatchUp();
    if (stopped || !timer) return;
    if (running && Date.now() - tickStarted > stallMs()) running = false;   // a check that never finished
    if (running || !nextAt || Date.now() - nextAt < overdueMs()) return;    // on schedule
    if (!windowAt()) { sleepUntilWindow(); return; }                  // woke up outside watch hours
    const gap = Date.now() - lastDone;
    setNote(`Watcher was paused for ${fmtDur(gap)} (${reason}); caught up at ${new Date().toLocaleTimeString()}.`);
    console.info('[BFA watcher]', pausedNote);
    if (status.offline) blockedStreak = 0;
    schedule(0, { full: true });
  }
  // The home-page loop on its own: a read long overdue (a frozen or sleeping tab) runs at once.
  function homeCatchUp() {
    if (stopped || !homeTimer || homeProbing) return;
    if (homeInFlight && Date.now() - homeLastStart > Math.max(60000, SETTINGS.homeTimeoutSec * 4000)) { homeInFlight = 0; homeOut.length = 0; }   // never finished
    if (homeInFlight || !homeNextAt || Date.now() - homeNextAt < Math.max(60000, homeIntervalMs() * 3)) return;
    if (!windowAt()) { homeSleepUntilWindow(); return; }
    homeSchedule(0);
  }
  function maybeReload() {
    // Only as a userscript (Tampermonkey restarts it after the reload), never on cart/checkout,
    // and only if nobody has used this tab for 10 minutes.
    if (typeof GM_info === 'undefined' || !SETTINGS.reloadEveryHours) return;
    if (Date.now() - pageStarted < SETTINGS.reloadEveryHours * 3600000) return;
    if (running || onCartPage || Date.now() - lastInput < 10 * 60000) return;
    // A store page loaded from its own address can't report clicks, so don't reload while it's on screen.
    if (storeStage === 'remote' && prefs.tab === 'store' && !minimized && !document.hidden) return;
    try { sessionStorage.setItem('bfaSelfReload', '1'); } catch {}
    location.reload();
  }
  setInterval(() => { catchUp('timer was delayed: tab frozen or computer asleep'); maybeReload(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { catchUp('tab was in the background'); render(); } tellStoreShown(); });
  document.addEventListener('resume', () => catchUp('Chrome had frozen the tab'));
  addEventListener('pageshow', (e) => { if (e.persisted) catchUp('page was restored from the back/forward cache'); });
  addEventListener('online', () => {
    if (stopped) return;
    if (homeLast?.outcome === 'offline' && !homeInFlight && homeTimer && windowAt()) homeSchedule(0);
    if (status.offline) { blockedStreak = 0; setNote('Connection is back; checking now.', 2); schedule(0, { full: true }); }
  });
  ['pointerdown', 'keydown', 'scroll'].forEach((ev) => addEventListener(ev, () => {
    lastInput = Date.now();
    if (audio?.state === 'suspended') audio.resume().catch(() => {});    // sound was blocked until now
  }, { passive: true }));
  // The checking tab writes matches and the feed; other tabs redraw from them.
  addEventListener('storage', (e) => {
    if (stopped || !e.newValue) return;
    try {
      if (e.key === VIEW) {
        view = { matches: [], feed: [], ...JSON.parse(e.newValue) }; viewJson = e.newValue; sendLive();
        if (!view.feed.length) apiFed = homeStarted = false;    // emptied in another tab: the next checks here start it again too
      }
      else if (e.key === STORE) Object.assign(state.carted, JSON.parse(e.newValue).carted);
      else if (e.key === WATCH_KEY) {
        // A keyword added (or a watch resumed) in another tab: the checking tab searches for it now.
        const had = new Set(rules().map((r) => r.id));
        watching = readWatch();
        if (rules().some((r) => !had.has(r.id))) tick({ full: true });
      } else return;
    } catch { return; }
    render();
  });
  // Esc leaves Big view (a first Esc in a filled search, condition or keyword box clears it instead).
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !ui || !isBig()) return;
    if ([ui.q, ui.condq, ui.kw].some((box) => e.composedPath().includes(box) && box.value)) return;
    setBig(false);
  });

  // Explain gaps from before this page load (tab closed, unloaded by Chrome, computer off).
  (() => {
    let self = false;
    try { self = sessionStorage.getItem('bfaSelfReload') === '1'; sessionStorage.removeItem('bfaSelfReload'); } catch {}
    if (self) return;
    if (document.wasDiscarded) setNote('Chrome had unloaded this tab to save memory, so no checks ran until you came back. Add buyfromauction.in to "Always keep these sites active" in chrome://settings/performance.');
    else if (state.lastCheck && windowAt()) {
      // Only count time inside today's watch hours; nights and mornings are expected gaps.
      const dayStart = (SETTINGS.activeHours || []).length
        ? atMinute(new Date(), Math.min(...SETTINGS.activeHours.map((x) => toMin(x.from)))).getTime() : 0;
      const missed = Date.now() - Math.max(state.lastCheck, dayStart);
      if (missed > Math.max(2 * 60000, intervalMs() * 3))
        setNote(`No checks ran for ${fmtDur(missed)} of today's watch hours before this page opened (tab closed, unloaded, or computer asleep).`);
    }
  })();

  // Opened by "Buy now" (or any add-to-cart link): drop ?add-to-cart= so reloading doesn't add the item again.
  if (onCartPage && readCartPage(document)) { try { stripAddToCart(window); } catch {} }

  try { noteNormalLoad(); } catch {}            // never in the way of starting
  try { window.BFA.start(); } catch (e) { console.error('[BFA watcher] failed to start:', e); return; }
  // Opened by the Clearance finder's "Open the shop tab"? Say hello, so it syncs through this tab and
  // no bookmark is needed. (A message for an address the opener isn't on is simply dropped.)
  if (window.opener) for (const o of FINDER_ORIGINS) tell(window.opener, o, { type: 'hello' });
  setInterval(() => { if (ui) { renderStatus(); renderAlerts(); } }, 1000);     // countdown and alert status
  console.log('%c[BFA watcher] running. Try BFA.matches(), BFA.feed(), BFA.interval(15), BFA.testAlert(), BFA.stop()', 'color:#1E2A44;font-weight:bold');
})();
