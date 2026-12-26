---

description: "Task list for feature 006: the Browse store reads the shop only when the user clicks Sync, reads it from the most expensive listing down as the whole truth, updates the screen once, and can be cleared"
---

# Tasks: Browse Store Reads the Shop Only When You Click Sync, and the Screen Stays Still

**Input**: the design documents in `specs/006-sync-only-on-click/`:
- [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md) and [quickstart.md](quickstart.md);
- the contracts [store-page.md](contracts/store-page.md), [watcher-link.md](contracts/watcher-link.md) and [browser-tests.md](contracts/browser-tests.md).

**Prerequisites**: read plan.md's "What changes and what doesn't" first, and **change nothing it doesn't list**. That is the user's standing instruction: touch only what this feature needs.
- Research R1–R14 explain *why*; the tasks say *what*.
- Exact words are in [contracts/store-page.md](contracts/store-page.md). Copy them, don't paraphrase.

**Tests**: requested (spec SC-001–SC-012, research R11). They run in this order:
1. Node checks of `bfa-sync.js` (`tests/live-list.test.js`).
2. Playwright against the stand-in shop (`tests/browser/`).
3. The real shop, by the user's hand in their everyday Chrome, with nothing automated there.

Each story's tests are written before its code.
- **Red first** (quickstart step 2): browser tests T47, T48, T52, T58 and T59 must **fail** when run against `main`'s page with `BFA_FROM_MAIN=yes` (Phase 2 adds the switch).
- Record each red result under "Validation notes" in `research.md`.

**Organization**: by user story, US1–US4 as in spec.md.
- The runtime work is in `index.html` and `bfa-sync.js`. Tasks that touch the same file run one after another.
- **[P]** marks work in a *different* file with no unfinished dependency.

**Test ids**: browser tests are named "browser test T47" and so on, after [contracts/browser-tests.md](contracts/browser-tests.md). They are not the task ids (T001 …).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (a different file, no dependency on an unfinished task).
- **[Story]**: US1–US4 from spec.md.
- Paths are relative to the repository root, `/Users/58105/web/auction-sale/auction-sale/`.

## Path Conventions

- **Runtime**:
  - `index.html` (the inline script, its markup and CSS) and `bfa-sync.js`, both at the root.
  - Line numbers are hints, from `main` at `046637f`; they drift as you edit. Each task names the functions to change.
- **Tests**:
  - `tests/live-list.test.js`: plain Node, no packages;
  - `tests/browser/`: Playwright, development-only (`shop-stand-in.js`, `helpers.js`, `live-store.spec.js`, the new `sync-only.spec.js`, `real-shop.spec.js`, `playwright.config.js`).
- **Don't change**:
  - `flash-sale-capture.js`, not one byte. Its internal `const VERSION = '2.1.0'` and `@version` stay. Changing `VERSION` resets the saved request styles;
  - `data.json`, `tests/slow-shop.js`, `tests/read-home-page.test.js`, `tests/keywords.test.js`, `tests/fixtures/`;
  - anything in plan.md's "Not touched" list.
- **Commits**: don't commit or push unless the user asks. Pushing the branch for the test bookmarklet (T048) needs the user's go-ahead.

---

## Phase 1: Setup

**Purpose**: the branch and a baseline.

- [X] T001 Create the branch from `main`, and confirm the starting point.
  - Run `git switch -c 006-sync-only-on-click main`. `main` is `046637f`, where feature 005 is merged.
  - `git status` should show only the untracked `specs/006-sync-only-on-click/`, plus `.specify/` and `.claude/` changes if any. Leave them; don't commit them as part of this feature.
- [X] T002 Record a baseline before changing anything, as a row in the "Validation notes" table at the end of `specs/006-sync-only-on-click/research.md`.
  - Run `node tests/live-list.test.js`, `node tests/read-home-page.test.js`, `node tests/keywords.test.js` and `node -e "require('./bfa-sync.js')"`. The test files must report that they passed, and the `require` must print no error.
  - Run `cd tests/browser && npm test`. Browser tests T0–T46, except the `@long` ones, must pass.
  - If anything fails, stop and tell the user: the failure doesn't come from this feature.

---

## Phase 2: Foundational (test harness)

**Purpose**: the stand-in, helpers and test file that every story's tests use.

**⚠️ CRITICAL**: done before any story's tests. Nothing here changes `index.html` or `bfa-sync.js`.

- [X] T003 [P] Teach the stand-in the new read, in `tests/browser/shop-stand-in.js` ([contracts/browser-tests.md](contracts/browser-tests.md#the-stand-in-shop-stand-injs), research R13).
  - **`kindOf()`** (about line 50): the `full-read` test becomes:
    ```js
    (['id', 'price'].includes(q.get('orderby')) && q.has('min_price')) || (q.get('per_page') === '1' && q.get('_fields') === 'prices')
    ```
    The connecting request now also carries `stock_status=instock`. Matching `per_page` and `_fields` still finds it.
  - **`products()` sort** (about line 77): add `orderby=price`. Sort by `a.s - b.s`, then by `a.id - b.id`, both multiplied by `-1` when `order` is `desc`. That is WooCommerce's `min_price ASC, product_id ASC`.
  - **Remove `shiftDuringRead`**: its block in `handle()` (about lines 91–101), its `state.shift`, and its entry in the returned object. Only browser test T19 used it, and T020 removes that test.
  - **Add `sellDuringRead({ count = 30 } = {})`**:
    - It sets `state.sellPlan = { left: count, asked: new Set(), passed: [], ahead: [] }` and returns that object.
    - In `handle()`, for a `full-read` request with `per_page=100` and a `page` (not the connecting or counting request), before answering:
      - sort the in-stock listings in the price range as the request asks, exactly as `products()` would;
      - pages are 100-listing slices of that order;
      - while `left > 0`, sell one listing (`inStock = false`) and decrement `left`. Alternate between:
        - **`passed`**: a listing on a page number already in `asked`;
        - **`ahead`**: a listing on a page not in `asked` and not this page. If none exists on one side, take from the other.
      - then add this page's number to `asked`, and answer.
    - It works for `orderby=id` too, so it runs against `main`'s page for the red run.
  - Run `node -e "require('./tests/browser/shop-stand-in.js')"`: no error.
- [X] T004 [P] Add the helpers to `tests/browser/helpers.js`, and export them ([contracts/browser-tests.md](contracts/browser-tests.md#helpers-helpersjs)). Keep `waitLive` for now; T020 and T045 retire it.
  - **`STORE_KINDS`**: `['full-read', 'dates', 'store-check']`. Then `storeCalls(shop, since = 0)` returns `kinds(shop, STORE_KINDS, since)`.
  - **`reads(shop, since = 0)`**: the number of log entries with `kind === 'full-read'`, a URL matching `/per_page=1&_fields=prices/`, and `at >= since`.
  - **`pageOrder(shop, since = 0)`**: for `full-read` entries with `per_page=100` and `at >= since`, the `page` parameter as a number, in log order.
  - **`syncNow(frame, { timeout = 300000 } = {})`**:
    - read `before = live.fullAt`, then click `#syncBtn` and `#syncFull`;
    - poll with `expect.poll`, as `waitHeader` does, until `!live.reading && live.fullAt > before`. It must not depend on header text, so it also works on `main`'s page;
    - if `#syncPop` is visible, click `#syncBtn` to close it.
  - **`clearStore(frame, { keep = false } = {})`**: click `#syncBtn`, then `#clearBtn`, then `#clearNo` if `keep`, else `#clearYes`. Close the panel if it is still open.
  - **`waitSynced(frame, timeout)`**: `waitHeader(frame, 'Synced with BuyFromAuction', timeout)`.
  - **`screen(frame)`**: one `frame.evaluate` returning:
    - `{ cards, count, cats, filters, active }`;
    - `cards` is, for each `#grid article.card`: `{ i: dataset.i, title, price, labels, sold }`. `title` is the card's `h3` text, `price` its price text, `labels` the text of `.bd`, and `sold` is `classList.contains('sold')`;
    - the others are the `textContent` of `#count`, `#cats`, `#filters` and `#active`. `filters` leaves out `#photoOpts` (spec FR-002's photo exception).
  - **`watchScreen(frame)`**:
    - `frame.evaluate` installs one `MutationObserver` on `#grid`, `#cats`, `#filters`, `#count` and `#active` (`childList`, `subtree`, `characterData`, `attributes`), counting callbacks and records in `window.__bfaWatch`;
    - it skips the photo exception (spec FR-002): records whose target is inside `#photoOpts`, and records whose removed nodes are all `IMG` and whose added nodes are none or all `.noimg` (what `imgFail()` does). A callback with only skipped records isn't counted;
    - it returns `{ stop }`, where `stop()` disconnects it and returns `{ callbacks, records }`;
    - it doesn't observe `#sub`, `#syncPop` or `#toast`.
  - **`liveState(frame)`**: as today, without `pending`.
- [X] T005 Create `tests/browser/sync-only.spec.js` and point the config at it.
  - Copy the header of `live-store.spec.js` (lines 1–21):
    - the `require`s;
    - the `afterEach` that checks `ctx.blocked`;
    - `boot()`.
  - Change `boot()` so that `process.env.BFA_FROM_MAIN === 'yes'` passes `indexFrom: 'main', bfaSyncFrom: 'main'` to `H.setup` (both are existing options). It also accepts `opts.grades`, passed to `createShop`.
  - In `tests/browser/playwright.config.js`, the `stand-in` project's `testMatch` becomes `/(live-store|sync-only)\.spec\.js/`.
  - Add one placeholder test, `T47 nothing on its own (placeholder)`, that calls `boot()` and `H.openStore()`. Run `npx playwright test -g "T47"` from `tests/browser`: it passes. T006 replaces it.

**Checkpoint**: the harness is ready; the stories can begin.

---

## Phase 3: User Story 1 - The store never reads the shop or changes the list on its own (Priority: P1) 🎯 MVP

**Goal**: no call to the shop and no change on screen without a click (FR-001–FR-005):
- not at opening;
- not on a timer;
- not while scrolling;
- not on opening an item;
- not from the watcher's feed.

**Independent Test**: browser tests T47, T52, T56(a) and T56(c) pass, and fail with `BFA_FROM_MAIN=yes`. Quickstart step 5, item 2.

### Tests for User Story 1

- [X] T006 [P] [US1] Write browser tests T47, T52 and T56 in `tests/browser/sync-only.spec.js`, as [contracts/browser-tests.md](contracts/browser-tests.md#new-tests-sync-onlyspecjs) describes. Replace the placeholder.
  - **T47**: `boot(…, { clock: true, rows: 400 })`, then `H.openStore`, then `H.syncNow`.
    - Then on the stand-in: `shop.sell()` 40 listings, `shop.add(20)` and `shop.reprice()` 20.
    - Make the watcher check every 2 s: in the shop tab, `page.evaluate(() => BFA.interval(2))`.
    - Close and reopen the store with `H.openStore(page)`, then `shop.resetLog()`, `const t0 = Date.now()` and `screen()`.
    - Scroll in 30 steps of `frame.evaluate(() => scrollBy(0, innerHeight))`, each followed by `page.clock.fastForward('00:20')`. Click `#more` when it is visible. Then `fastForward('50:00')`.
    - **Expect**:
      - `H.storeCalls(shop, t0)` is `[]`;
      - each card in the first `screen().cards` is still there with the same `title`, `price` and `labels`;
      - `count`, `cats` and `filters` are unchanged;
      - `liveState()` has `mode === 'live'` and `reading === false`;
      - `page.evaluate(() => BFA.feed().length)` grew, so the watcher saw the changes.
  - **T52**: two runs.
    - First, a fresh context (the built-in list). Then, after `H.syncNow`, with `shop.sell()` on 2 listings followed by a second `H.syncNow`.
    - In each run, click 10 cards one after another (`#grid article.card .card-link` or the card itself, as browser test T38 opens an item). Read `#dCheck`, then close the panel.
    - **Expect**:
      - `H.storeCalls()` since the first click is `[]`;
      - each `#dCheck` matches a row of the contract's check-line table, by regex on its fixed words;
      - an item found sold at the Sync shows `Sold out · found at the Sync of`, and no `.cartbtn` in `#dBody`. Open it with the **Hide sold-out items** box unticked.
  - **T56**:
    - **(a)** A fresh context with the clock: the built-in list shows, `fastForward('31:00')`, and `storeCalls()` is `[]`.
    - **(b)** A context set up with `H.setup(context, shop, { indexFrom: 'main', bfaSyncFrom: 'main' })`. Let `main`'s page read and save. Then `context.unroute('**/*')` and `H.routeFinder(context)` with the repo's page. Reopen the store and `shop.resetLog()`:
      - `H.storeLinks()` equals the links before, sorted;
      - `#grid article.card` appears within 2 s;
      - `storeCalls()` is `[]` after 10 s.
    - **(c)** Write this part as its own `test()`, titled `T56(c) …`, so the red run shows it failing for its own reason.
      - Open the store once and record the links on the first screen of cards (`H.storeLinks()` for the cards in `#grid`). `shop.sell()` all of them, then `H.syncNow`, so they leave the kept list.
      - `context.addInitScript`: a `MutationObserver` on the document. In the store's frame (the one with `#grid`), the first time a callback finds `#grid article.card`, it stores `window.__first = [...grid cards].flatMap(c => items[+c.dataset.i].us)`.
      - Reload and `H.openStore`.
      - **Expect**: `__first` contains none of the sold links. With today's draw-then-swap it does, because the built-in list is drawn first.
- [X] T007 [US1] Red run: from `tests/browser`, run `BFA_FROM_MAIN=yes npx playwright test -g "T47|T52|T56"`.
  - All must **fail**: T47 on the store requests in the log (or changed cards), T52 on a `store-check` request, T56(c) on sold links in `__first`.
  - Paste the failure lines under "Validation notes" in `specs/006-sync-only-on-click/research.md`.
  - If any passes, the test is wrong: fix it before going on.

### Implementation for User Story 1

All in `index.html`, one task after another (research R2).

- [X] T008 [US1] Remove the automatic whole-shop read.
  - Delete `liveDue()` (about lines 1322–1324).
  - Remove every call to it:
    - in `liveStart()` (1177), keep `liveIndex();liveSetMode(liveFresh());liveTimers();liveVisit()`;
    - in `liveTimers()`, delete `setInterval(liveDue,30000)` (1461). The `live-shown` listener becomes `()=>liveVisit()`. The `online` listener keeps only `if(live.mode==="notlive"&&live.reason==="offline")liveSetMode(liveFresh())`;
    - in `liveRefused()` (1260), delete `clearTimeout(live.retryT);live.retryT=setTimeout(…)`. Its toast stays until T030.
  - Delete `setInterval(()=>{if(live.mode!=="off"){setSub();liveDrawer()}},5000)` (1462): the header no longer ticks.
- [X] T009 [US1] Remove the checks of cards on screen and of the opened item.
  - Delete:
    - `liveWant()` and `livePump()`;
    - `LIVEOBS`;
    - the `MutationObserver` that feeds it (about lines 1394–1410);
    - the token refill `setInterval(…,60000/LIVE.checksPerMin)` in `liveTimers()`.
  - `liveOpened(x)` becomes `function liveOpened(x){live.open=x}`.
  - `liveStop()` becomes `function liveStop(){if(live.readCtl)live.readCtl.abort();liveSetMode("off")}`.
  - Rewrite `liveCheckLine(x)` (1416) to the contract's "Detail panel check line" table, in this order (research R6):
    1. `x.sold` → `Sold out · found at the Sync of ${fmtDT(new Date(x.ck||live.fullAt||Date.now()).toISOString())}`.
    2. `x.ck` and `x.chk` with `x.chk.at>=x.ck` and `x.chk.was!==x.chk.now` → `In stock · price changed to ${inr(x.chk.now)} (was ${inr(x.chk.was)}) at the last Sync · ${time}`.
    3. `x.ck` → `In stock when last read from the shop · ${time}`, where `time` is `fmtDT(new Date(x.ck).toISOString())`.
    4. No `x.ck`, but the list has a time (`live.fullAt`, else `syncState().lastAt`) → the line of step 3 with that time.
    5. `SRC.kind==="builtin"||SRC.base==="builtin"` → `From the built-in list of ${fmtD(BUILTIN.asOf||"2026-10-23")} 2026 · click Sync to read the shop`.
    6. Otherwise → `From your own file · click Sync to read the shop`.
  - It no longer reads `live.want`, `live.inCheck` or `live.failAt`.
- [X] T010 [US1] Ignore the watcher's feed.
  - In the `message` listener (1069), the `live` branch keeps `WATCH.snap={…}` and becomes `if(live.mode==="off")liveInfo()`. It no longer calls `liveSnapshot`.
  - Delete `liveSnapshot()` and `liveFetchDates()` (about lines 1358–1375).
- [X] T011 [US1] Remove the delayed changes and the arrivals bar.
  - Delete `liveArrive()`, `liveShowPending()` and `liveCounts()` (about lines 1378–1391). Keep `liveCount()`: `dropCard()` uses it.
  - `liveOnRender(reset)` becomes `function liveOnRender(){if(typeof live==="undefined")return;liveInfo()}`.
  - In `liveInfo()`, the `live.mode!=="off"` branch becomes `{$("liveBar").hidden=true;return}`.
  - `liveAfter(added)` becomes `function liveAfter(){liveIndex();liveDrawer()}`.
  - Delete `liveSave()` (1350). In `liveSaveNow()`, delete `clearTimeout(live.saveT);live.saveT=0;`. In `liveTimers()`, delete the `visibilitychange` listener.
  - In `liveVisit()`, replace the closing `liveCounts()`:
    - on the first call after the page opened, run `buildCats();buildFilters();render(false)` once, and set `live.visitDrawn=true`;
    - on later calls, change only the flags: `items.forEach(liveSetUpd)` with no redraw.
  - Delete the line `$("liveGo").onclick=()=>live.mode!=="off"?liveShowPending():applyLive();` (1470). The assignment at 1139 for the old banner stays.
- [X] T012 [US1] Read the kept list before the first draw (research R14; spec Story 1 scenario 1). Change the start of the page (1479–1483):
  - After `ENR=D.enr;BUILTIN.asOf=D.asOf||"";`, `let v=null;try{v=await IDB.get("dataset")}catch(e){}`.
  - Then exactly one branch:
    - **(b)** `v&&v.rows&&v.rows.length&&v.bv&&BUILTIN.asOf&&v.bv!==BUILTIN.asOf` → `try{await IDB.del("dataset")}catch(e){}`, `items=fromBuiltIn()`, and today's toast about the new built-in export;
    - **(c)** `v&&v.rows&&v.rows.length` → `items=unpack(v.rows);SRC=v.src`, and today's toast `Showing your updated list (…)`;
    - **(d)** otherwise `items=fromBuiltIn()`.
  - The letters leave room for T042, which puts the empty store's branch **(a)** first.
  - Then, once, `probe();setSub();buildCats();buildFilters();render(true);srcInfo();booted=true;liveInfo();liveStart()`.
  - The old draw-then-swap lines go. Check that `unpack()` returns a finished list (`finish` called inside, as `setItems(unpack(…))` relied on). If it doesn't, wrap it in `finish()`.
- [X] T013 [US1] Remove what only the deleted code used.
  - From `LIVE` (1152): `fullEveryMin`, `dwellMs`, `freshMs`, `openFreshMs`, `checksPerMin`, `checkBurst`, `topPx` and `saveEveryMs`.
  - From `live` (1155): `snapAt`, `pending`, `want`, `inCheck`, `tokens`, `checking`, `saveT`, `countT` and `retryT`.
  - Keep `idsPerCheck`, `confirmMax`, `staleUpdatingMs`, `failAt` and `lastNews` until T031 and T025.
  - Then search `index.html` for each removed name: no use is left.
- [X] T014 [US1] Make browser tests T47, T52 and T56 pass, and keep `live-store.spec.js` green ([contracts/browser-tests.md](contracts/browser-tests.md#changed-tests-live-storespecjs)).
  - **Remove** from `tests/browser/live-store.spec.js` these tests, which assert behaviour now gone:
    - T4–T11, T18 and T24;
    - T2 (replaced by browser tests T49 and T56);
    - T12, T13, T16, T17, T19, T20 and T40. They are replaced by T50, T55, T53, T58 and T54, which T017–T019 add.
  - Add a comment at the top of the file listing which new test covers each removed one.
  - **Swap** `H.waitLive(frame, …)` for `await H.syncNow(frame)` in T1, T30, T39, T41 and T42. In T1, also check after reopening that `H.storeCalls(shop, t)` is `[]`.
  - Run `npm test`. For each remaining test that fails only because it waited for a read nobody clicked, or for the watcher's feed, mark it `test.fixme`, with a comment naming the task that rewrites it. The rewrite tasks: T14, T21, T22, T23, T37 and T38 in T020; T15 and T28 in T033.
  - Run `npx playwright test -g "T47|T52|T56"`: all pass. Run `npm test`: everything not marked `fixme` passes.

**Checkpoint**: the store holds still, and opens straight on the kept list with no flash of the built-in list. A click on Sync still reads, the old way, until US2.

---

## Phase 4: User Story 2 - Sync reads the whole shop, once, when the user clicks (Priority: P1)

**Goal**: one click reads every in-stock listing, from the most expensive down, without skipping listings that stay in stock (FR-022, FR-023). The list then updates in one step (FR-006–FR-008).
- What the read didn't return leaves, with no re-check.
- A failed, cancelled or refused Sync changes nothing (FR-009).
- One read runs at a time across tabs (FR-010); a Sync pauses off screen (FR-011); grades come with it (FR-012).

**Independent Test**: the Node checks; browser tests T48, T49(a), T50, T53 steps 1–3, T54, T55, T58 and T59. Quickstart step 5, items 3–4 and 6.

### Tests for User Story 2

- [X] T015 [P] [US2] Update the Node checks in `tests/live-list.test.js` ([contracts/browser-tests.md](contracts/browser-tests.md#node-checks-testslive-listtestjs)).
  - **Rewrite** the check `afterFullRead: missing with an ID → confirm; without → drop; checked since the start → neither` (about line 100). Missing units go in `drop`, with or without an ID; a unit with `ck >= startedAt` stays out of both; `confirm` is `[]`.
  - **Rewrite** `afterFullRead: at most 1,000 to confirm` (about line 114) as `no cap`: 1,500 missing units give 1,500 in `drop`.
  - In the check `run({ knownDates })` (about line 138), the fake's `per_page === '1'` answer also carries `{ 'x-wp-total': '3' }`.
  - **Add**, each with a fake `fetch` built like the existing ones:
    - **(a) Order**: 250 products, `x-wp-total: '250'` on the counting request (`_fields=id`), and pages of 100 by `page`. The products requests with `per_page=100` come as `page` 3, 2, 1, never two in flight at once: the fake tracks a counter. Each has `orderby=price&order=asc`.
    - **(b) A sale during the read**: before answering each page, the fake removes one product from a position ahead of the read, recomputing its pages. Every product still in stock at the end is in `rows`, and no `id` appears twice.
    - **(c) In stock only**: every URL to `/wc/store/v1/products` has `stock_status=instock`.
    - **(d) Price reached**: collect `onProgress` calls with `price` set. They never rise.
    - **(e) No count header**: the fake leaves out `x-wp-total`. The page requests have `order=desc`, start at `page=1` and stop at the first short page.
    - **(f) Count 0**: `x-wp-total: '0'` gives `rows.length === 0`, and no request with `per_page=100`.
    - **(g)** `B.version === '1.4'`.
  - Run `node tests/live-list.test.js`. The rewritten and new checks **fail** (the code is still 1.3); the others pass.
- [X] T016 [P] [US2] Write browser tests T48, T58 and T59 in `tests/browser/sync-only.spec.js`, as the contract describes.
  - **T48**: `boot(…, { rows: 400 })`, `H.syncNow`, then change the stand-in: `shop.add(50)`, 40 `shop.sell()` and 20 `shop.reprice()`.
    - `shop.slow(300, ['full-read'])`. Scroll down 1,500 px and record the top visible card's `data-i` and `getBoundingClientRect().top`. Record `document.activeElement` as a selector.
    - `const w = await H.watchScreen(frame)`, then click `#syncBtn` and `#syncFull`.
    - While `live.reading`: type `xyz` in `#q`, clear it, then `w.stop()` and start a new `watchScreen`. Those redraws are the user's own.
    - When the read ends: the new watcher's `stop()` gives `callbacks === 1`.
    - **Expect**:
      - `H.storeUnits()` equals `shop.inStockCount()`;
      - the 40 links are gone, the 50 are in, and the 20 show their new prices;
      - `H.kinds(shop, ['store-check'], t0)` is `[]`;
      - `#toast` matches `/^Synced: .* 50 new, 40 sold, 20 repriced\.$/`;
      - the recorded card is still in `#grid`, within 2 px of its old top, unless it sold;
      - the focused element is the same.
  - **T58**: `boot(…, { rows: 1800 })`, which gives about 2,000 listings, so about 20 pages. Let `P = Math.ceil(shop.inStockCount() / 100)`. Then `H.syncNow`, and record the in-stock links.
    - `const plan = shop.sellDuringRead({ count: 30 })`, then `H.syncNow` again.
    - **Expect**:
      - every link in stock on the stand-in now is in `H.storeLinks()`;
      - no link of `plan.ahead` is;
      - no `store-check` request since the second click.
  - **T59**: as T58's setup, with `shop.slow(200, ['full-read'])`. Sample `#syncStatus` text on each change with a `MutationObserver` installed from the test, then `H.syncNow`.
    - **Expect**:
      - `H.pageOrder(shop, t0)` is `[P, P − 1, …, 1]`;
      - one `full-read` request with `per_page=1&_fields=id` came before the first page;
      - every page URL has `orderby=price`, `order=asc` and `stock_status=instock`;
      - the numbers after `now at ₹` never rise;
      - a `watchScreen` around the read gives `callbacks === 1`.
- [X] T017 [P] [US2] Write browser tests T49 (part a) and T50 in `tests/browser/sync-only.spec.js`.
  - **T49**, `@long` in the title: `boot(…, { rows: 'all' })`. From the built-in list, `H.syncNow(frame, { timeout: 5 * 60000 })`. Then `H.storeUnits()` equals `shop.inStockCount()`, and `H.reads()` is 1. Part (b) is added by T036.
  - **T50**: nine cases, each in its own `test.step`. Each starts from a fresh `boot()`, an `H.syncNow`, `const before = await H.screen(frame)` and `shop.resetLog()`:
    1. **Cancel**: `slow(300, ['full-read'])`, click Sync, then `#syncCancel` while reading.
    2. **Tab closed mid-read**: `page.reload()` while reading, then `H.openStore`.
    3. **No connection**: `context.setOffline(true)` after the click, then back online.
    4. **Refused**: `shop.refuse({ count: 1, kinds: ['full-read'] })`.
    5. **Security check page**: `shop.challenge(true, ['full-read'])`.
    6. **Cut off halfway**: let 2 page requests through, then refuse one.
    7. **No listings at all**: `shop.list.forEach(p => p.inStock = false)`. `#toast` is `The shop returned no listings, so nothing was changed.`
    8. **A click during the wait**: after case 4, click Sync again at once. No new log entry, and `#toast` matches `/try Sync again after \d{1,2}:\d{2} (am|pm)/`.
    9. **A second click while reading**: `H.reads()` stays 1.

    **After each case**:
    - `H.screen(frame)` deep-equals `before`;
    - fast-forward 2 hours (`clock: true`), and `H.reads()` hasn't grown.

    The header texts are checked by T032, not here.
- [X] T018 [P] [US2] Write browser tests T53 (steps 1–3) and T55 in `tests/browser/sync-only.spec.js`.
  - **T53**: two pages in one context, each with `H.startWatcher` and `H.openStore`, and the clock.
    1. `fastForward('31:00')`: `H.reads()` is 0.
    2. `H.syncNow` in tab 1 only: tab 2's `screen()` is unchanged. After `H.openStore` again in tab 2, `H.storeLinks()` equals tab 1's.
    3. Click `#syncFull` in both within 100 ms: `H.reads()` grew by 1, and both end with the same `H.storeLinks()`.

    T037 adds step 4.
  - **T55**: slow read. For each of `'tab'`, `'panel'` and `'browser'`:
    - click Sync, then `H.hideStoreBy(page, how)`. The log gets no store entry for 5 s, and `#sub` contains `paused until this tab is showing` (checked after T032; until then only the log);
    - `H.showStoreAgain(page, how)`: the read finishes, and a `watchScreen` around the end gives `callbacks === 1`.
- [X] T019 [P] [US2] Write browser test T54 in `tests/browser/sync-only.spec.js`.
  - Build a list saved before grades as browser test T40 did. Read T40's setup in `main`'s `tests/browser/live-store.spec.js` with `git show main:tests/browser/live-store.spec.js`. Use `boot(…, { grades: true })`.
  - **On opening**: `H.storeCalls()` is `[]` after 10 s; no element `#condGroup` is visible, and no `.b.cond` on a card.
  - **After `H.syncNow`**: the Condition group shows with counts, every card whose listing has a grade has its `.b.cond`, and mixed groups are split as T40 checked.
- [X] T020 [US2] Rewrite the parked tests in `tests/browser/live-store.spec.js`, and remove their `test.fixme`. Each starts its read with `H.syncNow`.
  - **T14** (`@long`): the watcher's home-page timing is within 1 s with the store closed, open and idle, and during a Sync started by a click.
  - **T21**: the standalone page with a watcher tab syncs only on click (`H.storeCalls()` is `[]` until the click). Without one, **Sync new items** and **Full refresh** show.
  - **T22**: after a Sync that brings in 5 new listings, exactly those carry the **New since your last visit** badge.
  - **T23**: an old `bfa-sync.js` is now the `main` copy (version 1.3: `bfaSyncFrom: 'main'`). `live.reason` is `files`, and **Full refresh** works as today.
  - **T37**: sold listings leave in the Sync's one update. Unticked, they show marked **Sold out**. **Clear all filters** ticks the box again.
  - **T38**: the open item sells, and a Sync runs. The panel stays open, says **Sold out** and has no `.cartbtn`, and the card leaves.
  - Rename every test title that still says "live" (contract: "no title still says live").
- [X] T021 [US2] Red run: from `tests/browser`, run `BFA_FROM_MAIN=yes npx playwright test -g "T48|T58|T59"`.
  - All three must **fail**:
    - T48 on `callbacks > 1`;
    - T58 on `store-check` requests;
    - T59 on the page order or `orderby=id`.
  - Paste the failure lines under "Validation notes" in `specs/006-sync-only-on-click/research.md`.

### Implementation for User Story 2 — `bfa-sync.js` (research R4, R13)

- [X] T022 [US2] Rewrite the page reading in `run()` in `bfa-sync.js` (about lines 131–239).
  - **Connecting request** (144): `url(STORE, { per_page: 1, _fields: "prices", stock_status: "instock" })`. Keep this key order, so the URL still starts `per_page=1&_fields=prices`.
  - **`params`** (150–160): `orderby: "price"` and `order: "asc"`. The rest is unchanged.
  - **`label`**: `o.since ? "Reading new products" : "Reading from the most expensive"`.
  - **Counting request**: `const cnt = await getJSON(url(STORE, Object.assign({}, params, { per_page: 1, _fields: "id", page: 1 })), o)`, then `const total = Number(cnt.headers.get("x-wp-total"))`.
  - **Price of a page**: the smallest `Math.round(fromMinor(p.prices.sale_price || p.prices.price))` over its products, or `undefined` for an empty page.
  - **When the header is present**, `Number.isFinite(total)` and `total >= 0`:
    - if `total === 0`, return `{ rows: [], total: 0, syncedAt, warnings, mode: o.since ? "new" : "full" }`;
    - otherwise `pages = Math.ceil(total / o.perPage)`. Then `for (let page = pages; page >= 1; page--)`, **one request at a time**. Ignore `o.concurrency` here; don't use `pool()`;
    - a 400 answer counts as an empty page, as at 176;
    - after each page, `done++` and call `progress({ phase: label, done, total: pages, price })` with that page's price.
  - **When the header is missing**: read forwards with `Object.assign({}, params, { order: "desc", page })` from `page = 1`, until a page shorter than `o.perPage` or page 1000, with the same progress.
  - **Delete** the old first-page request and `pool` call (164–193), and the `totalHeader` warning (197–199). Keep the `byId` map (195–196), which removes the duplicates the new order can bring. Keep the date lookups (201–224) and the row building (226–238) unchanged.
  - Update the comment above `run()`: it reads in-stock products **from the most expensive down, last page first**, and why (R13, one sentence).
- [X] T023 [US2] Change `live.afterFullRead()` (319–327) and `version` (349) in `bfa-sync.js`.
  - `afterFullRead` now skips units that are `!x`, `x.inStock === false` or `(Number(x.ck) || 0) >= startedAt`, and units whose `id` or `u` is in `read`. Every other unit's `u` goes in `drop`, with no cap and whether or not it has an `id`. It returns `{ confirm: [], drop }`.
  - Its comment (316–318) says: what a complete read didn't return leaves; the read can't skip listings when others sell (research R13).
  - `version: "1.4"`.
  - Run `node tests/live-list.test.js`: every check passes.

### Implementation for User Story 2 — `index.html` (research R1, R3, R4, R8, R9, R13)

- [X] T024 [US2] Ask for `bfa-sync.js` 1.4, and show the price in the progress.
  - In `liveFilesOK` (1160), change `>=1.3` to `>=1.4`.
  - In `syncProgress(p)` (972), append `` ` · now at ${inr(p.price)}` `` before the `…` when `p.price` is a number. The format becomes `{phase} ({n} of {N}) · now at ₹2,450…` (contract "Sync panel").
- [X] T025 [US2] Two modes and the new `liveLv` (research R1, R5, R8).
  - `liveLv` becomes `()=>live.mode==="live"||(live.mode==="notlive"&&live.reason!=="files")`.
  - Delete `liveFresh`. Replace every `liveSetMode(liveFresh())` with `liveSetMode("live")`. The places are `liveStart()`, the `online` listener, `liveGood()`, `liveWatcherCheck()` and `liveFullRead()`.
  - In `liveAdopt()`'s last line, use `setSub()`.
  - Remove `staleUpdatingMs` from `LIVE`. Search for `"updating"`: no use is left.
- [X] T026 [US2] One read per click, and every click answered (research R8; contract "Guards" in [watcher-link.md](contracts/watcher-link.md#guards-in-the-order-a-click-meets-them)). In `liveFullRead(byUser)`, replace the first line (1266) with these guards, in this order. Each one calls `toast` only when `byUser`, with the contract's "Messages" text:
  1. `!liveOn()` → `Sync needs your Deal watcher tab, and it has stopped answering. Keep it open and try again.` (error).
  2. `live.reading` → `A Sync is already running.`
  3. `Date.now()<live.backoff.until` → `` `The shop refused a moment ago. You can try Sync again after ${clock}.` `` (error). `clock` is `new Date(live.backoff.until).toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"numeric",minute:"2-digit"})`.
  4. The lease is held by another tab, checked both at `liveLease()` and after the short wait at `liveLeaseMine()` → `Another tab with this list is reading the shop. This tab will take its result.` Set `live.awaitUntil=Date.now()+600000`.

  Add `quiet:false` and `awaitUntil:0` to the `live` object.
- [X] T027 [US2] Apply a finished read in one quiet step (research R3, R4).
  - `replaceCard(x)` and `dropCard(g)` (1196–1198) start with `if(live.quiet)return;`.
  - Add `liveAnchor()`:
    - return `null` when `scrollY<4`;
    - otherwise up to 8 `{i,top}` for `#grid article.card` elements whose `getBoundingClientRect()` overlaps `[0, innerHeight]`, in document order.
  - Add `liveRedraw(a)`:
    - `render(false);buildCats();buildFilters();liveDrawer();`;
    - then for the first entry of `a` whose card is still in `#grid`, `scrollBy(0, el.getBoundingClientRect().top - entry.top)`.
  - In `liveFullRead()`, from `const rows=cleanSyncRows(res.rows)` to the toast:
    - **No listings**: if `!rows.length`, `throw Object.assign(new Error("empty"),{empty:true})`. In the `catch`, `e.empty` gives `syncBusyUI(false,"")` and `toast("The shop returned no listings, so nothing was changed.",true)`.
    - **Quiet apply**: `const anchor=liveAnchor();live.quiet=true;`. Inside `try{…}finally{live.quiet=false}`, run with no `await`:
      - the IDs step (1286);
      - `fromRows`, `liveGrade`, `liveAdd`, `livePrice`, `liveChecked` and `liveIndex()`;
      - then `const miss=BFASync.live.afterFullRead(liveUnits(),read,startedAt);const dropped=liveSold(miss.drop,startedAt).length;liveIndex();`;
      - then `live.fullAt=Math.max(live.fullAt,startedAt);SRC={...SRC,graded:1};liveRange();`.
    - **Delete** `const conf=await liveConfirm(miss.confirm);`, `live.lastNews=Date.now();` and `liveAfter(added)` there.
    - **Then**: `live.reading=null;liveRedraw(anchor);await liveSaveNow(true);setSub();`. When `byUser`, `syncBusyUI(false,"")`.
    - **The toast** is `` `Synced: ${n} in stock, ${added.length} new, ${dropped} sold, ${ch.priced.length} repriced.` `` with `toLocaleString("en-IN")` numbers (contract "Messages"). T041 adds the empty-store form.
    - **In `onProgress`**: also set `live.reading.phase=p.phase` and `live.reading.price=p.price`.
    - **In the `fetch` wrapper**, before `await liveShown(…)`: if `!onScreen()`, set `live.reading.paused=true;setSub()`. After it resolves: `live.reading.paused=false;setSub()`.
- [X] T028 [US2] Delete the re-checks: `liveConfirm()` and `liveById()` (1306–1321).
  - Remove `idsPerCheck` and `confirmMax` from `LIVE`, and `failAt` and `lastNews` from `live`.
  - Search for `liveById`, `liveConfirm`, `failAt` and `lastNews`: no use is left. `liveSubText()` reads `live.lastNews` today: use `live.fullAt` there until T032 rewrites it.
- [X] T029 [US2] Take another tab's result only after a click here (research R9). In `liveAdopt()` (1337–1347):
  - Start with `if(!(Date.now()<live.awaitUntil))return;`.
  - Wrap the apply, from the IDs step to `liveSold(drop,at)`, in the same quiet pattern as T027: `liveAnchor()`, `live.quiet=true`, `try/finally`, then `liveRedraw(anchor)`.
  - Delete `live.lastNews=Date.now();` and `liveAfter(added)`. Keep `liveRange()`.
  - Set `live.awaitUntil=0` once adopted.
- [X] T030 [US2] The Sync panel and the refusal messages (contract "Sync panel", "Messages").
  - In `syncInfo()` (960–969), the `lv` branch:
    - `#syncFull` text `Sync the whole shop`, with `pri`, disabled while `live.reading`;
    - `#syncInfo` gets the contract's three-part text. The middle part is `Last Sync ${fmtDT(…live.fullAt…)}.` or `Not synced yet: the list is the built-in one.`. The last part shows only while `Date.now()<live.backoff.until`.
  - In `liveRefused()`, the toast texts become the contract's:
    - `The shop is refusing requests, so nothing was changed. Try Sync again after ${clock}.`
    - `The shop asked for a security check, so nothing was changed. Try Sync again after ${clock}.`

    Both are errors, still once per refusal (`live.told`).
- [X] T031 [US2] Make the US2 tests pass.
  - Run `node tests/live-list.test.js`, then from `tests/browser` `npx playwright test -g "T48|T49|T50|T53|T54|T55|T58|T59" --grep-invert @long`, then `npm test`.
  - Fix the code, not the tests, unless a test contradicts the contract.
  - Record the T58 and T59 results under "Validation notes".

**Checkpoint**: US1 and US2 work together. The store holds still, and one click reads the whole shop, most expensive first, with one update.

---

## Phase 5: User Story 3 - The header, the Sync panel and the detail panel say what the list is (Priority: P2)

**Goal**: honest wording everywhere: when the list was last read, and that only Sync changes it. No "Live" and no "Updating" (FR-013, FR-014).

**Independent Test**: browser test T51, and the rewritten T15 and T28. Quickstart step 5, item 2, first bullet.

### Tests for User Story 3

- [X] T032 [P] [US3] Write browser test T51 in `tests/browser/sync-only.spec.js`, and finish T55's header check.
  - **T51**, four states, each in a `test.step`:
    - the built-in list;
    - after `H.syncNow`;
    - during a slowed read;
    - after a refusal.
  - In each, read `#sub`, `#syncInfo`, `#srcNote`, and `#dCheck` of the first card opened.
  - **Expect**:
    - the contract's texts. Match their fixed words; times by `\d{1,2} \w{3}, \d{1,2}:\d{2} (am|pm)`;
    - in every text, no match of `/\b(live|updating)\b/i`, `/checked \d+ ?(s|min|h) ago/`, `/Checking with the shop/` or `/keeps itself/`.
  - It fails until T034.
- [X] T033 [US3] Rewrite browser tests T15 and T28 in `tests/browser/live-store.spec.js`, and remove their `test.fixme`.
  - **T15**:
    - offline: `#sub` starts `No connection, so Sync can’t reach the shop`;
    - back online: the header returns to the steady state, and `H.reads()` hasn't grown.
  - **T28**: with a slow `bfa-sync.js`, `#sub` never contains `out of step` while it loads, and then shows the steady state (`BuyFromAuction in-stock list, updated` …).

### Implementation for User Story 3

All in `index.html`.

- [X] T034 [US3] The header (contract "Header line").
  - **`setSub()`** (558–563):
    - when `live.mode!=="off"&&(live.reading||live.mode==="notlive")`, `$("sub").textContent=liveSubText()`;
    - otherwise build the steady text as today, with `SRC.kind==="live"&&SRC.fullAt` giving `` `Synced with BuyFromAuction ${fmtDT(new Date(SRC.fullAt).toISOString())}` ``;
    - the suffix is ` · changes only when you click Sync` when `live.mode!=="off"`, else today's `" · Deal watcher connected"` rule;
    - end with `liveSrcNote()`.
  - **`liveSubText()`**: only two cases are left, the read and `notlive`. `from` is:
    - `` `the built-in list of ${fmtD(BUILTIN.asOf||"2026-10-23")}` `` when the list is built-in and has no `live.fullAt`;
    - otherwise `` `the list from ${fmtDT(new Date(live.fullAt||Date.parse(syncState().lastAt)).toISOString())}` ``.

    The texts:
    - **Reading**: `` `Syncing with BuyFromAuction · ${paused?"paused until this tab is showing":`${phase}${total>1?` (${done} of ${total})`:""}`} · showing ${from}` ``.
    - **`notlive`**, one per reason, as the contract's table:
      - `refused` and `challenge` end `· try Sync again after ${clock} · showing ${from}, unchanged`;
      - `offline`, `watcher` and `files` end `· showing ${from}`.
  - Delete `liveAgo()`; no use is left.
- [X] T035 [US3] The footer note and the comment block.
  - **`liveSrcNote()`**:
    - takes no argument. When `live.mode!=="off"&&SRC.fullAt`, use the contract's "Read from the shop by a Sync" text;
    - otherwise use the original note. `liveNoteOrig` stays;
    - update its callers.
  - **The comment block** at 1143–1151 says what the code does now:
    - while a watcher tab is connected, the store reads the shop only when the user clicks Sync, through the watcher;
    - it reads from the most expensive listing down, and applies the result in one quiet step with one redraw;
    - a listing the finished read didn't return leaves;
    - nothing else reads or changes the list.
  - Run `grep -nE "Live from|Updating from|Not live|keeps itself|read live" index.html`: no match, outside comments about the past, which should be reworded too.
  - Run `npx playwright test -g "T15|T28|T51|T55"`: all pass.

**Checkpoint**: the words match what the store does.

---

## Phase 6: User Story 4 - Clear empties the store, so a Sync starts from nothing (Priority: P2)

**Goal**: **Clear the store**, after a confirm, empties the store until the next Sync.
- The empty store is kept across reloads, and the saved items stay.
- The next Sync reads the whole shop wherever it runs, and marks nothing new (FR-018–FR-021).

**Independent Test**: browser tests T57, T49(b) and T53 step 4. Quickstart step 5, item 5.

### Tests for User Story 4

- [X] T036 [P] [US4] Write browser test T57, and T49 part (b), in `tests/browser/sync-only.spec.js` (contract T57).
  - **T57**: `boot(…, { rows: 1800 })`, as in T58, then `H.syncNow`. Save 3 cards by clicking `.heart`.
    1. `H.clearStore(frame, { keep: true })`: `H.screen()` is unchanged.
    2. `shop.resetLog()`, then `H.clearStore(frame)`:
       - `#grid` text is `The store is empty. Click Sync to read the whole shop.`, with no `article.card`;
       - `#count` text is `0 items`; `#cats` and `#filters` have no buttons or inputs;
       - `#sub` is `The store is empty · click Sync to read the whole shop`;
       - `#savedN` is `3`;
       - `H.storeCalls(shop)` is `[]`, and `#clearBtn` is hidden.
    3. **Reload with no card drawn**. Before reloading, `context.addInitScript` installs a `MutationObserver` that adds to `window.__cardsSeen` for every added `article.card` (it runs in every frame).
       - `page.reload()`, then `H.openStore`;
       - then `context.newPage()`, start the watcher and open the store there.
       - **Expect**, in both: the empty store, and `window.__cardsSeen === 0` in the store frame.
    4. **Cancelled Sync**: `shop.slow(300, ['full-read'])`, click Sync, then `#syncCancel`. Still the empty store.
    5. **Sync to the end**: `shop.slow(0)` and a `watchScreen`, then `H.syncNow`.
       - `callbacks === 1`;
       - `H.storeUnits()` equals `shop.inStockCount()`;
       - the 3 saved cards have `.heart[aria-pressed="true"]`;
       - no card has the **New since last visit** badge;
       - `#toast` is `Synced: 2,000 in stock.`, with the real count.
    6. **Clear, then back to the built-in list**: `H.clearStore(frame)`, then **Update data**, then `#resetData`. The built-in list shows.
    7. **The standalone page with no watcher tab** (set up as browser test T21's second half): `H.clearStore`, then click `#syncNew`.
       - `H.reads()` is 1;
       - no logged URL has `after=`;
       - no card is marked new;
       - `#toast` matches `/^Full refresh done: [\d,]+ items in stock\.$/`.
  - **T49 (b)**: after part (a), `H.clearStore(frame)`, then `H.syncNow(frame, { timeout: 10 * 60000 })`.
    - The same counts as part (a);
    - the number of `dates` log entries since the click is at least `Math.floor(shop.inStockCount() / 100)`.
  - They fail until T038–T043.
- [X] T037 [P] [US4] Add step 4 to browser test T53 in `tests/browser/sync-only.spec.js`. `H.clearStore` in tab 1:
  - tab 2's `screen()` is unchanged;
  - after `H.openStore` again in tab 2, it shows the empty store.

### Implementation for User Story 4

All in `index.html`, one after another (research R14; contract "Clear", "The empty store").

- [X] T038 [US4] The Clear markup.
  - In `#syncPop`, right after the `<div class="row">` holding `#syncNew` and `#syncFull` (288), add:
    ```html
    <div class="resetw" id="clearWrap" hidden><button class="linkbtn" id="clearBtn" type="button">Clear the store</button>
      <div id="clearAsk" role="group" aria-labelledby="clearQ" hidden><span class="sr" id="clearQ">Clear the store?</span>
        <p id="clearMsg" style="margin:0 0 8px;color:var(--ink)"></p>
        <div class="row"><button class="btn" id="clearYes" type="button">Clear</button><button class="btn" id="clearNo" type="button">Keep</button></div></div></div>
    ```
  - No new CSS: `.resetw`, `.linkbtn`, `.btn`, `.row` and `.sr` exist.
- [X] T039 [US4] Clear itself.
  - **Helpers**, next to `applySync()`:
    - `function unitsInStock(){return items.reduce((a,x)=>a+(x.sold?0:x.us.length),0)}`.
    - `clearAsk(on)`:
      - sets `$("clearAsk").hidden=!on;$("clearBtn").hidden=on`;
      - when `on`, sets `#clearMsg` to `` `Remove all ${unitsInStock().toLocaleString("en-IN")} listings from the store? Your saved items stay. Sync reads them back from the shop, which takes a few minutes.` `` and focuses `#clearNo`.
  - **Handlers**: `$("clearBtn").onclick=()=>clearAsk(true)`, `$("clearNo").onclick=()=>clearAsk(false)` and `$("clearYes").onclick=clearStore`.
  - **`async function clearStore()`**:
    1. `clearAsk(false)`; return if `syncBusy||live.reading`.
    2. `setItems(finish([]),{kind:"cleared",name:"Empty store",at:Date.now()})`.
    3. `live.fullAt=0`.
    4. `setSyncState({lastAt:"",lastMode:"",fullAt:""})`.
    5. `await save()`, then `syncInfo()`.
    6. `toast("The store is empty. Click Sync to read the whole shop.")`.

    It sends nothing and doesn't touch `saved`, `bfa-saved`, the lease or the visit record.
  - **In `syncInfo()`**, in both branches (before the `lv` branch's `return` and at the end), run `const hide=!unitsInStock()||syncBusy||!!live.reading;$("clearWrap").hidden=hide;if(hide)clearAsk(false);`.
  - **When the panel closes** — both the `#syncBtn` toggle (1037) and the outside click (1038) — call `clearAsk(false)`.
- [X] T040 [US4] What the empty store shows (contract "The empty store").
  - **`render()`** (684): when `!cur.length&&SRC.kind==="cleared"&&!items.length`, set `#grid` to `<div class="empty">The store is empty. Click Sync to read the whole shop.</div>`, hide `#more` and return. There is no **Clear all filters** button.
  - **`setSub()`**: after the `live.reading`/`notlive` case and before the rest, `if(SRC.kind==="cleared"){$("sub").textContent="The store is empty · click Sync to read the whole shop";liveSrcNote();return}`. This applies in every mode, including `off`.
  - **`liveSubText()`**: `from` is `the empty store` when `SRC.kind==="cleared"`.
  - **`srcInfo()`** (892–897): when `SRC.kind==="cleared"`, set `#srcInfo` to `The store is empty.`, `resetWrap.hidden=false`, and return.
    - When `SRC.kind==="live"&&!SRC.base`, the `base` text is `` `your list from the Sync of ${fmtDT(new Date(SRC.fullAt).toISOString())}` ``.
  - **`liveSrcNote()`**: when `SRC.kind==="cleared"`, use the contract's empty-store footer text, in every mode.
  - **`liveCheckLine()`**: no change; no item can open in an empty store.
- [X] T041 [US4] The Sync after a Clear.
  - **`liveSaveNow()`** (1351–1355): `base` becomes `SRC.kind==="builtin"?"builtin":SRC.kind==="cleared"?"":SRC.kind==="live"?(SRC.base??""):(SRC.base||SRC.name)`.
  - **`liveFullRead()`**: record `const wasEmpty=SRC.kind==="cleared"` before the apply. When `wasEmpty`, the toast is `` `Synced: ${n} in stock.` ``. `first` is already true, because `live.fullAt` is 0.
  - **`applySync("full")`** (1019–1026): record `const wasCleared=SRC.kind==="cleared"` first. When it is set:
    - every group gets `upd:false`;
    - `setItems(…, …, false)`;
    - the toast is `` `Full refresh done: ${list.length.toLocaleString("en-IN")} items in stock.` ``.

    `startSync("new")` already turns into `full`, because `syncSince()` returns `""` when `lastAt` and `MAXD` are empty: check this by reading `syncSince()` (959).
- [X] T042 [US4] At the start of the page, put the empty store ahead of T012's branches (research R14):
  - **(a)** `v&&v.src&&v.src.kind==="cleared"` → `items=finish([]);SRC=v.src`. No toast.
  - T012's branches (b)–(d) and its single draw stay as they are.
- [X] T043 [US4] Make the US4 tests pass.
  - From `tests/browser`, run `npx playwright test -g "T57|T53"`, then `npm test`, then `npx playwright test -g "T49"` (`@long`).
  - Fix the code, not the tests, unless a test contradicts the contract.

**Checkpoint**: all four stories work, each testable on its own.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: the docs, the opt-in real-shop tests, the full runs, the scope check, and the hand check.

- [X] T044 [P] Reword `README.md`'s "Syncing" (line 85) and "Using it with the deal watcher" (line 108) sections, about 18 lines in all (plan "Also touched"). Say that:
  - the list isn't live, and Sync is the only time the store reads the shop;
  - a Sync reads from the most expensive listing down, and the screen changes once, at the end;
  - what a Sync doesn't return leaves;
  - **Clear the store** empties the store, keeps the saved items, and the next Sync fills it;
  - opening no longer reads for grades;
  - `index.html` and `bfa-sync.js` are uploaded together.

  Leave the other sections alone.
- [X] T045 [P] Retire `waitLive` from `tests/browser/helpers.js`, along with its export, and make sure no spec still uses it. In `tests/browser/real-shop.spec.js`, replace R1–R5 with the contract's two tests, opt-in as before (`BFA_REAL_SHOP=yes`):
  - **R1**: scroll for 5 minutes, and count 0 store requests;
  - **R2**: one Sync. The in-stock count is within 1% of the shop's own count, and the page requests went from the last to the first.

  Don't run them: they run only when the user starts them.
- [X] T046 Run the full suites (quickstart steps 1 and 3), and record the results under "Validation notes" in `specs/006-sync-only-on-click/research.md`.
  - The three Node files.
  - From `tests/browser`, `npm test`, then `npm run test:all`.
  - Everything passes, with no `test.fixme` left, and `afterEach` reports no request to a real address.
  - If browser test T16's old stall (005's notes) shows up in a related test, record it; don't paper over it.
- [X] T047 Scope check (quickstart step 4, and the user's standing rule). Run the five commands of quickstart step 4:
  1. `git diff --stat main -- . ':!specs'` lists only `index.html`, `bfa-sync.js`, `README.md` and the files under `tests/` named in plan.md.
  2. `git diff --stat main -- flash-sale-capture.js data.json` prints nothing.
  3. The `bfa-sync.js` diff touches only `run()`, `afterFullRead()` and `version`.
  4. The `liveDue|…|liveById` grep prints nothing.
  5. The retired-wording grep prints nothing.

  Read the whole `git diff main -- index.html` once against plan.md's touch table. Undo anything outside it.
- [X] T048 Ask the user to do the real-shop hand check, quickstart step 5, in their everyday Chrome. **Nothing automated runs there.** Before they upload, they need the branch's test bookmarklet, which serves both `index.html` and `bfa-sync.js` 1.4.
  - The test bookmarklet loads the branch from raw.githack.com (jsDelivr as a fallback), as in features 004 and 005. So the branch must be pushed first. **Ask the user before pushing.** If they'd rather not push, the hand check waits until they upload both files (quickstart step 6).
  - Give them the steps of items 1–6 as written.
  - Item 3's page order is the proof that the real shop sorts as R13 relies on.
  - Record what they report under "Validation notes" (SC-007).
  - If the pages don't count down, or the count is off by more than 1%, stop and report. Don't change the read without the user.
- [X] T049 Report to the user:
  - what changed, from the T047 diff summary;
  - the test results;
  - the hand-check result;
  - that `index.html` and `bfa-sync.js` must be uploaded together.

  Don't commit, push or open a pull request unless the user asks.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: none.
- **Foundational (Phase 2)**: after Setup. **Blocks every story's tests.**
- **US1 (Phase 3)**: after Phase 2. The MVP.
- **US2 (Phase 4)**: after US1.
  - It changes the same functions in `index.html` (`liveFullRead`, `liveAdopt`, `liveRefused`).
  - Its tests rely on US1's removals: no automatic read can muddy the counts.
- **US3 (Phase 5)**: after US2. It rewrites `setSub()` and `liveSubText()`, which US2's read state feeds (`phase`, `price`, `paused`).
- **US4 (Phase 6)**: after US3, because it adds a branch to the rewritten `setSub()`, `liveSubText()` and `liveSrcNote()`.
  - Its tests need US2's one-update apply (T57 step 5).
  - Its markup and `clearStore()` (T038, T039) could start after US2, but they share `index.html`, so keep the order.
- **Polish (Phase 7)**: after all stories.

### Within Each Story

- Tests first; they fail. The red runs T007 and T021 fail against `main`.
- `bfa-sync.js` (T022, T023) before the `index.html` tasks that need 1.4 (T024 on).
- `index.html` tasks in the listed order: they share one file.
- Each story ends with its "make the tests pass" task (T014, T031, T035, T043).

### Parallel Opportunities

- Phase 2: T003 (stand-in) and T004 (helpers) in parallel. Then T005.
- US1: T006 (tests) can be written while T008–T013 are being done by someone else; it is a different file.
- US2:
  - T015 (Node), and T016–T019 (browser tests, all in `sync-only.spec.js`), in parallel with each other, as different files. The four browser-test tasks share one file, so one person writes them in turn.
  - T022–T023 (`bfa-sync.js`) in parallel with T020 (`live-store.spec.js`).
- US3: T032 (`sync-only.spec.js`) and T033 (`live-store.spec.js`) in parallel.
- US4: T036 and T037 share a file; together they run in parallel with T038–T042 (`index.html`).
- Polish: T044 (`README.md`) and T045 (`helpers.js`, `real-shop.spec.js`) in parallel.

---

## Parallel Example: User Story 2

```bash
# Different files, no shared unfinished work:
Task: "T015 Update the Node checks in tests/live-list.test.js"
Task: "T016–T019 Write browser tests T48, T58, T59, T49(a), T50, T53, T55, T54 in tests/browser/sync-only.spec.js"
Task: "T020 Rewrite the parked tests in tests/browser/live-store.spec.js"
Task: "T022–T023 Rewrite run() and afterFullRead() in bfa-sync.js"
# Then, one after another in index.html: T024 → T025 → T026 → T027 → T028 → T029 → T030, then T031.
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1: Setup (T001–T002).
2. Phase 2: Foundational (T003–T005).
3. Phase 3: US1 (T006–T014).
4. **Stop and validate**: browser tests T47, T52 and T56 pass; `npm test` is green apart from the `fixme`s.
   - That already fixes the user's complaint: the screen holds still and nothing reads on its own.
   - A Sync click still reads the old way: with re-checks, in ID order, with a trickle of changes.

### Incremental Delivery

1. **US1**: the store holds still. That is the MVP.
2. **US2**: one click reads the whole shop, most expensive first, as the whole truth, with one update. Upload **both** files from here on.
3. **US3**: the words match.
4. **US4**: Clear.

Each step leaves the suite green.

### Notes

- Don't upload `index.html` from US2 on without the matching `bfa-sync.js`. The page asks for 1.4 and says its files are out of step otherwise.
- [P] tasks are in different files, with no unfinished dependency.
- If a step contradicts the spec or a contract, stop and ask the user. Don't decide alone.
