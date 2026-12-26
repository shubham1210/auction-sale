# Implementation Plan: Browse Store Reads the Shop Only When You Click Sync, and the Screen Stays Still

**Branch**: `006-sync-only-on-click`, to be created from `main` (`046637f`, where 005 is merged) before implementation. Git is on `main`, clean apart from this spec folder.

**Date**: 2026-12-25, revised 2026-12-26 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/006-sync-only-on-click/spec.md`, with its clarifications.

On 2026-12-25:
- the store reads the shop only when the user clicks Sync;
- a Sync reads the whole shop, in one go.

On 2026-12-26:
- **Clear** empties the store until the next Sync, after a confirm, and keeps the saved items;
- the latest finished Sync is the only truth: listings it didn't return leave, with no re-check;
- a Sync reads from the most expensive listing down, and the screen still changes once, at the end.

The user's standing instruction is to touch only what needs to change.

## Summary

The store page already has everything a user-started whole-shop read needs. Since feature 004 it also has five things that start reads and changes by themselves. This feature takes those five out and makes the user's own read finish in one step. It also adds **Clear**, and changes the read so that it goes from the most expensive listing down and can be trusted as the whole truth.

The change is in `index.html` and `bfa-sync.js`. The watcher doesn't change.

1. **Take out every automatic reader** ([R2](research.md#r2-the-automatic-readers-and-what-happens-to-each)):
   - the whole-shop read at opening, every 30 seconds' check, and the read on coming back on screen;
   - the check of cards that rest on screen, and of the item opened;
   - the watcher's feed (new listings, price changes, sell-outs), and the date lookups it triggered;
   - the delayed redraw of categories and filters, and the "N new listings fit your filters" bar.
2. **The read is the only truth** ([R4](research.md#r4-everything-the-read-didnt-return-leaves-with-no-re-check)):
   - every listing a finished read didn't return leaves;
   - the re-checks by ID are deleted;
   - a read that returns no listings at all changes nothing.
3. **Read from the most expensive down, without skipping** ([R13](research.md#r13-reading-from-the-most-expensive-down-without-skipping)):
   - `BFASync.run` sorts by price, cheapest first, and reads the pages from the last to the first, one at a time. A sale during the read can then only make a listing be read twice, never skipped.
   - The panel shows the price reached.
   - `bfa-sync.js` becomes 1.4, and the page asks for it.
4. **One update at the end of a Sync** ([R3](research.md#r3-one-update-at-the-end-of-a-sync)):
   - the read finishes first and changes nothing;
   - the new listings, sold ones, prices and grades are then put into the list with no screen edits;
   - the results are drawn once, keeping the search, filters, sort and the listing in view;
   - a read that doesn't finish leaves the list as it was.
5. **Clear** ([R14](research.md#r14-clear)):
   - a button in the Sync panel, with a confirm in the panel;
   - the empty store is kept across reloads, the saved items stay, and the next Sync reads the whole shop wherever it runs;
   - opening reads the kept list before drawing, so neither the built-in list nor anything else flashes.
6. **Honest wording** ([R5](research.md#r5-wording-the-header-the-sync-panel-the-footer-and-the-detail-panel), [R6](research.md#r6-the-detail-panels-check-line)):
   - the header, Sync panel, footer and detail panel say when the list was last read and that only Sync changes it, or that the store is empty;
   - no "Live" and no "Updating", except progress while the user's own Sync runs.
7. **The click is never lost** ([R8](research.md#r8-a-click-the-store-cant-act-on), [R9](research.md#r9-two-tabs)):
   - a click during a refusal wait, with no watcher tab, or while a read runs says so;
   - a second tab takes a read's result only where the user clicked.
8. **Tests** ([R11](research.md#r11-testing)):
   - T47–T59 are new;
   - the stand-in browser tests of 004 and 005 that assert the automatic behaviour or the old read are rewritten or replaced;
   - the stand-in learns the price sort and sales during a read;
   - the Node checks of `afterFullRead` and `run()` change.

## Technical Context

**Language/Version**: JavaScript (ES2020 and later), no build step. The inline script in `index.html`, and `bfa-sync.js` (1.3 → 1.4). The userscript `flash-sale-capture.js` is not touched.

**Primary Dependencies**: none at runtime. No new browser API. For development only, `@playwright/test` in `tests/browser/`, as in 004 and 005, with no new packages.

**Storage** ([data-model](data-model.md)): the same shapes.
- IndexedDB `bfa-finder` › `dataset`, with the same 16 fields per row. `src.kind` gains the value `cleared`, saved with no rows. Lists kept by 004 and 005 load as they are.
- localStorage keys `bfa-sync`, `bfa-saved`, `bfa-finder-lease`, `bfa-finder-rev` and `bfa-finder-visit`, as before. **Clear** empties three fields of `bfa-sync`.
- No new keys.

**Testing**:
- **Node** (no packages): `tests/live-list.test.js` changes where it tests `afterFullRead` and `run()`, and gains the checks of the new read. The other two files are unchanged.
- **Playwright, stand-in**:
  - T47–T59 are new, in a new file `tests/browser/sync-only.spec.js`;
  - 31 of the 47 tests in `live-store.spec.js` change or go;
  - the stand-in gains the price sort and `sellDuringRead` ([contracts/browser-tests.md](contracts/browser-tests.md)).
- **By hand**: the real shop ([quickstart](quickstart.md) step 5). It also proves that the real shop sorts as R13 relies on.
- 002's 37 checks need no rerun: the scope check ([quickstart](quickstart.md) step 4) shows the watcher is byte-identical to `main`.

**Target Platform**: desktop Chrome on macOS (Tampermonkey or a console paste), as before. The standalone page on a phone gains **Clear** and the new read order. It still never reads on its own.

**Project Type**: a static page on GitHub Pages, plus a single-file browser userscript.

**Performance Goals** (from the spec):
- 0 calls to the shop outside a Sync (SC-001), and none from **Clear** (SC-010).
- One visible update at the end of a Sync, and a redraw that doesn't throw the user to another part of the list (SC-004, FR-008).
- A Sync that finishes within 5 minutes while the shop answers normally (SC-003). The Browse store's read already goes one page at a time, so the new order costs one extra request.
- From the empty store, within 10 minutes (SC-010). It also reads every publish date: about 70 more requests at today's size.
- Results still show within 2 seconds of opening (004 SC-001). Opening now reads the kept list first, which takes milliseconds.

**Constraints**:
- **Only what is needed**: the touch lists below are the whole change.
- **The watcher is not touched**: not `VERSION`, not `@version`, not one line.
  - It keeps sending its snapshots, and the store ignores them.
  - It already passes `x-wp-total` back, which the new read needs ([contracts/watcher-link.md](contracts/watcher-link.md)).
- **`bfa-sync.js` is touched only where the spec needs it**:
  - `run()`'s read order and the counting request (FR-023, FR-022);
  - `afterFullRead()` (FR-022);
  - `version`.
- **No new request types.** Per Sync: one counting request more, and up to 20 batches of re-checks fewer. A Sync keeps today's back-off, pause off screen and no shop login (004 FR-010).
- **No test hooks** in the runtime code. The tests watch the page from outside.
- **`index.html` and `bfa-sync.js` are uploaded together.** A page that meets a 1.3 file says its files are out of step and offers today's Sync, so a 1.3 read is never trusted as the whole truth.

**Scale/Scope**: about 7,000 to 9,000 listings, and one user. These are estimates, to be checked against `git diff --stat` at the end:
- `index.html`: about 60 lines removed, 55 changed and 55 added. It is 1,486 lines today.
- `bfa-sync.js`: about 35 lines changed or added in `run()`, 5 in `afterFullRead()`, and 1 for `version`.
- `README.md`: about 18 lines.
- Tests:
  - about 750 new lines (`sync-only.spec.js`);
  - about 250 changed or removed in `live-store.spec.js` and `helpers.js`;
  - about 30 in `shop-stand-in.js`;
  - about 90 in `live-list.test.js`.

**NEEDS CLARIFICATION**: none.
- The open choice from 2026-12-25 (opening an item no longer checks it) is settled in the spec's Assumptions.
- The five questions of 2026-12-26 are answered in the spec's Clarifications.
- One thing is known only from WooCommerce's source, not from the real shop: that sorting by price breaks ties by product ID ([R13](research.md#r13-reading-from-the-most-expensive-down-without-skipping)). The user's hand check proves it on the real shop (quickstart step 5, item 3).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

`.specify/memory/constitution.md` is still the unfilled template. As in 001–005, this plan holds itself to the project's working rules, plus the user's instructions for this feature.

| Working rule | Pre-design | Post-design |
|---|---|---|
| **Change only what this feature needs** (standing instruction) | ✅ | ✅ The touch lists are explicit:<br>• the watcher is untouched;<br>• `bfa-sync.js` changes only where FR-022 and FR-023 can't be met otherwise (the read order lives there);<br>• the cards, filters, layout and Add to cart are untouched;<br>• the classic Sync path is untouched in `index.html` except after **Clear**. Its read changes with `bfa-sync.js` (R13): price order, one page at a time.<br>Quickstart step 4 checks the diff against this list |
| One self-contained userscript and page, no runtime dependencies, no build step | ✅ | ✅ Nothing new at runtime. The new tests are development-only |
| Polite to the shop: back-off, nothing that gets round its protection | ✅ | ✅ Fewer requests per Sync. The back-off, the pause off screen and the single read across tabs stay. Reading one page at a time is gentler than today's classic Sync, which asks for 3 pages at once. A click during a refusal wait is turned away with the time, not sent. **Clear** sends nothing |
| Plain-language UI text | ✅ | ✅ New and changed wording is listed in [contracts/store-page.md](contracts/store-page.md) |
| Nothing personal in the public repo | ✅ | ✅ No new data. The stand-in's listings come from `data.json`, which is already public. The saved items stay in the browser |
| Pure logic testable in Node | ✅ | ✅ Both are tested in Node with a fake shop:<br>• the new removal rule stays in `afterFullRead`;<br>• the new read order is inside `run()`.<br>Page code is tested in the browser |
| **Tests as the user chose** (004 Clarifications) | ✅ | ✅ The stand-in first. The real shop by the user's hand check in their everyday Chrome, with nothing automated there. No cookies are used by tests |

Gate result: **PASS**, before and after design. Nothing goes under Complexity Tracking.

## What changes and what doesn't

### Touched in `index.html` (line numbers on `main`, `046637f`)

| Part (line) | Change | For |
|---|---|---|
| `setSub()` (558–563) | The empty store first, in every mode. The steady states use the list's own text (built-in date, or the time of the last Sync) plus "changes only when you click Sync". While a read runs, `liveSubText()`. "Your live list" becomes "Your list" | FR-013, R5, R14 |
| Sync panel markup (285–300) | Under the action row (288): `#clearBtn`, and `#clearAsk` with `#clearMsg`, `#clearYes` and `#clearNo`, in a `.resetw` block (no new CSS) | FR-018, R14 |
| `render()` (684) | An empty store shows its own text, with no **Clear all filters** | FR-019 |
| `buildCats()` (577), `buildFilters()` (599) | The empty store offers no categories and no filter groups (contract "The empty store": "Categories, filters: None"). The Condition group keeps its own rule. Added during implementation | FR-019 |
| `liveInfo()` (1113), `liveOnRender()` (1387) | In the store, the arrivals bar never shows; the `live.pending` set it counted is gone | FR-002, R2 |
| `liveWording()` (1439) | An unchanged label isn't written again, so a Sync's one update stays one. Added during implementation | FR-006 |
| `openItem()` (833, 853) | The check line markup stays; `liveOpened(x)` only remembers the item | FR-005, R6 |
| `srcInfo()` (892–897) | The empty store: `The store is empty.` After a Sync that followed a Clear: `your list from the Sync of …` | R14 |
| `syncInfo()` (960–969), `startSync()` (974–976) | **In the store**: one action, **Sync the whole shop**, with the new text and the refusal wait. `liveLv()` now holds after a refusal too, so the click keeps going through the store's own read.<br>**Everywhere**: `#clearBtn` shows only with listings and no read | FR-006, FR-009, FR-018, R5, R8 |
| `syncProgress()` (972) | `· now at ₹…` when the progress carries a price | FR-023, R13 |
| `applySync()` (1017–1036) | **Full refresh** after a Clear: no listing marked new, and the message `Full refresh done: N items in stock.` | FR-020, R14 |
| Panel open/close (1037–1038) | Closing the panel answers **Keep** | R14 |
| New: `clearStore()` and the three button handlers | As [R14](research.md#r14-clear) | FR-018–FR-020 |
| Watcher message handler (1069) | A `live` snapshot is kept for the old banner only when `live.mode` is `off`, and is never applied | FR-003, R2 |
| Comment block, `LIVE` and `live` (1143–1157) | The comment says what the page does now. Constants and fields that only the automatic readers and the re-checks used go | R2, R4 |
| `liveFilesOK` (1160) | Needs `BFASync.version >= 1.4` | R13 |
| `liveLv`, `liveFresh` (1166–1167) | `updating` goes, leaving two modes (`live`, `notlive`) plus `off`. `liveLv` also holds for `notlive`, unless the reason is `files` | R1, R8 |
| `liveSetMode()`, `liveStart()`, `liveStop()` (1169–1180) | `liveStart` no longer calls `liveDue()`; `liveSetMode("live")` replaces `liveFresh()` | FR-001 |
| `replaceCard()`, `dropCard()` (1196–1198) | Return at once while `live.quiet` is set | R3 |
| `liveAfter()` (1238) | `liveIndex()`, then `liveDrawer()`. No arrivals bar, no delayed redraw, no deferred save | FR-002 |
| `liveRefused()` (1256–1260), `liveGood()` (1262) | No retry timer. The toast says **try Sync again after …** | FR-009 |
| `liveFullRead()` (1265–1304) | The changes:<br>• the guards say why (R8);<br>• no `liveConfirm()`;<br>• a read with no listings ends with nothing applied;<br>• one quiet apply, which also marks sold everything `afterFullRead` returns in `drop`;<br>• then one redraw;<br>• `phase`, `price` and `paused` for the header and panel | FR-007–FR-009, FR-022, R3, R4 |
| `liveAdopt()` and its `storage` listener (1336–1347) | Only a tab where the user clicked Sync during another tab's read takes the result, and does so quietly, with one redraw | FR-010, R9 |
| `liveSaveNow()` (1351–1355) | `base` is empty when the list before was the empty store | R14 |
| `liveCheckLine()` (1414–1422) | The last-read wording | FR-005 |
| `liveOpened()` (1423) | No `liveWant` | FR-001 |
| `liveVisit()` (1432–1435) | The flags still update. The category and filter redraw happens only once, at opening, never later | FR-002 |
| `liveSrcNote()`, `liveSubText()` (1442–1451) | New footer note and new header texts (states in the contract) | FR-013, FR-014 |
| `liveTimers()` (1460–1469) | **Kept**: the visit beat, `live-shown` (the visit only), `offline`/`online` (the header only) and `pagehide` (stop a read, free the lease).<br>**Gone**: the 30 s due check, the 5 s header ticker, the check tokens, the read on `live-shown` and `online`, and the `visibilitychange` flush of the deferred save | FR-001 |
| `$("liveGo").onclick` (1470) | The line goes; the one at 1139 stays for the old banner | R2 |
| Start of the page (1479–1483) | Reads the kept list before the first draw, then draws once (Story 1). A `cleared` dataset shows the empty store (Story 4) | Story 1 scenario 1, FR-019, R14 |
| New: `liveAnchor()`, `liveRedraw()` | Remember the cards in view; `render(false)`, `buildCats()`, `buildFilters()`, `liveDrawer()`; put the listing back where it was | FR-008, R3 |

**Deleted from `index.html`** (each one is only reached by an automatic path or by the re-checks):
- `liveDue()` (1322–1324);
- `liveConfirm()` and `liveById()` (1306–1321);
- `liveSnapshot()` (1358–1368) and `liveFetchDates()` (1369–1375);
- `liveArrive()`, `liveShowPending()` and `liveCounts()` (1378–1391), and the `live.pending` set;
- `liveWant()`, `livePump()`, `LIVEOBS` and its `MutationObserver` (1394–1410);
- `liveSave()` (1350) and the `live.saveT` timer. `liveSaveNow()` stays and is called once, at the end of a read;
- these `LIVE` constants: `fullEveryMin`, `staleUpdatingMs`, `dwellMs`, `freshMs`, `openFreshMs`, `checksPerMin`, `checkBurst`, `idsPerCheck`, `confirmMax`, `topPx` and `saveEveryMs`;
- these `live` fields: `want`, `inCheck`, `tokens`, `checking`, `failAt`, `pending`, `countT`, `saveT`, `snapAt`, `lastNews` and `retryT`.

### Touched in `bfa-sync.js`

| Part (line) | Change | For |
|---|---|---|
| `run()` connecting request (144) | Adds `stock_status=instock` | FR-022 |
| `run()` new counting request | Same filters as the read, `per_page=1&_fields=id`; its `x-wp-total` gives the number of pages. A count of 0 returns no rows | R13 |
| `run()` params (150–161) | `orderby: "price"`, `order: "asc"` | FR-023 |
| `run()` page loop (164–193) | From the last page down to 1, one at a time, whatever `concurrency` says. Progress carries `price`, the lowest price on the page just read. With no count header: forwards, `order: "desc"`, until a short page | FR-022, FR-023, R13 |
| `run()` warning (197–199) | Removed | R13 |
| `live.afterFullRead()` (319–327) | Every unit not read goes in `drop`, with or without an ID; `confirm` is empty; no cap | FR-022, R4 |
| `version` (349) | `"1.4"` | R13 |

Everything else in `bfa-sync.js` is unchanged, including the date lookups, `toCSV`, the bookmark's own UI, `gradeOf`, `levelOf`, and the `live.*` rules other than `afterFullRead`.

### Not touched

- **`flash-sale-capture.js`**: nothing, so `VERSION` (`'2.1.0'`) and `@version` stay. It still sends its snapshots; the store ignores them.
- **In `index.html`**:
  - the cards, filters, layout and CSS; `fits()`, `cardHTML()`; `addToCart()`;
  - `watchFetch()`, `liveFetch()`, `liveLease*()`, `liveShown()`;
  - `liveAdd()`, `livePrice()`, `liveSold()`, `liveGrade()`, `liveChecked()`, `liveRange()`;
  - the bookmark bridge; **Update data** and `setItems()`;
  - `liveSetUpd()`, `liveLbl()`, `liveWording()`;
  - photos; the hearts and `bfa-saved`;
  - the old "Update the list" banner path (`liveDiff()`, `applyLive()`).
- **Specs 001–005**: they stay as history. This spec's table lists what it reverses.
- **`data.json`**.

### Also touched

| File | Change |
|---|---|
| `README.md` | "Syncing" and "Using it with the deal watcher":<br>• the list is not live, and Sync is the only reader;<br>• the read goes from the most expensive listing down;<br>• what Sync doesn't return leaves;<br>• **Clear the store**;<br>• the first-open read for grades goes;<br>• upload `index.html` and `bfa-sync.js` together |
| `tests/live-list.test.js` | `afterFullRead` checks rewritten; new `run()` checks ([contracts/browser-tests.md](contracts/browser-tests.md#node-checks-testslive-listtestjs)) |
| `tests/browser/shop-stand-in.js` | The price sort, `full-read` for `orderby=price`, and `sellDuringRead`, which replaces `shiftDuringRead` |
| `tests/browser/helpers.js` | `waitLive` and `liveState` give way to `syncNow`, `clearStore`, `waitSynced`, `screen`, `watchScreen`, `reads` and `pageOrder` |
| `tests/browser/live-store.spec.js` | The tests listed in the contract: swapped helper, rewritten, replaced or removed |
| `tests/browser/sync-only.spec.js` | New: T47–T59 |
| `tests/browser/playwright.config.js` | `testMatch` takes the new file |
| `tests/browser/real-shop.spec.js` | R1–R5 describe the live store, and have never run (the shop refuses the automated browser). They become R1 (no calls while scrolling) and R2 (one Sync, the count within 1%, pages last to first), opt-in as before |

## Project Structure

### Documentation (this feature)

```text
specs/006-sync-only-on-click/
├── spec.md
├── plan.md              # This file
├── research.md          # Phase 0: R1–R14, the baseline, and the validation notes
├── data-model.md        # Phase 1: stored data, the empty store, the in-memory state, a Sync, Clear
├── quickstart.md        # Phase 1: how to prove it
├── contracts/
│   ├── store-page.md    # The wording and behaviour the page shows
│   ├── watcher-link.md  # What passes between the page and the watcher, and what the store may ask the shop
│   └── browser-tests.md # The stand-in tests and the Node checks: new, changed, removed
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
index.html                    # the store page: touched as above
bfa-sync.js                   # run(), afterFullRead(), version 1.4
flash-sale-capture.js         # not touched
data.json                     # not touched
README.md                     # two sections reworded
tests/
├── keywords.test.js          # not touched
├── live-list.test.js         # afterFullRead and run() checks
├── read-home-page.test.js    # not touched
├── slow-shop.js              # not touched
└── browser/
    ├── helpers.js            # helpers swapped (see above)
    ├── live-store.spec.js    # T0–T46: changed, replaced or removed per the contract
    ├── sync-only.spec.js     # new: T47–T59
    ├── shop-stand-in.js      # price sort, sellDuringRead
    ├── real-shop.spec.js     # R1–R5 → R1–R2
    └── playwright.config.js  # testMatch
```

**Structure Decision**: no new files in the product. The page stays one `index.html`, and the read stays in `bfa-sync.js`. The new tests get a file of their own, so that `live-store.spec.js`, which tests the behaviour being retired, doesn't grow.

## Complexity Tracking

Nothing to justify: the Constitution Check has no violations.
