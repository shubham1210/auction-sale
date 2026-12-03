---

description: "Task list for the home-page Deals of the Day feed in the deal watcher"
---

# Tasks: Faster Deals of the Day from the Shop's Home Page

**Input**: Design documents from `specs/001-homepage-deals-feed/`. Use [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/home-page-reader.md](contracts/home-page-reader.md), [contracts/watcher-interfaces.md](contracts/watcher-interfaces.md) and [quickstart.md](quickstart.md).

**Prerequisites**: the design documents above. Read research.md R1–R12 before starting: it explains *why* each choice was made, so the tasks below only say *what* to do.

**Tests**: included. The plan and the reader contract define offline guarantees G1–G8, checked by `tests/read-home-page.test.js` (plain Node, `node:assert`, no packages). Live behaviour is checked by hand with quickstart.md, because Cloudflare refuses requests from outside a browser (research R1).

**Organization**: tasks are grouped by user story. Nearly all runtime work is in the single file `flash-sale-capture.js`, so tasks touching it run one after another. Only work in *other* files is marked [P].

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (a different file, with no dependency on an unfinished task)
- **[Story]**: US1, US2 or US3 from spec.md
- Paths are relative to the repository root, `/Users/58105/web/auction-sale/auction-sale/`

## Path Conventions

- The runtime is one userscript at the root: `flash-sale-capture.js`. Its sections are: header; `// 1. WATCHLIST` and `SETTINGS`; `// 2. Matching (pure functions — no DOM)`, which ends with the Node test hook `if (typeof window === 'undefined') { module.exports = {...}; return; }`; and `// 3. Polling, state, alerts (browser only)`.
- Tests and fixtures go in the new `tests/` and `tests/fixtures/`.
- Do **not** change `index.html` or `bfa-sync.js`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: test folders and the fixtures that the reader guarantees need. Fixtures must not contain the user's name, e-mail, cart or login links, because the repository is public on GitHub Pages.

- [X] T001 Create the folders `tests/` and `tests/fixtures/`, and add the line `tests/fixtures/_source/` to `.gitignore` (create `.gitignore` at the repo root if it is missing). Untrimmed saved pages go in that folder and must never be committed.
- [X] T002 [P] Create `tests/fixtures/home-saved.html` from the home page the user saved on 2026-12-03 ("Buy From Auction.html", attached during `/speckit-specify`; if it isn't available, ask the user to put it in `tests/fixtures/_source/`).
  - **Keep**: the `<!DOCTYPE html>` line; the opening `<body class="home wp-singular … logged-in …">` tag, with `logged-in` removed; and the whole `<div id="content" class="site-content">…</div><!-- #content -->` block. That block holds the four widgets: the deals carousel (`elementor-widget-martfury-product-deals-carousel`), the three `elementor-widget-martfury-product-tabs-carousel` widgets (Home, Electronics, Groceries), and `elementor-widget-martfury-products-list` (Hot New Arrivals).
  - **Remove**: everything in `<head>` except `<title>`, all `<script>` and `<style>` blocks, the `<header id="site-header">` (account name, mini-cart, logout link), the footer, and any `_wpnonce` values.
  - Keep the browser-made carousel clones (`slick-cloned` items); the duplicate test needs them.
  - **Check by hand**: the file must not contain the account holder's name, "Hello,", "mini_cart_item", "logout" or an e-mail address.
- [X] T003 [P] Create `tests/fixtures/cf-403.html`, the Cloudflare refusal page seen on 2026-12-03. Copy `/private/tmp/claude-502/-Users-58105-web-auction-sale-auction-sale/7c1661e6-0b71-4517-9c9d-4ca4e536c3cf/scratchpad/probe1/home1.html` if it still exists. Otherwise write this 3-line page by hand: `<html><head><title>Error 403 Forbidden</title></head><body><h1>403 Forbidden</h1><script>(function(){var u='/cdn-cgi/challenge-platform/scripts/jsd/main.js?ray=a63cdb81ab76f806';})();</script></body></html>`.
- [X] T004 Create `tests/fixtures/home-no-deals.html` as a copy of `tests/fixtures/home-saved.html` with the whole deals carousel widget removed (`<div class="elementor-element … elementor-widget-martfury-product-deals-carousel" …>` up to its closing `</div>`s). It depends on T002.
- [X] T005 [P] Create `tests/read-home-page.test.js`.
  - **Runner**: a tiny runner with no dependencies: `const assert = require('node:assert')`, `const w = require('../flash-sale-capture.js')`, and `fs.readFileSync` for the fixtures. Each check is a named function; print `ok`/`FAIL` per check and exit with code 1 on any failure.
  - **Checks**: encode guarantees G1–G8 from contracts/home-page-reader.md exactly:
    - G1: `kind:'home'`; 12 unique deals; id 5174425 has name starting "Hotwav model Tab R9 Pro", `is_in_stock:true`, `prices.price:'3529600'`, `prices.regular_price:'5430100'` and a category slug `smartphones`; id 5174429 has `is_in_stock:false`; `expireSec:83433`; `dealsType:'sale'`.
    - G2: the `others` section titles are Home, Electronics, Groceries and Hot New Arrivals; 5174423 is in `deals` and not in `others`.
    - G3: id 5174417 has `images: []`.
    - G4: `cf-403.html` gives `kind:'notShop'` with `why:'Cloudflare challenge'`.
    - G5: `home-no-deals.html` gives `deals:[]`, `expireSec:null`, and the same `others`.
    - G6: `''`, `null` and `'<html><body>hi</body></html>'` give `kind:'notShop'` without throwing.
    - G7: run against `tests/fixtures/home-raw.html` only if that file exists; otherwise print `skip`.
    - G8: every product's `prices.price` matches `/^\d+$/` and `Array.isArray(attributes)`.
  - Also call `w.evaluate(product, { type: 'words', words: ['hotwav'] }, { inStockOnly: true })` on deal 5174425 and expect a truthy result. That proves home products fit the existing matcher.
  - The checks are expected to fail until T007.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**:
- the reader, the request, the peak-time measurement that decides whether to go ahead, and
- the shared ingest path that every story uses.

**⚠️ CRITICAL**: no user story work can begin until this phase is complete, **including the T011 gate**.

- [X] T006 Add the settings to the `SETTINGS` object in `flash-sale-capture.js`, after `requestTimeoutSec`. Each gets a plain-language comment like its neighbours: `homeIntervalSec: 5` (seconds between home-page reads; the panel box overrides it), `homeTimeoutSec: 15` (give up on a home-page read after this long), `homeStaleSec: 60` (a home-page copy older than this counts as out of date) and `homeStyles: ['you', 'fresh', 'plain']` (the order to try ways of reading the home page; see BFA.probeHome()). Change the header's `// @version 2.8.0` to `// @version 2.9.0`.
- [X] T007 Implement `readHomePage(html)` in section 2 of `flash-sale-capture.js`, after `asProduct`, and add `readHomePage` to the `module.exports` list in the Node test hook. Follow contracts/home-page-reader.md exactly: input, output shape (`kind, why, deals, others, sections, expireSec, dealsType, newestId`), recognition rules 1–5, and no DOM, no network, never throws.
  - **Return shape**: each product follows data-model §1 verbatim: `id`, `name`, `permalink`, `prices: { price, regular_price, currency_minor_unit: 2 }`, `images: [{ src, thumbnail, srcset }]`, `categories: [{ slug }]`, `attributes: []`, `is_in_stock`, `is_purchasable`, `sku`, `_home: { section, pos }`.
  - **`id`**: "Required. Items without one are skipped. Unique within a read." Take it from `data-product_id`, otherwise from the `post-<id>` class.
  - **`name`**: "Entities decoded with the existing `decode()`. Required."
  - **`permalink`**: "Must be `https://` on the shop's own address; otherwise left empty."
  - **`prices.price`**: "₹11,050.00" → `"1105000"`. Required. `regular_price` equals `price` when there is no `<del>`.
  - **`images`**: prefer `data-src` over `src` and `data-srcset` over `srcset`, ignoring `data:` values. "Empty array when the picture is the shop's `woocommerce-placeholder` image."
  - **`is_in_stock`**: from the `instock`/`outofstock` class. "A missing class means 'not in stock' (fail safe)."
  - **`is_purchasable`**: from the `purchasable` class.
  - **Sections**: deals, then `tabs:<title>` (only the `tabs-panel tabs-recent` panel), then `list:<title>`.
  - **Duplicates**: the first appearance of each id wins, and anything already in `deals` is dropped from `others`.
- [X] T008 Run `node tests/read-home-page.test.js` and fix `readHomePage` in `flash-sale-capture.js` until G1–G6 and G8 pass and G7 prints `skip`. Then run `node -e "require('./flash-sale-capture.js')"` to confirm the existing test hook still loads.
- [X] T009 Add `homeFetch(style)` to section 3 of `flash-sale-capture.js`, next to `fetchT()` and `get()`.
  - **Request**: build `new URL('/', location.origin)` and apply the style from contracts/watcher-interfaces.md §4:
    - `you`: `{ credentials: 'include', cache: 'no-store', headers: { Accept: 'text/html' } }`;
    - `fresh`: `credentials: 'omit'`, `cache: 'no-store'`, query `?_bfa=<Date.now()>`;
    - `plain`: `credentials: 'omit'`, `cache: 'no-store'`.
  - **Timing**: use the existing `fetchT(url, opts, SETTINGS.homeTimeoutSec * 1000)`. Record `t0`, the time to the first byte (when `fetch` resolves) and the total time (after `await res.text()`).
  - **Shared pacing (research R9)**: set `lastReq = Date.now()` when the read starts, so the next Store API request keeps its gap. Do **not** wait on `requestGapMs`.
  - **Redirects**: if `res.redirected` and `new URL(res.url).origin !== location.origin`, return outcome `offline` with `why: 'the home page is on another address'` (research R12).
  - **Return**: `{ style, status, ms, ttfbMs, bytes, html, headers: { cfCache, age, xCache, cfMitigated }, aborted, error }`. `aborted` means the time limit was hit; `error` means there was no answer. It never throws.
- [X] T010 Add `probeHome({ rounds = 3 } = {})` and `saveHome()` to the `window.BFA` object in `flash-sale-capture.js`, next to the existing `probe()`. Follow contracts/watcher-interfaces.md §2.
  - **`probeHome`**: for each style in `SETTINGS.homeStyles`, do `rounds` reads with `homeFetch`, one at a time and at least 5 s from start to start, and parse each with `readHomePage`. Print a `console.table` with columns style, status, ttfbMs, ms, bytes, kind, deals, newestId, expireSec, `ageSec` (from `endAt = start + expireSec*1000` against the smallest `endAt` seen in this probe, or the `age` header if larger), cfCache, age and xCache. Return the rows. It must not change `view`, `state.alerted` or anything in the panel.
  - **`saveHome`**: one `homeFetch` in the current style. Cut the HTML down to the `<body …>` opening tag (with `logged-in` removed) plus the `#content` block, the same trimming as T002. Remove `<script>` blocks and `_wpnonce` values, then download it as `home-raw-<YYYYMMDD-HHMMSS>.html` through a temporary `<a download>` with a Blob URL.
- [ ] T011 **GATE (manual, peak hours 12:00–19:00 IST)**: follow quickstart.md step 2.
  - In the shop tab, run `await BFA.probeHome({ rounds: 5 })` and then `await BFA.probe()`.
  - Record the table and a one-paragraph conclusion under "R1" in `specs/001-homepage-deals-feed/research.md`: which style is fastest, returns `200`, is the shop's home page, and has `ageSec` ≤ 10; and how its time compares with the Store API at the same moment.
  - If needed, reorder `SETTINGS.homeStyles` in `flash-sale-capture.js`.
  - **Stop and ask the user before continuing if no style is clearly faster than the Store API at peak** (spec assumption "Why the home page is faster").
- [X] T012 Refactor `tick()` in `flash-sale-capture.js` with **no behaviour change**.
  - **What moves**: everything from `const now = Date.now();` (after the full check's by-ID block) up to and including the `if (loud.length) { alertUser(loud); autoCart(loud)… }` block. That is: soldOut marking, `found`/`fresh`/`loud`, the Matches rebuild, `updateFeed`, `tagFeed`, `saveView`, `sendLive`, setting `status`, `state.lastCheck` and the alerts.
  - **New function**: move it into `function ingest({ pool, latest, rs, full, soldOut, unread, old, firstHit, source, started })`. It returns `{ added, baseline, found, loud }`, and `tick()` calls it. Keep `status = {…}` assignment in `tick()` so `ingest` stays source-agnostic. `source` is `'api'` from `tick()` and `started` is `tickStarted`.
  - **Check**: the panel behaves exactly as before for one session: quick checks, a full check via "Check now", a keyword watch.
- [X] T013 Apply the merge rule from data-model §5 in `flash-sale-capture.js`. This covers `updateFeed()` and the Matches rebuild inside `ingest()`.
  - **Rule (quote)**: "a read updates `price`, `mrp`, `inStock`, `name`, `link`, `img` and `at`. It never erases `cond`, `br`, `big`, `cat`, `pl`, `t`, `base`, `src` or `found`. A home read adds `cat` only when the listing has none."
  - **New listings**: set `src` ("`'home' | 'api'` — Which source first found the listing. Set once and never changed.") on listings added by `updateFeed`.
  - **Matches**: when rebuilding a Matches entry, keep `cond` and `br` from the existing entry or the feed entry when the new `slim(p)` has none.

**Checkpoint**: the reader passes its guarantees, the peak probe says go, and `tick()` runs through `ingest()` with unchanged behaviour. User story work can begin.

---

## Phase 3: User Story 1 - See a new Deal of the Day within seconds at peak time (Priority: P1) 🎯 MVP

**Goal**: a second loop reads the home page every `SETTINGS.homeIntervalSec` (5 s) during watch hours. New in-stock deals reach New listings, and watch matches reach Matches with today's full alert-to-checkout flow (FR-001, FR-003, FR-007–FR-014, FR-017, FR-018).

**Independent Test**:
- **Offline**: `BFA.testHome(<contents of tests/fixtures/home-saved.html>)` in the shop tab, with a keyword watch `hotwav`, puts 5174425 in New listings and in Matches marked NEW, plays the sound, shows the pop-up, and opens checkout with the item in the cart from Buy now.
- **Live**: quickstart.md step 4. A new deal reaches the panel within 10 s at peak, even while the status shows Store API timeouts.

### Implementation for User Story 1

- [X] T014 [US1] Add the home loop to section 3 of `flash-sale-capture.js` (research R6).
  - **State**: variables `homeTimer`, `homeNextAt`, `homeRunning`, `homeStarted` (data-model §3), and the functions `homeSchedule(ms)` and `async homeTick()`.
  - **Pacing**: start to start, at `homeIntervalMs()` = `(state.homeSec || SETTINGS.homeIntervalSec) * 1000`. Schedule the next read in a `finally` after the read's network work, as `schedule()` does, so the wait is `Math.max(1000, interval − elapsed)`. Never run two reads at once: if `homeRunning`, return.
  - **Shared rules**: use `windowAt()`, sleeping until `nextWindowStart()` outside watch hours, and with the same end-of-window guard as `schedule()`. Use `haveLock()` and set `status.standby` when another tab holds the lock.
  - **Start/stop**: start the loop from `BFA.start()` (`homeSchedule(0)`) and clear `homeTimer` in `BFA.stop()`.
  - **Check now**: make the "Check now" (`data-a="scan"`) handler also call `homeTick()`.
  - **Shared state**: keep `homeTick` independent of `running`, `timer` and `nextAt`. Neither loop may wait for the other (FR-017).
- [X] T015 [US1] Implement the ingest of a successful read in `homeTick()` in `flash-sale-capture.js`.
  - **Read and parse**: call `homeFetch(state.homeStyle || SETTINGS.homeStyles[0])` and then `readHomePage(html)`.
  - **Pool**: build `pool` (a Map by id) with **deals first, then others**, in page order (FR-009).
  - **Arrivals (research R8)**: do *not* use `feedArrivals()`. Any in-stock product not yet in `view.feed` is an arrival. On the first successful read after page load (`!homeStarted`), mark unseen products `base: 1` unless they are deals whose id is higher than the highest id already in `view.feed`; then set `homeStarted = true`. New listings from a home read get `src: 'home'` and `pend: 1` (data-model §5: "Set when the home page found the listing first: its condition and brand are still unknown").
  - **Hand-off**: call `ingest({ pool, latest: [...deals, ...others], rs: rules(), full: false, source: 'home', started: readStart, firstHit })`. Alerts then follow today's rules: only watch matches alert, and keywords that aren't `ready` don't alert (clarification Q4; FR-011, FR-012).
  - **Status**: save the read as `homeLast` (the HomeRead fields from data-model §2: `started, ms, style, status, outcome:'ok', deals, others, added, expireSec, dealsType, newestId`) and push it into a rolling `homeRecent` array capped at 60.
- [X] T016 [US1] Make the full check's Matches rebuild in `ingest()` (`flash-sale-capture.js`, the `const byId = new Map(full ? [] : view.matches…)` line) keep every existing match whose `found` is later than the full check's `started`. Matches added by home reads during a long full check then aren't dropped (plan Design Overview item 4).
- [X] T017 [US1] Update `renderStatus()` in `flash-sale-capture.js` for the normal, working case, following contracts/watcher-interfaces.md §1.2.
  - **Title**: `Watching · home page every ${homeSec} sec · listings every ${SETTINGS.intervalSec} sec`.
  - **Sub-line**: put the home part first, joined with ` · `: `Home page: reading…` while `homeRunning`; `Home page: ${n} new deal(s) ${ago} (answered in ${secs})` when the last read added listings; `Home page: nothing new ${ago} (answered in ${secs})` otherwise. Then add the existing `Next check … · lastCheckTxt()` text unchanged. Use the existing `plural()`, `secs`-style formatting and `when()`/`untilTxt()` helpers.
- [X] T018 [US1] Add `home()` and `testHome(html)` to `window.BFA` in `flash-sale-capture.js` (contracts/watcher-interfaces.md §2).
  - **`home()`**: returns `{ style, next: homeNextAt, running: homeRunning, streak: homeStreak, last: homeLast, recent: homeRecent }`. Declare `homeStreak` now; US3 fills it in.
  - **`testHome(html)`**: runs `readHomePage(html)` and the same ingest path as T015 without any network, then returns the read. It returns `null` with a console note when this tab isn't the checking tab (`!haveLock()`).
- [ ] T019 [US1] Validate User Story 1 with `tests/read-home-page.test.js` and quickstart.md step 4, and record results in `specs/001-homepage-deals-feed/research.md`.
  - **Offline**: run `node tests/read-home-page.test.js`. In the shop tab, add the keyword `hotwav`, paste the contents of `tests/fixtures/home-saved.html` into `BFA.testHome(…)`, and confirm the Independent Test above.
  - **Live**: follow quickstart.md step 4. Confirm with `BFA.home().recent` that start-to-start gaps are ≥ 5 s and reads never overlap (SC-007).
  - Note anything that failed in `specs/001-homepage-deals-feed/research.md` under a new "Validation notes" heading.

**Checkpoint**: User Story 1 works on its own. Deals arrive from the home page within seconds, with today's alerts and one-click checkout. This is the MVP.

---

## Phase 4: User Story 2 - Keep the panel and every current feature exactly as they are (Priority: P2)

**Goal**:
- the only new control is the "Home page every … sec" box;
- "Check every … sec" works as today;
- details the home page lacks get filled in;
- one listing means one card and one alert (FR-001, FR-002, FR-013, FR-015, FR-016, FR-019).

**Independent Test**: quickstart.md step 5. The panel matches v2.8.0 apart from the new box. Both boxes are remembered and independent. A home-found listing gets its condition tag after a regular check. A listing found by both sources has one card and one alert.

### Implementation for User Story 2

- [X] T020 [US2] Add the "Home page every … sec" box to `flash-sale-capture.js` (contracts/watcher-interfaces.md §1.1).
  - **Markup**: in the panel HTML's `<div class="pace">`, right after the "Check every" `<label class="every">`, add `<label class="every">Home page every <input type="number" min="5" max="3600" step="1" inputmode="numeric" title="Seconds between reads of the shop's home page (5 at the fastest). Empty it for the default, 5."> sec</label>`.
  - **Binding**: bind it as `ui.homeSec` next to `ui.sec`, and set its value from `state.homeSec || SETTINGS.homeIntervalSec`.
  - **Handler**: add `setHomeSec(raw)`, modelled on `setIntervalSec()`. Apply the rule from data-model §4 verbatim: "The box rejects values below 5 and above 3600". An empty, zero or invalid value goes back to `SETTINGS.homeIntervalSec`; clamp to 5–3600; save in `state.homeSec` only when it differs from the default, otherwise `delete state.homeSec`; call `save()`; flash `.ok` for 1.5 s; and, if `!homeRunning && windowAt()`, reschedule with `homeSchedule(Math.max(1000, homeIntervalMs() − (Date.now() − homeLast?.started)))`. A read in progress is not interrupted.
  - **Console**: add `homeInterval(sec)` to `window.BFA`, mirroring `interval(sec)`.
  - **Leave alone**: `setIntervalSec()` and the quick-check `schedule()` (FR-002).
- [X] T021 [US2] Fill in missing details and keep the Condition filter fair, in `flash-sale-capture.js` (FR-015).
  - In `feedItems()`, change the condition test so a listing with `pend` passes: `(f.pend || condMatches(f.cond || '', cond))`.
  - In `updateFeed()`, when the reading source is `'api'`, clear `pend` on every listing the pool returns, after merging `slim(p)`, which now brings `cond` and `br`.
  - In the `ingest()` Matches rebuild, take `cond` from the feed entry when the match lacks one.
- [X] T022 [US2] Check, and fix if needed, that both sources share alert and cart memory in `flash-sale-capture.js` (FR-013, SC-004).
  - **What to confirm**: `state.alerted[id]` is set once by whichever `ingest()` call sees the match first; `autoCart()` skips ids in `state.carted` or `cartInfo`; and `tagFeed()` keeps the `Match:` tag in line.
  - **How**: run `BFA.testHome(home-saved)` twice in a row and then press "Check now". Expect one NEW card, one sound and pop-up, and at most one auto-cart attempt per matching id.
- [ ] T023 [US2] Validate User Story 2 with quickstart.md step 5.
  - Compare the panel with v2.8.0 (`git stash` or a copy of the old file in another browser profile).
  - Set the home box to 8, reload and confirm it is kept, and that "Check every" still controls the quick check (`BFA.interval()` / `BFA.homeInterval()`).
  - Confirm the condition tag appears on a home-found listing after a full check.

**Checkpoint**: User Stories 1 and 2 both work. The panel is unchanged apart from the box, and the regular checks complete the picture.

---

## Phase 5: User Story 3 - Know the home-page check is working, and keep going when it isn't (Priority: P3)

**Goal**:
- refusals, slowness, layout changes and out-of-date copies show in the status line and notes;
- they never empty the lists;
- they never stop the regular checks;
- reading recovers on its own (FR-004, FR-006, FR-020–FR-024, SC-006).

**Independent Test**: quickstart.md steps 6–8. `BFA.testHome(cf-403)` shows the security-check text and backs off without removing listings. `BFA.testHome(home-no-deals)` shows the "no Deals of the Day" note once and still uses the other sections. Blocking `/` in DevTools shows "no connection", and the normal pace resumes within a minute of unblocking.

### Tests for User Story 3

- [X] T024 [P] [US3] Make sure `tests/read-home-page.test.js` checks G4 (`cf-403.html` → `notShop`, `Cloudflare challenge`) and G5 (`home-no-deals.html` → `deals: []`, `expireSec: null`, `others` unchanged), as asserted in T005. Add a check that a 200 page with `<title>Just a moment...</title>` and `/cdn-cgi/challenge-platform/` but no product markup gives `why: 'Cloudflare challenge'`. Run it.

### Implementation for User Story 3

- [X] T025 [US3] Classify every home read in `homeTick()` (`flash-sale-capture.js`) into the data-model §2 `outcome` enum (research R5, R10).
  - **The outcomes**:
    - `slow` when `homeFetch` reports `aborted`;
    - `offline` when it reports `error`, or on the cross-origin redirect;
    - `refused` for status 403, 429 or 503, or when a `cf-mitigated` header is present;
    - `notShop` when `readHomePage` returns `kind: 'notShop'`;
    - `noDeals` when `kind: 'home'` but `deals` is empty and no Deals section was found;
    - otherwise `ok`.
  - **What each outcome does**:
    - `refused` and `notShop` raise `homeStreak` and set the next wait to `Math.min(SETTINGS.maxBackoffMin * 60000, homeIntervalMs() * 2 ** homeStreak)`.
    - `ok` and `noDeals` reset `homeStreak` and `homeSlowStreak` (FR-023).
    - `slow` raises `homeSlowStreak` and keeps the normal pace.
    - `offline` keeps the normal pace.
  - **Always**: run ingest **only** for `ok` and `noDeals`. Never change `view` on any other outcome (FR-021). Store every read in `homeLast` / `homeRecent`.
  - **Recovery**: in the existing `online` event listener, also call `homeSchedule(0)` when the last home read was `offline`. In `catchUp()`, also catch up the home loop when `homeNextAt` is overdue by more than `Math.max(60000, homeIntervalMs() * 3)`.
- [X] T026 [US3] Add request-style fallback in `homeTick()` (`flash-sale-capture.js`), modelled on the Store API `VARIANTS` / `state.level` handling (research R1).
  - **Fallback**: on `refused` or `notShop`, move `state.homeStyle` to the next entry in `SETTINGS.homeStyles`, if any, and `save()`. On `ok`, keep it.
  - **Reset**: add `delete state.homeStyle;` inside the existing `if (state.ver !== VERSION) { … }` block, so a version change starts again from the first style.
  - **Logging**: log `[BFA watcher] home page: switched to read style …` with `console.info`, as the existing variant switch does.
- [X] T027 [US3] Implement the freshness check in `homeTick()` (`flash-sale-capture.js`), following research R2 and the data-model §3 fields `minEndAt`, `endDay` and `staleSince`.
  - **Age of the copy**: for each `ok` read with `expireSec`, set `endAt = started + expireSec*1000`. Reset `minEndAt` when `endAt > minEndAt + 3600000` or the local date differs from `endDay`. Set `minEndAt = Math.min(minEndAt, endAt)`, then `ageSec = Math.max((endAt − minEndAt) / 1000, Number(headers.age) || 0)`.
  - **Out of date**: the copy is out of date when `ageSec > SETTINGS.homeStaleSec`. Set and clear `staleSince` to match.
  - **Cross-check**: also mark it out of date when, for 3 home reads in a row spanning at least 30 s, `Math.max(...view.feed.filter(f => f.src === 'api' && f.inStock).map(f => f.id))` is greater than the read's `newestId`.
  - **Clarification Q3**: deals from an out-of-date copy are still ingested and alerted (FR-006).
- [X] T028 [US3] Add the failure texts and notes to `renderStatus()` and the note area in `flash-sale-capture.js`. Use the exact wording in contracts/watcher-interfaces.md §1.2 and §1.3.
  - **Sub-line texts**:
    - `Home page slow: no answer within ${SETTINGS.homeTimeoutSec} s` when `homeSlowStreak >= 3`;
    - `Home page refused (HTTP ${status}); next try ${untilTxt(homeNextAt)}`;
    - `Home page sent a security check page; next try …`;
    - `Home page: no connection`;
    - `Home page copy looks about ${n} min old`.
  - **Dot**: set the tone to `warn` while the home part is failing and the regular checks are fine.
  - **Note (FR-022)**: the one-time note `The shop's home page has no Deals of the Day section right now; using its other sections and the regular checks.` Guard it with `notedNoDeals`.
  - **Note (FR-006)**: the out-of-date note `The home page the watcher gets looks out of date (about ${n} min old). Deals from it are still shown and alerted.` Show it when `staleSince` is set and clear it when it isn't. Use the existing `.note` rendering, extending it to hold more than one line if needed.
- [ ] T029 [US3] Validate User Story 3 with quickstart.md steps 6, 7 and 8: `BFA.testHome` with `cf-403.html` and `home-no-deals.html`; DevTools "Block request URL" on `/`, then unblock; a 10-minute background tab; and the out-of-date style test. Note results under "Validation notes" in `specs/001-homepage-deals-feed/research.md`.

**Checkpoint**: all three user stories work independently.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T030 [P] Update `README.md`:
  - **File table**: in the `flash-sale-capture.js` row, say the watcher also reads the shop's home page every 5 s (the "Home page every … sec" box) for Deals of the Day, while the newest-listings check keeps its own "Check every … sec" pace.
  - **New section**: add a short "Reading the home page" section covering what the home-page part of the status line means, `BFA.probeHome()` and `BFA.saveHome()`, and that the shop tab should be on `buyfromauction.in`, not `www.` (research R12).
- [X] T031 Update the header `// @description` and the top-of-file usage comment ("The panel: …" list) in `flash-sale-capture.js` to mention the home-page reads and the new box, in the same plain style.
- [ ] T032 Capture `tests/fixtures/home-raw.html` with `await BFA.saveHome()` during watch hours (quickstart step 3).
  - Check by hand that it has no name, e-mail, cart or logout link.
  - Run `node tests/read-home-page.test.js` so G7 runs.
  - Confirm `dealsType: 'sale'` and 12 deals in the raw server HTML (research R11, "To confirm on the live page").
- [ ] T033 Run the whole of quickstart.md once more on a peak afternoon. Record the SC-001 and SC-002 measurements (the share of new deals in the panel within 10 s, and the share found first by the home page) under "Validation notes" in `specs/001-homepage-deals-feed/research.md`.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies. T004 needs T002.
- **Foundational (Phase 2)**: needs Setup.
  - T007 needs T005 (tests first), and T008 needs T007.
  - T009 needs T006, and T010 needs T007 and T009.
  - **The T011 gate needs T010 and blocks all later phases.**
  - T012 and T013 can be done before or after the gate, but before US1.
- **User Story 1 (Phase 3)**: needs all of Phase 2. Order: T014 → T015 → T016 → T017 → T018 → T019.
- **User Story 2 (Phase 4)**: needs US1's T014 and T015, because the box drives the home loop and `pend` comes from home ingest. Order: T020 → T021 → T022 → T023.
- **User Story 3 (Phase 5)**: needs US1's T014, T015 and T018 (`testHome` is used for validation). T024 can start any time after T005. Order after that: T025 → T026 → T027 → T028 → T029.
- **Polish (Phase 6)**: T030 any time after T020. T031 after T020. T032 after T010. T033 last.

### User Story Dependencies

- **US1 (P1)**: depends only on Foundational. It is the MVP.
- **US2 (P2)**: builds on US1's home loop (the box controls it, and `pend` comes from it). It can be tested on its own once US1 exists.
- **US3 (P3)**: builds on US1's home loop. It doesn't depend on US2, so US2 and US3 can be done in either order.

### Within Each User Story

- Everything in `flash-sale-capture.js` runs in order (one file).
- Each story ends with its validation task (T019, T023, T029) before moving on.

### Parallel Opportunities

- Phase 1: T002, T003 and T005 touch different files and can run together. T004 follows T002.
- T024 (test file) can run alongside any `flash-sale-capture.js` task in Phase 5.
- T030 (`README.md`) can run alongside any task after T020.
- The live validations (T011, T019, T023, T029, T032, T033) need peak hours and the user's logged-in tab. Batch them into one afternoon where possible.

---

## Parallel Example: Setup and User Story 3

```bash
# Phase 1, different files, together:
Task: "T002 Create tests/fixtures/home-saved.html (trimmed saved page)"
Task: "T003 Create tests/fixtures/cf-403.html (Cloudflare refusal page)"
Task: "T005 Create tests/read-home-page.test.js with guarantees G1–G8"

# Phase 5, test file alongside the main file:
Task: "T024 [US3] Add the 'Just a moment' check to tests/read-home-page.test.js"
Task: "T025 [US3] Classify home reads in homeTick() in flash-sale-capture.js"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1: Setup (fixtures and tests).
2. Phase 2: the reader, the request and the probe. **Run the T011 gate on a peak afternoon.** If the home page isn't clearly faster, stop and revisit the spec with the user.
3. Phase 2 continued: `ingest()` refactor and merge rule.
4. Phase 3: User Story 1.
5. **Stop and validate** (T019). The user can already use it: deals arrive from the home page at the 5 s default, with today's alerts and checkout.

### Incremental Delivery

1. MVP (US1). Ship it as `@version 2.9.0`; Tampermonkey picks up the update.
2. US2: the box, details filled in, a dedupe check. Ship.
3. US3: failure handling, fallback, freshness, messages. Ship.
4. Polish: README, header, raw fixture, final peak measurements.

### Notes

- Keep each commit to one task or a small group of tasks, with messages in the repo's style ("Deal watcher: …").
- After any change to `flash-sale-capture.js`, run `node tests/read-home-page.test.js` and `node -e "require('./flash-sale-capture.js')"`.
- Never commit untrimmed saved pages. `tests/fixtures/_source/` is ignored by git for this reason.
- Do not add user-agent spoofing, challenge solving or hidden-iframe loading (FR-005, FR-020).
