---

description: "Task list for the live Browse store: Clearance finder over a live list, kept current from the shop"
---

# Tasks: A Live Browse Store

**Input**: Design documents in `specs/004-live-browse-store/`: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [quickstart.md](quickstart.md), and the contracts: [watcher-link.md](contracts/watcher-link.md), [store-page.md](contracts/store-page.md), [bfa-sync.md](contracts/bfa-sync.md) and [browser-tests.md](contracts/browser-tests.md).

**Prerequisites**: read plan.md's "What changes and what doesn't" first, and **change nothing it doesn't list**. That is the user's standing instruction: only touch the part that needs to change; everything else is working fine.

- Research R1–R13 explain *why*; the tasks say *what*.
- Exact texts are in [contracts/store-page.md](contracts/store-page.md). Copy them, don't paraphrase.

**Tests**: requested (spec Clarifications, 2026-12-10). They run in this order:
1. Node checks for the pure rules.
2. Playwright against a stand-in shop.
3. The real shop, only when the user starts it, in a test profile that is never logged in.

Each story's tests are written before its code and should fail until the code exists.

**Organization**: by user story.
- The runtime work is in three files: `index.html`, `bfa-sync.js` and `flash-sale-capture.js`. Tasks that touch the same file run one after another.
- [P] marks work in a *different* file with no unfinished dependency.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (a different file, no dependency on an unfinished task).
- **[Story]**: US1–US5 from spec.md.
- Paths are relative to the repository root, `/Users/58105/web/auction-sale/auction-sale/`.

## Path Conventions

- **Runtime**: `index.html` (the inline script and its CSS), `bfa-sync.js` and `flash-sale-capture.js`, all at the root.
  - Each task names the functions to change.
  - Line numbers are hints, taken from branch `002-home-read-timeout` (a94d818). `index.html` and `bfa-sync.js` are the same on `main`.
- **Tests**:
  - `tests/live-list.test.js`: plain Node, no packages.
  - `tests/browser/`: Playwright, development-only, with its own `package.json`.
- **Don't change**:
  - `data.json`, `tests/slow-shop.js`, `tests/read-home-page.test.js`, `tests/keywords.test.js` or `tests/fixtures/`;
  - anything in plan.md's "Not touched" list;
  - the watcher's internal `const VERSION = '2.1.0'`. Changing it resets the saved request styles.
- **Names of the new things in `index.html`**: they all start with `live` (`liveOn`, `liveFullRead`, …), except `fits()`, `replaceCard()`, `onScreen()` and the `LIVE` settings object.
- **Commits**: don't commit or push unless the user asks.

---

## Phase 1: Setup

**Purpose**: the right branch, a baseline, the one measurement that sets the re-read time, and the test tooling.

- [X] T001 Settle which copy to build on, and record the choice under R13 in `specs/004-live-browse-store/research.md`.
  - **Ask the user**:
    - (a) a new branch `004-live-browse-store` from `002-home-read-timeout`, which is recommended because 002 isn't merged yet; or
    - (b) wait until 002 is merged and branch from `main`.
  - **Then**: `git switch -c 004-live-browse-store 002-home-read-timeout`, or the `main` form.
  - **Uncommitted and untracked files stay as they are**: the change to `specs/002-home-read-timeout/research.md`, plus `specs/003-…/`, `specs/004-…/`, `.specify/` and `.claude/`. Don't commit them as part of this feature.
- [X] T002 Record the baseline on the new branch, before changing anything, in `specs/004-live-browse-store/research.md`.
  - Run `node tests/read-home-page.test.js`, `node tests/keywords.test.js`, `node -e "require('./flash-sale-capture.js')"` and `node -e "require('./bfa-sync.js')"`.
  - The first two must print `all checks passed`; the last two must print no error.
  - Note the result under "Validation notes" in `specs/004-live-browse-store/research.md`.
  - If any of them fails, stop and tell the user: the failure doesn't come from this feature.
- [ ] T003 M1: have the user measure today's whole-list read (quickstart step 0, research R11), and record the numbers under "Validation notes" in `specs/004-live-browse-store/research.md`.
  - This is done **by the user, by hand, in their everyday Chrome, with today's code**. Ask them to run it once off-peak and once in a busy period. It can run alongside Phase 2.
  - Record:
    - the number of `wp-json` requests;
    - the minutes from click to done;
    - any 403, 429 or 503 answers;
    - the listings in stock.
  - **Decision**: if the read without date batches would need more than 150 requests, or any refusal appeared, the re-read time is **60** minutes; otherwise **30**. Write the decision there. T017 uses it as `LIVE.fullEveryMin`.
- [X] T004 [P] Add three lines to `.gitignore`, under a comment `# Browser tests (Playwright)`:

  ```text
  tests/browser/.profile/
  tests/browser/test-results/
  tests/browser/playwright-report/
  ```

  `node_modules/` is already ignored.
- [X] T005 [P] Create `tests/browser/package.json` and install Playwright.
  - **The file**: `{ "name": "bfa-browser-tests", "private": true, "scripts": { "test": "playwright test --project=stand-in --grep-invert @long", "test:all": "playwright test --project=stand-in", "test:real": "playwright test --project=real-shop" } }`.
  - **Install**: in `tests/browser/`, run `npm install --save-dev @playwright/test`. Keep the resulting `package-lock.json`.
  - **Don't** run `npx playwright install`. The tests use the installed Google Chrome.
  - Nothing goes into the repo root.
- [X] T006 [P] Create `tests/browser/playwright.config.js` (CommonJS, `require('@playwright/test')`).
  - **Shared**: `use: { channel: 'chrome' }`, `timeout: 120000`, `reporter: [['list'], ['html', { open: 'never' }]]`.
  - **Project `stand-in`**:
    - `testMatch: /live-store\.spec\.js/`, `use: { channel: 'chrome', headless: true, viewport: { width: 1400, height: 900 } }`;
    - `fullyParallel: false` and `workers: 2`: tests are independent, each with a fresh context;
    - `retries: 0`.
  - **Project `real-shop`**:
    - `testMatch: /real-shop\.spec\.js/`, `use: { channel: 'chrome', headless: false }`, `workers: 1`, `retries: 0`;
    - `timeout: 45 * 60000`.

**Checkpoint**: the branch exists, the baseline is green, M1 is recorded (or under way with the user), and `cd tests/browser && npx playwright --version` prints a version.

---

## Phase 2: Foundational (blocking prerequisites)

**Purpose**: the parts that every story needs:
- the pure rules and the read option in `bfa-sync.js`;
- the watcher's polite queue and `shown` signal;
- the page's storage format, its link to the watcher, the live skeleton, Sold out and in-place editing;
- the stand-in shop and test helpers.

**⚠️ CRITICAL**: no user story starts before this phase is done. The watcher's queue (T011) must exist before the page sends any live read, because it is what keeps the store polite (FR-010).

### Pure rules (`bfa-sync.js`)

- [X] T007 [P] Write `tests/live-list.test.js`, in the style of `tests/keywords.test.js`: plain Node, `require('../bfa-sync.js')`, a small `check(name, cond)` helper, and `all checks passed` printed at the end, with exit code 1 on any failure. Cover every rule in [contracts/bfa-sync.md](contracts/bfa-sync.md):
  - **`newer`**: news at 100 vs `ck` 50 is newer; 50 vs 100 isn't; a unit without `ck` is older than any news.
  - **`fromRows`**:
    - a new link goes to `added`;
    - a price change with a newer `at` goes to `priced`, an older one is ignored;
    - a unit with `inStock: false` that reappears in a newer row goes to `back`, in an older row it is ignored;
    - a row priced 40 or 160000 is ignored, because the range is ₹50–₹1,59,300;
    - a row's own `at` wins over the argument.
  - **`fromGone`**: an entry newer than the unit's `ck` gives its link; an older one doesn't.
  - **`byIdAnswer`**:
    - asking for [1, 2, 3] and getting [1 in stock at minor 129900 with currency_minor_unit 2, 2 out of stock] gives `ok: true`, `inStock` {1: {s: 1299, r: …}}, and `sold` [2, 3];
    - an answer that also holds ID 9 gives `ok: false` and no sold;
    - `r` is never below `s`.
  - **`afterFullRead`**:
    - a unit missing from the read with an ID, `ck` older than the start, goes to `confirm`;
    - one without an ID goes to `drop` by link;
    - one checked after the start goes to neither;
    - `confirm` holds at most 1,000.
  - **`backoffMs`**:
    - streak 0 is 10000;
    - streak 3 is 80000;
    - streak 20 is 1800000, the cap;
    - with a watcher `until` 120000 ms ahead and streak 0, it is 120000;
    - never below 0.
  - **`visit`**:
    - no record gives cutoff = now;
    - `seen` 5 min ago keeps the visit, with `seen` updated;
    - `seen` 11 min ago starts a new one, with cutoff = the old `seen`.
  - **`run({ knownDates })`**: a fake `fetch` that records URLs, a catalogue of 3 products and dates known for 2 of them. Expect exactly one `/wp/v2/product` request, with `include=<the third id>`, and all three rows carrying dates.
- [X] T008 Add `live` to the API object in `bfa-sync.js` (near line 228: `const api = { run, toCSV, defaults: DEFAULTS, version: "1.1" }`), with the seven functions of [contracts/bfa-sync.md](contracts/bfa-sync.md).
  - **Pure**: no DOM, no `fetch` and no clock reads. `now` and `at` are always arguments.
  - **Constants, verbatim**:
    - price range `min 50`, `max 159300`;
    - `backoffMs = max(min(1800000, 10000 × 2^streak), watcherUntil − now, 0)`;
    - confirm cap `1000`;
    - new visit when `now − record.seen > 600000`.
  - **In `byIdAnswer`**:
    - price `s = Math.round(prices.price / 10 ** (prices.currency_minor_unit ?? 2))`, and the same for `r` from `regular_price`, then `r = Math.max(r, s)`;
    - "in stock" means `is_in_stock && is_purchasable`.
  - Set `version: "1.2"`.
- [X] T009 In `bfa-sync.js` `run()`, at the publish-date step (lines 181–201), add the optional `o.knownDates` (`Map<number, string>`).
  - Build `batches` only from IDs **not** in the map.
  - When building rows, use `published.get(id) || (o.knownDates && o.knownDates.get(id)) || ""`.
  - Without `knownDates`, the requests and the result must be exactly as before.
  - Change nothing else in `run()`, `getJSON()`, `pool()`, `toCSV()` or `bridge()`.
- [X] T010 Run `node tests/live-list.test.js`, which must print `all checks passed`, and the two existing Node tests, which must be unchanged. Fix `bfa-sync.js` until they pass. Don't weaken the tests.

### Watcher (`flash-sale-capture.js`)

- [X] T011 Put the store's requests into a polite one-lane queue ([contracts/watcher-link.md](contracts/watcher-link.md), research R2, data-model §7).
  - **Where**: `proxyFetch()` (1641–1657), with the new code next to it in the "Clearance finder link" section.
  - **Keep** `proxyFetch`'s URL check (`PROXY_PATH`, host) and its reply shape as they are. After the check passes, push `{ w, origin, id: d.id, url }` onto a new `storeQueue` instead of fetching at once.
  - **Queue full**: if `storeQueue.length >= 300`, reply `{ status: 0, error: 'busy' }` at once.
  - **New `storeNext()`**, run after each push and on a 250 ms timer while the queue isn't empty:
    1. If `stopped`, or `storeBusy`, do nothing.
    2. Drop queued entries whose window is `closed`.
    3. **If `blockedStreak > 0`**: answer **every** queued entry with `{ type: 'fetched', id, status: 0, paused: true, until: nextAt || Date.now() + nextDelay() }`, and empty the queue.
    4. **Otherwise wait** (try again on the timer) while any of these holds:
       - `running`;
       - `Date.now() - lastReq < SETTINGS.requestGapMs`;
       - `nextAt && nextAt - Date.now() <= 2000`.
    5. **Then** take the first entry. Set `storeBusy = true`. Do today's fetch (`fetchT(new URL(url.pathname + url.search, location.origin), FETCH_OPTS)`) and reply exactly as today. Then `storeBusy = false` and call `storeNext()`.
  - **Never** assign `lastReq` here.
  - **Declarations**: `let storeQueue = [], storeBusy = false, storeTimer = null;`
- [X] T012 Add `cancel` and `shown` to the watcher ([contracts/watcher-link.md](contracts/watcher-link.md), research R7).
  - **`cancel`**: in the message listener (1659–1668), on `d.type === 'cancel'`, remove the queued entry with that `id` from the same window, and send no answer.
  - **New `tellStoreShown()`**:
    - `on = !!ui?.store && !ui.store.hidden && !minimized && document.visibilityState === 'visible'`;
    - if `storeFrame?.contentWindow` exists and `on !== storeShown`, post `shown { on }` with `tell(storeFrame.contentWindow, origin, …)`, where `origin` is the origin recorded for that window in `finders`; then set `storeShown = on`;
    - declare `let storeShown = null;`.
  - **Call it**:
    - at the end of `showTab()` (2321–2334);
    - at the end of `setMin()` (2314–2320);
    - inside the existing `visibilitychange` listener (2957), adding the call without changing what it already does;
    - in the message listener right after replying to a `hello` from the store frame. Set `storeShown = null` first, so the value is always sent once.
- [X] T013 In `flash-sale-capture.js` line 4, change `// @version      2.9.1` to `// @version      2.10.0`. In the `@description` (line 5), replace "A Browse store tab shows the Clearance finder page, synced straight from the shop." with "A Browse store tab shows the Clearance finder page, kept live from the shop." Do **not** change `const VERSION = '2.1.0'`.
- [X] T014 Run `node -e "require('./flash-sale-capture.js')"`, `node tests/read-home-page.test.js` and `node tests/keywords.test.js`. All must pass, as in T002. Read `git diff -- flash-sale-capture.js`: only `@version` and `@description`, `proxyFetch()` with the queue, the message listener, `showTab()`, `setMin()` and the `visibilitychange` line changed. Revert anything else.

### Page plumbing (`index.html`)

- [X] T015 Extend the stored list and keep IDs ([data-model §1–2](data-model.md)).
  - **`pack`** (line 510): append three trailing fields to each row:
    - field 12, `ids`: `x.ids && x.ids.some(Boolean) ? x.ids : 0`;
    - field 13, `fs`: `x.fs || 0`;
    - field 14, `ck`: `x.ck || 0`.
  - **`unpack`** (line 511): read them back. A missing field 12 gives `ids` of all `0` (one per link in `us`); missing 13 or 14 give `0`. Old stored lists must still load.
  - **`cleanSyncRows()`** (949–955): keep `id` (`Number(r.id)` when it is a safe positive integer, else `0`).
  - **`groupSyncRows()`**: carry `ids` parallel to `us`, `[x.id]` for a new group, and push alongside `us` when grouping.
  - Nothing else in Sync, CSV import or `mergeDelta` changes. Groups built there simply have `ids` of `0`.
- [X] T016 Extend the page's side of the watcher link ([contracts/watcher-link.md](contracts/watcher-link.md)).
  - **`watchFetch(url, opts)`** (1016–1030):
    - **(a) `opts.waitShown`**: before posting, wait until `onScreen()` is true, re-checking on the `live-shown` event and every 1 s. Respect `opts.signal` while waiting. Start the 60 s timer only after posting.
    - **(b) A `paused` answer**: reject with `Object.assign(new TypeError('paused'), { paused: true, until: Number(d.until) || 0 })`.
    - **(c) On abort**: post `{ source: 'bfa-finder', v: 1, type: 'cancel', id }` to `WATCH.win`.
  - **Message listener** (1004–1015): on `d.type === 'shown'`, set `WATCH.shown = !!d.on` and `dispatchEvent(new Event('live-shown'))`.
  - **New `onScreen()`**: `document.visibilityState === 'visible' && WATCH.shown !== false`. Also dispatch `live-shown` on the page's own `visibilitychange`.
  - Add `shown: null` to the `WATCH` object.
- [X] T017 Add the new section `/* ---------- Live list ---------- */` to `index.html`, just before the start-up block (line 1072), with the skeleton only.
  - **`const LIVE`**, with these values verbatim:

    ```js
    { fullEveryMin: 30 /* or 60 from T003 */, staleUpdatingMs: 2*3600e3, dwellMs: 2000, freshMs: 120000, openFreshMs: 60000,
      checksPerMin: 6, checkBurst: 2, idsPerCheck: 50, confirmMax: 1000, leaseMs: 60000, leaseRenewMs: 20000,
      visitGapMs: 600000, visitBeatMs: 60000, saveEveryMs: 30000, topPx: 200, watcherGoneMs: 150000 }
    ```

  - **`live` state object** ([data-model §3](data-model.md)): `{ mode: 'off', reason: '', fullAt: 0, lastNews: 0, reading: null, backoff: { streak: 0, until: 0 }, readCtl: null }`.
  - **`liveFilesOK()`**: `!!(window.BFASync && BFASync.live && Number(BFASync.version) >= 1.2)`.
  - **`liveOn()`**: `liveFilesOK() && watchOn()`.
  - **`liveSetMode(mode, reason)`**: sets the two fields, then calls `setSub()`, `syncInfo()` and `liveInfo()`.
  - **`liveStart()`**:
    - read `SRC.fullAt` into `live.fullAt`;
    - if `!liveFilesOK()` and the watcher is connected: `liveSetMode('notlive', 'files')`;
    - if `liveOn()`: mode `updating` when `!live.fullAt || Date.now() - live.fullAt > LIVE.staleUpdatingMs`, else `live`;
    - otherwise stay `off`.
  - **Call `liveStart()`** at the end of the start-up block, after `booted=true`, and whenever the watcher first connects: the `if(was)return;` branch of the message listener, after `syncInfo();setSub();`.
  - No reading yet.
- [X] T018 Make "Sold out" work across the page ([contracts/store-page.md](contracts/store-page.md) "Cards", research R6).
  - **`fits(x)`**: split out of `filtered()` (598–602), with the same conditions plus `!x.sold`. `filtered()` becomes `items.filter(fits)`.
  - **Skip `x.sold` in the counts and lists**:
    - `buildCats()` (550);
    - `buildPhotoOpts()` (559);
    - every count in `buildFilters()` (567–579);
    - `buildBrandOpts()` (580);
    - `buildRail()` (657);
    - `similar()` (787).

    Use a local `const L=items.filter(x=>!x.sold)` where they count over `items`.
  - **`render()`** (632–645): at the start, if any `items[i].sold`, remove those groups from `items` and set `x.i = index` for the rest, before calling `filtered()`.
  - **`cardHTML()`** (619–631): add class `sold` to `article.card` when `x.sold`, and put the badge `<span class="b sold">Sold out</span>` first in `.bd`.
  - **CSS**, next to `.b.flag` (line 171):
    - `.b.sold{background:var(--ink);color:var(--surface)}`;
    - `.card.sold .ph img,.card.sold .ph .noimg{opacity:.45;filter:grayscale(1)}`.
- [X] T019 Add the in-place editing helpers in the Live section of `index.html` (research R6, data-model §1). These are the only ways live changes touch `items`.
  - **`liveIndex()`**: rebuilds `byUrl` (link → group) and `byId` (id → link) from `items`. Call it after any change that adds or moves links.
  - **`liveUnits()`**: returns the unit map for `BFASync.live`, link → `{ id, u, t, s, r, img, pub, ck, inStock: true }`, built from the groups. It also includes every entry of `liveGone`, a new `Map`, link → `{ id, u, ck: <time it left>, inStock: false }`. Drop entries older than 24 h.
  - **`liveDerive(x)`**: per group, the same derived fields `finish()` sets:
    - `n`, `disc`, `save`, `lt`, `mk`/`gap` from `ENR`, and `isNew` against the current `NEWCUT`;
    - `x.f = COND.test(x.t)`, and `x.c` and `x.e` from `enrichRaw` for new groups.

    Don't change `finish()`.
  - **`liveRange()`**: recompute `MIND`, `MAXD` and `NEWCUT` as `finish()` does, then each group's `isNew`.
  - **`replaceCard(x)`**: if `#grid article.card[data-i="${x.i}"]` exists, replace its `outerHTML` with `cardHTML(x)`.
  - **`liveAdd(rows, at)`**, rows as `{ id, t, s, r, u, img, pub }`:
    - **Same title and price** (`gkey`) as an existing group, sold or not: push the link and the ID, then `fs = Date.now()`, `ck = at`, `sold = false`.
    - **Otherwise**: push a new group onto `items`, with `i = items.length`, `fs = Date.now()`, `ck = at`, `upd` from the visit rule (T034; `false` until then). Pass it through `enrichRaw` and `liveDerive`.
    - Remove the link from `liveGone`. Return the new or changed groups.
  - **`livePrice(u, s, r, at)`**:
    - one-link group: set `s`, `r` and `ck`, then `liveDerive` and `replaceCard`;
    - multi-link group: remove the link and its ID from the group, then `liveDerive` and `replaceCard` on the old group, and `liveAdd` it at the new price, keeping the old `fs`.
  - **`liveSold(links, at)`**:
    - remove each link and its ID from its group, and put it into `liveGone` with `at`;
    - set the group's `ck = max(ck, at)`;
    - if the group has no links left, set `x.sold = true`;
    - then `liveDerive` and `replaceCard`.
  - **`liveChecked(links, at)`**: set `ck = max(ck, at)` on their groups.
  - **After any batch**, call `liveIndex()`, `liveCounts()` (T033 fills it in; for now a stub), and `liveSave()`:
    - `liveSave()` is debounced to once every `LIVE.saveEveryMs` (30 s), and also runs on `visibilitychange` to hidden;
    - it calls the existing `save()` with `SRC` set to `{ ...SRC, kind: 'live', fullAt: live.fullAt }`.

### Test harness (`tests/browser/`)

- [X] T020 [P] Create `tests/browser/shop-stand-in.js` (plain Node, CommonJS), exporting `createShop({ rows })` ([contracts/browser-tests.md](contracts/browser-tests.md), "Stand-in shop").
  - **Catalogue**:
    - read `../../data.json`; take the first `rows` rows (default `'all'`);
    - each **unit** is one listing: the row's slug, plus each slug in field 10 (`ex`);
    - IDs from 1000001 upwards, in that order;
    - `name` = title, `permalink` = `https://buyfromauction.in/product/<slug>`;
    - `prices` in minor units: `price` and `sale_price` = s×100, `regular_price` = r×100, `currency_minor_unit: 2`;
    - `images: [{ src, thumbnail }]` from `https://buyfromauction.in/wp-content/uploads/<img>` (none when the row has no image);
    - `is_in_stock: true`, `is_purchasable: true`, `categories: []`, `attributes: []`;
    - `date` = the row's `pub` + `T10:00:00`.
  - **`handle({ method, url, headers })`** returns `{ status, headers, body }`:
    - **`GET /`**: a minimal home page with **no products**: `<!DOCTYPE html><html><head><title>BuyFromAuction</title></head><body class="home page">BuyFromAuction</body></html>`. Real fixtures carry product IDs outside the catalogue.
    - **`/wp-json/wc/store/v1/products`**:
      - honour `stock_status` or `stock_status[]` (`instock`), `min_price`/`max_price` (minor units), `include` (comma-separated), `search` (case-insensitive in the name), `before`/`after` (ISO, against `date`), `orderby` `id` or `date` with `order`, `per_page` (default 10, cap 100) and `page`;
      - send `x-wp-total` and `x-wp-totalpages`;
      - an out-of-range page gives 400 `{"code":"rest_post_invalid_page_number"}`;
      - **ignore `_fields`** and always send the full shape.
    - **`/wp-json/wp/v2/product?include=…`**: `[{ id, date_gmt }]`.
    - **`/product/<slug>`**: `<html><body><p class="stock">In stock</p></body></html>`, or `Out of stock`.
    - **`/wp-content/uploads/**`**: a 1×1 GIF.
    - **Anything else**: 404.
  - **Controls**:
    - `sell(id)`;
    - `add(n, { price = 999, title })`: new IDs, `date` now, returns the IDs;
    - `reprice(id, s)`;
    - `refuse({ status, count, ms, kinds })`: answers with that status for the next `count` requests, or for `ms`, of the given kinds (all kinds by default);
    - `challenge(on)`: 403 with `<title>Just a moment...</title>` and `/cdn-cgi/challenge-platform/` in the body;
    - `slow(ms, kinds)`;
    - `shiftDuringRead(pageNo)`: while a `full-read` is running, sells the first listing of that page just before that page is requested;
    - `inStockCount({ min = 50, max = 159300 })`;
    - `log()` and `resetLog()`.
  - **Every request** is logged as `{ at: Date.now(), kind, url, status }`, with `kind` as in the contract's table:
    - `home`, `newest`, `watch-byid`, `full-read`, `dates`, `store-check`, `other`;
    - `store-check` is recognised by `include=` together with `_fields=id,prices,is_in_stock,is_purchasable`;
    - `full-read` is recognised by `orderby=id` with `min_price`, or by the first `per_page=1&_fields=prices` request of a read.
- [X] T021 [P] Create `tests/browser/helpers.js` (CommonJS).
  - **`setup(context, shop, { dataRows, bfaSyncFrom, indexFrom })`**:
    - routes `https://buyfromauction.in/**` and `https://www.buyfromauction.in/**` to `shop.handle`;
    - routes `https://shubham1210.github.io/auction-sale/**`:
      - `index.html` (for `/` and `/index.html`) from the repo, or from `git show main:index.html` when `indexFrom: 'main'`;
      - `bfa-sync.js` from the repo, or from `git show main:bfa-sync.js` when `bfaSyncFrom: 'main'`;
      - `data.json` from the repo, cut to the first `dataRows` rows when given;
    - aborts every other request and records it in `blocked`.
  - **`startWatcher(page)`**:
    - `await page.goto('https://buyfromauction.in/')`;
    - `await page.evaluate(src)` with the text of `../../flash-sale-capture.js`, as a console paste does;
    - wait for `#bfa-w`.
  - **`openStore(page)`**: click `#bfa-w [data-tab="store"]`, then wait for `iframe.store-frame` and for its page's `#grid .card`. Return the `Frame`: the frame whose URL is `about:srcdoc` or starts with `https://shubham1210.github.io/`.
  - **`header(frame)`**: the text of `#sub`.
  - **`waitLive(frame, ms)`**: waits for `#sub` to start with `Live from BuyFromAuction`.
  - **`storeLinks(frame)`**: `frame.evaluate(() => items.filter(x => !x.sold).flatMap(x => x.us))`.
  - **`cardTops(frame)`**: the `getBoundingClientRect().top` of the first 12 visible cards, keyed by `data-i`.
  - **`hideStoreBy(page, how)`**, with `how` one of:
    - `'tab'`: click Matches;
    - `'panel'`: click Hide;
    - `'browser'`: override `document.visibilityState` to `'hidden'` in the page and the store frame, and dispatch `visibilitychange` in both. This is test-only, from the outside, with no hooks in the code.
  - **`afterEach` check**: `expect(blocked).toEqual([])`, which proves no real address was reached.
- [X] T022 Create `tests/browser/live-store.spec.js` with one first test, `T0 harness`:
  - `createShop({ rows: 400 })`, then `setup` with `dataRows: 400`, then `startWatcher`, then `openStore`;
  - the store frame shows cards;
  - `blocked` is empty;
  - the stand-in's log has at least one `home` and one `newest` request.

  Run `cd tests/browser && npx playwright test -g "T0"`. It must pass **on the code as it is now**, before the user-story work. Fix only the harness if it fails.

**Checkpoint**: Node tests green; the watcher queues store requests and sends `shown`; the page has the live skeleton, Sold out and in-place helpers but doesn't read yet; T0 passes.

---

## Phase 3: User Story 1 - Open Browse store and see what is in stock now (Priority: P1) 🎯 MVP

**Goal**: opening Browse store shows the kept list at once, says how fresh it is, and brings it up to date with a whole-list read. Removals happen only on the shop's word, and every filter works as today.

**Independent Test**: start from a day-old list, open Browse store and press nothing. Within 5 minutes the in-stock count matches the shop's, sold listings are gone and new ones are in. Every filter and sort works.

### Tests for User Story 1

- [X] T023 [P] [US1] In `tests/browser/live-store.spec.js`, write T1, T2, T3, T19, T20 and T23 exactly as described in [contracts/browser-tests.md](contracts/browser-tests.md). Use `createShop({ rows: 400 })` with `dataRows: 400`, except T2, which uses all rows. Specifics:
  - **T1**: open the store, wait for `Live`, reload, start the watcher again, and time from the Browse store click to the first `#grid .card`: **2000 ms or less**.
  - **T2**: first visit. Before opening, `sell()` 5 listings and `add(3)`. Expect `#sub` to start with `Updating from BuyFromAuction`, then `Live`. After that, the sum of `n` over groups that aren't sold equals `shop.inStockCount()`; the 5 sold links are absent; the 3 new links are present.
  - **T3**: open `https://shubham1210.github.io/auction-sale/` twice, in two pages, one with `indexFrom: 'main'`, both standalone with no watcher. For each combination below, expect equal `#count` text and the same first 48 card titles:
    - each sort;
    - each category;
    - each discount tier;
    - each price preset;
    - the date preset "Last 7 days";
    - Brand, Photo, Market-checked, Several units, and Hide condition note;
    - search `"steel"`.
  - **T19**: first read to completion, so IDs are known. Then `shiftDuringRead(3)`, and `page.clock.fastForward('31:00')` to trigger a re-read. After it, the skipped listing is still in `storeLinks`, and the listing really sold shows `Sold out`.
  - **T20**: during the first read, `refuse({ status: 403, count: 1 })` after page 2. Nothing is removed (`storeLinks` is unchanged from before the read), and `#sub` starts with `Not live: the shop is refusing requests`.
  - **T23**: `bfaSyncFrom: 'main'`. `#sub` starts with `Not live: this page's files are out of step`. Clicking Sync, then Full refresh, runs today's sync and ends with today's "Full refresh done" toast.
  - Use `page.clock.install()` before `goto` in T19.

  Run them. They should fail now.

### Implementation for User Story 1

- [X] T024 [US1] Add `liveFullRead({ byUser })` in the Live section of `index.html` (research R3).
  - **Only when** `liveOn()`, nothing is reading, and `Date.now() >= live.backoff.until`. The lease comes in T044; until then, always proceed.
  - **Start**:
    - `live.reading = { done: 0, total: 1, startedAt: Date.now() }`;
    - `live.readCtl = new AbortController()`;
    - mode `updating` if there's no `fullAt` or it is older than `LIVE.staleUpdatingMs`, otherwise stay `live`.
  - **The read**:

    ```js
    BFASync.run({ origin: SHOP.origin, minPrice: SHOP.minPrice, maxPrice: SHOP.maxPrice,
      fetch: (u, o) => liveFetch(u, { ...o, waitShown: true }), signal: live.readCtl.signal,
      concurrency: 1, retries: 0, timeoutMs: 600000, knownDates, onProgress })
    ```

    - `knownDates` maps every known ID to its group's `pub`;
    - `onProgress` updates `live.reading` and calls `setSub()`;
    - `liveFetch` is a thin wrapper around `watchFetch` for now; T042 adds the refusal handling.
  - **On success**, pass the rows through `cleanSyncRows`, then:
    1. **IDs**: for each row whose link is in `byUrl`, set the group's `ids` entry.
    2. **Rows**: `BFASync.live.fromRows(liveUnits(), rows, startedAt)`. Apply `added` with `liveAdd`, `priced` with `livePrice`, and `back` with `liveAdd`.
    3. **Checked**: `liveChecked(all links in rows, startedAt)`.
    4. **Missing**: `BFASync.live.afterFullRead(liveUnits(), new Set(row ids), startedAt)`, then confirmation (T025).
    5. **Finish**:
       - `live.fullAt = startedAt`, `live.lastNews = Date.now()`;
       - `liveRange()`, `liveSave()` at once (not debounced);
       - `live.reading = null`, mode `live`;
       - reset `live.backoff.streak = 0`;
       - if `byUser`, show the toast from the contract: `Whole shop re-read: N in stock, N new, N sold, N repriced.`
  - **On failure**: apply **nothing** (FR-011), set `live.reading = null`, and let T042's classification set the mode. Until T042, set `notlive` with reason `refused` when `e.status` is 403, 429 or 503, else `offline`.
- [X] T025 [US1] Confirm absences before removing them (research R4), as the last step of a successful `liveFullRead`, in `index.html`.
  - **No-ID absences**: `liveSold(drop, startedAt)`. The group shows Sold out, then leaves at the next redraw.
  - **Absences with an ID**: confirm in batches of `LIVE.idsPerCheck` (50), at most `LIVE.confirmMax` (1,000), one batch at a time:
    - request `${SHOP.origin}/wp-json/wc/store/v1/products?include=${ids}&per_page=${ids.length}&stock_status=instock&_fields=id,prices,is_in_stock,is_purchasable` through `liveFetch(url, { waitShown: true })`;
    - read the answer with `BFASync.live.byIdAnswer(ids, json, Date.now())`.
  - **Applying an answer**:
    - **`ok`**: `liveSold` the links of `sold`; `livePrice` or `liveChecked` the ones in `inStock`.
    - **Not `ok`**: change nothing for that batch.
  - **A failed batch**: stop confirming. The remaining ones stay as they are until the next read.
- [X] T026 [US1] Schedule the whole-list read and save the list, in `index.html`.
  - **Due check**, a `setInterval` of 30 s started by `liveStart()`: if `liveOn() && onScreen() && !live.reading && Date.now() >= live.backoff.until && (!live.fullAt || Date.now() - live.fullAt > LIVE.fullEveryMin * 60000)`, call `liveFullRead({ byUser: false })`.
  - **Also run the due check**: once at the end of `liveStart()`, and on the `live-shown` event.
  - **Off screen**: the read pauses by itself, through `waitShown`. If it stays paused more than 10 minutes, `run()`'s `timeoutMs` makes it fail, which is fine. Don't abort it yourself.
  - **On page unload**: abort `live.readCtl` if set.
- [X] T027 [US1] Show the live state in the header and footer of `index.html`, with the texts of [contracts/store-page.md](contracts/store-page.md) "Header line" and "Footer", exactly.
  - **`setSub()`** (532–534): when `live.mode !== 'off'`, build the text from the contract's table.
    - "checked N ago" uses `live.lastNews`, formatted as `N s`, `N min` or `N h`.
    - The list's time uses `fmtDT`, or `the built-in list of 23 Oct` when `SRC.kind === 'builtin'`.
    - Keep today's ` · Deal watcher connected` suffix only in `off` mode.
    - When `off`, behaviour is exactly as today.
  - **Footer** (line 367): give the first `<p>` `id="srcNote"`. Store its original HTML once. In `setSub()`, put the contract's live paragraph there in `live` or `updating` mode, and restore the original otherwise.
  - **Ticking**: while not `off`, call `setSub()` every 5 s from the Live section, so "N ago" moves.
- [X] T028 [US1] Change the Sync panel while live, in `index.html` ([contracts/store-page.md](contracts/store-page.md), "Sync panel"; FR-013).
  - **`syncInfo()`** (908–914): when `live.mode` is `live` or `updating`:
    - set `#syncInfo` to `Live: the list keeps itself up to date with the shop. Last full read <fmtDT(fullAt)>.`, or `No full read yet.` when there's no `fullAt`;
    - set `#syncFull`'s text to `Re-read the whole shop now`;
    - hide `#syncNew`.

    Otherwise restore today's texts and visibility.
  - **`startSync(mode)`** (919): at the very start, if `live.mode` is `live` or `updating` and `mode === 'full'`, call `liveFullRead({ byUser: true })` and return. Show progress in `#syncProg`/`#syncBar` from `onProgress`.
  - **`#syncCancel`** aborts `live.readCtl` while a live read runs.
  - Manual Sync when not live is unchanged.
- [X] T029 [US1] Run `node tests/live-list.test.js`, then `cd tests/browser && npx playwright test -g "T0|T1|T2|T3|T19|T20|T23"`. All must pass. Fix `index.html` (not the tests, unless a test contradicts the contract) until they do.

**Checkpoint**: US1 works on its own. The store opens at once, goes live after a read, re-reads every 30 (or 60) minutes while on screen, removes only on the shop's word, and every filter matches today's page.

---

## Phase 4: User Story 2 - New listings, price changes and sell-outs arrive while browsing (Priority: P1)

**Goal**: everything the watcher sees reaches the store within 5 s with no click, without moving what the user is looking at. Arrivals since the last visit are marked.

**Independent Test**: keep the store open on Newest first for 30 minutes of a busy period. Every new listing in New listings that fits the filters appears in the store within 5 s.

### Tests for User Story 2

- [X] T030 [P] [US2] In `tests/browser/live-store.spec.js`, write T4–T8 and T22 as in [contracts/browser-tests.md](contracts/browser-tests.md). Use `rows: 400`, and call `page.evaluate(() => BFA.interval(2))` after `startWatcher` so checks run every 2 s. Specifics:
  - **T4**: Newest first, at the top. `add(1)`. Record when `BFA.feed()` first holds the ID, and when the store's first card is that listing. The gap must be **5000 ms or less**.
  - **T5**: scroll the store 1,500 px down and record `cardTops`. `add(3)`. Within 5 s the bar shows `3 new listings fit your filters`, and `cardTops` is unchanged within 1 px. **Show them** puts the 3 at the top.
  - **T6**: the watcher reports a sell-out only for listings it checks by ID, so:
    - add a keyword watch matching a listing on screen: type its title's first word into the panel's keyword box and press Watch;
    - `sell()` it, and click **Check now** in the panel;
    - within 5 s of the next `live` snapshot, its card shows `Sold out` in the same place;
    - after changing the sort, it is gone.
  - **T7**: `add(1, { price: 1499 })`, wait until it is in the store, then `reprice(id, 1299)`. Within 5 s, the card and the open detail panel show ₹1,299, and the Biggest discount sort places it by the new discount.
  - **T8**: the category button counts and the Discount, Photo and Brand counts change by the right amounts after `add` and `sell`.
  - **T22**: `page.clock.install()`. Open the store, then `hideStoreBy('tab')`. Advance 15 min, `add(2)`, and show the store again. Only those 2 show `New since last visit`, and the filter `New since your last visit` counts 2.

  Run them. They should fail now.

### Implementation for User Story 2

- [X] T031 [US2] Apply the watcher's snapshots while live (research R6, FR-003), in the message listener (1004–1015) of `index.html`.
  - **When `live.mode !== 'off'`** and a `live` message arrives, call `liveSnapshot(rows, gone)` in the Live section instead of `liveInfo()`'s banner path. Still store `WATCH.snap` as today.
  - **`liveSnapshot`**:
    - keep only rows whose `at` is newer than `live.snapAt`, the latest `at` already applied;
    - `const u = liveUnits()`;
    - `BFASync.live.fromRows(u, rows, 0)`: apply `added`/`back` with `liveAdd` (using each row's `pub` for now), and `priced` with `livePrice`;
    - then `BFASync.live.fromGone(u, gone)`, and `liveSold` those links;
    - set `live.snapAt` and `live.lastNews = Date.now()`.
  - **Publish dates for added rows**: request them in the background with a new `liveFetchDates(ids)`. It is the same request as `liveDates()`, but through `liveFetch(url, { waitShown: true })`. When the dates arrive, set each group's `pub` to the shop's date, call `liveRange()`, and `replaceCard` it. Don't change `liveDates()`.
  - **Off screen**: snapshots are still applied (FR-010, fourth point). Only `liveFetchDates` waits.
- [X] T032 [US2] Show arrivals without moving the view, in `liveInfo()` (1044–1047) and the Live section of `index.html` ([contracts/store-page.md](contracts/store-page.md) "Arrivals bar", FR-006).
  - **Which arrivals count**: after each `liveAdd` batch, collect the new or changed groups that `fits(x)` and aren't in `cur`.
  - **Newest first and at the top** (`st.sort === 'new' && $("grid").getBoundingClientRect().top > -LIVE.topPx`):
    - prepend them to `cur`, sorted by `pub` descending;
    - insert their `cardHTML` with `$("grid").insertAdjacentHTML('afterbegin', …)`;
    - increase `st.shown` by their number, and update `#count`.
  - **Otherwise**: add them to `live.pending`, a `Set` of group indices, and call `liveInfo()`.
  - **`liveInfo()`**:
    - **when `live.mode !== 'off'`**: hide today's banner text and show `#liveBar` only if `live.pending.size > 0`;
    - set `#liveMsg` to `N new listings fit your filters` (`1 new listing fits your filters`);
    - set `#liveGo`'s text to `Show them`, and make its click call `render(true)` then `scrollTo(0, 0)`;
    - clear `live.pending` on any `render(true)`.
  - **When `off`**: exactly today's code, with `#liveGo` back to `Update the list` → `applyLive`.
- [X] T033 [US2] Fill in `liveCounts()` in the Live section of `index.html`.
  - Debounce it to at most once every 2 s.
  - It calls `buildCats()`, `buildFilters()` and `buildRail()`, and sets `#count` to the number of groups in `cur` that aren't `sold`. It must not call `render()`.
  - If the focus is inside `#filters` (a number or date input), skip `buildFilters()` this time and try again 2 s later.
- [X] T034 [US2] Add visits and "New since your last visit" (FR-008, research R9, data-model §5), in the Live section of `index.html`.
  - **Visits**:
    - on every `live-shown` that is on screen, and every `LIVE.visitBeatMs` (60 s) while on screen, update `localStorage['bfa-finder-visit']` with `BFASync.live.visit(record, Date.now())`, in `try/catch`;
    - keep `live.cutoff`.
  - **While live**:
    - set each group's `upd = !!live.cutoff && x.fs > live.cutoff` after `liveStart()` and after each `liveAdd`;
    - on the first live run with no record, the cutoff is `now`, so nothing is marked.
  - **Wording, while live**:
    - the `#updOpt` label text becomes `New since your last visit` (keep its checkbox and count `#cUpd`);
    - `cardHTML`'s `Just added` badge becomes `New since last visit`;
    - `openItem`'s `Added in the last update` badge becomes `New since your last visit`;
    - the active-filter chip for `upd` becomes `New since your last visit`.

    When `off`, today's wording.
  - Touch `cardHTML()`, `openItem()` and `activeChips()` only for these strings.
- [X] T035 [US2] Run `cd tests/browser && npx playwright test -g "T4|T5|T6|T7|T8|T22"`, then the US1 tests again (`-g "T1|T2|T3|T19|T20|T23"`). All must pass.

**Checkpoint**: US1 and US2 work together. The list stays live from the watcher's checks, arrivals never move the view, and sold cards stay in place until the user changes something.

---

## Phase 5: User Story 3 - What the user looks at is checked with the shop (Priority: P2)

**Goal**: cards on screen for 2 s, and the item opened, are checked by ID. The detail panel says when, or that the item is sold.

**Independent Test**: open 20 listings, some sold since the last read. Each shows its check line within 5 s, and none sold says in stock.

### Tests for User Story 3

- [X] T036 [P] [US3] In `tests/browser/live-store.spec.js`, write T9, T10 and T11 as in [contracts/browser-tests.md](contracts/browser-tests.md), with `rows: 400`. Specifics:
  - **T9**:
    - first read to completion;
    - `sell()` a listing that is **not** among the watcher's newest, then open it in the store;
    - `#dCheck` reads `Sold · checked with the shop …` within **5000 ms**, and the card shows `Sold out`.
  - **T10**:
    - after the first read, `sell()` 3 listings among the first 12 cards, without scrolling;
    - within **10000 ms** all 3 show `Sold out`;
    - over the next 60 s, `store-check` entries in the log number **6 or fewer**.
  - **T11**:
    - `page.clock.install()`, then `slow(60000, ['store-check'])`;
    - open an item and advance the clock 31 s;
    - `#dCheck` reads `Couldn't check with the shop just now · last checked …`.

  Run them. They should fail now.

### Implementation for User Story 3

- [X] T037 [US3] Add the check queue in the Live section of `index.html` (research R5, data-model §4).
  - **State**: `live.want`, a `Map` of id → priority (0 = opened item, 1 = on screen); `live.tokens = LIVE.checkBurst` (2), refilled by 1 every `60000 / LIVE.checksPerMin` ms (10 s) up to 2; `live.checking = false`.
  - **`liveWant(ids, prio)`**:
    - skip an ID when its group's `ck` is newer than `LIVE.freshMs` (2 min), or `LIVE.openFreshMs` (60 s) for priority 0;
    - otherwise set it, keeping the lower priority value;
    - then call `livePump()`.
  - **`livePump()`**: when all of these hold:
    - `liveOn()`;
    - `onScreen()`;
    - `!live.checking`;
    - `live.tokens >= 1`;
    - `Date.now() >= live.backoff.until`;
    - `live.want.size`.

    then:
    - take up to `LIVE.idsPerCheck` (50) IDs, priority 0 first;
    - use one token, set `checking = true`;
    - request through `liveFetch(url, { waitShown: true })` with the same URL as T025;
    - apply `byIdAnswer` exactly as T025 does;
    - set `live.lastNews`;
    - `checking = false`, then `livePump()` again.

    Wake `livePump()` on the token refill and on `live-shown`.
  - **A failed check**: mark those IDs' groups as failed (`live.failAt`, a `Map` of group index → time) for the detail panel, and leave them for later.
- [X] T038 [US3] Watch the cards on screen, in `render()`, `appendMore()` (646) and the Live section of `index.html`.
  - Create one `IntersectionObserver` with `threshold: 0.5`, only if `'IntersectionObserver' in window`.
  - **When a card becomes at least half visible**, start a `LIVE.dwellMs` (2000 ms) timer for it. Clear the timer if the card stops being visible. When it fires, call `liveWant(group.ids.filter(Boolean), 1)`.
  - **Observe new cards**: in `render()` after the grid is rebuilt, in `appendMore()` after its insertion, in the arrivals insertion of T032, and in `replaceCard()`.
  - Do nothing while `live.mode === 'off'`.
- [X] T039 [US3] Add the detail panel's check line ([contracts/store-page.md](contracts/store-page.md), "Detail panel"; FR-004), in `openItem()` (788–818) and the Live section of `index.html`.
  - **The line**: when `live.mode !== 'off'`, add `<p class="chk" id="dCheck" role="status"></p>` right after the `.dmeta` badges, and set its text with `liveCheckLine(x)`:

    | Situation | Text |
    |---|---|
    | no ID known | `Not checked yet: the first read of the shop is under way` |
    | a check is queued or running for it | `Checking with the shop…` |
    | `x.sold` | `Sold · checked with the shop N ago` (and add `<span class="b sold">Sold out</span>` to the badges) |
    | price changed by the latest check | `In stock · price changed to ₹A (was ₹B) · checked N ago` |
    | checked | `In stock · checked with the shop N ago` |
    | the check failed after opening | `Couldn't check with the shop just now · last checked <fmtDT(ck)>`, or `· not checked yet` |

  - **Queue the opened item**: call `liveWant(x.ids.filter(Boolean), 0)`.
  - **Keep the line current**: when a check, a snapshot or a read changes the open item, update `#dCheck`, plus the price block and badges. Rebuild `dBody` with `openItem(x.i)` if the price changed, keeping the scroll position. Refresh it every 5 s for the "N ago".
  - **CSS**, next to `.dmeta`: `.chk{margin:8px 0 0;font-size:13px;color:var(--muted)}`.
- [X] T040 [US3] Run `cd tests/browser && npx playwright test -g "T9|T10|T11"`, then the US1 and US2 tests again. All must pass.

**Checkpoint**: what the user looks at is checked with the shop, at most 6 check requests a minute, with the opened item first.

---

## Phase 6: User Story 4 - The store says how live it is, and never slows the watcher (Priority: P2)

**Goal**: the store backs off after refusals, says why it isn't live, sends nothing while off screen, shares one whole-list read between tabs, and never changes the watcher's timing.

**Independent Test**: home-page read timing is the same with the store open and closed. When the shop refuses, the store stops, says why, and resumes on its own.

### Tests for User Story 4

- [X] T041 [P] [US4] In `tests/browser/live-store.spec.js`, write T12–T18 and T24 as in [contracts/browser-tests.md](contracts/browser-tests.md). Tag **T14 and T24 `@long`**, so they run only with `npm run test:all`. Specifics:
  - **T12** (`page.clock.install()`):
    - during the first read, `refuse({ status: 403, ms: 3600000, kinds: ['full-read', 'store-check'] })`;
    - `#sub` starts with `Not live: the shop is refusing requests, trying again at`;
    - advance 9 s: no new `full-read` or `store-check` entries;
    - **every** store request URL in the log matches one of the two shapes the store uses (no other way of asking);
    - stop refusing, advance past the back-off: `Live` again with no click.
  - **T13**: as T12, with `challenge(true)`, and the text `Not live: the shop asked for a security check`.
  - **T14** (`@long`, real time):
    - with `BFA.homeInterval(5)`, record `BFA.home().recent` start times for 10 min with the store closed, then 10 min with it open and reading;
    - the median gap between reads differs by **1000 ms or less**;
    - no `full-read`, `dates` or `store-check` request starts while a `newest` or `watch-byid` request is in flight (compare log times).
  - **T15**: `context.setOffline(true)`: `#sub` starts with `Not live: no connection`. `setOffline(false)`: `Live` again within 60 s with no click.
  - **T16**:
    - `hideStoreBy('tab')`, then `'panel'`, then `'browser'`, 60 s each, with the clock advanced past the re-read time;
    - no `full-read`, `dates` or `store-check` requests from the store;
    - a `live` snapshot after `add(1)` still adds the listing to `storeLinks`.
  - **T17**: two pages in one context, both with the watcher and Browse store open. Advance 31 min. Exactly **one** read sequence starts (one `per_page=1&_fields=prices` request), and after it both stores show the same `storeLinks`.
  - **T18**: advance 31 min with the store on screen: a read starts. Then `hideStoreBy('tab')` and advance another 31 min: no new read starts.
  - **T24** (`@long`): `page.clock` for 30 min with the store on screen, scrolling every 20 s. The store's requests (`full-read`, `dates`, `store-check`) total **300 or fewer**, which is 10 a minute.

  Run them. They should fail now.

### Implementation for User Story 4

- [X] T042 [US4] Make `liveFetch(url, opts)` in the Live section of `index.html` classify refusals and handle back-off (research R10).
  - **The call**: `watchFetch(url, opts)`.
  - **On a `paused` error**:
    - `live.backoff.streak++`;
    - `live.backoff.until = Date.now() + BFASync.live.backoffMs(live.backoff.streak, e.until, Date.now())`;
    - mode `notlive`, reason `refused`;
    - rethrow.
  - **On a response with status 403, 429 or 503**:
    - read `await res.clone().text()`;
    - reason `challenge` if it matches `/just a moment|attention required|challenge-platform/i`, else `refused`;
    - back off as above, then return the response; `run()` and the checks then fail.
  - **On a `TypeError` that isn't `paused`**:
    - reason `offline` if `!navigator.onLine` or the message mentions `couldn't reach the shop`;
    - otherwise reason `watcher`;
    - no back-off streak change, rethrow.
  - **On any `ok` response**:
    - reset `live.backoff.streak = 0`;
    - if mode is `notlive`, set it back to `live` or `updating` by T017's rule.
  - **Retrying**:
    - when `backoff.until` passes, run the due check (T026) and `livePump()`;
    - on `window` `online`, do the same if the reason was `offline`;
    - when `watchOn()` turns false in `watchPing()`, set `notlive` with reason `watcher`, and when it reconnects, call `liveStart()`.
  - **Toast**: show one with the reason the first time a session goes `notlive`.
- [X] T043 [US4] Check that nothing the store does on its own reaches the shop while it is off screen (FR-010, research R7), in the Live section of `index.html`.
  - Every store-initiated request must go through `liveFetch(…, { waitShown: true })`:
    - the read pages, dates and confirmations (T024–T025);
    - the checks (T037);
    - `liveFetchDates` (T031).
  - Snapshots are still applied off screen.
  - The due check and `livePump()` return early when `!onScreen()`.
  - Fix any path that doesn't hold.
- [X] T044 [US4] Share one whole-list read between tabs (research R8, data-model §6), in the Live section of `index.html`.
  - **The lease**: `liveLease()` takes or renews `localStorage['bfa-finder-lease'] = { tab: LIVE_TAB, until: Date.now() + LIVE.leaseMs }` (60 s) when:
    - there is no lease;
    - its `until` has passed;
    - or its `tab === LIVE_TAB`, a random ID made at start.

    It returns whether this tab holds it. All of this is in `try/catch`. If storage fails, proceed as the only tab.
  - **During a read**: `liveFullRead` must hold the lease to start. It renews every `LIVE.leaseRenewMs` (20 s) while reading, and removes the lease, if it is its own, when done.
  - **After a complete read**: set `localStorage['bfa-finder-rev'] = String(Date.now())` after saving.
  - **In other tabs**: listen for `storage` events on `bfa-finder-rev`, then `IDB.get('dataset')` and adopt the list in place:
    - `fromRows(liveUnits(), rows as units, src.fullAt)`, applied with `liveAdd`/`livePrice`;
    - links in this tab that aren't in the stored list and whose `ck` is older than `src.fullAt` get `liveSold`;
    - `live.fullAt = src.fullAt`;
    - no requests.
- [X] T045 [US4] Run `cd tests/browser && npx playwright test -g "T12|T13|T15|T16|T17|T18"`, then `npm run test:all -- -g "T14|T24"`, then all earlier tests. All must pass. Record the T14 medians and the T24 total under "Validation notes" in `specs/004-live-browse-store/research.md`.

**Checkpoint**: the store is polite. It is behind the watcher, quiet off screen, backs off and says why, and two tabs share one read.

---

## Phase 7: User Story 5 - The standalone page is live too, with a watcher tab (Priority: P3)

**Goal**: Clearance finder opened from GitHub Pages goes live while a watcher tab is connected, and works exactly as today without one.

**Independent Test**: open the standalone page with a watcher tab: it goes live. Close the watcher tab: within 3 min it says it isn't live, and Sync works as today.

### Tests for User Story 5

- [X] T046 [P] [US5] In `tests/browser/live-store.spec.js`, write T21 as in [contracts/browser-tests.md](contracts/browser-tests.md), with `rows: 400` and `page.clock.install()` on both pages.
  - Start the watcher on the shop page.
  - `page.evaluate(() => BFA.finder())` opens the standalone page as a popup. Catch it with `context.waitForEvent('page')`.
  - Wait for `Live from BuyFromAuction` in its `#sub`.
  - Close the shop page and advance the popup's clock 151 s. `#sub` shows `Not live: the Deal watcher tab stopped answering`, then, after the next `watchPing`, today's subtitle without "Deal watcher connected".
  - Sync then Full refresh shows today's bridge ("Your browser blocked this page from reading the shop directly" or the bookmark steps): the route aborts the direct read, as a browser would block it.

  Run it. It should fail if anything is missing.

### Implementation for User Story 5

- [X] T047 [US5] Make the standalone page leave live mode cleanly, in the Live section and `watchPing()` (1002) of `index.html`.
  - **When the watcher is gone** (`!watchOn()`) and `!ON_SHOP`:
    - set mode `notlive`, reason `watcher`;
    - after `LIVE.watcherGoneMs` (150 s) with no watcher, set mode `off`;
    - abort any live read, clear `live.want`, and stop the due-check and `setSub` timers;
    - call `setSub()`, `syncInfo()` and `liveInfo()`, so today's texts, banner and Sync come back.
  - **When a watcher connects again**: `liveStart()`.
  - **Inside Browse store** (`ON_SHOP` or `window.parent !== window`): stay `notlive (watcher)` rather than `off`, because the panel itself is gone.
  - Touch `watchPing()` only to call the new `liveWatcherCheck()`.
- [X] T048 [US5] Run `cd tests/browser && npx playwright test -g "T21"`, then the full default suite with `npm test`. All must pass.

**Checkpoint**: all five stories work. The default suite (T0–T13, T15–T23) is green.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T049 [P] Create `tests/browser/real-shop.spec.js` ([contracts/browser-tests.md](contracts/browser-tests.md), "Real-shop run", research R12). Don't run it yet.
  - **Opt-in**: at the top, `test.skip(process.env.BFA_REAL_SHOP !== 'yes', 'Real-shop run: start it by hand with BFA_REAL_SHOP=yes')`.
  - **Browser**: `chromium.launchPersistentContext(path.join(__dirname, '.profile'), { channel: 'chrome', headless: false })`. It is never logged in: never fill a login form, never import cookies.
  - **Routes**: only `https://shubham1210.github.io/auction-sale/**`, to the repo's `index.html`, `bfa-sync.js` and `data.json`.
  - **Guard**, on `context.on('response')` and the store frame:
    - any shop response with status 403, 429 or 503;
    - or any page title matching `/just a moment|attention required/i`;

    sets a flag. Every test checks it and fails at once with `stopped: the shop refused or asked for a security check`. Never retry.
  - **R1**: open Browse store, wait for `Live` (up to 15 min), reopen it; first card within 2000 ms.
  - **R2**: open `https://buyfromauction.in/shop/?min_price=50&max_price=159300&filter_stock_status=instock` in a second page, read the shop's result count, and compare with the sum of `n` in the store: within **1%**.
  - **R3**: open 20 random cards, 10 s apart.
    - Each shows `#dCheck` with `In stock` or `Sold` within 5000 ms.
    - For each in-stock one, 5 s later, open its link in a second page and expect no `Out of stock` text.
  - **R4** (`@long`): 30 min on screen, scrolling every 30 s. Count the store's own requests, identified by URL shape as in the stand-in's kinds: **300 or fewer**.
  - **R5** (`@long`, by choice in a busy period): for 30 min, every new ID in `BFA.feed()` that fits the store's filters appears in the store within 5000 ms.
- [X] T050 [P] Update `README.md`, only in these places:
  - **"Using it with the deal watcher"**:
    - replace the bullet "When the watcher sees new listings, price changes or sold-out items … **Update the list** …" with bullets saying that the list now keeps itself live:
      - what the header says (`Live from BuyFromAuction · checked … ago`, `Updating…`, `Not live: …`);
      - that sold cards show **Sold out** until you change a filter;
      - that new listings join at the top on **Newest first**, otherwise behind "N new listings fit your filters";
      - that **New since your last visit** replaces "Added in the last update";
      - that the detail panel says when the shop last confirmed the item;
      - that nothing is read while the store isn't on screen;
      - that `index.html` and `bfa-sync.js` must be uploaded together;
    - keep the other bullets.
  - **"Syncing"**: add one line: "While the page is live (Browse store, or this page with a Deal watcher tab open), you don't need Sync; its **Re-read the whole shop now** button starts a full read at once."
  - **After the Node test line** in "Reading the home page": add one line on `node tests/live-list.test.js`, and on the browser tests (`cd tests/browser && npm ci && npm test`, real shop only with `BFA_REAL_SHOP=yes npm run test:real`).
- [X] T051 Run everything against the stand-in: `cd tests/browser && npm run test:all`. **T0–T24 must all pass, with no blocked requests.** This is the gate before T054. Note the results under "Validation notes" in `specs/004-live-browse-store/research.md`.
- [ ] T052 Regression for 002, by hand, with `tests/slow-shop.js` (quickstart step 4):
  - run `node tests/read-home-page.test.js`, `node tests/keywords.test.js` and `node tests/live-list.test.js`;
  - repeat 002's ten stand-in scenarios with `node tests/slow-shop.js` and the new watcher pasted into the `http://localhost:8787/` tab ([002 quickstart](../002-home-read-timeout/quickstart.md) steps 2–3);
  - expect **37 of 37** checks, with `tests/slow-shop.js` unchanged.

  Record the results in `specs/004-live-browse-store/research.md`.
- [X] T053 Scope check of `flash-sale-capture.js`, `bfa-sync.js` and `index.html` (quickstart step 6).
  - Read `git diff --stat` and `git diff -- flash-sale-capture.js bfa-sync.js`.
  - **Allowed changes**:
    - `flash-sale-capture.js`: `@version` and `@description`; `proxyFetch` with the queue; the message listener; `showTab`; `setMin`; the `visibilitychange` line; `tellStoreShown`; `storeNext` and its declarations;
    - `bfa-sync.js`: `run()`'s date step, `live` and `version`;
    - `index.html`: only the parts in plan.md's touch list, plus the Live section;
    - `README.md` (T050) and `.gitignore` (T004);
    - the new `tests/live-list.test.js` and `tests/browser/` (with `package-lock.json`, without `node_modules`);
    - `specs/004-live-browse-store/`.
  - Confirm `const VERSION = '2.1.0'` is unchanged.
  - Revert anything else.
- [ ] T054 The real-shop proof. **Re-scoped 2026-12-11**: the shop's firewall refused the automated run twice (research.md, attempts 1–2), so the proof is the user's hand check in their everyday Chrome, quickstart step 5 "By hand" (SC-001–SC-004, SC-007, FR-017), recorded in research.md. The automated run below stays for a day the shop lets it through. Original: the real-shop run with `tests/browser/real-shop.spec.js`, **only after T051–T053 pass, and only when the user says to start it**. Ask first, and suggest a busy period if they want SC-003 proved.
  - Run `cd tests/browser && BFA_REAL_SHOP=yes npm run test:real`, which runs R1–R3. Then, if the user agrees, `BFA_REAL_SHOP=yes npm run test:real -- --grep @long`, which runs R4, and R5 if it is busy.
  - **If the run stops** with `stopped: the shop refused…`: don't retry. Tell the user, note it in research.md, and wait at least 30 minutes before any new attempt, and only if the user asks.
  - Record the results under "Validation notes".
- [X] T055 Fill in the rest of "Validation notes" in `specs/004-live-browse-store/research.md`:
  - M1;
  - the Node results;
  - T0–T24;
  - 002's 37 checks;
  - the scope check;
  - the real-shop results.

  Then give the user a short summary: what changed, the request numbers, anything that failed or was skipped, and a reminder to upload `index.html` and `bfa-sync.js` together and to install watcher 2.10.0. Don't commit or push unless the user asks.
- [X] T056 Photos in Browse store on the real shop (added after T054's attempt 1, at the user's request): the shop refuses pictures asked for with no referrer (hotlink protection), so `probe()` turned every photo off.
  - In `index.html`: `IMG_REF` is `strict-origin-when-cross-origin` inside Browse store (`ON_SHOP`) and `no-referrer` on GitHub Pages, as today; the four `<img>` templates and `probe()` use it.
  - `probe()` tries up to 3 of the newest pictures and turns photos off only if all of them fail; it tries again after a whole-list read if photos were off.
  - In the stand-in: `createShop({ hotlink })` refuses pictures whose referrer isn't the shop, and `missingImage()` answers 404.
  - Tests T25–T27 in `tests/browser/live-store.spec.js` ([contracts/browser-tests.md](contracts/browser-tests.md)).
- [X] T057 A slow `bfa-sync.js` left the page `Not live: this page's files are out of step` for good (found on the real shop with the branch's test link, 2026-12-10):
  - In `index.html`: until the page has finished loading (`DOMContentLoaded`, after deferred scripts), a missing `BFASync` means "not loaded yet"; `liveStart()` runs again then. An old `bfa-sync.js` still shows `out of step` (T23).
  - Test T28 in `tests/browser/live-store.spec.js`.
- [X] T058 Photos off in Browse store on the real shop, with the 23 Oct built-in list (2026-12-11): `probe()` tested the 3 newest pictures, which had sold and been deleted (404), and turned every photo off ("Photo opens on the site" on every card).
  - In `index.html`: inside Browse store (`ON_SHOP`) the pictures are the shop's own, so `probe()` sets photos on without a test; each card still falls back on its own. GitHub Pages keeps the test (T27).
  - Test T29 in `tests/browser/live-store.spec.js`.
- [X] T059 Browse store's GitHub Pages fallback inside the panel (analysis C1, 2026-12-11): test T30 forces it on the stand-in (`createShop({ csp })`, a home-page security policy that stops the page starting inside the shop's page). After 12 s the watcher loads the page from GitHub Pages; it goes live through the watcher, and photos behave as on GitHub Pages today (FR-017). No code change was needed.
- [X] T060 Spec, plan and quickstart from the analysis of 2026-12-11: FR-017 (photos) and the fallback edge case in `spec.md` (U1, C1); the real-shop proof by hand in the Clarifications, Success Criteria and Testing assumption of `spec.md` and in quickstart step 5 (G1); the picture code in plan.md's list of planned changes (I1).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**:
  - T001 first: the branch.
  - Then T002.
  - T003 is the user's measurement; it can run alongside Phase 2, but T017's `LIVE.fullEveryMin` waits for its decision (use 30 meanwhile).
  - T004–T006 [P] any time after T001.
- **Foundational (Phase 2)**:
  - **`bfa-sync.js`**: T007 [P] → T008 → T009 → T010.
  - **Watcher**: T011 → T012 → T013 → T014.
  - **Page**: T015 → T016 → T017 → T018 → T019.
  - **Harness**: T020 [P], then T021 [P], then T022, which needs T005, T006, T020 and T021, and runs on the code as it is.

  These four tracks are different files, so they can run side by side.
- **User stories**:
  - **US1 (Phase 3)** needs all of Phase 2.
  - **US2 (Phase 4)** needs US1's in-place apply and the live state (T024, T027).
  - **US3 (Phase 5)** needs US1 (IDs come from the first read; T025's request and answer handling).
  - **US4 (Phase 6)** needs US1, plus US3 for `livePump` in T042 and T043.
  - **US5 (Phase 7)** needs US1 and T042.
- **Polish (Phase 8)**:
  - T049 and T050 [P] any time after US1.
  - T051 after all story phases, then T052 and T053.
  - T054 only after T051–T053 and the user's go-ahead.
  - T055 last.

### User Story Dependencies

- **US1 (P1)**: the MVP. It needs only the foundation.
- **US2 (P1)**: builds on US1's in-place editing. It can be tested on its own once US1 exists.
- **US3 (P2)**: builds on US1, which supplies the IDs. It doesn't need US2.
- **US4 (P2)**: hardens all reads, so it comes after US1 and US3. The watcher's half of the politeness (T011) is already in Phase 2.
- **US5 (P3)**: builds on US1 and US4's watcher-gone handling.

### Within Each User Story

- Write the story's tests first, and see them fail.
- Then the `index.html` tasks, in order: one file.
- End with the story's test run, plus the earlier stories' tests.

### Parallel Opportunities

- **Phase 1**: T004, T005 and T006 are three different files.
- **Phase 2**: four tracks at once:
  - `bfa-sync.js` (T007–T010);
  - `flash-sale-capture.js` (T011–T014);
  - `index.html` (T015–T019);
  - `tests/browser/` (T020–T021).
- **Each story's test task** ([P]: T023, T030, T036, T041, T046) is in `tests/browser/live-store.spec.js`, so it runs alongside that story's `index.html` work. The test tasks themselves edit the same spec file, so they don't run alongside each other.
- **Polish**: T049 (`real-shop.spec.js`) and T050 (`README.md`).

---

## Parallel Example: Phase 2 (four files at once)

```bash
Task: "T007 [P] Write tests/live-list.test.js"          # then T008 → T009 → T010 in bfa-sync.js
Task: "T011 Store queue in proxyFetch, flash-sale-capture.js"   # then T012 → T013 → T014
Task: "T015 pack/unpack ids, fs, ck in index.html"     # then T016 → T017 → T018 → T019
Task: "T020 [P] tests/browser/shop-stand-in.js"         # and T021 [P] helpers.js, then T022
```

## Parallel Example: User Story 1

```bash
Task: "T023 [P] [US1] T1, T2, T3, T19, T20, T23 in tests/browser/live-store.spec.js"
Task: "T024 [US1] liveFullRead in index.html"   # then T025 → T026 → T027 → T028, then T029
```

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Phase 1: the branch (T001), the baseline (T002), tooling (T004–T006), and M1 with the user (T003).
2. Phase 2: the foundation. The watcher's queue (T011) is in it, so even the MVP is polite.
3. Phase 3: US1. **Stop and check** T0–T3, T19, T20 and T23 against the stand-in.
4. The MVP already removes the need for Sync: the store opens at once and re-reads itself. Arrivals wait for the next re-read until US2 exists.

### Incremental Delivery

1. **US1**: a live list on open and every 30 minutes.
2. **US2**: arrivals, price changes and sell-outs within 5 s, plus "New since your last visit".
3. **US3**: what you look at is checked.
4. **US4**: back-off texts, off-screen silence, one read across tabs, and the timing proof.
5. **US5**: the standalone page.
6. **Polish**: README, the full stand-in run, 002's regression, the scope check, then the real shop by hand.

Each step is uploadable on its own, as long as `index.html` and `bfa-sync.js` go up together, with watcher 2.10.0.

### Notes

- Change only what the tasks name, following the user's standing instruction and plan.md's "Not touched" list.
- [P] tasks touch different files and have no unfinished dependency.
- **The real shop is never touched by an automated run** except in T054, after the stand-in gate, when the user starts it, in a profile that is never logged in.
- Commit only when the user asks.
