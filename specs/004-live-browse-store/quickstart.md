# Quickstart: Proving the Live Browse Store Works

These steps prove the feature, in the order the user chose:
1. Pure checks in Node.
2. Every scenario in Chrome against a stand-in shop.
3. Only when everything passes, the real shop, started by hand, in a test profile that is never logged in.

The steps point to [spec.md](spec.md), [data-model.md](data-model.md) and [contracts/](contracts/) instead of repeating them.

## Prerequisites

- **Node**: 18 or later. The machine has 26.5.0.
- **Chrome**: Google Chrome is installed (`/Applications/Google Chrome.app`). Playwright uses it, so it downloads no browser.
- **Code**: the repo on branch `004-live-browse-store`, created from `002-home-read-timeout` ([research R13](research.md#r13-what-must-not-change-versions-and-which-copy-to-build-on)).

## Step 0: measure today's whole-list read (M1), before building

This measurement settles the 30-minute re-read time ([research R11](research.md#r11-the-request-budget-sc-007-and-a-measurement-first)).

1. In your everyday Chrome, on buyfromauction.in, open the watcher panel, then **Browse store**, then **Sync**, then **Full refresh**. This is today's code, so nothing new runs.
2. Before you click, open DevTools (F12), go to **Network**, and filter on `wp-json`.
3. Record:
   - the number of requests;
   - the minutes from click to done;
   - any 403, 429 or 503 answers;
   - the "N items in stock" toast.
4. Do it once off-peak and once in a busy period. Write both into research.md, under "Validation notes".

**Expected**: about 180 requests (90 pages plus 90 date batches), a few minutes, and no refusals. The live read skips most of the date batches, so it needs about half as many requests.

**Decision**: if a read would need more than 150 requests without the date batches, or the shop refuses, set the re-read time to 60 minutes and record why.

## Step 1: pure checks in Node

```bash
node tests/read-home-page.test.js
node tests/keywords.test.js
node tests/live-list.test.js
```

**Expected**: `all checks passed` from all three.
- The first two are unchanged.
- The third checks `BFASync.live` ([contracts/bfa-sync.md](contracts/bfa-sync.md)):
  - which news wins;
  - the by-ID answer rules, including "the shop ignored the IDs";
  - what a complete read confirms or drops;
  - the back-off formula;
  - visits.

## Step 2: install the browser tests (once)

```bash
cd tests/browser
npm ci
```

**Expected**: only `@playwright/test` and what it depends on are installed, under `tests/browser/node_modules/`. Nothing goes into the repo root, and no browser is downloaded.

## Step 3: every scenario against the stand-in

```bash
cd tests/browser
npm test
```

**What happens**:
- Headless Chrome opens `https://buyfromauction.in/`. Every request to that address is answered by `shop-stand-in.js` in the test process.
- The GitHub Pages address is answered with the repo's own `index.html` and `bfa-sync.js`.
- Any other address is blocked, and the run fails if anything was blocked. That proves the run never reached the real shop.
- The watcher is started the way a console paste starts it.

**Expected**:
- **T1–T24 pass** ([contracts/browser-tests.md](contracts/browser-tests.md)).
- **The report** (`npx playwright show-report`) shows the request log per test. In T24 the store's requests average 10 a minute or fewer. In T14 the home-page timing is the same with the store open and closed.

**If something fails**: run that test alone with the window showing:

```bash
npx playwright test -g "T6" --headed --debug
```

**Gate**: don't go on to step 5 until all of T1–T24 pass.

## Step 4: regression against 002's stand-in

The watcher changed in `proxyFetch()`, `showTab()`, `setMin()` and the visibility listener. Run 002's ten stand-in scenarios again with the new watcher, following [002's quickstart](../002-home-read-timeout/quickstart.md), steps 2 and 3:

```bash
node tests/slow-shop.js --wait 40
```

Then paste the new `flash-sale-capture.js` into the `localhost:8787` tab, and so on.

**Expected**: **37 of 37 checks passed**, as in 002's research. `slow-shop.js` is unchanged.

## Step 5: the real shop, by hand, logged out

Only after steps 1–4 pass, and only when you choose to run it. If you want SC-003 proved live, run it during a busy period.

```bash
cd tests/browser
BFA_REAL_SHOP=yes npm run test:real            # R1–R3, about 10 minutes
BFA_REAL_SHOP=yes npm run test:real -- --grep @long   # R4 (and R5 if busy), 30 minutes each
```

**What happens**:
- A **visible** Chrome window opens with its own profile, `tests/browser/.profile/`. That profile was never logged in, and nothing from your everyday Chrome is used.
- The shop is real. Only the GitHub Pages address is answered with the repo's files, so the new page is tried before you upload it.
- The watcher keeps its default speeds.

**Expected**:
- **R1**: the first card is visible within 2 s on the second opening (SC-001).
- **R2**: the header reaches `Live from BuyFromAuction`, and the store's count is within 1% of the shop's own count on its `/shop/` page (SC-002).
- **R3**: each of 20 opened listings shows its check line within 5 s. None that the store calls in stock shows **Out of stock** on its own page (SC-004).
- **R4**: an average of 10 or fewer store requests a minute over 30 minutes (SC-007).
- **R5**, if it is a busy period: new listings reach the store within 5 s of reaching New listings (SC-003).

**If the shop refuses or shows its security check page**, the run stops at once with `stopped: the shop refused or asked for a security check`. That is the intended behaviour (FR-010), not a failure of the feature. Don't retry straight away. Wait at least 30 minutes, and note it in research.md.

### By hand, in your everyday Chrome (the real-shop proof)

On 2026-12-10 the shop's firewall refused the automated browser at its first page, twice, so the run above can't prove anything there. The proof is this hand check instead (spec, Clarifications 2026-12-11). It is your own browsing with the store open; nothing automated runs in your everyday Chrome.

1. Load the new watcher and page: after uploading (step 7), or before that with the branch's test bookmarklet.
2. Open DevTools on the shop tab: Network, **Preserve log** on, and the filter `wp-json -categories`. That shows only the store's requests: the watcher's own always ask for `categories`, the store's never do. Then open **Browse store**.
3. Record in research.md, under "Validation notes":
   - **SC-001**: close and reopen Browse store; the cards show within 2 s.
   - **SC-002**: once the header says `Live from BuyFromAuction`, its count, and the count on the shop's `/shop/?min_price=50&max_price=159300&filter_stock_status=instock` page; they agree within 1%.
   - **SC-004**: open 20 listings; each shows its check line within 5 s, and none the store calls in stock says **Out of stock** on its own page.
   - **SC-007**: with the store on screen for 30 minutes, the number of requests that filter shows, divided by 30; 10 or fewer a minute.
   - **SC-003**, only in a busy period: new listings in **New listings** appear in the store within 5 s.
   - **Photos (FR-017)**: listings with pictures show them; a sold listing's missing picture affects only its card.
4. If the shop refuses or shows its security check page, the store says `Not live` and waits. Note it, and don't work around it.

## Step 6: scope check

```bash
git diff --stat main...HEAD -- . ':!specs'
git diff main...HEAD -- flash-sale-capture.js
```

**Expected**: changes only where [plan.md](plan.md#what-changes-and-what-doesnt) lists them:
- **In `flash-sale-capture.js`**: `@version`, `proxyFetch()` with the new store queue, the message listener (`cancel`), `showTab()`, `setMin()` and the visibility listener (`shown`).
- **No change to** `VERSION`, the checks, the home-page reads, matching, alerts, Buy now or the phone layout.

## Step 7: after uploading, in everyday use

1. Upload `index.html` and `bfa-sync.js` together to GitHub Pages. Install watcher 2.10.0 in Tampermonkey.
2. In your everyday Chrome, open **Browse store**. The header says `Updating…`, then `Live from BuyFromAuction · checked … ago`.
3. Leave it for a day of normal use. You shouldn't need **Sync** or **Update the list** (SC-006).

**If it says `Not live: this page's files are out of step`**: one of the two files didn't upload. Upload both again.
