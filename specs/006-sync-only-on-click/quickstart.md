# Quickstart: Proving Feature 006

How to run and prove the feature: the stand-in first, the real shop by hand, as in [feature 004](../004-live-browse-store/quickstart.md) and [005](../005-store-layout-cart/quickstart.md).
- The test ids are in [contracts/browser-tests.md](contracts/browser-tests.md).
- The decisions are in [research.md](research.md).

## Prerequisites

- Node 18 or later. Google Chrome installed.
- `tests/browser` installed once: `cd tests/browser && npm ci`. No browser download is needed.
- Git on `006-sync-only-on-click`, branched from `main` (`046637f`).

## Step 1: Node checks

```bash
node tests/live-list.test.js
node tests/read-home-page.test.js
node tests/keywords.test.js
```

**Expected**: all pass.
- `live-list.test.js` has the changed and new checks of `afterFullRead` and `run()` ([contracts/browser-tests.md](contracts/browser-tests.md#node-checks-testslive-listtestjs)).
- The other two files are unchanged.

## Step 2: red first

Before changing `index.html` or `bfa-sync.js`, write T47, T48, T52, T56, T58 and T59 ([contracts/browser-tests.md](contracts/browser-tests.md)), with the stand-in's new sort and `sellDuringRead`. Run them on `main`'s page:

```bash
cd tests/browser
npx playwright test --project=stand-in -g "T47|T48|T52|T56|T58|T59"
```

**Expected**: all of them **fail**, each for its own reason:

| Test | Fails because |
|---|---|
| T47 | The stand-in's log holds store requests (`full-read`, `store-check`) with nobody having clicked, and cards or counts changed on screen |
| T48 | The page's observer is called many times during the read, not once at its end |
| T52 | A `store-check` request goes out when an item opens |
| T56 | (a) and (b): `main` reads the shop at opening. (c): the first cards drawn hold links the kept list no longer has, because the built-in list is drawn first |
| T58 | `store-check` requests follow the read (today's re-checks) |
| T59 | The pages go `orderby=id`, from page 1 upwards |

**Record**: the failure messages in research.md under "Validation notes". A test that passes here is wrong, not the page.

Already recorded on 2026-12-25, for the existing tests: T9 (2.3 s), T10 (5.9 s, 4 checks a minute) and T18 (a read after 31 minutes) pass on `main`. That shows the automatic behaviour is there ([research.md](research.md#baseline-what-main-does-on-the-stand-in-2026-12-25)).

## Step 3: every scenario against the stand-in

After the change:

```bash
cd tests/browser
npm test             # T0–T59 without the @long ones
npm run test:all     # adds T14, T49 and the other long tests
```

**Expected**: everything passes, and nothing outside the routing was requested (each test's `afterEach` checks this).

To run one test: `npx playwright test -g "T57"`. The HTML report is in `tests/browser/playwright-report/` (ignored by git).

What the new tests prove, in short:
- **Nothing on its own** (T47, T52, T56): 0 store requests in an hour of scrolling and idling, with the watcher reporting changes. The cards, prices, labels and counts at the end are those at the start. Opening an item sends nothing.
- **A Sync** (T48, T49): the screen holds still during the read, with one update at the end. The list matches the shop, and the listing in view stays in view.
- **The read** (T58, T59): it goes from the most expensive listing to the cheapest. Listings that stay in stock are never lost to sales during the read. It never asks about single listings.
- **Clear** (T57): the store empties after a confirm, stays empty across reloads, keeps the saved items, and fills again in one Sync. On the standalone page, the next Sync reads the whole shop.
- **Failures** (T50): nine ways to end, each leaving the list as it was, with no retry by itself.
- **Wording** (T51): the header, Sync panel, footer and detail panel in four states, never "live" or "updating".
- **Tabs, grades, off screen** (T53, T54, T55):
  - a Sync or a Clear in one tab doesn't change the other;
  - grades arrive with the first Sync;
  - a Sync pauses when the store is hidden.

## Step 4: scope check

```bash
git diff --stat main...HEAD -- . ':!specs'
git diff --stat main...HEAD -- flash-sale-capture.js data.json
git diff main...HEAD -- bfa-sync.js | grep -E '^[-+]' | grep -vE '^(\+\+\+|---)'
grep -nE "liveDue|livePump|liveWant|LIVEOBS|liveSnapshot|liveFetchDates|liveArrive|liveShowPending|liveCounts|liveConfirm|liveById" index.html
grep -nE "Live from|Updating from|Not live|keeps itself|read live" index.html
```

**Expected**:
1. The first command lists only the files in [plan.md](plan.md#also-touched): `index.html`, `bfa-sync.js`, `README.md`, and the test files.
2. The second prints **nothing**. The watcher and `data.json` are byte-identical to `main`, so the watcher's `VERSION` and `@version` are untouched, and 002's 37 checks can't have changed.
3. The third shows changes only inside `run()`, `afterFullRead()` and `version` ([plan.md](plan.md#touched-in-bfa-syncjs)).
4. The fourth prints **nothing**: no automatic reader, and no re-check, is left.
5. The fifth prints **nothing**: none of the retired wording is left. A match inside a comment about what the page used to do should be reworded.

## Step 5: the real shop, by hand, in your everyday Chrome

Nothing automated runs in your everyday Chrome (004, Clarifications 2026-12-11). Load the new page after uploading (step 6), or before that with the branch's test bookmarklet, as in 004. The bookmarklet loads the pushed branch, so push it first, with your go-ahead. It loads the watcher and swaps `finderUrl` for the branch's page. **The branch's `bfa-sync.js` must come with it**: an old 1.3 file makes the store say its files are out of step.

Record each result in research.md under "Validation notes". This is the proof of SC-007, and the real-shop side of SC-001 to SC-004 and of R13.

1. **Set up**: open DevTools on the shop tab: **Network**, **Preserve log** on, and the filter `wp-json -categories`. That shows only the store's requests: the watcher's own always ask for `categories`, the store's never do. Then open **Browse store**.
2. **Nothing on its own** (SC-001, SC-002; the user's own complaint):
   - The header says when the list was last read, or that it is the built-in list, and "changes only when you click Sync". It never says Live or Updating.
   - The Network list stays **empty**.
   - Scroll the whole list, now and then, for **10 minutes**. No card appears or leaves, no count changes, and the Network list is still empty. Then leave the tab open for an hour, and look again.
   - Open 5 items. Each says when it was last read from the shop. The Network list is still empty.
3. **One Sync** (SC-003, SC-004, R13): click **Sync**, then **Sync the whole shop**.
   - Requests appear only now, one after another. The first two are short: `per_page=1`. Then the pages, with `orderby=price&order=asc`, start from the **highest page number and count down** to `page=1`. **This is the check that the real shop sorts the way R13 relies on.**
   - The panel's progress shows `now at ₹…`, falling as the read goes on.
   - While it reads, the results don't change. Scroll and search if you like.
   - At the end, the results change **once**. The toast gives the numbers. The listing you were looking at is still in view.
   - No request with `include=` and `is_in_stock` appears (the old re-checks).
   - The count agrees within 1% with the count on the shop's `/shop/?min_price=50&max_price=159300&filter_stock_status=instock` page.
   - The first Sync from the built-in list takes a few minutes. Grades and the Condition filter arrive with it.
4. **After the Sync**: the Network list is empty again. Nothing happens until the next click.
5. **Clear** (Story 4): click **Sync**, then **Clear the store**.
   - The question gives the number of listings and says your saved items stay. Click **Keep**: nothing changes.
   - Click **Clear the store** and **Clear**. The store is empty, the header says so, **Saved** keeps its count, and the Network list stays empty.
   - Reload the shop tab and reopen **Browse store**: still empty, and the built-in list never flashes.
   - Click **Sync the whole shop**. It takes longer than usual, because it reads every publish date too (about 70 more requests). At the end the store fills in one step, nothing is marked **New since your last visit**, and your saved items have their hearts.
6. **If the shop refuses or shows its security check page**: the store says so, with a time, and does not retry. Note it, wait, and don't work around it. Clicking Sync before that time says when it can try.

## Step 6: after uploading, in everyday use

1. **Upload `index.html` and `bfa-sync.js` together** to GitHub Pages. The page needs `bfa-sync.js` 1.4. If the old file is still being served (GitHub Pages caches for about 10 minutes), the store says its files are out of step and offers today's Sync until the new file arrives.
2. Open **Browse store**. It shows your list at once and says how old it is. Nothing reads the shop.
3. Click **Sync** when you want the stock up to date, for example after the shop's evening batch (about 6 PM IST, Monday to Saturday). Use **Clear the store** first when you want to start from nothing.
