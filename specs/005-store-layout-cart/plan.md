# Implementation Plan: Browse Store Fills the Screen, Filters by Condition, Hides Sold Items and Adds to Cart; the Watcher's Controls Fold Away

**Branch**: `005-store-layout-cart`, to be created from `main` (`ef57339`, where 004 is merged) before implementation. Git is still on `004-live-browse-store`, which is level with `main` ([research R14](research.md#r14-what-must-not-change-and-versions)). | **Date**: 2026-12-12 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/005-store-layout-cart/spec.md`, with its clarifications of 2026-12-12:
- **Add to cart** opens the cart page;
- a sold item leaves the results at once;
- the categories go into the filters (the column, or the **Filters** sheet);
- the alert row joins the controls row;
- the watcher's status and controls fold into the top bar, on computers only.

The user's standing instruction is to touch only what needs to change.

## Summary

Five changes to the store page, and one to the watcher's panel. All use what is there already.

1. **Full width, any screen** ([R1](research.md#r1-widths-and-where-the-narrow-layout-starts)–[R3](research.md#r3-the-filter-columns-sideways-scrollbar)).
   - The 1,320 px limit goes.
   - Cards are 200–280 px beside the filter column, so a wider window gets more of them: 10 per row at 2,560 px.
   - The narrow layout starts below 960 px instead of 900 px.
   - Three measured faults are fixed: the phone header 8 to 63 px too wide, the date boxes 3 px too wide, and phone tap sizes and text.
2. **Categories into the filters, and the market row removed** ([R4](research.md#r4-categories-move-into-the-filters), [R5](research.md#r5-removing-the-market-row)).
   - Category is the first filter group, with the same buttons, ids and counts.
   - The first card rises from 435 px to about 160 px down a laptop screen.
3. **Condition grades** ([R6](research.md#r6-where-the-grade-comes-from)–[R9](research.md#r9-the-first-read-after-the-update)).
   - The reads the store already makes ask for `attributes`. `bfa-sync.js` takes the grade as the watcher does, and the watcher's snapshot passes on the grades it knows.
   - Groups are keyed by grade, and regroup in place as grades arrive.
   - A Condition filter by level (Superb, Good, No grade).
   - The first opening after the update reads the shop at once.
4. **Sold items hidden** ([R10](research.md#r10-hiding-sold-items)): **Hide sold-out items**, ticked by default. A sold group's card is removed at once. Sold groups stay in memory for the visit, so unticking shows them.
5. **Add to cart** ([R11](research.md#r11-add-to-cart)): a button on each card and in the detail panel opens `https://buyfromauction.in/cart/?add-to-cart=<id>` in a new tab. That is the same mechanism as **Buy now**, on the same address and the same cart. It detects a blocked tab, remembers what it sent during the visit, and falls back to the listing's page when the ID isn't known.
6. **The watcher's pane folds** ([R12](research.md#r12-the-watchers-pane-folds-away-and-the-alert-row-joins-the-controls)), on computers only.
   - A **Controls** button folds the status, speed boxes and buttons. The panel starts folded and remembers the choice.
   - The top bar shows a short status line, amber on any problem.
   - The alert row becomes a short label beside **Check now**.
   - The phone layout doesn't change.

**Tests** ([R13](research.md#r13-testing)):
- **Node**: L12–L16.
- **Playwright on the stand-in**: T31–T46, with T6 rewritten. Two opt-in stand-in options, `grades` and the cart, leave T0–T30 as they are.
- **By hand**: 002's 37 checks (open **Controls** first), and the real shop.

## Technical Context

**Language/Version**: JavaScript (ES2020 and later), no build step:
- the inline script and CSS in `index.html`;
- `bfa-sync.js` (UMD-style, loaded by the page and by Node), 1.2 → 1.3;
- the userscript `flash-sale-capture.js`, `@version` 2.10.0 → 2.11.0.

**Primary Dependencies**: none at runtime. No new browser APIs: `window.open`, and the CSS grid already in use. For development only, `@playwright/test` in `tests/browser/`, as in 004, with no new packages.

**Storage** ([data-model](data-model.md)):
- IndexedDB `bfa-finder` › `dataset`: a 16th field `g` per row, and `src.graded`. 004 lists still load.
- The watcher's `bfaWatcher.ui.v1` gains `fold`.
- No new keys.

**Testing**:
- **Node** (no packages): the three existing test files, with L12–L16 added to `tests/live-list.test.js`.
- **Playwright, stand-in**: T0–T46.
- **By hand**: 002's 37 checks, and the real shop (quickstart step 6).

**Target Platform**:
- Desktop Chrome on macOS (Tampermonkey or a console paste).
- Phone browsers: Chrome on Android, Safari on iPhone, for the page's narrow layout.
- The watcher's phone layout is untouched.

**Project Type**: a static page on GitHub Pages, plus a single-file browser userscript.

**Performance Goals**:
- From the spec: a sold card gone within 5 s of the store learning it (SC-006); grades within 5 minutes of the first opening (SC-008); filters as fast as today (004 SC-005).
- Regrouping touches only the cards on screen (`replaceCard()` per changed group).

**Constraints**:
- **Only what is needed**: the touch lists below are the whole change.
- **The watcher's internal `VERSION`** (`'2.1.0'`) doesn't change.
- **The phone layout of the watcher doesn't change** (FR-037).
- **No new request types.** The request counts stay within 004's SC-007 limits. Add to cart is a browser tab, not a store request.
- **No test hooks** in the runtime code.
- **`index.html` and `bfa-sync.js` are uploaded together.** The page now needs 1.3.

**Scale/Scope**: about 9,000 listings, and one user.
- `index.html`: about 160 lines changed or added, and about 20 removed (the market row). It is 1,434 lines today.
- `bfa-sync.js`: about 35 lines.
- The watcher: about 40 lines, in 9 places.
- Tests: about 450 lines, in the existing test files and the stand-in.

**NEEDS CLARIFICATION**: none. Two hand measurements come before implementation, and neither changes the design:
- M1, the shop's grades, which may adjust `levelOf()`;
- M2, the size of `attributes`, which may switch to nested `_fields`.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

`.specify/memory/constitution.md` is still the unfilled template. As in 001–004, this plan holds itself to the project's working rules, plus the user's instructions for this feature.

| Working rule | Pre-design | Post-design |
|---|---|---|
| **Change only what this feature needs** (standing instruction) | ✅ | ✅ The touch lists are explicit, and "Not touched" names the rest. The watcher changes in 9 small places, none in its checks, pacing, alerts or cart; `VERSION` is untouched; the phone layout is untouched. |
| One self-contained userscript and page, no runtime dependencies, no build step | ✅ | ✅ Nothing new at runtime. The stand-in additions are development-only. |
| Polite to the shop: back-off, nothing that gets round its protection | ✅ | ✅ No new request types; two existing ones ask for one more field (M2 checks the size). The first read after the update still waits for the lease and the back-off. Add to cart is the user's own tab, one per click. |
| Plain-language UI text | ✅ | ✅ New words: "Category", "Condition", "No grade", "Hide sold-out items", "Add to cart", "In cart · View cart", "Open to add", "Controls", the short alert labels. They are listed in the [store-page](contracts/store-page.md) and [watcher-panel](contracts/watcher-panel.md) contracts. |
| Nothing personal in the public repo | ✅ | ✅ The stand-in's grades are made up from the ID. The cart is tested only on the stand-in. The real cart is tested by the user's hand, and the listings are removed afterwards. |
| Pure logic testable in Node | ✅ | ✅ `gradeOf`, `levelOf`, `graded` and the snapshot's `g` are pure and tested (L12–L16). Regrouping is page code, tested in the browser (T40). |
| **Tests as the user chose** (004 Clarifications) | ✅ | ✅ Stand-in first. The real shop by hand in the everyday Chrome, with nothing automated there. No cookies are used by tests. |

Gate result: **PASS**, before and after design. Nothing goes under Complexity Tracking.

## What changes and what doesn't

### Touched in `index.html` (line numbers on `main`, `ef57339`)

| Part (line) | Change | For |
|---|---|---|
| CSS `.bar` (39), `.page` (84), `footer` (239) | No `max-width`; side padding 24 px | FR-001, R1 |
| CSS `.drow` (71–73), `.prow` | `repeat(2, minmax(0, 1fr))`; inputs `min-width: 0` | FR-004, R3 |
| CSS `.cats`, `.cat` (77–81) | Restyled as rows in the filter column (`.catlist`); `#catMore` | FR-008a, R4 |
| CSS `.rail-h`, `.rail-note`, `.rail`, `.mcard*` (85–98) | Deleted | FR-008, R5 |
| CSS `.filters` (105) | `top` and `max-height` without the category row | R4 |
| CSS `.grid` (134), and new `.b.cond` and `.cartbtn` | Grid rules per R1; the condition tag; the cart button (full width, 40 px on narrow) | FR-002, FR-010, FR-021 |
| CSS media queries (242–264) | `900px` → `959px`; the narrow grid; at 480 px and below: **Saved** label hidden, the two-line brand (400 px), 12 px padding; below 960 px: 40 px buttons, 16 px boxes, 12 px text | FR-005, R1, R2 |
| Header markup (318) | `<nav id="cats">` removed from the header | FR-008a |
| `main` markup (322–326) | The market section deleted | FR-008 |
| Filters markup (329–347) | New first groups: `#catGroup` (with `#cats` and `#catMore`) and `#condGroup` (`#condOpts`). **Show** gains `#fSold`, checked | FR-008a, FR-011, FR-016 |
| `#savedBtn` markup | The word "Saved" in a `.lbl` span | R2 |
| `gkey` (483), `mergeDelta` (485–512), `groupSyncRows` (982) | Key includes `g`; `g` carried along | FR-015, R8 |
| `pack`/`unpack` (513–516) | 16th field `g` | data-model §3 |
| `finish()` (429), `liveDerive()` | `x.lv = BFASync.levelOf(x.g)`, with a local fallback while `bfa-sync.js` loads | R7 |
| `st` (531) | `conds: new Set()`, `hideSold: true` | data-model §4 |
| `buildCats()` (556–561) | Same buttons; the first 8 plus the chosen one shown unless `catAll`; `#catMore` | R4 |
| `buildFilters()` (573–580) | Calls the new `buildCondOpts()` (about 8 lines); `#condGroup` hidden without grades | FR-011–FR-013 |
| Filter listeners (581–600) | `#condOpts` change; `#fSold` change; `#catMore` click | FR-011, FR-016 |
| `clearAll()` (601–602) | `conds` cleared, `hideSold` true, `#fSold` checked | FR-016 |
| `fits()` (605–607) | Condition test; sold only when `!st.hideSold && !x.merged` | FR-011, FR-017, FR-019 |
| `activeChips()` (610–618) and its click handler (619–623) | Chips `cond` and `sold` | FR-011, FR-016 |
| `cardHTML()` (626–638) | `.b.cond` tag; the cart button by state | FR-010, FR-021, FR-025, FR-026 |
| `render()` (639–656) | Doesn't drop sold groups; the count leaves them out | R10 |
| Document click handler (662) | `[data-cart]` → new `addToCart(i)` (about 15 lines, beside `toggleSave`) | FR-022–FR-027 |
| `buildRail()` (666–670) and its calls (852, 861, 1338, 1428) | Deleted | FR-008 |
| `openItem()` (797–829) | The whole grade in `.dmeta`; the cart button in `.acts` | FR-010, FR-021 |
| `cleanSyncRows()` (975–981) | Keeps `g` | data-model §1 |
| `liveFilesOK()` (1130) | Needs `BFASync.version >= 1.3` | R9 |
| `liveUnits()` (1156) | Units carry `g` | R8 |
| `liveAdd()` (1168–1179) | Key and new groups take `g` (`""` when unknown) | R8 |
| `livePrice()` (1180–1184) | Passes the group's `g` when splitting | R8 |
| `liveSold()` (1185–1191) | With `hideSold`, removes the card at once (new `dropCard()`, about 5 lines) | FR-017 |
| New `liveGrade()` (about 20 lines, after `liveSold`) | Regrouping, data-model §5 | FR-015, R8 |
| `liveFullRead()` (1220–1258) | Applies `ch.graded`; sets `SRC.graded` after a complete read | FR-014, R9 |
| `liveById()` (1263–1272) | `attributes` in `_fields`; applies the answer's `g` | R6 |
| `liveDue()` (1273–1275) | Reads at once when `!SRC.graded` | FR-014 |
| `liveAdopt()` (1288–1300) | Applies `ch.graded` | R8 |
| `liveDrawer()` (1373–1376) | Removes the cart button when the open item is sold | FR-018 |
| *Added while building*: `.shop` (102) | `margin-top:0`. It used to separate the results from the market row. | FR-001 |
| *Added while building*: `setItems()` (858) | Resets **Hide sold-out items** and the Condition filter with the other filters, when a new list arrives (**Sync**, CSV) | FR-016 |
| *Added while building*: `liveFullRead()`, `liveAdopt()` | Redraw the cards of items that just got their first shop ID, so **Open to add** becomes **Add to cart** | FR-026 |
| *Added while building*: `liveSnapshot()` (1307) | Takes grades from every snapshot row, because the watcher learns a grade without the listing changing | R6 |
| *Changed while building*: `finish()`, `liveDerive()` | Not touched: the level is `lvOf(x)`, computed when needed | R7 |

### Touched in `bfa-sync.js`

| Part (line) | Change | For |
|---|---|---|
| `run()` `_fields` (139), row building (215) | `attributes`; `g: gradeOf(p)` | R6 |
| New `gradeOf()`, `levelOf()` (about 15 lines) | [contract](contracts/bfa-sync.md) | R6, R7 |
| `live.fromRows()` (242–276) | `graded` in the result | R8 |
| `live.byIdAnswer()` (277–295) | `g` per in-stock entry | R6 |
| API (327) | Exports `gradeOf` and `levelOf`; `version: "1.3"` | R9 |

### Touched in `flash-sale-capture.js`

| Part (line) | Change | For |
|---|---|---|
| Header `@version` and `@description` (4–5) | 2.10.0 → 2.11.0; the description mentions the store's condition filter and cart | R14 |
| `finderSnapshot()` (613–626) | `...(x.pend ? {} : { g: x.cond \|\| '' })` | R6 |
| `prefs` defaults (690) | `fold: true` | FR-036 |
| CSS (after 1845, and after 1934) | `.foldbtn`; `.panel.fold:not(.phone) .status{display:none}`; `.sum.warn`; the inline alert label inside `.controls` (computers) | FR-032–FR-035 |
| Header markup (2015) | **Controls** button before **Big view** | FR-034 |
| Panel set-up (2129–2139) | `ui.foldBtn`, `ui.controls`; on computers, `.alerts` moved into `.controls` before **Check now** | FR-032 |
| `onPanelClick()` (2181–2206) | `case 'fold'` | FR-033 |
| `applyLayout()` (2345–2352) | Toggles `.fold` (not on phones); the button's label and `aria-expanded` | FR-033, FR-036, FR-037 |
| `renderStatus()` end (2433) | `.sum` shows the short line while folded; `.warn` | FR-034, FR-035 |
| `alertsInfo()`, `renderAlerts()` (2483–2502) | `short` label; tooltip; phone unchanged | FR-032 |
| *Added while building*: CSS `.panel.big:not(.phone) .status` | Keeps 480 px for the status text in Big view; the controls wrap | R12 |

### Other files

| File | Change |
|---|---|
| `tests/live-list.test.js` | L12–L16 |
| `tests/browser/shop-stand-in.js` | `grades` option, `grade()`, `grades()`, `gradeOf()`, `/cart/`, `cart()`, `emptyCart()` (opt-in); a `<meta viewport>` on the home page; store checks recognised with `attributes` |
| `tests/browser/helpers.js` | `openControls()`, `standalone()`, `layout()`; `sellViaWatcher` calls `openControls()` |
| `tests/browser/live-store.spec.js` | T6 rewritten; T10 picks a whole row (`rowBelow()`); T31–T46 added |
| `README.md` | Only these parts:<br>• **Using it with the deal watcher**: the Condition filter, **Hide sold-out items**, **Add to cart**, and **Controls** in the panel.<br>• **On a phone**: the store fits the screen.<br>• The file table's line on the watcher: one phrase about **Controls**. |
| `specs/005-store-layout-cart/spec.md` | Three tightenings during planning: the 960 px cut-off (Terms, FR-002), the **Controls** name (FR-034, Story 5), and grades after a **Full refresh** (Story 3, scenario 7) |

### Not touched

- **The watcher's checks, pacing and reads**: `tick`, `get`, `fetchT`, `schedule`, the back-off, the home-page reads, watch hours, the lock, and `proxyFetch` with its store queue.
- **The watcher's lists, alerts and cart**: matching, Matches, New listings (and its Condition box), the alert sound and pop-ups, **Buy now**, `addToCart`, checkout, auto-cart.
- **The watcher's layout otherwise**: Big view, **Hide**, the tabs, the lists, the note row, and every `.phone` rule.
- **The watcher's internal `VERSION`**, `PROXY_PATH`, and the message protocol with the page.
- **In the page**:
  - the search, the sorts, Saved, **Show more**;
  - `specsOf`, the market data and the detail panel's market check, **See it on other sites**, the Claude lookup;
  - CSV import, **Sync** and its bridge;
  - the header's live line, the footer text, photos, the arrivals bar, the on-screen checks, the lease, saving.
- **In `bfa-sync.js`**: `toCSV`, `bridge()`, `getJSON`, `pool`, `decode`, `DEFAULTS`, `afterFullRead`, `backoffMs`.
- **Other files**: `data.json`, `tests/slow-shop.js`, `tests/read-home-page.test.js`, `tests/keywords.test.js`, `tests/fixtures/`, `real-shop.spec.js`, and `playwright.config.js`.

## Project Structure

### Documentation (this feature)

```text
specs/005-store-layout-cart/
├── spec.md                  # Feature specification (three planning tightenings)
├── plan.md                  # This file
├── research.md              # Phase 0: R1–R14, M1–M2
├── data-model.md            # Phase 1: row g, item g/lv/merged, stored list, st, regrouping, prefs.fold
├── quickstart.md            # Phase 1: measurements, Node, stand-in, 002 checks, scope, real shop by hand
├── contracts/
│   ├── store-page.md        # widths, filters, chips, cards, detail panel, words
│   ├── watcher-panel.md     # Controls, the folded top bar, the alert label (computers only)
│   ├── bfa-sync.md          # 1.3: gradeOf, levelOf, run() g, fromRows graded, byIdAnswer g
│   └── browser-tests.md     # stand-in options, helpers, T6 changed, T31–T46
├── checklists/
│   └── requirements.md      # Spec quality checklist
└── tasks.md                 # Phase 2 (/speckit-tasks), not made here
```

### Source Code (repository root)

```text
index.html                   # the store page: layout, filters, grades, sold items, cart
bfa-sync.js                  # reader and pure rules: grades, levels, graded (1.3)
flash-sale-capture.js        # the watcher: snapshot g; the folding pane (computers)
README.md                    # the parts named above
tests/
├── live-list.test.js        # + L12–L16 (Node, no packages)
└── browser/
    ├── shop-stand-in.js     # + grades, cart (opt-in)
    ├── helpers.js           # + openControls, standalone, layout
    └── live-store.spec.js   # T6 rewritten; + T31–T46
```

**Structure Decision**: the existing flat layout: one page, one sync file, one userscript, and the tests beside them. No new files outside `specs/`.

## Complexity Tracking

No violations.
