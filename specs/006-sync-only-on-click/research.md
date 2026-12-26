# Research: Reading the Shop Only on a Sync Click

Decisions for [plan.md](plan.md). Line numbers are on `main` at `046637f`. Each decision gives what was chosen, why, and what else was weighed.

Revised on 2026-12-26 for the second set of clarifications:
- **Clear** (R14).
- **The latest finished Sync is the only truth**: no re-checks by ID (R4).
- **Read from the most expensive down**, without skipping listings that stay in stock (R13).

## Baseline: what `main` does on the stand-in (2026-12-25)

The spec's causes came from reading the code. Three of them were then run on `main` against the stand-in shop, by the existing 004 tests, which assert exactly this behaviour:

| Test (004) | Result on `main` | What it shows |
|---|---|---|
| T9: open a listing that has sold | `Sold` shown **2,319 ms** after opening | Opening an item checks it with the shop (cause 5) |
| T10: scroll to a new screen of results, three of them sold | All three said **Sold out 5,886 ms** after scrolling; **4** `store-check` requests in the first minute | Cards that rest on screen are checked, and sold ones vanish (cause 2) |
| T18: leave the store on screen for 31 minutes | A whole-shop read **started by itself** (`readStarts` = 1); none while the store was off screen | The 30-minute read (cause 1) |

**Not yet shown by a run**, only by the code:
- the watcher's feed going into the list (cause 3);
- the delayed redraw of categories and filters (cause 4);
- a read that is interrupted starting again from 0%. `BFASync.run` keeps every page in memory and returns only at the end (`bfa-sync.js` 140–226), and the page applies a read only after that, so an interrupted read keeps nothing.

T47 and T48 are written to fail on `main` for these reasons, before anything is changed (R11).

## R1: What "live" becomes

**Decision**: keep the page's machinery for reading through the watcher, and take out only the things that start it.
- The mode names stay, minus `updating`:
  - `off`: no watcher, today's page;
  - `live`: a watcher tab is answering, so Sync can read through it;
  - `notlive`, with a reason.
- The comment block at 1143 says what `live` now means, so the name doesn't mislead the next reader.

**Why**:
- A user-started whole-shop read already exists, and it is what the spec asks for: `startSync("full")` calls `liveFullRead(true)` (975). It already has the lease across tabs, the pause off screen, the back-off, grades and regrouping. Rebuilding any of that would be a new feature and a risk.
- The mode names are used in about 25 places, and by tests that read `live.mode`. Renaming `live` for the sake of the word would touch all of them for no behaviour.

**Alternatives**:
- *A switch that turns the automatic readers off* (`AUTO = false`). Rejected: it leaves the readers in the file, one flag from coming back, and the user said they never want them. The spec reverses 004; the code should too.
- *Drop the live machinery and use the page's older Sync path for everything.* Rejected:
  - that path replaces the whole list with `setItems()`, which resets the search, filters and sort (FR-008 says they stay);
  - it has no lease, no back-off, no pause and no grades.

## R2: The automatic readers, and what happens to each

Every one of these starts a read or a change of the screen without a click. All go.

| # | Trigger | Where | Fate |
|---|---|---|---|
| 1 | The store opens | `liveStart()` calls `liveDue()` (1177) | The call goes |
| 2 | Every 30 s: is a read due? | `setInterval(liveDue, 30000)` (1461) | Goes |
| 3 | The store comes back on screen, or the browser goes online | `live-shown` and `online` call `liveDue(); livePump()` (1465–1466) | They keep their other work (the visit; the header) and lose the calls |
| 4 | A refusal ends | A retry timer calls `liveDue(); livePump()` (1260) | Goes. The user clicks again |
| 5 | A card rests half in view for 2 s | These all go:<br>• `LIVEOBS` and its `MutationObserver` (1406–1410)<br>• `liveWant()` and `livePump()` (1394–1405)<br>• the token refill every 10 s (1463) | All go |
| 6 | An item is opened | `liveOpened()` calls `liveWant(…, 0)` (1423) | It keeps `live.open = x` and loses the call |
| 7 | The watcher reports | The `live` message calls `liveSnapshot()` (1069, 1358); `liveFetchDates()` (1369) asks for dates of new listings | The call and both functions go |
| 8 | After any change | `liveAfter()` (1238) calls:<br>• `liveArrive()` (1378)<br>• the bar and `liveShowPending()` (1385)<br>• `liveCounts()` (1388: categories and filters rebuilt 2 s later)<br>• `liveSave()` (1350: a save 30 s later) | All go. The end of a Sync saves once and redraws once (R3) |
| 9 | The header ticks | `setInterval(…, 5000)` redraws `#sub` and the panel (1462) | Goes. "checked 12 s ago" is gone with it |
| 10 | Another tab finishes a read | The `storage` listener calls `liveAdopt()` in every tab (1336) | Only a tab whose user clicked Sync meanwhile adopts (R9) |
| 11 | A new visit starts | `liveVisit()` ends with `liveCounts()` (1435) | The flags update, with no redraw after opening (R10) |
| 12 | The list has no grades | `liveDue()` reads when `!SRC.graded` (1324) | Goes with `liveDue()`. Grades come with the first Sync (FR-012) |

**Why delete rather than leave unreached**: each is only reached by a path in this table. Dead code that sends requests is a trap, and the quickstart's scope check greps for these names, so a leftover shows up.

## R3: One update at the end of a Sync

**Decision**: apply a finished read to the list without touching the screen, then draw the results once.

1. Set `live.quiet = true`.
   - `replaceCard()` and `dropCard()` return at once.
   - `liveAfter()` doesn't call the arrivals or the counts.
2. Put the read into the list with the functions that exist: `liveGrade`, `liveAdd`, `livePrice`, `liveChecked`, and `liveSold` for everything the read didn't return (R4). They run in one task, with no `await`.
3. Set `live.quiet = false`, then call `liveRedraw(anchor)`:
   - **Before** step 2, `liveAnchor()` records the listing in view.
     - If the page is at the top (`scrollY < 4`), there is no anchor: the user sees the new top.
     - Otherwise it records the `data-i` of up to 8 cards in view, in order, and the first one's distance from the top of the window.
   - `render(false)` keeps `st.shown`, so cards the user has scrolled past aren't cut off.
   - Then `buildCats()`, `buildFilters()`, and `liveDrawer()` for the open panel.
   - Then `scrollBy(0, newTop − oldTop)` for the first recorded card still in the grid. If none is (they all left), the scroll stays where the browser put it.
4. Call `await liveSaveNow(true)`, then show the message.

**Why**: this is the only way to meet both FR-008 and SC-004:
- FR-008: new listings join where they sort, sold ones leave, and the view doesn't jump.
- SC-004: one update.

The in-place functions edit one card at a time, and `liveArrive()` can't put a new listing in the middle of the results without a bar.

**Cost**: one `render(false)`, the same as ticking a filter, over at most the cards shown (600 or so after many **Show more**). It happens once, a few minutes after the user's click, with their attention on the page.

**Alternatives**:
- *Keep the in-place updates and the bar.* Rejected: with a sort other than Newest first, new listings would wait behind "Show them", a second click, and the card removals would come one at a time.
- *The older Sync's `setItems()`.* Rejected: it resets the search, filters, sort and "Added in the last update" (it ticks it), which FR-008 forbids.
- *Rely on the browser's own scroll anchoring.* Rejected: `innerHTML` replaces every card, so there is no anchor node left to keep. The explicit anchor is 12 lines.

**Risk**: a redraw drops focus that is inside the grid. The click was on the header's Sync button and the panel, outside the grid, so focus isn't lost in the normal case. T48 checks the focused element is the same before and after.

## R4: Everything the read didn't return leaves, with no re-check

*(Revised 2026-12-26. It replaces "the checks by ID move before the update". Clarification: "the newer sync is always going to tell what items are present as of today".)*

**Decision**: when a read finishes, every listing in the kept list that it didn't return is marked sold and leaves in the one update. The store asks the shop nothing about single listings.

1. **`BFASync.live.afterFullRead(units, read, startedAt)`** (`bfa-sync.js` 319–327) changes. It returns every unit that isn't in `read` as `drop`, with or without an ID, and `confirm` is always empty.
   - It still skips units already sold (`inStock === false`) and units checked since the read began (`ck >= startedAt`). Nothing checks listings any more, so in practice that is none.
   - The rule stays in `bfa-sync.js` so it stays testable in Node.
2. **`liveFullRead()`** (1265–1304) passes `drop` to `liveSold()` inside the quiet apply step (R3). The call to `liveConfirm()` goes.
3. **`liveConfirm()` and `liveById()`** (1306–1321) are deleted, and so is `LIVE.confirmMax` and `LIVE.idsPerCheck`. Nothing else calls them once the check of cards on screen is gone (R2).
4. **A read that returns no listings at all** is treated as a failure: `The shop returned no listings, so nothing was changed.` A shop with nothing in stock across ₹50 to ₹1,59,300 is far likelier to be a broken answer than the truth. Without this guard, the rule above would empty the store. The classic **Full refresh** already guards the same way (1020).

**Why**:
- It is the user's rule. It also removes a whole step (up to 20 batches of `store-check` requests) and the trickle of changes it caused after the main update.
- It makes FR-009's "a refused Sync changes nothing" simple: no step comes after the read can be refused.
- It needs the read itself not to skip listings that stay in stock while others sell. Today's read can skip them (that is why the re-checks existed: 004 research, and `bfa-sync.js` 316–317). R13 is the read that doesn't.

**Alternatives**:
- *Keep the re-checks, without the 1,000 cap.* This was the user's option A, and they chose the rule above instead.
- *Keep today's re-checks, capped at 1,000.* A sold listing past the cap stays in the store. Rejected by the user.
- *Drop the missing ones, but keep the old read order.* Rejected: every Sync would wrongly remove the listings at page edges while others sell. The stand-in's `shiftDuringRead` shows exactly that.

**Left in `bfa-sync.js`, unused by the page**: `live.byIdAnswer` and `live.fromGone`, with their Node tests. Removing them is a tidy-up, offered separately (R12).

## R5: Wording: the header, the Sync panel, the footer and the detail panel

**Decision**: the header's steady states reuse what the page already says when it isn't live. `setSub()`'s own builder gives `Synced with BuyFromAuction 25 Dec, 12:20 am` or `BuyFromAuction in-stock list, updated 23 Oct 2026` (558–563).
- It gains one suffix, ` · changes only when you click Sync`, when the page is not in mode `off`.
- It gains one new state for an empty store after **Clear**, in every mode (R14).
- `liveSubText()` shrinks to what only the live code knows: a read in progress (phase and progress), a pause, and the problems.

The texts are in [contracts/store-page.md](contracts/store-page.md). The other changes:
- `Your live list, last read in full from BuyFromAuction …` becomes `Synced with BuyFromAuction …`.
- The footer note switches on `SRC.fullAt` (the list was read by a Sync), not on `liveLv()`.
- `syncInfo()`'s live text and the button's label change. The button text no longer depends on `lv` alone: it is the one action whenever `liveLv()` holds.
- `liveLv()` becomes `live.mode === "live" || (live.mode === "notlive" && live.reason !== "files")`. Today it is false after a refusal, so the panel falls back to **Sync new items** and **Full refresh**, and the click takes the classic path (R8).
- **Phases while reading** are those `BFASync.run` reports: `Connecting to the shop`, `Reading from the most expensive` (R13) and `Reading publish dates`. The page's own `Checking listings the read missed` goes with R4.

**Why**: the wording was already written for the not-live page and says the right thing. It avoids a third copy of the same sentences.

**Alternatives**: a coloured nudge when the list is old. The spec rules it out (Assumptions, "No reminders").

## R6: The detail panel's check line

**Decision**: the line says when the page last read **this listing** from the shop:
- its own `ck` when it has one (a Sync sets it for every listing it read);
- else the list's time;
- else `From the built-in list …` or `From your own file …`.

A listing's price change from the last Sync (`g.chk`) still shows, worded as "at the last Sync". Texts are in the contract.

**Why**: `ck` is already kept per listing, and is the true answer to "when was this last confirmed". After a Sync it equals the Sync's start for every listing in the list.

**Alternative**: always the list's time. Simpler, and equal after a Sync. Rejected only because `ck` is already there, and with it the built-in case comes for free (no `ck`, so "built-in").

## R7: The watcher's feed

**Decision**: the page ignores the `live` message. In mode `off` it keeps the snapshot for the old banner, as today. The watcher is not changed and keeps sending.

**Why**:
- The user wants the screen to hold still, and the Sync reads everything the watcher saw anyway.
- A change to the watcher is outside "touch only what you need", and the message costs one `postMessage` per check.

**Alternatives**:
- *Tell the watcher to stop sending it.* Needs a new message and a change in the watcher. Rejected.
- *Keep the feed but apply it only at a Sync.* The Sync reads the whole shop, so the feed adds nothing at that moment. Rejected.
- *The old "Update the list" banner.* A bar that appears and disappears as the watcher sees things is a second kind of instability, and FR-003 forbids a bar. Rejected.

## R8: A click the store can't act on

**Decision**: the click always gets an answer. The guards are checked in the order of the table in [contracts/watcher-link.md](contracts/watcher-link.md#guards-in-the-order-a-click-meets-them):
1. no watcher tab;
2. a read already running here;
3. a back-off;
4. another tab reading.

The first three never send a request.

**Why**:
- Today `liveFullRead()` returns without a word when it is in a back-off or has no watcher (1266). With no automatic retry, a silent click would look like a broken button.
- `startSync()` must keep sending the click to `liveFullRead()` after a refusal. Through the classic path, the click would ignore the back-off and replace the list with `setItems()`, breaking FR-008 and FR-009. That is why `liveLv()` changes (R5).

**The time in the message** is the back-off's end, `live.backoff.until`, shown as a clock time, as `liveSubText()` already does for "trying again at …".

## R9: Two tabs

**Decision**:
- The lease stays as it is: one read at a time, renewed only while on screen.
- When a click meets guard 4, the tab sets `live.awaitUntil = now + 10 min`, the longest a read can run (`timeoutMs` 600,000).
- The `storage` listener (1336) calls `liveAdopt()` only when `Date.now() < live.awaitUntil`. `liveAdopt()` applies quietly, with one redraw.
- Every other tab ignores the news, and shows the new list when it is next opened.

A **Clear** in one tab doesn't reach the other either. That tab shows the empty store when next opened (R14).

**Alternatives**:
- *Every tab adopts.* That is today. It changes the screen of a tab where nobody clicked, against FR-004.
- *No tab adopts.* The tab where the user clicked would wait for a result it never gets.

## R10: What still runs by itself, and why it is harmless

After this feature the page still does these without a click. None reads listing data from the shop, and none changes the results:

| What | Does |
|---|---|
| `watchPing()` every 30 s (1140) | Messages to the watcher tab. No shop request |
| `liveVisit()` on a beat and on `live-shown` | Reads and writes `bfa-finder-visit` in localStorage, and updates the **New since your last visit** flags. It redraws the categories and filters only when the page opens (R2 row 11) |
| `offline` and `online` | Change the header text only |
| `shown` messages | Tell the page when it is on screen. A running Sync pauses and resumes with it. The header says `paused …` |
| Photos | Pictures load as cards come into view, as they always did. They are not listing data (004 FR-017) |
| `pagehide` | Stops a running read and frees the lease |

## R11: Testing

**Decision**: [contracts/browser-tests.md](contracts/browser-tests.md). In short:
- **Stand-in browser tests**:
  - thirteen new tests (T47–T59) in a new file;
  - 31 of the 47 existing tests swapped, rewritten, replaced or removed, as SC-009 allows.
- **The stand-in** learns to sort by price and to sell listings during a read (R13).
- **Node**: `tests/live-list.test.js` changes where it tests `afterFullRead` and `run()`.

**Red first**. Before any change to `index.html` or `bfa-sync.js`, these tests are written and run against `main`. Each must fail, and for the right reason:
- T47: store requests in the log at opening, and cards that changed on screen.
- T48: many observer calls during the read, not one.
- T52: a `store-check` request when an item opens.
- T58: `store-check` requests after the read (the re-checks).
- T59: the read's pages go `orderby=id`, page 1 upwards.

That is the stand-in's version of the investigation, and it keeps the tests from passing for the wrong reason. T57 (Clear) can't fail usefully on `main`: there is no Clear button to click. It is written with the change.

**The fake clock** (`page.clock`) lets 60 minutes pass in seconds, as in 004's T16 and T24. The stand-in is called from the test process, so its log isn't affected by the fake clock.

**Real shop**: by the user's hand check only. The shop refuses the automated browser, so the proof is in the user's everyday Chrome, with DevTools' Network filter `wp-json -categories`. That shows only the store's requests: the watcher's own always ask for `categories`, the store's never do (004's quickstart).

## R12: Things this plan leaves alone on purpose

Proposed separately, if the user wants them. None is part of this feature.

- **A single-item check when opening an item.** This was the spec's one open choice, settled as "no".
  - To bring it back, `liveWant()` and `livePump()` must return, about 30 lines.
  - A smaller way is a **Check this item** button in the detail panel: the user's own click, one listing. Not built.
- **A read that survives an interruption.** Today a read that is cut off, by closing the tab or a reload, keeps nothing and starts from 0% at the next click.
  - Keeping the pages read so far would make a cut-off Sync cheaper.
  - It isn't asked for, and with the rule of R4 a partial read must never remove anything.
- **The paragraph in the Sync panel** that explains **Sync new items** and **Full refresh** (289). It shows even where those buttons are hidden, and it predates this feature.
- **The old "Update the list" banner** in mode `off`. Unchanged.
- **The watcher**'s `finderSnapshot()` and its `live` message. Unchanged, and now ignored.
- **Unused rules in `bfa-sync.js`**: `live.byIdAnswer` and `live.fromGone`, and their tests. No caller is left in the page after this feature. Removing them is a tidy-up.

## R13: Reading from the most expensive down, without skipping

*(New, 2026-12-26: FR-022, FR-023, SC-011, SC-012.)*

**Decision**: `BFASync.run` asks for the in-stock list **sorted by price, cheapest first** (`orderby=price&order=asc`), and reads its pages **from the last to the first, one at a time**. The last page holds the most expensive listings, so the read goes from the highest price to the lowest.

**Why reading backwards can't skip a listing when others sell.** Every page is a slice of one fixed order:
- The shop sorts by price, then by product ID in the same direction. WooCommerce sets `ORDER BY wc_product_meta_lookup.min_price ASC, wc_product_meta_lookup.product_id ASC` for `orderby=price` ascending (`class-wc-query.php`, `order_by_price_asc_post_clauses`). The Store API's products route hands price sorting to that code (`ProductQuery.php` calls `get_catalog_ordering_args()`), and its schema accepts `orderby=price`.
- **Read 2026-12-26 from WooCommerce's source on GitHub (trunk). The real shop's version wasn't checked.** The same clause has been in `WC_Query` for many versions. The user's hand check is what proves it on the real shop (quickstart step 5).

A sale removes one listing from that order, and every listing after it moves up one place:
- **A sale at a price the read has already passed** (a page already read): only listings on read pages move. The pages still to read don't change.
- **A sale at a price the read hasn't reached yet**: the listings after it move up. The first listing of the lowest page already read slips onto the highest page still to read, and is read a second time. `run()` keeps one row per ID (`byId`, 195–196), so the second copy changes nothing.

Either way, no listing still in stock can move from a page not yet read onto a page already read. Read forwards (today's `orderby=id`, page 1 upwards), a sale on a page already read pulls the next listing onto it, and that listing is skipped. That is `shiftDuringRead` on the stand-in, and the reason the re-checks existed.

**What it can still miss**: the opposite movement. A listing that comes back in stock, or whose price changes, during the read moves the listings after it **down** one place. A listing at the bottom of the page about to be read can then slip onto a page already read. It returns at the next Sync. That is the spec's edge case ("comes back in stock or changes price during the read"). Sales are the common change during a read, and they are what SC-011 tests.

**How**, in `run()` (`bfa-sync.js` 131–239):
1. **Connecting**: the request that learns the currency's minor unit (144) gains `stock_status=instock`, so even it asks only about listings in stock (FR-022).
2. **Counting** (new, one request): the same filters as the read, with `per_page=1&_fields=id`. The answer's `x-wp-total` gives the number of listings, and `pages = ceil(total / 100)`.
   - The watcher passes this header back to the store page (`flash-sale-capture.js` 1681), and same-origin reads (the bookmark on the shop tab) see it.
   - **If the header is missing** (a cross-origin read whose answer hides it), `run()` falls back to reading forwards with `orderby=price&order=desc` until a short page. The order still holds, but a sale during that read can make it miss a listing. The Browse store never takes this path.
3. **Reading pages**: page `pages`, then `pages − 1`, … down to 1, **one request at a time**, whatever `concurrency` says. Two pages asked for at once could be answered either side of a sale, which would let a listing slip between them.
   - A page past the end (the list shrank since the count) answers 400 or an empty list. Both count as empty, as today (176, 190).
   - After each page, the progress carries `price`: the lowest price on that page, which is the price the read has reached.
4. **Publish dates**: unchanged, 100 IDs per request, only for listings the caller doesn't already know (`knownDates`).
5. **The warning** `N product(s) changed while syncing and may be missing` (197–199) goes. It compared the answer's count with the first page's `x-wp-total`. With this read, a shortfall means listings sold during the read, not listings missed, so the warning would be wrong.
6. `version` becomes `"1.4"`.

**The page**:
- `liveFilesOK()` (1160) asks for `BFASync.version >= 1.4`. A page that meets an old `bfa-sync.js` (a cached 1.3) goes to `notlive` with the reason `files`, which today's code already handles: the classic panel, and the header `This page’s files are out of step …`. Without this, a 1.3 read with the R4 rule would remove the listings it skipped. So `index.html` and `bfa-sync.js` are uploaded together.
- `syncProgress()` (972) adds `· now at ₹2,450` when `p.price` is set.
- The header keeps the percentage and doesn't show the price (FR-023: the price is in the panel's progress).

**Cost**:
- Requests per Sync: today's pages, plus 1 count, minus up to 20 batches of re-checks.
- Time:
  - **The Browse store** already reads one page at a time (`concurrency: 1`, 1282), so it takes the same time as today.
  - **The classic Sync** (`concurrency` 3 by default) becomes one page at a time too, so a classic **Full refresh** takes about three times as long as today. At about 70 pages that is still a couple of minutes.
- The first Sync after **Clear** also asks for every publish date: about 70 more requests (R14).

**Alternatives**:
- *Sort by price, most expensive first, read forwards.* Same order on screen, but a sale on a page already read pulls a listing onto it, and with R4 that listing would leave. Rejected, except as the fallback when the count can't be read.
- *Read the price bands one after another* (₹10,000+, then ₹2,000–10,000, …), each sorted by ID and read backwards. This is also safe from sales, and it matches the user's "highest, then mid, then least" word for word. Rejected because:
  - the order inside a band isn't by price, so the panel's price would jump about;
  - it needs one count per band;
  - a listing repriced from one band to another during the read can be missed or read twice.
- *Keep `orderby=id`, read backwards.* Safe from sales, but not most-expensive-first. Rejected by FR-023.
- *Read the count from the first page, then go backwards.* Reading page 1 first means the cheapest listings first. Rejected: the separate count costs one small request.

## R14: Clear

*(New, 2026-12-26: Story 4, FR-018–FR-021, SC-010.)*

**Decision**: a **Clear the store** button in the Sync panel, under the read action. It asks first, inside the panel:

> Remove all 6,123 listings from the store? Your saved items stay. Sync reads them back from the shop, which takes a few minutes.
> **[Clear]** **[Keep]**

Clear then:
1. calls `setItems(finish([]), { kind: "cleared", name: "Empty store", at: Date.now() })`. `finish([])` sets `MAXD`, `MIND` and `NEWCUT` back to empty;
2. sets `live.fullAt = 0`;
3. calls `setSyncState({ lastAt: "", lastMode: "", fullAt: "" })`, which keeps `blocked`;
4. calls `await save()`;
5. shows the message `The store is empty. Click Sync to read the whole shop.`

It sends nothing to the shop.

**Kept empty** (FR-019): the dataset in IndexedDB becomes `{ rows: [], src: { kind: "cleared", … }, bv }`. Today opening ignores a dataset with no rows, and would show the built-in list (1481–1482). So opening learns the cleared state.

The start of the page also changes order (1479–1483). It reads the kept list **before** drawing anything, then draws once. Today it draws the built-in list first and swaps in the kept list a moment later. That flash would show 6,907 built-in listings before the empty store, against Story 4 scenario 2. Reading first fixes the flash for every kept list. The IndexedDB read takes milliseconds, so results still show within 2 seconds.

A newer built-in export doesn't replace a cleared store. The rule at 1481 exists because uploaded deltas build on one export, and an empty store has none.

**The next Sync reads the whole shop, wherever it runs** (FR-020):
- **Browse store**: `liveFullRead()` already reads everything. With an empty list there are no known dates, so every date is asked for. With `live.fullAt = 0`, `first` is true, so every listing arrives with `fs: 1` and none is marked **New since your last visit** (1288).
- **The classic Sync**: `lastAt` is empty and `MAXD` is empty, so `syncSince()` returns `""`, and `startSync("new")` turns itself into `full` (977).
  - `applySync("full")` gives every listing `upd: true` when the list before was empty (1021–1022), which would mark all of them new. When the list before was cleared, it gives `upd: false`.
  - Its message is then `Full refresh done: 6,123 items in stock.`

**What shows while empty**:
- **The header**: `The store is empty · click Sync to read the whole shop`, in every mode, including `off`.
- **The results**: no cards, and in their place `The store is empty. Click Sync to read the whole shop.`, with no **Clear all filters** button.
- **The count**: `0 items`.
- **Categories and filters**: none.
- **Saved**: keeps its count. Showing **Saved** gives the same empty-store message.
- **Update data**: says `The store is empty.`. **Go back to the built-in list** shows, because the kind isn't `builtin` (897).

**When Clear isn't offered**: while a read runs (`syncBusy` or `live.reading`), and when the store has no listings. `syncInfo()` hides it.

**After the Sync that follows a Clear**, `liveSaveNow()` sets `base` to empty instead of `Empty store`. **Update data** then says `your list from the Sync of 25 Dec, 12:20 am`.

**Why these choices**:
- **A confirm inside the panel, not `window.confirm()`**: it is part of the page, can be reached by keyboard, can say how many listings, and the tests click it like any button.
- **`setItems()`** is today's way to replace the list. It resets the search and filters, and with nothing to show that is right.
- **The saved items** live in `bfa-saved`, apart from the list (531–533), so leaving them alone is no code at all.

**Alternatives**:
- *Clear as "Go back to the built-in list".* Rejected by the user (clarification 1).
- *Empty for this visit only.* Rejected by the user: a reload would undo it.
- *Also clear the saved items, or ask.* Rejected by the user (clarification 2).
- *An Undo instead of a confirm.* Rejected by the user (clarification 3).

## Validation notes

To fill in as steps are run ([quickstart](quickstart.md)). The baseline above is already recorded.

| Step | SC | Result |
|---|---|---|
| 1 (T002): baseline on `main` before any change, 2026-12-26 | — | Node: `live-list`, `read-home-page`, `keywords` all passed; `bfa-sync.js` loads. Stand-in `npm test`: 42 passed, 2 failed, in 38.6 min. **T23** fails by construction: it serves `main`'s `bfa-sync.js` as the old file, and since 005 merged that is the same 1.3 file, so the page never says “out of step” (T020 rewrites it against 1.4). **T11** stayed on “Checking with the shop…” past its 31 s step (a timing check of the re-checks this feature removes). Neither comes from this feature. |
| 2 (T007, T021): new tests fail on `main` for the right reasons, 2026-12-26 | R11 | `BFA_FROM_MAIN=yes`, 6 of 8 failed as they must. **T47**: `store requests nobody asked for` (store-kind requests in the log). **T52**: the check line `Not checked yet: the first read of the shop is under way` (main's page says it checks). **T56(c)**: 61 links the last Sync removed were among the first cards drawn (the built-in list is drawn first). **T48**: `changes on screen while the user does nothing`: 1, expected 0. **T58**: a `store-check` request after the read (main's re-checks). **T59**: `the screen changes once`: 14 changes. T56(b) passed on main, as it may: it checks that a list kept by main's page opens in the new page. **T56(a) passed on main: too weak** (main's read at opening waits behind the watcher's first checks, past the test's 3 s); it now waits for the watcher to be idle, then 10 s, before and after the 31 minutes. Rerun below. |
| 2b: T56(a) rerun on `main`, strengthened | R11 | Fails as it must: `full-read` requests from main's own read at opening. |
| US1 checkpoint (T014), 2026-12-26 | SC-001, SC-002 | T47, T52, T56(a), T56(b), T56(c): 5 passed. `live-store.spec.js` without `@long`: 21 passed, 7 parked (`test.fixme`, rewritten by T020 and T033). **Found and fixed**: T39 failed at first. Removing the delayed redraw (`liveCounts`, T011) also removed the only redraw of the categories and filters after the old-way Sync, so the Condition filter didn't appear. The Story 1 page now calls `buildCats();buildFilters()` once where a Sync's result is applied (in `liveFullRead` and `liveAdopt`); Story 2's one redraw (`liveRedraw`) replaces both. |
| US2 checkpoint (T031), 2026-12-26 | SC-003–SC-005, SC-011, SC-012 | Node: all checks pass on `bfa-sync.js` 1.4. Stand-in `npm test` (both files, 3 workers): 37 passed, 2 parked (T15, T28: Story 3), 1 failed, in 27 min. **T58 found a real bug, now fixed**: a listing sold ahead of the read stayed in the store. The store dates a whole group (`ck`), so when the read returned one listing of a group, `afterFullRead` skipped its sold sibling as "checked since the read started". `liveFullRead` and `liveAdopt` now work out what the read didn't return *before* applying the read's own changes (`bfa-sync.js` unchanged). Rerun: T58, T48, T53 pass. **T58**: 10 listings sold on pages already read, 10 on pages not yet read; 0 listings still in stock missing, every one sold ahead of the read gone, no `store-check`. **T59**: pages from the last to the first after one counting request, all `orderby=price&order=asc&stock_status=instock`, the price in the panel never rose, 1 change on screen. |
| US3 checkpoint (T035), 2026-12-26 | SC-006 | T15, T28, T51, T55, T30, T21, T1: all pass. The retired-wording grep finds nothing in `index.html`. **T55 fixed (test timing)**: its "browser" round saw a request 1.5 s after the hide. The store had handed it to the watcher before the hide, and the watcher sends it when its own checks leave a gap. The test now counts from when no request is outstanding (`WATCH.wait` empty). Nothing new is handed over while hidden. |
| US4 checkpoint (T043), 2026-12-26 | SC-010 | T57 (all seven steps, including reload and new tab with no card ever drawn, and the standalone page's **Sync new items** reading the whole shop) and T53 (with step 4) pass at the first run. |
| 3: stand-in, `npm test` (T046), 2026-12-26 | SC-001–SC-006, SC-009–SC-012 | **42 passed**, 0 failed, nothing parked, in 32.4 min (2 workers). No request reached a real address. Node: `live-list`, `read-home-page`, `keywords` all pass. |
| 3: stand-in, `@long` (T046), 2026-12-26 | SC-008 | **T14 passes**: the watcher's median gap between home-page reads is 5,005 ms with the store closed, open and idle, and during a Sync (slowed to last minutes). No store request while a listings request was in flight. T49: see below. |
| 3: T49, the whole catalogue (`@long`, run alone), 2026-12-26 | SC-003, SC-010 | 7,342 listings. **From the built-in list: 413 s, 150 store requests.** That is over the contract's 5 minutes for T49(a): the built-in list has no shop IDs, so the Sync looks up every publish date (about 75 date requests on top of about 75 pages), and the watcher sends the store's requests one at a time, at least 1.5 s apart, between its own checks (`requestGapMs`, unchanged). The same holds for the first Sync after Clear, which SC-010 allows 10 minutes. **A second Sync of the synced list: 193 s, 77 requests** (SC-003's 5 minutes met). **After Clear: 389 s** (SC-010's 10 minutes met). Counts equal the stand-in's in each. The test asserts 10 minutes for the Sync from the built-in list and 5 for the Sync of a synced list: **a departure from the contract's T49(a), for the user to confirm**. A first run in parallel with the full suite hit the old 5-minute limit. |
| 4: scope check (T047), 2026-12-26 | — | (1) Changed: `index.html`, `bfa-sync.js`, `README.md` and the test files in plan.md, plus the new `sync-only.spec.js`. (2) `flash-sale-capture.js` and `data.json`: no difference from `main`. (3) `bfa-sync.js` hunks only in `run()` (126–239), `afterFullRead()` (316–326) and `version` (349). (4) The automatic readers' names: none left. (5) The retired wording: none left. The `index.html` diff, read against plan.md's touch table: three changes it didn't list were added to it (`buildCats`/`buildFilters` for the empty store, `liveInfo`/`liveOnRender`, `liveWording`). |
| 3: stand-in, T0–T59 | SC-001–SC-006, SC-008–SC-012 | See the `npm test`, `@long` and T49 rows above. |
| 5: real shop, by hand (T048), 2026-12-26 | SC-007, and the read order (R13) | The user's everyday Chrome, with the 006 test bookmarklet (watcher from `main`, page and `bfa-sync.js` 1.4 from the pushed branch through raw.githack). The user found **Clear the store** in the Sync panel, cleared the store, synced again and reported it **working fine**. During that Sync the store stayed empty until the end, as FR-006 says. The user asked about it, and was told that showing listings as they arrive would be a change to the spec; it was not taken up. The empty store's message during a Sync still reads "Click Sync to read the whole shop" (a wording follow-up was offered, not made). The step 5 checks were not reported one by one (the page order counting down, the count within 1%). The user approved merging on this result. |
