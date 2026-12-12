---

description: "Task list for feature 005: the Browse store fills the screen and fits phones, filters by condition, hides sold items and adds to cart; the watcher's controls fold away"
---

# Tasks: Browse Store Fills the Screen, Filters by Condition, Hides Sold Items and Adds to Cart; the Watcher's Controls Fold Away

**Input**: design documents in `specs/005-store-layout-cart/`:
- [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md) and [quickstart.md](quickstart.md);
- the contracts [store-page.md](contracts/store-page.md), [watcher-panel.md](contracts/watcher-panel.md), [bfa-sync.md](contracts/bfa-sync.md) and [browser-tests.md](contracts/browser-tests.md).

**Prerequisites**: read plan.md's "What changes and what doesn't" first, and **change nothing it doesn't list**. That is the user's standing instruction: only touch the part that needs to change; everything else is working fine.
- Research R1–R14 explain *why*; the tasks say *what*.
- Exact words and labels are in the contracts. Copy them, don't paraphrase.

**Tests**: requested. The spec's success criteria are checked on the stand-in first (as in feature 004). They run in this order:
1. Node checks for the pure rules (`tests/live-list.test.js`).
2. Playwright against the stand-in shop (`tests/browser/`).
3. The real shop, by the user's hand in their everyday Chrome, with nothing automated there.

Each story's tests are written before its code, and should fail until the code exists.

**Organization**: by user story, US1–US5 as in spec.md.
- The runtime work is in `index.html`, `bfa-sync.js` and `flash-sale-capture.js`. Tasks that touch the same file run one after another.
- **[P]** marks work in a *different* file with no unfinished dependency.

**Test ids**: browser tests are named "browser test T31" and so on, after [contracts/browser-tests.md](contracts/browser-tests.md). They are not the task ids (T001 …).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (a different file, no dependency on an unfinished task).
- **[Story]**: US1–US5 from spec.md.
- Paths are relative to the repository root, `/Users/58105/web/auction-sale/auction-sale/`.

## Path Conventions

- **Runtime**: `index.html` (the inline script and its CSS), `bfa-sync.js` and `flash-sale-capture.js`, all at the root. Line numbers are hints, from `main` at `ef57339`. Each task names the functions to change.
- **Tests**:
  - `tests/live-list.test.js`: plain Node, no packages;
  - `tests/browser/`: Playwright, development-only (`shop-stand-in.js`, `helpers.js`, `live-store.spec.js`).
- **Don't change**:
  - `data.json`, `tests/slow-shop.js`, `tests/read-home-page.test.js`, `tests/keywords.test.js`, `tests/fixtures/`, `tests/browser/real-shop.spec.js` and `tests/browser/playwright.config.js`;
  - anything in plan.md's "Not touched" list, including every `.phone` rule in the watcher;
  - the watcher's internal `const VERSION = '2.1.0'`. Changing it resets the saved request styles.
- **Commits**: don't commit or push unless the user asks.

---

## Phase 1: Setup

**Purpose**: the branch, a baseline, and the two hand measurements that settle `levelOf()` and `_fields`.

- [X] T001 Create the branch from `main`, and confirm the starting point, as research R14 says.
  - Run `git switch -c 005-store-layout-cart main`. `main` is `ef57339`, where feature 004 is merged.
  - `git status` should show only the untracked `specs/005-store-layout-cart/`, plus `.specify/` and `.claude/` changes if any. Leave them; don't commit them as part of this feature.
- [X] T002 Record a baseline before changing anything, under a new heading `## Validation notes` at the end of `specs/005-store-layout-cart/research.md`.
  - Run `node tests/live-list.test.js`, `node tests/read-home-page.test.js`, `node tests/keywords.test.js`, `node -e "require('./flash-sale-capture.js')"` and `node -e "require('./bfa-sync.js')"`. The test files must report that they passed, and the two `require`s must print no error.
  - Run `cd tests/browser && npm test`. Browser tests T0–T30, except the `@long` ones, must pass.
  - If anything fails, stop and tell the user: the failure doesn't come from this feature.
- [ ] T003 M1, by the user, by hand (quickstart step 1, research R7): ask the user to run `[...new Set(BFA.feed().map(f => f.condition))].sort()` in their everyday shop tab's console. It sends no requests.
  - Record the list under "Validation notes" in `specs/005-store-layout-cart/research.md`.
  - **Decision**: if every grade reads well as the last part after `>` without the word "Condition", keep `levelOf()` as in [contracts/bfa-sync.md](contracts/bfa-sync.md). Otherwise write the adjusted rule there, and in research R7, before T022.
  - It can run alongside Phase 2 and US1.
- [ ] T004 M2, by the user, by hand, optional (quickstart step 1, research R6): the size of one page of 100 listings with and without `attributes`.
  - Record `more` under "Validation notes".
  - **Decision**: up to 50%, ask for `attributes`. Over 50%, use `attributes.taxonomy,attributes.name,attributes.terms.name`, but only if the shop honours nested `_fields` on that page; check by hand with one more request. Write the decision there before T022.
  - If the user skips it, use `attributes`.

---

## Phase 2: Foundational (test harness)

**Purpose**: the helpers every story's tests use. Folding (US5) would otherwise break browser tests T6 and T8, which click **Check now**.

**⚠️ CRITICAL**: done before any story's tests.

- [X] T005 Add three helpers to `tests/browser/helpers.js`, and export them (contract "Helpers"):
  - `openControls(page)`: if `#bfa-w`'s shadow root has `.panel.fold`, click `#bfa-w [data-a="fold"]` and wait until `.status` is visible. Otherwise do nothing.
  - `standalone(browser, { width = 1440, height = 900, phone = false, ua = null, shop = createShop() } = {})`:
    - opens a new context with that viewport (`isMobile` and `hasTouch` when `phone`, `userAgent` when `ua`);
    - calls `setup(context, shop)`, then `page.goto(FINDER)`, and waits for `#grid .card`;
    - returns `{ context, page, frame: page.mainFrame(), shop, blocked }`.
  - `layout(frame)`: one `frame.evaluate` returning:
    - `{ docScroll, docClient, filtersScroll, filtersClient }`;
    - the left and right margins of `.bar`, `.page` and `footer` against `innerWidth`;
    - `cols`, the number of tracks in `getComputedStyle(#grid).gridTemplateColumns`;
    - `cardWidths` (the first 24 visible cards);
    - `firstCardTop`;
    - `minFont`, the smallest computed `font-size` of a visible element with its own text;
    - `minButton`, the smallest height of a visible `button`, `select` or `.achip`;
    - `minInputFont`.
- [X] T006 In `tests/browser/live-store.spec.js`, make `sellViaWatcher` (about lines 151–159) call `await H.openControls(page)` just before it clicks `#bfa-w [data-a="scan"]`.
  - Run `npm test`: T0–T30 still pass, because `openControls` does nothing while no panel has `.fold`.

**Checkpoint**: the harness is ready; the stories can begin.

---

## Phase 3: User Story 1 - The store uses the whole window, on any screen (Priority: P1) 🎯 MVP

**Goal**:
- the page fills the window, with 8 or more cards per row at 2,560 px;
- it fits phones from 320 px with no sideways scroll;
- the categories sit at the top of the filters;
- the market row is gone (FR-001–FR-008a).

**Independent Test**: browser tests T31–T36 on the standalone page and in Browse store, plus T3 and T8 unchanged; quickstart step 6, items 1–3.

### Tests for User Story 1

- [X] T007 [US1] Add browser tests T31–T36 to `tests/browser/live-store.spec.js`, as [contracts/browser-tests.md](contracts/browser-tests.md) describes. Use `H.standalone()` and `H.layout()`. Run them: they fail before T008.
  - T31: 2,560 × 1,200 has margins of 24 px or less and at least 8 columns, and no `#rail` or `#mkh` element. At 1,440 × 900, `firstCardTop < 900`.
  - T32: every card width is 200–280 at 960, 1,000, 1,173, 1,440, 2,560 and 3,000 px. Type a search that leaves 3 results at 2,560 px: they are 200–280 px and the first starts at the grid's left.
  - T33: at 320, 375 and 430 (`phone: true`), and 700, 1,000, 1,440, 2,560 and 3,000:
    - `docScroll === docClient`, and `filtersScroll <= filtersClient`;
    - `#q`, `#syncBtn`, the **Update data** button, `#savedBtn` and `#sort` are visible, inside `[0, innerWidth]`;
    - `#fopen` is visible below 960.
  - T34: at 1,440, set a search, the category with the most items, the "₹500–2,000" preset, scroll 1,200 px, and open an item. `setViewportSize` to 700, then back to 1,440: `#q`'s value, `st.cat`, the `pmin`/`pmax` boxes and `#drawer.on` are unchanged, and `scrollY > 0`.
  - T35, phone 375 × 812: `cols === 2`, `minButton >= 40`, `minFont >= 12` and `minInputFont >= 16`.
    - `#fopen` opens a sheet whose first `.fg` is `#catGroup`. Clicking a `.cat` leaves the sheet open and adds a chip with that name.
    - An opened item's `#drawer` is as wide as the window.
    - Repeat inside Browse store: `H.startWatcher` in a phone context with an iPhone `ua`, then `H.openStore`, with the same checks in the store frame.
  - T36, at 1,440:
    - `#cats` is inside `#filters`; 8 `.cat` rows are visible; `#catMore` reads "Show all N", where N is the number of `.cat` buttons.
    - After `#catMore`, all are visible. Choose the 15th, then **Show fewer**: it is still visible and `aria-pressed="true"`.

### Implementation for User Story 1

All in `index.html`, one task after another.

- [X] T008 [US1] Widths and the grid (research R1, store-page contract "Widths").
  - In the CSS, `.bar` (line 39), `.page` (84) and `footer` (239) lose `max-width:1320px` and `margin:0 auto`, with side padding 24 px. `.bar` keeps its 12 px top and bottom padding; `.page` keeps 22 px top and 60 px bottom.
  - `.grid` (134) stays `repeat(auto-fill,minmax(200px,1fr))` with `gap:16px`.
  - Change every `@media (max-width:900px)` (242) to `(max-width:959px)`. Inside it, `.grid` becomes `repeat(auto-fill,minmax(180px,1fr))` with `gap:10px` (it was `repeat(2,1fr)`).
  - In `@media (max-width:480px)` (258), add `.grid{grid-template-columns:repeat(2,1fr)}`. Its 12 px side padding is already there for `.bar` and `.page`; add `footer{padding:0 12px 40px}`.
- [X] T009 [US1] Phones: the header fits, buttons are easy to tap, and typing doesn't zoom (research R2, FR-005).
  - In the `#savedBtn` markup, wrap the word "Saved" in `<span class="lbl">`, and give the button `aria-label="Saved"`.
  - In `@media (max-width:480px)`: `.savedbtn .lbl{display:none}`.
  - New `@media (max-width:400px)`: `.brand b{font-size:15px;max-width:5.6em;line-height:1.05}`, so the name wraps to two lines.
  - In `@media (max-width:959px)`:
    - `min-height:40px` for `.btn`, `.upbtn`, `.savedbtn`, `.fbtn`, `.achip`, `.presets button`, `.cat`, `.cartbtn`, `#sort` and `.iconbtn`;
    - `.heart{width:40px;height:40px}`;
    - `font-size:16px` for `input` and `select`;
    - `font-size:12px` for `.b`, `.spc`, `.opt .c` and `.flink small`;
    - `.stk{width:58px;height:58px}` and `.stk small{font-size:12px}`.
  - Check T33 and T35 at 320 px. If the header still overflows, shorten `.hacts`'s gap to 4 px at 400 px and below. Don't hide any button.
- [X] T010 [US1] Fix the filter column's sideways scroll (research R3): `.drow` (line 71) and `.prow` (around line 113) become `grid-template-columns:repeat(2,minmax(0,1fr))`, and `.drow input` and `.prow input` get `min-width:0`.
- [X] T011 [US1] Categories into the filters (research R4, FR-008a, store-page contract "Filters").
  - **Markup.** Remove `<nav class="cats" id="cats" aria-label="Categories"></nav>` from the header (line 318). In `#filters`, after `.fhead`, add the first group `<div class="fg" id="catGroup"><h3>Category</h3><div id="cats" class="catlist" role="group" aria-label="Categories"></div><button class="linkbtn" id="catMore" type="button" hidden></button></div>`.
  - **CSS.** Replace the `.cats` and `.cat` rules (77–81):
    - `.catlist{display:flex;flex-direction:column;gap:2px}`;
    - `.cat{display:flex;justify-content:space-between;align-items:center;width:100%;text-align:left;border:0;background:none;border-radius:8px;padding:6px 8px;font-size:14px;cursor:pointer}`;
    - `.cat[aria-pressed="true"]{background:var(--ink);color:var(--surface)}`;
    - `.cat .c` muted, with `margin-left:8px`;
    - `.cat[hidden]{display:none}`;
    - `#catMore{margin-top:6px}`.
  - **`.filters`** (105): `top` becomes the header's height plus 16 px (about `calc(env(safe-area-inset-top,0px) + 86px)`), and `max-height:calc(100vh - 102px)`. Check it in T31 at 1,440 × 900.
  - **`buildCats()`** (556–560) builds the same buttons, in the same order, with the same text. Add a `let catAll=false;` beside `st`, not stored.
    - Unless `catAll`, buttons after the 8th get `hidden`, except the chosen one (`st.cat`).
    - `#catMore` is hidden when there are 8 or fewer. Otherwise it reads `Show all ${n}` or `Show fewer`.
  - **A listener on `#catMore`** toggles `catAll` and calls `buildCats()`. The `#cats` click listener (561) stays as it is.
  - **Check**: browser test T3 still passes. The text of `#cats` must equal `main`'s, so `#catMore` stays outside `#cats`.
- [X] T012 [US1] Remove the market row (research R5, FR-008).
  - Delete `<section aria-labelledby="mkh">…</section>` (322–326) and `function buildRail(){…}` (666–670).
  - Remove the `buildRail()` calls in `probe()`'s `fin` (852), `setItems()` (861), `liveCounts()` (1338) and the start-up line (1428). Keep the rest of each line.
  - Delete the CSS `.rail-h`, `.rail-note`, `.rail` and every `.mcard` rule (85–98, except `h2` at 86). Keep `.v` and its colours (99–101).
  - `grep -n "rail\|mcard\|mkh" index.html` finds nothing left.
- [X] T013 [US1] Run browser tests T31–T36, then the whole `npm test`. T3, T5, T8, T10 and T22 must still pass.
  - Fix `index.html` until they all do. Don't edit a test to fit, unless the contract says so.
  - Record the result under "Validation notes".

**Checkpoint**: US1 is done and shippable on its own (MVP).

---

## Phase 4: User Story 2 - Sold items don't show (Priority: P1)

**Goal**: **Hide sold-out items** is ticked by default, and a sold card leaves at once. Unticking shows this visit's sold items, marked (FR-016–FR-020).

**Independent Test**: browser tests T6 (rewritten), T37 and T38, with T9, T10 and T19 unchanged; quickstart step 6, item 5.

### Tests for User Story 2

- [X] T014 [US2] In `tests/browser/live-store.spec.js`, rewrite browser test T6, and add T37 and T38, as the contract says. Run them: they fail before T015.
  - **T6**: after the sale (via `sellViaWatcher`, which now calls `openControls`):
    - within 5 s, `cardFor(link).inGrid === false`, and `#count` drops by one;
    - untick `#fSold`: the card is back with class `sold` and `.b.sold` "Sold out";
    - tick it: gone.
  - **T37** (`@long`), live store sorted by `disc`:
    - take 5 cards on screen, `shop.sell()` each, and wait for the on-screen check;
    - each card leaves `#grid` within 5 s of the check's answer;
    - `#count`, `#cats .cat[data-cat=""] .c` and `#cUnits` drop accordingly;
    - untick `#fSold`: 5 `.card.sold`; tick: 0;
    - untick, then `clearAll()`: `#fSold` is checked again;
    - the chip "Sold-out items shown" appears while unticked.
  - **T38**: open an item, `shop.sell()` it, and wait for its check:
    - `#drawer.on` stays, and `#dCheck` matches `/^Sold · checked with the shop/`;
    - the panel has no `.cartbtn`;
    - `cardFor(link).inGrid === false`.

### Implementation for User Story 2

All in `index.html`, one task after another.

- [X] T015 [US2] The option (data-model §4, store-page contract "Filters" and "Active-filter chips").
  - Add `hideSold:true` to `st` (531).
  - In the **Show** group (342), add as the first row `<label class="opt"><input type="checkbox" id="fSold" checked> Hide sold-out items</label>`.
  - A `change` listener sets `st.hideSold`, then `render(true)`.
  - `clearAll()` (601) sets `hideSold:true` and `$("fSold").checked=true`.
  - In `activeChips()` (610), when `!st.hideSold`, push `["sold","Sold-out items shown"]`. Its click handler (619) sets `st.hideSold=true`, checks `#fSold`, and redraws.
- [X] T016 [US2] The filters and the redraw (research R10).
  - **`fits()`** (605): replace the leading `!x.sold&&` with `(!x.sold||(!st.hideSold&&!x.merged))&&`.
  - **`render()`** (639):
    - delete line 641, which drops sold groups from `items` and renumbers them, so sold groups stay for the visit;
    - set `#count` from `cur.filter(x=>!x.sold).length`.
  - Every other place already skips `sold`: `buildCats`, `buildFilters`, `buildPhotoOpts`, `buildBrandOpts`, `similar`, `liveUnits`, `liveIndex` and `liveSaveNow`. Check each with `grep -n "x.sold\|!x.sold" index.html`, and change none.
- [X] T017 [US2] Remove sold cards at once (FR-017).
  - New `function dropCard(g){const el=$("grid").querySelector(\`article.card[data-i="${g.i}"]\`);if(el)el.remove();const k=cur.indexOf(g);if(k>=0){cur.splice(k,1);if(st.shown>k)st.shown--}liveCount()}`, beside `replaceCard()` (around line 1167).
  - In `liveSold()` (1185–1191), replace the final loop's `replaceCard(g)` with `if(g.sold&&st.hideSold)dropCard(g);else replaceCard(g)`, after `liveDerive(g)`.
  - The open item stays open: `liveDrawer()` already marks it, so leave it.
- [X] T018 [US2] Run browser tests T6, T9, T10, T19, T37 and T38, then `npm run test:all`. Fix `index.html` until they pass, and record the result under "Validation notes".

**Checkpoint**: US1 and US2, both P1, are done.

---

## Phase 5: User Story 3 - Filter by condition (Priority: P2)

**Goal**: each listing carries the shop's grade from reads the store already makes. Groups are keyed by grade. A Condition filter by level; grades on cards and in the detail panel. The first opening after the update reads the shop at once (FR-009–FR-015).

**Independent Test**: Node L12–L16; browser tests T39 and T40; quickstart step 6, item 4.

### Tests for User Story 3

- [X] T019 [P] [US3] Add Node checks L12–L16 to `tests/live-list.test.js`, in its existing style (plain `assert`, no packages). Run it: they fail before T022 and T023.
  - **L12**: for products with `attributes` of `[]`, `[{taxonomy:'pa_condition',terms:[{name:'Prime &gt; Good Condition'}]}]`, `[{name:'Condition',terms:[{name:'Brand:Interio By GodrejCondition:Prime > Good Condition'}]}]` and a `pa_brand`-only list, `BFASync.gradeOf(p)` equals `require('../flash-sale-capture.js').conditionOf(p)`.
  - **L13**: `levelOf` gives the [contracts/bfa-sync.md](contracts/bfa-sync.md) table, and a sensible level for each grade recorded by M1 (T003).
  - **L14**: `live.fromRows(units, rows, at).graded` lists `{u, g}` for a unit whose row has a different string `g`. It leaves out a row without `g` and a row with the same `g`.
  - **L15**:
    - `live.byIdAnswer([1,2], [{id:1, prices:{…}, is_in_stock:true, is_purchasable:true, attributes:[…Superb…]}, {id:2, prices:{…}, is_in_stock:true, is_purchasable:true}], at)` gives `inStock.get(1).g === 'Prime > Superb Condition'`;
    - `inStock.get(2)` has no `g`.
  - **L16**: `finderSnapshot([{id:1, link:'https://buyfromauction.in/product/a/', name:'A', price:100, mrp:200, inStock:true, cond:'Good Condition'}, {id:2, link:'https://buyfromauction.in/product/b/', name:'B', price:100, mrp:200, inStock:true, pend:1}], [])` gives row 1 `g === 'Good Condition'`; row 2 has no `g` property.
- [X] T020 [P] [US3] Add the opt-in grades to `tests/browser/shop-stand-in.js` (browser-tests contract "Stand-in additions"):
  - `createShop({ grades = false })`;
  - each product's `attributes`, when `grades` is on, is the Condition attribute by `id % 4`:

    | `id % 4` | Grade |
    |---|---|
    | 0 | "Prime > Superb Condition" |
    | 1 | "Prime > Good Condition" |
    | 2 | "Good Condition" |
    | 3 | none |

    The shape is `{ id: 9, name: 'Condition', taxonomy: 'pa_condition', has_variations: false, terms: [{ id, name, slug, default: false }] }`.
  - `grade(id, text)` sets or removes (`''`) one product's grade.

  With `grades` off, `attributes` stays `[]`, exactly as today.
- [X] T021 [P] [US3] Add browser tests T39 and T40 (`@long`) to `tests/browser/live-store.spec.js`, as the contract says. Run them: they fail before T024–T026.
  - **T39**, `createShop({ grades: true })`, after `H.waitLive`:
    - `#condGroup` is visible, with options "Superb", "Good" and "No grade", each count matching `items` (unsold) by `lv`;
    - ticking "Superb" makes `#count` equal its count, and every visible card has `.b.cond` "Superb";
    - the chip reads "Condition: Superb";
    - an opened item's `.dmeta .b.cond` reads "Prime > Superb Condition".
  - **T40**, before opening the store:
    - seed IndexedDB `bfa-finder` › `kv` › `dataset` in the shop's origin with a 004-format list. Rows have 15 fields and `src` has no `graded`. Include one 2-unit group whose IDs get different grades, from `id % 4` 0 and 1.
    - Open Browse store: a `full-read` request starts within 10 s, without waiting 30 minutes.
    - After it ends: every unsold item whose ID has a grade has `g` set. The 2-unit group is now two items, one per grade. A single-unit group checked before and after kept its `i`.
    - `src.graded === 1` in IndexedDB.
    - The request log has no kinds outside 004's, and the request count stays within T12's limits.

### Implementation for User Story 3

- [X] T022 [P] [US3] `bfa-sync.js` 1.3 ([contracts/bfa-sync.md](contracts/bfa-sync.md), research R6–R9):
  - **`gradeOf(p)`**: find the attribute with `taxonomy === 'pa_condition'` or `/^condition$/i.test(name)`; join its terms' names with `', '`; `decode()`; split at `/condition\s*:/i` and keep the last part; squeeze spaces; trim. It returns `''` when there is none.
  - **`levelOf(g)`**: take the last part after `>`, remove `/\s*condition$/i`, trim, and upper-case the first letter. `''` stays `''`.

    Use the rule settled by T003.
  - **`run()`**: `_fields` (line 139) becomes `"id,name,permalink,prices,images,attributes"`, or T004's nested form. The row (215) gets `g: gradeOf(p)`.
  - **`live.fromRows()`** (242–276): units may carry `g`. Add `graded: []` to the result. For each row with `typeof r.g === 'string'` whose unit exists with a different `g` (treat a missing unit `g` as `''`), push `{ u, g: r.g }`.
  - **`live.byIdAnswer()`** (277–295): an `inStock` entry gets `g: gradeOf(p)` only when `Array.isArray(p.attributes)`.
  - **API** (327): add `gradeOf` and `levelOf`; `version: "1.3"`.
  - Run `node tests/live-list.test.js`: L12–L15 pass.
- [X] T023 [P] [US3] In `flash-sale-capture.js`, `finderSnapshot()` (613–626): add `...(x.pend ? {} : { g: x.cond || '' })` to the pushed row object.
  - Nothing else in the watcher changes in this task.
  - Run `node tests/live-list.test.js`: L16 passes.
- [X] T024 [US3] `index.html`, the data (data-model §1–§3, research R8–R9). After T022.
  - **`gkey`** (483) appends `"|"+(x.g||"")`.
  - **`mergeDelta()`** (485): the copied base fields include `g:x.g||""`.
  - **`groupSyncRows()`** (982): a new group keeps `g:x.g||""`.
  - **`pack`** (513) appends the 16th field `x.g||""`. **`unpack`** (515) reads it as `g:typeof g==="string"?g:""`. The constraint: "`unpack()` reads a missing 16th field as `""`, so a 004 list still loads".
  - **`cleanSyncRows()`** (975–981) keeps `g` with the constraint "`cleanSyncRows()` keeps `g` when it is a string, cut to 120 characters with spaces squeezed, and leaves it out otherwise".
  - **`finish()`** (429) and **`liveDerive()`** set `x.lv=levelOf(x.g||"")`, through a local `const levelOf=g=>window.BFASync&&BFASync.levelOf?BFASync.levelOf(g):""` (before `bfa-sync.js` loads, the level is `""`). Then `liveStart()` re-derives `x.lv` for all items once `BFASync` is there.
  - **`liveFilesOK()`** (1130): `Number(BFASync.version)>=1.3`.
- [X] T025 [US3] `index.html`, the live list (data-model §5, research R8–R9). After T024.
  - **`liveUnits()`** (1156): each unit gets `g:x.g||""`.
  - **`liveAdd()`** (1168–1179):
    - `g` is `typeof r.g==="string"?r.g:""`;
    - the key is `gkey({t,s,g})`;
    - a new group gets `g` through `enrichRaw({…,g})`.
  - **`livePrice()`** (1180–1184): the split unit is re-added with `g:g.g||""`.
  - **New `liveGrade(list, at)`** after `liveSold()`. For each `{u,g}`:
    - find the group `G=LV.byUrl.get(u)`; skip if missing, or `G.g===g`;
    - if `G.us.length===1` and `LV.byKey` has no other unsold group for `gkey({t:G.t,s:G.s,g})`: set `G.g=g`, `liveDerive(G)`, `replaceCard(G)`;
    - otherwise remove `u` and its ID from `G` (as `livePrice` does), then `liveAdd([{id,t:G.t,s:G.s,r:G.r,u,img:G.img,pub:G.pub,fs:G.fs,g,at}],at)`;
    - if `G.us.length===0`: `G.sold=true; G.merged=true; dropCard(G)`;
    - otherwise `liveDerive(G); replaceCard(G)`;
    - rebuild `liveIndex()` before each lookup.

    Regrouping never calls `liveArrive()`.
  - **`liveFullRead()`** (1220–1258):
    - after `const ch=BFASync.live.fromRows(...)`, call `liveGrade(ch.graded,startedAt)` before `liveAdd`;
    - after a complete read, set `SRC.graded=1` before `liveSaveNow(true)`.
  - **`liveAdopt()`** (1288–1300): the rows built from the other tab's list carry `g:x.g`, and call `liveGrade(ch.graded,at)`.
  - **`liveById()`** (1263–1272): `_fields=id,prices,is_in_stock,is_purchasable,attributes`. For each `[id,p]` of `ans.inStock` with `typeof p.g==="string"`, collect `{u,g:p.g}` when it differs from the group's `g`, then `liveGrade(list,at)` before `liveAfter([])`.
  - **`liveDue()`** (1273): the condition becomes `!live.fullAt||!SRC.graded||Date.now()-live.fullAt>LIVE.fullEveryMin*60000`.
  - **Check `SRC` is saved with `graded`**: `liveSaveNow()` writes `src:SRC`. If it copies selected fields, add `graded`.
- [X] T026 [US3] `index.html`, the filter and what shows (research R7, store-page contract). After T025.
  - **`st`** (531) gains `conds:new Set()`.
  - **Markup**: after `#catGroup`, add `<div class="fg" id="condGroup" hidden><h3>Condition</h3><div id="condOpts"></div></div>`.
  - **New `buildCondOpts()`**, called from `buildFilters()` (573):
    - count unsold items by `x.lv`; hide `#condGroup` when no unsold item has `x.g`;
    - list levels with a non-empty `lv`, most common first (ties by name), each as `<label class="opt"><input type="checkbox" data-cond="${esc(lv)}" …> ${esc(lv)}<span class="c">${n}</span></label>`;
    - then "No grade" (`data-cond=""`) when any item has `lv===""`.
  - **A `change` listener** on `#condOpts` adds or removes `data-cond` from `st.conds`, then `render(true)`.
  - **`fits()`** adds `&&(!st.conds.size||st.conds.has(x.lv||""))`.
  - **`activeChips()`**: when `st.conds.size`, push `["cond","Condition: "+[...st.conds].map(c=>c||"No grade").join(", ")]` in the listed order. The handler clears `st.conds` and calls `buildFilters()`.
  - **`clearAll()`** empties `st.conds`.
  - **`cardHTML()`** (626): when `x.lv`, add `<span class="b cond">${esc(x.lv)}</span>` in `.bd`, after the market badge.
  - **`openItem()`** (797): when `x.g`, add `<span class="b cond">${esc(x.g)}</span>` in `.dmeta`, after the category.
  - **CSS** `.b.cond{background:var(--soft);color:var(--ink);box-shadow:inset 0 0 0 1px var(--line);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`.
  - **The live counts**: `liveCounts()` already calls `buildFilters()`, so they update.
- [X] T027 [US3] Run `node tests/live-list.test.js` (L12–L16), browser tests T39 and T40, then `npm run test:all`. T3 must still pass: the built-in list has no grades, so the grouping is unchanged. Fix until everything passes, and record the result under "Validation notes".

**Checkpoint**: US3 is done; US1 and US2 still pass.

---

## Phase 6: User Story 4 - Add to cart from the store (Priority: P2)

**Goal**: every item in stock has **Add to cart**. It opens the shop's cart in a new tab with one unit added. The store stays put, and the item reads **In cart · View cart** for the rest of the visit (FR-021–FR-029).

**Independent Test**: browser tests T41 and T42; quickstart step 6, item 6.

### Tests for User Story 4

- [X] T028 [P] [US4] Add the cart to `tests/browser/shop-stand-in.js` (browser-tests contract "Stand-in additions"):
  - `GET /cart/` with `add-to-cart=<id>`: if the product exists, is in stock and isn't in the cart, push `{ id, at: Date.now() }`. Either way answer `200`, `text/html`, a page whose `<ul class="cart">` lists the cart's IDs as `<li data-id>`.
  - `GET /cart/` alone: the same page, with nothing added.
  - `kindOf` returns `'cart'` for `/cart/`.
  - `cart()` returns a copy of the list; `emptyCart()` clears it.
- [X] T029 [US4] Add browser tests T41 and T42 to `tests/browser/live-store.spec.js`, as the contract says. Run them: they fail before T030.
  - **T41**: live store, after `waitLive`. Note `scrollY` and `st` (q, cat, tiers).
    - Click `.cartbtn` on 5 cards in turn, each with `context.waitForEvent('page')`. Each new page's URL matches `https://buyfromauction.in/cart/?add-to-cart=<id>`, with `<id>` the group's first known ID.
    - `shop.cart()` holds the 5 IDs once each. `scrollY` and `st` are unchanged.
    - Each clicked button now reads "In cart · View cart". Clicking one opens `https://buyfromauction.in/cart/` and the cart stays at 5.
    - A 2-unit item adds one ID.
    - The open detail panel's `.acts .cartbtn` behaves the same.
    - On the standalone page with the built-in list (no IDs), a card's button reads "Open to add", and opens the listing's `x.u`.
  - **T42**: in the store frame, `window.open = () => null`, then click a card's `.cartbtn`. `#toast` reads "Your browser blocked the new tab. Allow pop-ups for this page and try again.", and `shop.cart()` is unchanged.

### Implementation for User Story 4

All in `index.html`.

- [X] T030 [US4] Add to cart (research R11, store-page contract "Card" and "Detail panel", data-model §4).
  - **`const cartSent=new Map();`** beside `saved`: the item's key (`keyOf(x)`) mapped to the ID sent. Not stored.
  - **New `cartBtn(x)`** returns `""` when `x.sold`. Otherwise:
    - when `cartSent.has(keyOf(x))`: `<button class="cartbtn sent" type="button" data-cart="${x.i}">In cart · View cart</button>`;
    - when `idsOf(x).some(Boolean)`: the same button reading `Add to cart`;
    - otherwise `Open to add`, with `title="Opens the listing; add it to the cart there"`.
  - **`cardHTML()`** (626): add `${cartBtn(x)}` as the last child of `.cb`. **`openItem()`** (797): add it in `.acts`, after **Open listing in a new tab**.
  - **New `addToCart(i)`**:
    - `const x=items[i]`; if `x.sold`, return;
    - the target is `cartSent.has(k)?SHOP.origin+"/cart/":(id?SHOP.origin+"/cart/?add-to-cart="+id:x.u)`, where `id` is the first non-zero `idsOf(x)` entry;
    - `const w=window.open("","_blank")`. If `!w`, `toast("Your browser blocked the new tab. Allow pop-ups for this page and try again.",true)` and return;
    - `try{w.opener=null}catch(e){}`, then `w.location.href=target`;
    - when an ID was sent, `cartSent.set(k,id)`;
    - redraw this item's buttons in place: `replaceCard(x)`, and when the drawer shows `x`, its `.acts .cartbtn` `outerHTML`.
  - **The document click handler** (662): check `e.target.closest("[data-cart]")` first, and call `addToCart(+el.dataset.cart)`.
  - **`liveDrawer()`** (1373): when `x.sold`, remove `$("dBody").querySelector(".acts .cartbtn")` (FR-018).
  - **CSS**:
    - `.cartbtn{margin-top:8px;width:100%;justify-content:center;border-radius:999px;padding:9px 12px;font-weight:700;font-size:14px;cursor:pointer;border:1px solid var(--accent);background:var(--accent);color:var(--accent-ink)}`;
    - `.cartbtn.sent{background:var(--surface);color:var(--ink);border-color:var(--line)}`;
    - in `.acts`, `.cartbtn{width:auto;margin-top:0}`.
- [X] T031 [US4] Run browser tests T41 and T42, then `npm test`. Fix until they pass, and record the result under "Validation notes".

**Checkpoint**: US4 is done.

---

## Phase 7: User Story 5 - The watcher's controls take less room (Priority: P2)

**Goal**, on computers only:
- **Controls** folds the status, speed boxes and buttons. The panel starts folded and remembers the choice.
- The folded top bar shows a short status line, amber on problems.
- The alert row becomes a short label beside **Check now**.
- The phone layout is unchanged (FR-032–FR-037).

**Independent Test**: browser tests T43–T46, with T6 and T8 passing through `openControls`; quickstart steps 4 and 6, item 7.

### Tests for User Story 5

- [X] T032 [US5] Add browser tests T43–T46 to `tests/browser/live-store.spec.js`, as the contract says. Run them: they fail before T033.
  - **T43**: a fresh context at 1,440 × 900, `H.startWatcher`, then **Big view**.
    - `.panel.fold`; `.status` hidden; `.sum` matches `/^Watching · home \d+(\.\d)? s · listings \d+ s/`; `[data-a="fold"]` has `aria-expanded="false"`.
    - Click it: `.status` is visible; `.controls .alerts .msg` reads "Alerts on" or one of the contract's labels; its `.btn` top is within 4 px of `[data-a="scan"]`'s top; there is no `.alerts` that isn't inside `.status`.
    - `page.reload()` and restart the watcher: still open. Fold, reload: folded.
    - **SC-012**: with `BFA.interval(2)`, record the watcher's listing-check times from the stand-in log over 60 s folded and 60 s open. The average gaps match within 1 s.
  - **T44**, folded. Stage on the stand-in, one at a time: `refuse({status:403})`; `challenge(true)`; a home-page refusal (`refuse({kinds:['home']})`); and alerts not allowed (the default in a test context, where `Notification.permission` is `'default'`).
    - Each time, within 2 s, `.sum` has class `warn`, and its text includes, in order: "The shop is refusing requests"; the security-check wording the open `.state` shows; "Home page: refused"; "Desktop alerts off".
    - Compare with `.state` and `.sub`'s text at the same moment.
  - **T45**: folded, Big view, 1,440 × 900, then `H.openStore`. In the store frame, the first `#grid .card`'s bottom is less than or equal to `innerHeight`.
  - **T46**: a context with `ua` set to an iPhone Safari user agent, 390 × 844, `isMobile`, then `H.startWatcher`.
    - `.panel.phone`; `[data-a="fold"]` isn't visible; `.alerts` isn't inside `.controls`; `[data-a="opts"]` (**Settings**) toggles `.opts` as before.
    - `H.openStore`: in the frame, `docScroll === docClient`, and `cols === 2`.

### Implementation for User Story 5

All in `flash-sale-capture.js`. The `.phone` rules don't change, and neither does `VERSION`.

- [X] T033 [US5] The pane, the button and the preference ([contracts/watcher-panel.md](contracts/watcher-panel.md), research R12, data-model §7).
  - **`prefs`** defaults (690) gain `fold: true`. The constraint: "`bfaWatcher.ui.v1` (`prefs`) gains `fold: boolean`, default `true` through `load()`'s merge … ignored on a phone".
  - **`PANEL_HTML`** header (2015): before **Big view**, add `<button class="hbtn foldbtn" data-a="fold" type="button" aria-expanded="false" title="Show or hide the status, speed boxes and buttons">Controls ▾</button>`.
  - **CSS** (the main block, after `.hbtn:hover`, around line 1827):
    - `.panel.fold:not(.phone) .status{display:none}`;
    - `.phone .foldbtn{display:none}`;
    - `.sum.warn{color:#F0B429;opacity:1;font-weight:600}`;
    - `.panel:not(.phone) .controls .alerts{display:inline-flex;align-items:center;gap:8px;padding:0;border:0;background:none;font-size:13px}`;
    - `.panel:not(.phone) .controls .alerts.off .msg{background:var(--warn-bg);color:var(--warn-ink);font-weight:600;border-radius:999px;padding:2px 8px}`;
    - `.panel:not(.phone) .controls .alerts .msg{flex:none}`.
  - **The panel set-up** (2129–2139): add `foldBtn: $('[data-a="fold"]')` and `controls: $('.controls')` to `ui`. After `ui.panel.classList.toggle('phone', isPhone())`, `if (!isPhone()) ui.controls.insertBefore(ui.alerts, ui.controls.querySelector('[data-a="scan"]'))`.
  - **`onPanelClick()`** (2181): `case 'fold': prefs.fold = !prefs.fold; savePrefs(); applyLayout(); render(); break;`.
  - **`applyLayout()`** (2345):
    - `const fold = !!prefs.fold && !isPhone();`;
    - `ui.panel.classList.toggle('fold', fold)`;
    - `ui.foldBtn.textContent = fold ? 'Controls ▾' : 'Controls ▴'`;
    - `ui.foldBtn.setAttribute('aria-expanded', String(!fold))`;
    - `ui.foldBtn.hidden = minimized`.
- [X] T034 [US5] The folded top bar and the alert label ([contracts/watcher-panel.md](contracts/watcher-panel.md) "The short status line" and "The alert label"). After T033.
  - **`renderStatus()`** (2399–2434): beside `title`, compute `short`:
    - the "Watching" branch gives `` `Watching · home ${+gapSec.toFixed(1)} s · listings ${SETTINGS.intervalSec} s` ``, plus `` ` · ${home}` `` when `homeFailing()`;
    - every other branch gives `title`.

    Then replace line 2433 with:
    - `const a = alertsInfo(), folded = !minimized && ui.panel.classList.contains('fold');`;
    - `setText(ui.sum, minimized ? counts.join(' · ') || title : folded ? short + (a.off ? ` · ${a.short}` : '') : '')`;
    - `ui.sum.classList.toggle('warn', !minimized && folded && (tone === 'warn' || tone === 'bad' || a.off))`.
  - **`alertsInfo()`** (2483–2495): add `short` to each return:
    - `'Desktop alerts off'` for `perm`;
    - `'Sound muted'` for `sound`;
    - `'Pop-ups blocked'` for denied;
    - `'Alerts on'` when on;
    - `'Alerts off in SETTINGS'` when both are off in SETTINGS.
  - **`renderAlerts()`** (2496):
    - when `!isPhone()`, `setText(ui.alertsMsg, a.short)` and set `ui.alertsMsg.title = a.msg` and `ui.alertsBtn.title = a.msg`;
    - on a phone, `setText(ui.alertsMsg, a.msg)` as today.
  - Run `node -e "require('./flash-sale-capture.js')"` and the three Node test files.
- [X] T035 [US5] Run browser tests T43–T46, then T6 and T8 (now through `openControls`), then `npm run test:all`.
  - Check the scope with `git diff main -- flash-sale-capture.js`: only the parts in plan.md's watcher table; no line with `.phone`; `VERSION` unchanged.
  - Record the result under "Validation notes".

**Checkpoint**: all five stories are done.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T036 In `flash-sale-capture.js`'s header:
  - `@version` 2.10.0 → 2.11.0 (line 4);
  - the `@description` (line 5) adds, after "kept live from the shop", ", with a Condition filter and Add to cart; Controls folds the status away".

  Don't touch `VERSION`.
- [X] T037 [P] Update `README.md`, only in the parts plan.md names:
  - **Using it with the deal watcher**: one short paragraph each for the Condition filter, **Hide sold-out items**, **Add to cart** (opens the cart in a new tab; **View cart**; **Open to add**), and **Controls** in the panel (folded by default on a computer, problems shown in amber in the top bar).
  - **On a phone**: one line, that the store page fits the phone's screen.
  - **The file table's watcher line**: one phrase, that **Controls** folds the status and speed boxes.
- [X] T038 Full regression on the stand-in.
  - Run `node tests/live-list.test.js`, `node tests/read-home-page.test.js`, `node tests/keywords.test.js`, and `cd tests/browser && npm run test:all`.
  - Everything passes, and no test's `blocked` list has entries.
  - Record the counts under "Validation notes" in `specs/005-store-layout-cart/research.md`.
- [X] T039 002's 37 checks against `tests/slow-shop.js` (quickstart step 4), with **Controls** opened first.
  - Run by hand, or driven in a separate headless Chrome against the local `slow-shop.js` only, never the real shop.
  - Record "37 of 37" or the failures under "Validation notes".
- [X] T040 Scope check (quickstart step 5): `git diff --stat main...HEAD -- . ':!specs'` and `git diff main...HEAD -- flash-sale-capture.js bfa-sync.js`.
  - Every change is in plan.md's touch lists.
  - Not changed: `VERSION`, any `.phone` rule, `proxyFetch`, `tick`, `homeFetch`, `buyNow`, `addToCart` in the watcher, `toCSV`, `afterFullRead`, `backoffMs`.
  - Fix anything outside the lists.
- [ ] T041 The real shop, by the user's hand, in their everyday Chrome (quickstart step 6). Nothing automated runs there.
  - Give the user the branch's test bookmarklet (as in feature 004: the watcher from the pushed branch through raw.githack, falling back to jsDelivr, with `finderUrl` swapped for the branch's page). Pushing the branch first needs the user's go-ahead.
  - Ask them to go through items 1–8, including adding 3 cheap listings and removing them from the cart afterwards.
  - Record what they report under "Validation notes". If the shop refuses or shows its security check page, note it and don't work around it.
- [X] T042 [P] Final pass over `specs/005-store-layout-cart/spec.md`: if any decision changed during implementation (a T003 or T004 result, or a label), update the spec, plan and contracts to match, so they describe what was built.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 first, then T002.
  - T003 and T004 are the user's, and can run any time before T022.
- **Foundational (Phase 2)**: after T002. T005, then T006. Blocks every story's browser tests.
- **US1 (Phase 3)**: after Phase 2.
- **US2 (Phase 4)**: after Phase 2. In practice after US1, because both edit `index.html`.
- **US3 (Phase 5)**: after Phase 2.
  - T019–T023 are in other files and can start at once.
  - T024–T026 edit `index.html`, so they come after the US1 and US2 `index.html` tasks, or interleave with care.
  - T022 needs T003, and T004 if done.
- **US4 (Phase 6)**: after Phase 2. T028 can start at once. T030 edits `index.html`.
- **US5 (Phase 7)**: after Phase 2 (T006 keeps T6 and T8 working once the pane folds). Its code is only in `flash-sale-capture.js` (its tests are in `live-store.spec.js`, like every story's), so it can run in parallel with US1–US4's `index.html` work. T023 (US3) edits the same file in another place: do T023 and T033–T034 one after another.
- **Polish (Phase 8)**: after the stories wanted.

### User Story Dependencies

- **US1, the layout**: none. It is the MVP.
- **US2, sold items**: none on other stories. Browser test T38's "no cart button" also holds before US4, because there is no button yet.
- **US3, condition**: none on other stories. It needs `bfa-sync.js` 1.3 (T022) before `index.html`'s T024.
- **US4, add to cart**: none on other stories. `dropCard()` from US2 isn't needed.
- **US5, the watcher's panel**: none on other stories. It needs T005 and T006.

### Within Each User Story

1. Tests first; they fail.
2. Pure rules (`bfa-sync.js`) before the page.
3. The page's data before its UI.
4. The story's checkpoint run before the next story.

### Parallel Opportunities

- **Phase 2**: T005, and T006 right after it.
- **US3**: T019 (Node test), T020 (stand-in), T021 (browser tests), T022 (`bfa-sync.js`) and T023 (watcher snapshot) are five different files.
- **US4**: T028 (stand-in) alongside T029.
- **US5's watcher tasks** (T033–T034) alongside any `index.html` story.
- **Polish**: T037 (README) and T042 (specs) alongside T038–T040.

---

## Parallel Example: User Story 3

```text
# Five files at once:
Task: "T019 Node checks L12–L16 in tests/live-list.test.js"
Task: "T020 Opt-in grades in tests/browser/shop-stand-in.js"
Task: "T021 Browser tests T39, T40 in tests/browser/live-store.spec.js"
Task: "T022 gradeOf, levelOf, graded, version 1.3 in bfa-sync.js"
Task: "T023 finderSnapshot g in flash-sale-capture.js"
# Then, one after another, in index.html:
Task: "T024 the data", "T025 the live list", "T026 the filter and what shows"
```

## Parallel Example: US5 next to US1

```text
Task: "T033–T034 the folding pane in flash-sale-capture.js"
Task: "T008–T012 widths, phones, filters, categories, market row in index.html"
```

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Phase 1 (T001–T002) and Phase 2 (T005–T006).
2. US1 (T007–T013): full width, phones, categories in the filters, no market row. That is the first thing the user asked for.
3. **Stop and validate**: browser tests T31–T36 and the full suite; quickstart step 6, items 1–3.

### Incremental Delivery

1. US1, the layout. Validate.
2. US2, sold items hidden: the other P1. Validate.
3. US5, the watcher's panel: independent, small, one file. Validate (T43–T46, plus the 37 checks by hand).
4. US3, the condition filter: needs the user's M1 first. Validate.
5. US4, add to cart. Validate. Then the hand check with 3 cheap listings.
6. Polish (T036–T042).

Each step leaves every earlier test passing.

### Notes

- **[P]** tasks are in different files, with no dependency on unfinished work.
- `index.html` is one file: its tasks run one after another, in the order listed.
- Write each story's tests first, and see them fail.
- After each phase, record the result under "Validation notes" in research.md.
- Don't commit or push unless the user asks. Pushing the branch for the bookmarklet (T041) needs the user's go-ahead.
