# Quickstart: Proving Feature 005

How to run and prove the feature, stand-in first and the real shop by hand, as in [feature 004](../004-live-browse-store/quickstart.md). The test ids are in [contracts/browser-tests.md](contracts/browser-tests.md); the decisions are in [research.md](research.md).

## Prerequisites

- Node 18 or later. Google Chrome installed.
- `tests/browser` installed once: `cd tests/browser && npm ci`. No browser download is needed.
- Git on `005-store-layout-cart`, branched from `main` (research R14).

## Step 1: two looks at the real shop, by hand, before building

Both run in your everyday shop tab's console. M1 sends no requests; M2 sends two.

**M1, the grades** (research R7). List the grades New listings has seen:

```js
[...new Set(BFA.feed().map(f => f.condition))].sort()
```

**Expected**: grades like "Prime > Good Condition".

**Record**: the list, in research.md under "Validation notes". Every grade must read well through `levelOf()` (the last part after `>`, without "Condition"). If one doesn't, adjust `levelOf()` before building, and add the grade to the Node test L13.

**M2, the size of a read with grades** (research R6, optional). Compare one page of 100 listings with and without `attributes`:

```js
const u = (f) => `/wp-json/wc/store/v1/products?per_page=100&stock_status=instock&_fields=${f}`;
const a = (await (await fetch(u('id,name,permalink,prices,images'))).text()).length;
const b = (await (await fetch(u('id,name,permalink,prices,images,attributes'))).text()).length;
({ a, b, more: Math.round(100 * (b - a) / a) + '%' })
```

**Record**: `more`. Over 50%: use the nested `_fields` from research R6.

## Step 2: Node checks

```bash
node tests/live-list.test.js
node tests/read-home-page.test.js
node tests/keywords.test.js
```

**Expected**: all pass, including L12–L16 (grades, levels, `graded`, the snapshot's `g`).

## Step 3: every scenario against the stand-in

```bash
cd tests/browser
npm test             # T0–T46 without the @long ones
npm run test:all     # adds T37, T40 and 004's long tests
```

**Expected**: everything passes, and nothing outside the routing was requested (each test's afterEach checks this).

To run one test: `npx playwright test -g "T41"`. The HTML report is in `tests/browser/playwright-report/` (ignored by git).

What the new tests prove, in short:
- **Layout** (T31–T36): full width at 2,560 px with 8 or more per row; no sideways scroll from 320 to 3,000 px; phone sizes; categories in the filters; resizing keeps your place.
- **Sold items** (T37, T38): gone at once by default; back, marked, when unticked; the open item's panel stays.
- **Condition** (T39, T40): the filter and its counts; grades arriving for a list saved by 004.
- **Add to cart** (T41, T42): one unit each, the same cart, **View cart**, **Open to add**, a blocked tab.
- **Watcher panel** (T43–T46): folded by default, remembered, warnings in the top bar, the alert label in the controls row, the phone unchanged, and the same check timing.

## Step 4: the 37 checks of feature 002, by hand

As in 004 step 4: `node tests/slow-shop.js` with the options listed in [002's quickstart](../002-home-read-timeout/quickstart.md), then paste the watcher on its page.

New for this feature: the pane starts folded on a computer. **Click Controls first.** Those checks read the status lines, the tooltip on the second line, and the **… at a time** box.

**Expected**: 37 of 37, as before.

## Step 5: scope check

```bash
git diff --stat main...HEAD -- . ':!specs'
git diff main...HEAD -- flash-sale-capture.js
```

**Expected**: changes only where [plan.md](plan.md#what-changes-and-what-doesnt) lists them.
- **`flash-sale-capture.js`**:
  - `@version` and `@description`;
  - `finderSnapshot()` (`g`);
  - the `prefs` defaults (`fold`);
  - the header markup (**Controls**);
  - the CSS for `.fold`, `.foldbtn`, `.sum.warn` and the inline alert label;
  - the panel set-up (moving `.alerts` on computers);
  - `onPanelClick` (`fold`), `applyLayout()`, the end of `renderStatus()`, and `alertsInfo()`/`renderAlerts()` (`short`).
- **No change to** `VERSION`, the checks, the home-page reads, matching, the alerts themselves, **Buy now**, the cart code, or anything under `.phone`.

## Step 6: the real shop, by hand, in your everyday Chrome

Nothing automated runs in your everyday Chrome (004, Clarifications 2026-12-11). Load the new watcher and page after uploading (step 7), or before that with the branch's test bookmarklet, as in 004. Record each result in research.md under "Validation notes".

1. **Large screen** (SC-001, SC-002): open Browse store full screen on your monitor.
   - The page reaches both edges, with 8 or more cards per row.
   - The categories are at the top of the left column.
   - There is no market row.
2. **Squeezed window** (SC-003): drag the window narrower, slowly, down to its smallest.
   - Nothing scrolls sideways.
   - Below about 960 px the filters move behind **Filters**, with the categories at the top of the sheet.
   - Your search, filters and open item stay.
3. **Phone** (SC-003, SC-004): open the shop on your phone and start the watcher, then **Browse store**. Within a minute, without zooming:
   - search;
   - pick a Condition;
   - open an item;
   - **Add to cart**.

   The watcher's panel on the phone looks as it did before, with **Settings**.
4. **Condition** (SC-005, SC-008):
   - Within 5 minutes of the first opening after the update, the Condition filter shows levels with counts.
   - Pick one: the count of results matches its count.
   - Open an item: the panel shows the whole grade, the same one the shop's page shows.
5. **Sold items** (SC-006): browse for 10 minutes. No card in the results says **Sold out**. Untick **Hide sold-out items** to see any the store found.
6. **Add to cart** (SC-007): add 3 cheap listings from the cards.
   - Each opens the shop's cart in a new tab, with that item in it.
   - The store stays where it was.
   - Open the cart from the watcher's **Checkout** or **Buy now**: the 3 are in the same cart.
   - **Remove the 3 from the cart.**
7. **Watcher panel** (SC-010–SC-012): on the computer, the pane is folded.
   - The top bar shows the status.
   - **Controls** opens it, with **Test alert** next to **Check now**.
   - Leave it folded for a day. If the shop refuses or the alerts stop, the top bar says so in amber.
8. If the shop refuses or shows its security check page, note it, and don't work around it.

## Step 7: after uploading, in everyday use

1. Upload `index.html` and `bfa-sync.js` together to GitHub Pages. Install watcher 2.11.0 in Tampermonkey.
2. Open **Browse store**. It reads the shop at once, once, to fetch the grades (`Updating…`), then says `Live from BuyFromAuction`.

**If it says `Not live: this page's files are out of step`**: one of the two files didn't upload. Upload both again.
