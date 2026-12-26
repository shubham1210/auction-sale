# Contract: Tests for Feature 006

Additions and changes to [004's](../../004-live-browse-store/contracts/browser-tests.md) and [005's](../../005-store-layout-cart/contracts/browser-tests.md) browser tests, plus the Node checks of `bfa-sync.js`.

The browser tests keep 004's setup: the same folder (`tests/browser/`), the same routing, and Playwright driving the installed Chrome. As before:
- the stand-in comes first;
- the real shop is checked only by the user's hand ([quickstart](../quickstart.md) step 5);
- no test code goes into `index.html`, `bfa-sync.js` or the watcher. Tests watch the page from outside.

## The stand-in (`shop-stand-in.js`)

It changes in three small ways, so that it answers the new read as the shop does (R13):

| Part | Change |
|---|---|
| `kindOf()` | A products request with `min_price` and `orderby=price` is `full-read`, as `orderby=id` is today. The connecting request (`per_page=1&_fields=prices`, now with `stock_status=instock`) stays `full-read` |
| `products()` sort | `orderby=price`: by sale price, then by ID, both in the `order` direction, as WooCommerce does (`min_price ASC, product_id ASC`) |
| `sellDuringRead({ count })` | New. Replaces `shiftDuringRead` (only T19 used it). Before each of the next `count` page requests of a whole-shop read, it sells one listing in stock. It alternates between:<br>• a listing on a page already read (a price the read has passed);<br>• a listing on a page not yet read, at or above the page being asked for (a price the read hasn't reached).<br>It returns `{ passed: [ids], ahead: [ids] }` for the assertions |

The log still gives every request a `kind`. The store's are `full-read`, `dates` and `store-check`, told apart from the watcher's own (`home`, `newest`, `watch-byid`).

## Helpers (`helpers.js`)

| Helper | Does |
|---|---|
| `STORE_KINDS` | `['full-read', 'dates', 'store-check']`, moved here from `live-store.spec.js` |
| `storeCalls(shop, since)` | `kinds(shop, STORE_KINDS, since)` |
| `reads(shop, since)` | The number of whole-shop reads started: `full-read` requests matching `per_page=1&_fields=prices` (004's `readStarts`) |
| `pageOrder(shop, since)` | The `page` numbers of the read's `full-read` requests with `per_page=100`, in the order sent |
| `syncNow(frame, { timeout })` | Opens `#syncBtn`, clicks `#syncFull`, waits until the header starts `Synced with BuyFromAuction` and `live.reading` is null, then closes the panel. Replaces `waitLive` as "the list has been read from the shop" |
| `clearStore(frame, { keep })` | Opens `#syncBtn`, clicks `#clearBtn`, then `#clearNo` if `keep`, else `#clearYes`. Closes the panel |
| `waitSynced(frame, timeout)` | Waits for the header to start `Synced with BuyFromAuction`, with no click |
| `screen(frame)` | What the user can see, in one `evaluate`:<br>• for each card in `#grid`: its `data-i`, title, price, labels (`.bd`) and whether it is `.sold`;<br>• the text of `#count`, `#cats`, `#filters` (leaving out `#photoOpts`, spec FR-002's photo exception) and `#active` |
| `watchScreen(frame)` | Installs a `MutationObserver` from the test (`frame.evaluate`) on `#grid`, `#cats`, `#filters`, `#count` and `#active`. It doesn't watch `#sub`, `#syncPop` or `#toast`, and it skips the photo exception (spec FR-002): changes inside `#photoOpts`, and an `img` replaced by a `.noimg` box. `stop()` returns `{ callbacks, records }`: how many times the observer was called, and how many changes it saw |
| `liveState(frame)` | As today, without `pending` |
| `waitLive` | **Removed.** No state says "live" any more |

## New tests (`sync-only.spec.js`)

All use the stand-in, and the fake clock (`page.clock`) where time must pass, as 004's T16 and T24 do. A test marked **@long** is left out of `npm test` and runs with `npm run test:all`.

| Test | Proves | How |
|---|---|---|
| **T47** nothing on its own, for 60 minutes | SC-001, SC-002; FR-001–FR-004; Story 1, scenarios 1–4 | **Setup**:<br>• Sync once.<br>• Change the stand-in: 40 sold, 20 new, 20 repriced.<br>• Speed the watcher up (`BFA.interval(2)`) so it reports them.<br>• Close and reopen the store so the kept list shows, then `resetLog()` and take `screen()`.<br>• Scroll through the whole list over 10 minutes (clock steps of 20 s, **Show more** as the user would), then idle 50 more.<br>**Expect**:<br>• `storeCalls()` is empty.<br>• The cards that were on screen at the start have the same titles, prices and labels.<br>• `#count`, `#cats` and `#filters` have the same text.<br>• `live.mode` is still `live`, and nothing is reading.<br>• The watcher did see the changes (`BFA.feed()` holds the new listings), so the feed was on |
| **T48** one Sync, one update | SC-003, SC-004; FR-006–FR-008, FR-022; Story 2, scenarios 1–5 | **Setup**:<br>• The stand-in has 50 listings the kept list lacks, 40 it still holds that sold, and 20 at old prices.<br>• Slow the stand-in's `full-read` (`shop.slow(300, ['full-read'])`) so the read lasts seconds.<br>• Click Sync with `watchScreen()` on.<br>• While the read runs, type in the search box and clear it, and scroll. Those redraws are the user's own and are excluded: `watchScreen` is started again after them.<br>**Expect**:<br>• 0 observer calls from the click until the read ends while the user does nothing; then exactly 1.<br>• `storeUnits()` equals `shop.inStockCount()`.<br>• The 40 are gone, the 50 are in, and the 20 have new prices.<br>• No `store-check` request.<br>• The toast says `Synced: … 50 new, 40 sold, 20 repriced.` and the header says `Synced with BuyFromAuction`.<br>• Scrolled down before the click: the card that was at the top of the screen is still in view, within 2 px of where it was, unless it sold.<br>• The focused element is the same before and after |
| **T49** the whole catalogue **@long** | SC-003, SC-010 | `rows: 'all'` (about 7,000 listings).<br>**(a)** From the built-in list:<br>• one Sync ends within 5 minutes;<br>• `storeUnits()` equals `shop.inStockCount()`;<br>• the sold ones are gone and the new ones are in;<br>• `reads()` is 1.<br>**(b)** **Clear**, then one Sync:<br>• it ends within 10 minutes, with the same counts;<br>• `dates` requests cover every listing (about 70).<br>Replaces T2 |
| **T50** nine ways a Sync ends without changing the list | SC-005; FR-009, FR-010, FR-021; Story 2, scenarios 6–8 | One run per case, each from the same kept list and the same `screen()`:<br>1. **cancel**;<br>2. **tab closed mid-read**: reload, then the kept list is the old one;<br>3. **no connection** (`context.setOffline(true)`);<br>4. **refused** on a page of the read (`shop.refuse({ count: 1, kinds: ['full-read'] })`);<br>5. **security check page** (`shop.challenge(true, ['full-read'])`);<br>6. **a read cut off halfway**: the 2nd page refused;<br>7. **the shop returns no listings**: every listing out of stock on the stand-in. The message is `The shop returned no listings, so nothing was changed.` (R4);<br>8. **a click during the wait**: no request is sent, and the message gives a clock time;<br>9. **a second click while it reads**: `reads()` is 1.<br>**Expect** after each:<br>• the same `screen()`, and the right header and message;<br>• **no further call on its own**: fast-forward 2 hours and `reads()` has not grown |
| **T51** the words, in four states | SC-006; FR-013, FR-014; Story 3 | The states: built-in list; synced; a Sync reading (slowed); a refused Sync.<br>In each, read `#sub`, `#syncInfo`, `#srcNote` and an item's `#dCheck`.<br>**Expect**:<br>• the texts of [store-page](store-page.md);<br>• in every text, no match of `/\b(live|updating)\b/i`, `checked \d+ ?(s|min|h) ago`, `Checking with the shop` or `keeps itself` |
| **T52** opening an item | FR-005; Story 1, scenario 5 | Open 10 items by click, one after another, on a built-in list and on a synced list.<br>**Expect**:<br>• `storeCalls()` is empty;<br>• `#dCheck` follows the table;<br>• a listing found sold at a Sync says `Sold out · found at the Sync of …`, with no **Add to cart** |
| **T53** two tabs | FR-004, FR-010; Story 1, scenario 7; Story 2, scenario 8; edge case "Clear in one of two tabs" | Two shop tabs, each with the store.<br>1. Fast-forward 31 minutes: neither reads.<br>2. Click Sync in tab 1 only: tab 2's `screen()` doesn't change, then (reloaded) shows the new list.<br>3. Click Sync in both together: `reads()` is 1, and both end with the same links.<br>4. **Clear** in tab 1: tab 2's `screen()` doesn't change, then (reloaded) shows the empty store |
| **T54** grades come with the first Sync | FR-012; Story 2, scenario 9 | A list saved before grades (as 005's T40 builds it), with `grades: true` on the stand-in.<br>**On opening**: `storeCalls()` is empty; there is no **Condition** filter and no grade on a card.<br>**After clicking Sync**:<br>• the filter appears with its counts;<br>• each card has its tag;<br>• mixed groups split as 005 FR-015 says.<br>Replaces the first half of T40 |
| **T55** paused off screen | FR-011; edge case | Slow read. Hide the store by each of `tab`, `panel` and `browser` (`hideStoreBy`).<br>**While hidden**: no store request, and the header says `paused until this tab is showing`.<br>**Shown again**: the read finishes, with one update |
| **T56** nothing kept, a list kept by `main`, and no flash at opening | Story 1, scenarios 1 and 6; FR-015; data-model §1 | **(a)** A fresh context: the built-in list shows with its header, and 31 minutes later `storeCalls()` is still empty.<br>**(b)** Open the store with `main`'s page (`routeFinder` with `indexFrom: 'main'`) until it has read and saved the list. Then `context.unroute` and `routeFinder` with the repo's page, and reopen: the same links show, within 2 s, with no store request.<br>**(c)**, its own `test()`: sell the links on the built-in list's first screen and Sync, so they leave the kept list. An init script records the links of the first cards drawn in `#grid`. Reload: none of the sold links is among them. Today the built-in list is drawn first, so they are |
| **T57** Clear | SC-010; FR-018–FR-021; Story 4, scenarios 1–7 | From a synced list of 2,000, with 3 saved items:<br>1. **Keep**: `clearStore({ keep: true })`. `screen()` is unchanged.<br>2. **Clear**: `clearStore()`.<br>  • `#grid` shows the empty-store text and no card; `#count` is `0 items`; `#cats` and `#filters` are empty.<br>  • The header is the empty-store text, with no `/\b(live|updating)\b/i`.<br>  • **Saved** still shows 3.<br>  • `storeCalls()` is empty, and `reads()` is 0.<br>  • `#clearBtn` is hidden.<br>3. **Reload**, and open a new tab: the empty store, both times, and no built-in card is ever drawn. Checked with `watchScreen()` installed before the first draw: the grid never holds a card.<br>4. **Sync, cancelled** halfway: still empty.<br>5. **Sync to the end**:<br>  • exactly 1 observer call;<br>  • `storeUnits()` equals `shop.inStockCount()`;<br>  • the 3 saved listings show their hearts;<br>  • no card says **New since your last visit**;<br>  • the toast is `Synced: 2,000 in stock.`<br>6. **Clear** again, then **Go back to the built-in list**: the built-in list.<br>7. **On the standalone page with no watcher tab** (T21's routing): **Clear**, then **Sync new items**. The read is a whole-shop read (`reads()` is 1, no `after=` in its URLs), no card is marked new, and the toast is `Full refresh done: 2,000 items in stock.` |
| **T58** listings sell while a Sync reads | SC-011; FR-022 | A kept list equal to the stand-in (2,000 in stock, 20 pages). `sellDuringRead({ count: 30 })`, then Sync.<br>**Expect**:<br>• every listing that stayed in stock is in the store (0 missing);<br>• every listing in `ahead` is gone;<br>• the listings in `passed` may be present, since they were read in stock;<br>• no `store-check` request.<br>Replaces T19 |
| **T59** most expensive first | SC-012; FR-023; Story 2, scenario 2 | Slow read of 2,000 (20 pages).<br>**Expect**:<br>• `pageOrder()` is `[20, 19, …, 1]`, after one counting request;<br>• every `full-read` page URL has `orderby=price&order=asc` and `stock_status=instock`;<br>• the price in `#syncStatus` (`now at ₹…`), sampled at each progress change, never rises;<br>• the screen changes once, at the end (`watchScreen()`: 1 call) |

## Changed tests (`live-store.spec.js`)

Of its 47 tests, 31 change or go. The rest are untouched: T0, T3, T25–T27, T29, T31–T36 and T43–T46.

| Test | Action | What |
|---|---|---|
| T1 | Swap | `syncNow` first, then reopen within 2 s. Add: no store request at reopening |
| T2 | Replaced | By T49 (first visit) and T56 (nothing kept) |
| T4, T5, T7, T8 | Removed | Arrivals, the bar, price changes and counts from the watcher's feed are gone. T47 proves they are ignored, and T48 that a Sync brings them in |
| T6 | Removed | A sold card leaving on the watcher's news. Covered by T37 and T48 |
| T9, T10, T11 | Removed | The check of the opened item and of cards on screen, and its failure line, are gone. T47 and T52 prove nothing is sent |
| T12, T13 | Replaced | By T50 (refused, security check) |
| T14 | Rewritten | **@long.** The watcher's home-page timing is the same, within 1 second, with the store closed, open and idle, and during a Sync (SC-008) |
| T15 | Rewritten | Offline: the header says `No connection, so Sync can’t reach the shop`. Back online: the header goes back, and nothing is read |
| T16 | Replaced | By T55 |
| T17 | Replaced | By T53 |
| T18 | Removed | The re-read after 30 minutes is gone. T47 covers 31 minutes and more |
| T19 | Replaced | By T58. A listing skipped because pages shift during a read no longer happens with the new read; T58 proves it with sales during the read |
| T20 | Replaced | By T50 (cut off halfway). Its `orderby=id` filter is gone with it |
| T21 | Rewritten | FR-017: the standalone page. With a watcher tab, the store syncs through it, on click only. Without one, today's Sync |
| T22 | Rewritten | **New since your last visit**: after a Sync, only what the Sync brought in since the last visit is marked |
| T23 | Rewritten | An old `bfa-sync.js`, now 1.3: the header says `This page’s files are out of step …`, and Sync works as today |
| T24 | Replaced | By T47 (the budget is now 0) |
| T28 | Rewritten | A slow `bfa-sync.js`: the header never says "out of step" while it loads, then shows the normal state |
| T30 | Rewritten | The GitHub Pages fallback inside the panel: header `Synced with …` after a click; photos as before |
| T37 | Rewritten | Sold listings leave in the Sync's one update. Unticked, they show marked. **Clear all filters** ticks it again |
| T38 | Rewritten | The open item sells at a Sync: the panel stays open, says **Sold out** and offers no cart; its card leaves |
| T39, T41, T42 | Swap | `syncNow` replaces `waitLive` |
| T40 | Replaced | By T54 (the first half). Its regrouping checks move to T54 |

The test names in the file are changed with the tests, so no title still says "live".

## Node checks (`tests/live-list.test.js`)

| Check | Action |
|---|---|
| `afterFullRead: missing with an ID → confirm; without → drop; checked since the start → neither` | Rewritten: missing → `drop`, with or without an ID; checked since the start → kept; `confirm` is empty |
| `afterFullRead: at most 1,000 to confirm` | Rewritten: no cap. 1,500 missing gives 1,500 in `drop` |
| `run({ knownDates })` and `run() without knownDates` | Kept. Their fake shop also answers the counting request |
| New: `run()` reads by price, last page first, one at a time | A fake shop of 250 listings: the page requests are 3, 2, 1, never two at once, and each has `orderby=price&order=asc` |
| New: `run()`: a sale between pages loses no listing still in stock | The fake removes one listing ahead of the read before each page. Every listing still in stock is in `rows`, and no ID appears twice |
| New: `run()` asks only about listings in stock | Every products request it sends has `stock_status=instock` |
| New: `run()` progress gives the price reached | The `price` values reported never rise |
| New: `run()` without `x-wp-total` | Reads forwards with `orderby=price&order=desc` until a short page |
| New: `run()` with a count of 0 | Returns no rows, and asks for no page |
| `version` | `"1.4"` |

The checks of `byIdAnswer` and `fromGone` stay as they are (R12).

## `real-shop.spec.js`

R1–R5 describe the live store and have never run: the shop refuses the automated browser (004, Clarifications 2026-12-11). They become two, both opt-in as before. They run only with `BFA_REAL_SHOP=yes`, only when the user starts them, in a profile never logged in:
- **R1**: open Browse store, scroll for 5 minutes, and count the store's requests: 0.
- **R2**: click Sync once. The count of in-stock listings is within 1% of the shop's own count, and the pages went from the last to the first.

The real proof is the user's hand check ([quickstart](../quickstart.md) step 5).

## What SC-009 allows

SC-009 lets tests of behaviour this feature changes on purpose change. The tables above are that list, and nothing else changes. T0, T3, T25–T27, T29, T31–T36 and T43–T46 must pass untouched, and so must the other two Node files.
