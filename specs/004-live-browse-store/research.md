# Research: A Live Browse Store

Phase 0 for [plan.md](plan.md). Each section answers one question the plan depends on, with the decision, the reasons, and what else was weighed. Line numbers are on branch `002-home-read-timeout` (a94d818). `index.html` and `bfa-sync.js` are the same there as on `main`.

## What the code does today (the facts the decisions rest on)

| Fact | Where | Why it matters here |
|---|---|---|
| In Browse store, the page runs in an `<iframe srcdoc>` on the shop's own address. It says hello to `window.parent`, so it is always "watcher connected" there. | watcher `openStore()` 1691–1726; page `watchPing()` 1002 | One way of reading the shop works in every mode (R1). |
| If the page doesn't start inside the shop page within 12 s, Browse store loads it from GitHub Pages, and it reads through the watcher with `fetch` messages. | watcher `storeWait()` 1723–1734; page `watchFetch()` 1016–1030 | The route through the watcher already exists and must keep working. |
| The watcher answers `fetch` messages for `/wp-json/wc/store/v1/products` and `/wp-json/wp/v2/product` only, without cookies and with its 30 s limit. It doesn't use the listings checks' 1.5 s gap. | `PROXY_PATH`, `proxyFetch()` 1623–1657 | That is where the store's reads can be held behind the watcher's (R2). |
| The watcher sends the page `live { rows, gone }` after every check that changes its lists, and on a storage event in standby tabs. Rows carry `id`, price, link, picture and `at`. | `sendLive()` 1633–1639, called at 1107, 2188, 2215 and 2974 | New listings, price changes and sell-outs reach the page within moments of a check, with no new watcher code (FR-003). |
| The page shows those changes as a banner. It applies them only on **Update the list**, which calls `setItems()`, and that resets every filter. | `liveDiff()`, `liveInfo()`, `applyLive()` 1036–1067; `setItems()` 839 | Live updates need a path that doesn't reset filters or re-render (R6). |
| `BFASync.run()` reads every in-stock listing by pages of 100 (`orderby=id&order=asc`, `before=<start>`), then publish dates for all of them in batches of 100. It already takes `fetch`, `concurrency`, `retries` and `timeoutMs`. | `bfa-sync.js` 111–212 | It can be the whole-list read, with one small option (R3). |
| The page's list holds groups of identical listings. Each group has links (`us`) and no shop IDs. `cleanSyncRows()` drops the `id` that `run()` returns. The built-in `data.json` has slugs and no IDs. | `index.html` 437, 510–511, 949–955 | IDs must be kept from the first whole-list read on (R5, data model). |
| The watcher asks for listings by ID with `include=…&per_page=<n>` and in stock only, at most 50 at a time. A short answer means sold. If the answer holds listings it didn't ask for, the shop ignored the IDs and the answer proves nothing. | 1031–1043 | That is the proven way to check listings by ID (R4, R5). |
| The watcher's back-off: `blockedStreak` and `nextDelay()`, 10 s doubling up to 30 min. A check in progress is `running`, and the next one is due at `nextAt`. | 718, 2886–2889, 2894–2915 | The gate for the store's reads (R2). |
| The panel's shadow root is open. Tabs switch in `showTab()`, Hide/Show is `setMin()`, and visibility is handled at 2957. | 2082, 2321–2334, 2314, 2957 | Where the watcher can tell the page whether it is on screen (R7). |
| `tests/slow-shop.js` answers every product-list request with `[]`. 002's 37 stand-in checks depend on that. | `slow-shop.js` 93–96 | The new stand-in for the store must be separate (R12). |

## R1. Every store read goes through the watcher

**Decision**: while live, the page sends every read of the shop through the watcher's message link (`watchFetch`). That includes Browse store inside the shop page, where today's Sync reads directly. Manual Sync when not live keeps its current path.

**Rationale**:
- Only the watcher knows when its own checks run, when they are due, and whether it is backing off. A queue in the watcher can keep the store's reads behind its checks (FR-010). A page reading on its own can't.
- One path serves all three ways the page is opened: inside the shop page, from GitHub Pages inside the panel, and standalone with a watcher tab (FR-012).
- The page is never live without a watcher, which matches the spec. Without one, the standalone page stays exactly as today (Story 5).

**Alternatives considered**:
- *Read directly inside the shop page and copy the watcher's gap and back-off into the page.* Rejected. The two would still race. It would duplicate the back-off rules, and it would leave two read paths to test.
- *Let the page tell the watcher what it wants and have the watcher run whole reads itself.* Rejected. That puts the page's list logic into the watcher, which goes against the user's standing instruction to touch only what is needed.

## R2. Keeping the store's reads behind the watcher's

**Decision**: `proxyFetch()` puts requests in a one-lane **store queue** in the watcher. The next store request goes out only when all four of these hold:

1. **No listings check is running** (`!running`).
2. **The gap has passed**: at least `requestGapMs` (1.5 s) since the watcher's last listings request (`lastReq`).
3. **The next check isn't close**: `nextAt` isn't due within 2 s, or within a fifth of "Check every" when that is shorter. Found during implementation: with "Check every" at 2 s, a flat 2 s margin left the store no moment at all.
4. **The watcher isn't backing off** (`blockedStreak === 0`). While it is, queued requests are answered at once with `{ status: 0, paused: true, until: nextAt }` and nothing is sent.

Store requests don't move `lastReq`, so they never push the watcher's next request back.

Also:
- One store request is out at a time.
- The queue holds at most 300 requests; beyond that, new requests get an immediate "busy" answer.
- A request whose page closed, or that the page cancelled (new `cancel` message), is dropped before it is sent.

**Rationale**:
- FR-010 and SC-007 require that the watcher's timing is the same with the store open or closed. The watcher's own requests never wait for the store. The store waits for gaps between the watcher's checks.
- The home-page reads are separate. They already ignore `lastReq` and run on their own pace. The store's one request at a time doesn't hold them up.

**Standby tabs**: if the store is in a tab that isn't the checking tab, that tab's watcher has no back-off of its own. Its queue still keeps one request at a time with the 1.5 s gap. The page's own back-off then protects the shop: after a refusal, the page waits 10 s, doubling up to 30 min, the same formula as the watcher's (R10). Sharing the checking tab's back-off between tabs would mean changing the watcher's lock, and the risk is small, so it is left out.

**Alternatives considered**:
- *Run store requests through `get()`.* Rejected. `get()` moves `lastReq`, which would delay the watcher's next request by up to one gap.
- *A fixed rate limit in the page only.* Rejected. It can't see the watcher's checks.

## R3. The whole-list read

**Decision**: reuse `BFASync.run()`, with `fetch: watchFetch`, `concurrency: 1`, `retries: 0` and `timeoutMs: 600000`. Add one optional parameter, `knownDates`, a map from listing ID to publish date. `run()` then asks for publish dates only for IDs not in the map, and fills in the rest from it.

The read pauses while the store isn't on screen and doesn't fail. `watchFetch` waits until the store is on screen before sending, and starts its own 60 s limit only when it sends. That is why `run()`'s own limit is raised to 10 minutes. If the store stays off screen longer than 10 minutes, the read fails and removes nothing (FR-011). The next time the store is on screen, a new read starts.

**When it runs**:
- when the store is on screen and the last complete read is more than 30 minutes old (FR-005);
- when the user clicks **Re-read the whole shop now**;
- only in the tab holding the read lease (R8).

**Rationale**:
- `run()` is the reader that Full refresh trusts today. Its paging, `before=<start>` and decoding are already proven against the shop.
- Publish dates never change, so asking only for new IDs roughly halves the read: about 90 requests instead of about 180, for about 9,000 listings (R11).
- `retries: 0` because the page handles refusals itself. `run()`'s quick retries on 429 or 503 would send more requests to a shop that is refusing.

**Alternatives considered**:
- *A separate reader in the page.* Rejected. It would duplicate `run()`.
- *Abort when the store goes off screen.* Rejected. During a flash sale a read can take many minutes. Aborting on every tab switch could mean no read ever completes.

## R4. Removing a listing only on the shop's word

**Decision**: after a **complete** whole-list read, a listing in the list that the read didn't return is handled one of two ways:

- **It has a known ID**: it is checked by ID, in batches of up to 50, in stock only, with the watcher's rule. If the shop's answer holds only listings that were asked for, the ones missing from it are sold. They become **Sold out**, then leave (FR-006). If the answer holds others, it proves nothing and they stay. At most 20 such requests are made per read (1,000 listings); any more are carried to the next read.
- **It has no ID** (from the built-in list or an old sync): it leaves. A complete read is the only evidence available, as FR-011 allows. If it was wrongly dropped, the next read brings it back.

A listing checked by the watcher's feed or by an on-screen check after the read started keeps that newer state.

**Rationale**:
- `run()` pages by offset, ordered by ID. When a listing on page 3 sells during the read, every later listing moves up one place, so one of them is never returned. Without a check, that listing would be removed while still in stock. That is exactly the case the spec's edge cases rule out.
- Checking by ID costs about 1–2 requests per read in normal times, because only listings sold in the last 30 minutes are missing.

**Alternatives considered**:
- *Trust any complete read.* Rejected, because of the page shift.
- *Compare with `x-wp-total` and redo the read on a mismatch.* Rejected. It doubles the cost when the shop is busiest, and a mismatch doesn't say which listing was skipped.

## R5. Checking what is on screen, and the item opened

**Decision**:

- **Cards on screen**: an `IntersectionObserver` watches the result cards. A card at least half visible for 2 s queues its listings' IDs for a check, unless they were checked in the last 2 minutes. That covers checks from the watcher's feed, from a whole-list read and from an earlier on-screen check.
- **The opened item**: opening an item queues its IDs at once, ahead of anything else, unless they were checked in the last 60 s.
- **Requests**: up to 50 IDs per request, in stock only, with `_fields=id,prices,is_in_stock,is_purchasable`. They are read with the R4 rule.
- **Rate**: at most 6 check requests a minute, at most 2 in a row (a token bucket). The opened item always goes first.
- **No IDs yet**: listings without IDs aren't checked. The first whole-list read starts at once in that case, and it supplies them.

**Rationale**:
- These checks catch what the watcher misses. The watcher's feed only sees the newest listings, and the shop stops returning sold ones.
- The asking style is the one the watcher already uses successfully, so it is unlikely to trip the firewall.
- 2 s keeps fast scrolling from turning into requests. FR-004's 5 s for an opened item and 10 s for a screen both fit within the rate.
- The distinct `_fields` value marks these requests in the stand-in's log (R12).

**Alternatives considered**:
- *Look up by slug.* The built-in list has slugs. Rejected: comma-separated slugs are uncertain on this shop, and IDs arrive with the first read anyway.
- *Check on hover.* Rejected: there is no hover on phones.

## R6. Applying changes without moving the view

**Decision**: live changes are applied in place, never through `setItems()`, so filters, sort and scroll stay as they are.

**Kinds of change**:
- **Price change**: if the group has one listing, its price, MRP, discount, savings and market gap are updated, and the card is redrawn (`replaceCard()`). If the group has several listings, the changed one splits off into a new group at the end of `items`.
- **Sold**: the listing is removed from its group, and the unit count drops. When the last one goes, the group gets `sold: true` and its card shows **Sold out**.
- **Arrival**: the listing joins a group with the same title and price, or becomes a new group at the end of `items`. Indices of existing groups never change between full redraws.

**Showing arrivals**:
- When the results are sorted **Newest first** and the window is at the top, arriving cards that fit the filters are inserted at the top of the grid.
- Otherwise the existing banner (`#liveBar`) is reused: "3 new listings fit your filters", with **Show them**, which redraws the results.

**Sold groups leave at the next redraw**, which only the user starts: search, filter, sort, category, Saved, **Show them**, or a reload. `render()` then drops `sold` groups and renumbers. `filtered()` and the counts in `buildCats()` and `buildFilters()` skip `sold` groups, so counts include sell-outs right away (Story 2, scenario 5).

**Spec wording tightened**: FR-006 said new listings "join at the top when the user is at the top of the results". With any sort other than Newest first, putting a new card at the top would break the sort order, and putting it in its sorted place would move cards on screen. So arrivals join at the top only on Newest first. Otherwise they wait behind the bar. FR-006 now says so. Story 2, scenario 1 already assumed Newest first.

**Alternatives considered**:
- *Rebuild `items` and redraw on every change.* Rejected. It would reset positions and indices, and it fails "never move what the user is looking at".
- *Drop sold cards at once.* Rejected by FR-006.

## R7. Knowing whether the store is on screen

**Decision**: the page counts as **on screen** only when both of these hold:
- `document.visibilityState` is `visible`;
- the watcher's latest `shown` message says yes. This matters only in Browse store.

**When the watcher sends `shown { on }`**:
- the Browse store tab is shown or hidden (`showTab()`);
- the panel is hidden or shown (`setMin()`);
- the browser tab's visibility changes (the existing listener at 2957);
- the store frame says hello.

`on` is true when `ui.store` is visible, the panel isn't minimised, and the tab is visible. A page that never gets `shown`, such as the standalone page or an older watcher, goes by visibility alone.

**Rationale**:
- An iframe inside a hidden panel tab still reports `visible`. Only the watcher knows the panel's state.
- A message works whether the page runs inside the shop page or loads from GitHub Pages. `frameElement` works only for the former.

**Off screen**:
- the store's own requests wait, and the whole-list read pauses (R3);
- the watcher's `live` snapshots are still applied (FR-010, fourth point).

## R8. One whole-list read across tabs

**Decision**: a lease in the page's own `localStorage`, `bfa-finder-lease`, holding `{ tab, until }`. A tab must hold the lease to start a whole-list read. It renews the lease every 20 s while reading, and a lease is free once `until` has passed.

When a read completes, the tab saves the list to IndexedDB and writes `bfa-finder-rev`. Other tabs on the same address see the storage event. They load the saved list and adopt it in place, with the same rules as R6 and without re-checking.

**Found during implementation** (T17): only one tab in a window is visible, so the other tab's read paused off screen while still holding the lease, and neither tab could finish. The lease is now renewed only while on screen, each request of a read checks it, and a tab that adopts a newer list stops its own older read.

**Rationale**:
- Two shop tabs with Browse store open share one address and one IndexedDB, so the edge case "one whole-list read every 30 minutes, not one per tab" holds.
- The standalone page on GitHub Pages has its own storage and lease. That is two addresses, which the spec doesn't promise to cover.

**Alternative considered**: the watcher's own lock. Rejected, because the store's lease is about the page's list, not the watcher's checks.

## R9. "New since your last visit"

**Decision**:
- **Visits**: `bfa-finder-visit` in `localStorage` holds `{ start, seen }`. While the store is on screen, `seen` is updated every 60 s. If the store comes on screen more than 10 minutes after `seen`, a new visit starts, and the cutoff becomes the old `seen`.
- **First seen**: each group carries `fs`, when this browser first had it, or last gained a new listing.
- **The filter and badge**: while live, a group with `fs` after the cutoff shows the badge and counts in the filter. This is the existing `upd` flag, set from `fs` instead of by the last sync.
- **First run**: the first live run has no cutoff. Nothing is marked, rather than marking the whole list.

**Wording** (FR-008):
- The filter **Added in the last update** becomes **New since your last visit**.
- The badge **Just added** becomes **New since last visit**. The detail panel's **Added in the last update** becomes **New since your last visit**.
- When not live, today's wording stays.

## R10. Saying how live the list is, and backing off

**Decision**: one live state, shown in the header line (`#sub`), the footer's first paragraph and the Sync panel. The exact texts are in [contracts/store-page.md](contracts/store-page.md).

**The states**:
- **Live**: the last complete read is no older than 30 min, or a read is running and the previous one is less than 2 h old. The time shown is the latest of the last check, the last snapshot and the last complete read.
- **Updating**: a whole-list read is running and the list is older than 2 h, or has never been read. Progress shows as a percentage.
- **Not live**: the shop refused or sent its security check page; or there is no connection; or the watcher stopped answering; or `bfa-sync.js` didn't load. The header gives the reason and the list's time.

**Back-off after a refusal** (403, 429, 503, a security check page, or a `paused` answer):
- the page waits 10 s, then doubles, up to 30 min: `min(30 min, 10 s × 2^n)`, the same formula as the watcher's;
- it waits at least until any `until` the watcher gave;
- it never tries another way of asking (FR-010).

## R11. The request budget (SC-007), and a measurement first

**Estimate, for checking in M1**, with the store on screen:

| Source | Requests | Per minute, averaged over 30 min |
|---|---|---|
| Whole-list read, about 9,000 listings in stock | about 90 pages, plus about 2 for dates of new listings, plus about 2 confirmations (R4) | about 3.1 |
| On-screen and opened-item checks | at most 6 a minute while browsing, usually fewer | 0–6 |
| **Total** | | **at most about 9**, within SC-007's 10 |

While a read runs, requests come about every 1.5–2 s, about 30–40 a minute, for 3–5 minutes. When the shop is slow, they come further apart. SC-007 is an average over 30 minutes, and the store's requests never go out during the watcher's checks.

**M1, before the 30 minutes is settled**: time today's **Sync → Full refresh** in Browse store, once off-peak and once at peak. Record:
- requests: count them in the Network panel;
- minutes taken;
- refusals;
- listings in stock.

If a read needs more than 150 requests, or refusals appear, raise the 30 minutes to 60 and record why in this file. See [quickstart.md](quickstart.md), step 0.

## R12. Testing: Playwright against a stand-in first, the real shop by hand

**Decision**: tests at three levels.

1. **Node, no packages**: `tests/live-list.test.js` checks the pure live rules in `bfa-sync.js` (`BFASync.live`, [contracts/bfa-sync.md](contracts/bfa-sync.md)):
   - which check wins;
   - what leaves after a complete read;
   - removal only on the shop's word;
   - "since last visit";
   - the back-off formula.

   The existing `read-home-page.test.js` and `keywords.test.js` must still pass unchanged.
2. **Playwright, stand-in**, the default project in `tests/browser/`:
   - **Browser**: it drives the installed Google Chrome (`channel: 'chrome'`), so no browser is downloaded.
   - **Routing**: `context.route()` answers every request to `https://buyfromauction.in/**` from a stand-in shop in the test process. It answers `https://shubham1210.github.io/auction-sale/**` from the repo's own `index.html`, `bfa-sync.js` and `data.json`. It aborts and logs anything else.
   - **Why routing helps**: the page and the watcher see the real addresses, so **no test hooks go into the runtime code**. That covers the shop check (`ON_SHOP`), the message origins (`SHOP_RX`), `finderUrl` and `FINDER_ORIGINS`. It also proves that a stand-in run never reaches the real shop.
   - **The stand-in** (`tests/browser/shop-stand-in.js`, plain Node):
     - its catalogue is `data.json`, public data already in the repo, with made-up IDs and dates;
     - it answers the product-list and publish-date requests and the home page (from the existing fixture);
     - it can sell, add or reprice a listing, refuse, show the security check page, or answer slowly, on cue;
     - it logs every request, with its kind, so SC-007 can be counted.
   - **Starting the watcher**: as a console paste would, by `page.evaluate()` of `flash-sale-capture.js` after the page loads.
   - **Timing**: Playwright's `page.clock` covers the 30-minute rule without waiting.
   - [contracts/browser-tests.md](contracts/browser-tests.md) maps each test to its user story and SC.
3. **Playwright, real shop**, the `real-shop` project. It runs only when the user starts it, with `BFA_REAL_SHOP=yes` set (spec, Clarifications):
   - **Browser**: headed Chrome, with a separate profile in `tests/browser/.profile/` that is never logged in. That folder is ignored by git. Nothing from the user's everyday Chrome is used.
   - **Routing**: only `shubham1210.github.io/auction-sale/**` is routed to the local files, so the new page is tried before it is uploaded. Everything to the shop is real.
   - **Limits**: it stops the run at the first 403, 429 or 503, or the security check page, and reports it. It never tries to get round the check.
   - **What it proves**: SC-001, SC-002, SC-004 and SC-007 on the real catalogue. SC-003 is proved if it runs during a busy period.

**Rationale**:
- Routing is what makes the stand-in faithful without code changes. The user wanted Playwright.
- The installed Chrome is the user's own browser.
- The stand-in is a separate file, so 002's `slow-shop.js` and its 37 checks stay valid.

**Not committed**: `tests/browser/.profile/`, `test-results/` and `playwright-report/` go into `.gitignore`. `node_modules/` is already there. The repo is public, and the test code and stand-in contain nothing personal.

**Alternatives considered**:
- *Extend `slow-shop.js` and paste the watcher by hand, as in 002.* Rejected. The user asked for automation, and the `[]` answer is part of 002's checks.
- *Serve the stand-in over HTTPS with Chrome's host mapping.* Rejected. It needs certificates. Routing does the same with no certificates.
- *Use stealth plugins against the shop's bot check.* Rejected, because FR-010 forbids getting round it.

## R13. What must not change, versions, and which copy to build on

- **Must not change**: the internal `VERSION` (`'2.1.0'`), and everything in the plan's **Not touched** list.
- **Versions**:
  - the watcher's header `@version` goes from 2.9.1 to **2.10.0**, so Tampermonkey sees an update; it is a new behaviour for the page link;
  - `BFASync.version` goes from "1.1" to "1.2".
- **Uploading**: `index.html` and `bfa-sync.js` must be uploaded together to GitHub Pages. An old `bfa-sync.js` lacks `knownDates` and `BFASync.live`, so the page checks for them. If they are missing, it stays "not live: the page's files are out of step" and works as today.
- **Which copy**: git is on `002-home-read-timeout`, which isn't merged. `003-background-tab-pace` is specified but not built. The watcher changes here are in places 002 and 003 don't touch: `proxyFetch()`, `showTab()`, `setMin()`, and the visibility listener. So 004 can sit on top of either.
  - **Recommended**: create branch `004-live-browse-store` from `002-home-read-timeout`, as the spec says. Rebase it onto `main` when 002 merges.
  - Ask the user before implementation, as 002 did.
  - **Decided** (2026-12-10, T001): the user chose a new branch from `003-background-tab-pace` (43328c1). That branch has 002's code and live-run notes, 003's spec and the Spec Kit files. Its `flash-sale-capture.js`, `index.html` and `bfa-sync.js` are identical to `002-home-read-timeout`'s, so every line number in this plan still holds. Branch `004-live-browse-store` was created from it.
- **Commits**: the uncommitted change to `specs/002-home-read-timeout/research.md` stays out of 004's commits.

## Validation notes

To be filled in during implementation:

- **M1** (quickstart step 0): requests, minutes, refusals, listings in stock, at peak and off-peak.
- **Stand-in run**: each test in [contracts/browser-tests.md](contracts/browser-tests.md), with pass or fail.
- **Real-shop run**: SC-001, SC-002, SC-004 and SC-007 results; SC-003 if run during a busy period.
- **Regression**: both Node tests, the new `live-list.test.js`, and 002's 37 stand-in checks.
- **Scope check**: `git diff --stat` against the plan's touch list.

### Recorded

- **Baseline** (T002, 2026-12-10, branch `004-live-browse-store` at 43328c1, Node 26.5.0):
  - `read-home-page.test.js` and `keywords.test.js` print `all checks passed`;
  - `require('./flash-sale-capture.js')` loads with no error;
  - `require('./bfa-sync.js')` loads, version 1.1.
- **M1** (T003): waiting for the user's measurement. Until then `LIVE.fullEveryMin` is 30.
- **Node** (T010): `node tests/live-list.test.js`, 15 of 15 checks; the two existing Node tests unchanged and passing.
- **Found and fixed during implementation**:
  - *The watcher's store queue sent a read's requests back to back.* It waited only for the gap after the watcher's own last request, so every request of a read left at the same moment. It now also keeps the 1.5 s gap after the store's previous request (`storeLast`). Found by T20's request log.
  - *"Check every 2 sec" left the store no slot*: the flat 2 s "next check is close" margin was always true. The margin is now 2 s or a fifth of "Check every", whichever is shorter (R2).
  - *A stale success flipped a refusal back to "Live"*: a check already queued before the refusal came back fine. A success now counts only if its request started after the last refusal, and the store sends nothing of its own during its back-off.
  - *The detail panel didn't follow a price change*: `liveOpened()` ran before `openItem()` marked the panel open, so the item was forgotten.
  - *A failed check was re-queued at once*, which hid "Couldn't check with the shop just now". A failed check now stays failed until the item is opened again or its card comes back on screen.
  - *Typo in `buildFilters`* (`const L=L.filter`), caught by T0.
  - *A paused read held the read lease* (T17): see R8.
  - *A slow answer counted as "the Deal watcher tab stopped answering"* (T16): a request waiting in the watcher's queue for over 60 s timed out, the page went `Not live: watcher`, and nothing cleared it while the watcher kept talking. A timeout now counts as "watcher gone" only if the watcher has also gone silent, the 30 s watcher check clears a stale "watcher" state, and a timed-out request is cancelled in the watcher's queue too.
  - *`liveStart()` kept a stale mode* when a read was still marked running; it now always sets the mode from the list's age.
  - *Two tabs could both take the read lease* when their timers fired together (T17 failed once in a full run, 2 reads instead of 1): writes to shared storage reach the other tab a moment later. A tab now waits 200–700 ms after taking the lease and reads only if the lease is still its own. T17 then passed 3 of 3 repeats.
  - *Code review* (before the gate run):
    - sold groups were dropped on any redraw, including `render(false)` after Save in the Saved view, which renumbered cards while the detail panel held the old numbers. They now leave only on a redraw the user starts (`render(true)`), as FR-006 says;
    - a listing joining an existing group now redraws that card, so its unit count is right;
    - rows from the watcher now pass the same link and picture checks as Sync's rows.
- **Scope check** (T053, 2026-12-10): `git diff --stat` shows `.gitignore`, `README.md`, `bfa-sync.js`, `flash-sale-capture.js` and `index.html`, plus the new `tests/live-list.test.js` and `tests/browser/` (`node_modules/` ignored).
  - In `flash-sale-capture.js`: only `@version`/`@description`, `proxyFetch` with the store queue (`storeNext`, `storeLast`), `tellStoreShown`, the `cancel` and `shown` handling in the message listener, `showTab`, `setMin` and the visibility line. `const VERSION = '2.1.0'` is unchanged.
  - In `bfa-sync.js`: `run()`'s date step, `live` and `version`.
  - In `index.html`: the parts in plan.md's touch list, plus the Live section.
  - *T21*: Playwright's routed answers skip the browser's cross-site check, so the standalone page's direct Sync succeeds in the stand-in run; against the real shop the browser may block it and show the bookmark steps. Both are today's behaviour, and the test accepts either.
- **Known limit, by design**: the store waits behind a running listings check. A full check (every 10 minutes, about 16 s with the default watches) can push an on-screen or opened-item check past the 5 s and 10 s targets at that moment. Watcher first (FR-010).
- **Stand-in results so far** (Playwright 1.65.2, Chrome, stand-in with 400 rows unless noted):
  - T0 harness, T1 (first card 38 ms after the click), T3 (parity with `main`'s page on every filter, sort and category), T19, T20, T23: pass.
  - T2 with the full catalogue (7,342 listings): pass, 6.7 min.
  - T4 (the new listing reached the store 2 ms after New listings), T5, T6, T7, T8, T22: pass.
  - T9 (Sold shown 3.3 s after opening), T10 (three Sold out 5.8 s after scrolling; 2 check requests in the minute), T11: pass.
- **Gate run** (T051, 2026-12-10, final code, `npm run test:all`): **25 of 25 passed** in 55.5 min, and no request reached a real address.
  - T1: first card 41 ms after the click (SC-001).
  - T2: full catalogue, 7,342 listings: the count matched the stand-in's in-stock count, with sold listings gone and new ones in (SC-002).
  - T4: a new listing reached the store 2 ms after New listings (SC-003).
  - T9: Sold shown 4.3 s after opening (SC-004).
  - T10: three Sold out 3.7 s after scrolling; 2 check requests in the minute.
  - T14: the median gap between home-page reads was 5,004 ms with the store closed and 5,005 ms with it open and reading, and no store request was sent while a listings request was in flight (SC-007).
  - T24: 8 store requests in 30 minutes with the 400-listing stand-in, 0.3 a minute (SC-007). With the real catalogue a re-read is about 90 requests, about 3 a minute; real-shop R4 measures it.
- **Real-shop run, attempt 1** (T054, 2026-12-10, 23:00 IST, started at the user's request; R1–R3, without `@long`): stopped after 9.6 s by the test's own guard, with `HTTP 403 for https://buyfromauction.in/wp-content/uploads/2026/10/BLR1310261829.jpg`.
  - **Not a refusal of the session.** That URL is the first listing's picture in the built-in list. The page asks for it on start-up, with no referrer, to see whether photos can be shown. The shop's home page answered in 0.1 s, the watcher's listing checks were running, no security check page appeared, and the store hadn't sent a request of its own yet (it was still starting).
  - **Fix**, to the test only: the guard now counts 403, 429 and 503 only for the shop's product lists (`/wp-json/`) and page loads, plus the security check page. Pictures the shop won't serve are already handled by the page ("Photo unavailable").
  - R1–R3 have no result yet. As agreed, no retry without the user's go-ahead.
- **Real-shop run, attempt 2** (T054, 2026-12-10, a few minutes later, at the user's request, with the narrowed guard): stopped after 0.9 s. The shop answered the very first page load (`https://buyfromauction.in/`) with a plain **"403 Forbidden"** page, not the "Just a moment" security check. That was one page load; the store sent nothing.
  - **Reading of both attempts**: the shop's firewall refuses this Playwright-driven Chrome, which identifies itself as automated. In hindsight, attempt 1's picture 403 was probably the first sign of the same block, not a false alarm. Getting round it (hiding the automation) is ruled out by FR-010, so automated real-shop runs are unlikely to work from this setup.
  - **Not retried.** Per the agreed rule: at least 30 minutes, and only if the user asks.
  - **Instead, for SC-001 to SC-004 and SC-007 on the real shop**: check by hand in the user's everyday Chrome after uploading (quickstart step 7). Check the header reaches `Live from BuyFromAuction`, compare the count with the shop's own `/shop/?min_price=50&max_price=159300&filter_stock_status=instock` page, open a few listings and watch the check line, and count `wp-json` requests in DevTools for SC-007.
  - **Follow-up, done (T056)**: if that first picture couldn't load, the page's photo check (`probe()`) turned off every photo on the page. See "Photos in Browse store" below.
- **Photos in Browse store** (T056, 2026-12-10, at the user's request after "why no image is loading"):
  - *Cause*: the shop refuses pictures asked for with no referrer (hotlink protection, HTTP 403). Every `<img>` and `probe()` used `referrerpolicy="no-referrer"`, so on the real shop `probe()` failed on its one picture and turned off every photo. Reproduced with `main`'s page against a stand-in with hotlink protection: photos off, 0 pictures shown.
  - *Fix*: inside Browse store the page runs on the shop's own address, so pictures now go with the browser's normal referrer (`strict-origin-when-cross-origin`). On GitHub Pages they keep `no-referrer`, as today. `probe()` now tries up to 3 of the newest pictures and turns photos off only if all fail, and tries again after a whole-list read.
  - *Tests*: T25 (hotlink protection on: 31 pictures shown, 0 refused), T26 (one 404 picture doesn't turn off the others) and T27 (GitHub Pages unchanged): pass.
  - *Not yet seen on the real shop*: the automated Chrome is blocked there (attempt 2). Check by hand after uploading `index.html`.
- **First hand check on the real shop** (2026-12-10, the user's everyday Chrome, branch loaded with a test bookmarklet: watcher from the branch, Browse store page from raw.githack.com):
  - *Photos*: the 403s are gone. The 404s left are pictures of listings in the 23 Oct built-in list that have since sold.
  - *Stuck on `Not live: this page's files are out of step`* (T057): the page showed its kept list before `bfa-sync.js` arrived from the slower host, took the missing file for an old one, and never looked again. The tests' files answer at once, so they never saw it. Reproduced on the stand-in with `bfa-sync.js` 4 s late; fixed; T28.
  - *A 403 for a direct Sync read* (`/wp-json/wc/store/v1/products?per_page=1`, from the page itself): that is today's Sync, which runs only when the page isn't live. The watcher's own checks of the same list were being answered. Once live, the store's reads go through the watcher.
  - *Stand-in suite after the fix* (`npm test`, 783981b): 26 of 26 passed in 27.9 min (T0–T28 without `@long`).
  - *Photos still off ("Photo opens on the site" on every card)* (T058): not the frame. The page's photo check tried the 3 newest pictures of the 23 Oct list; those listings had sold and the shop had deleted their pictures, so it turned every photo off. New listings shows pictures because its list is current. Reproduced on the stand-in (3 newest pictures gone: 0 photos, 31 cards "Photo opens on the site"); fixed: Browse store skips the test, since the pictures are on the shop's own address; T29.
  - *Console warnings* "Failed to execute 'postMessage'… target origin… does not match": the page says hello to both `buyfromauction.in` and `www.buyfromauction.in`, as `main` does; Chrome warns for the one that doesn't match. Harmless.
- **Stand-in suite on the photo fix** (`npm test`, fe08228, 2026-12-11): 26 passed, 1 failed. **T16** failed once: after the store came back on screen (first hiding, by tab), its whole-list read stood at 60% for over 3 minutes, past the test's wait. The off-screen assertion (no store requests while hidden) had passed. T16 then passed 3 of 3 on its own (3.8–3.9 min each), and passed in the two earlier full runs. Cause not found: every store request times out after 60 s, which would end the read rather than leave it standing, so the likeliest reading is the page waiting to be on screen. Open; watch for it on the real shop (a header standing at "rechecking the whole shop, N%" for minutes with the store in view).
- **Analysis of 2026-12-11** (`/speckit-analyze`, with the user's question whether the frame is why photos fail):
  - *The frame is on the shop's own address* in the normal case (`<iframe srcdoc>`, `about:srcdoc` in the console), so it isn't why photos failed; T056 and T058 were. It is on another address only in the fallback, when the page hasn't started inside the shop's page within 12 s and the watcher loads it from GitHub Pages.
  - *That fallback had no test* (C1). T30 forces it with a home-page security policy on the stand-in: the store goes live through the watcher (55.7 s run), and with hotlink protection photos are off, as on GitHub Pages today. Decision recorded as FR-017: showing them there would need the watcher to fetch every picture for the page, which nothing asks for.
  - *Spec updates*: FR-017 (photos, U1); the fallback edge case (C1); the real-shop proof is the user's hand check in their everyday Chrome, quickstart step 5 "By hand" (G1), with a DevTools filter, `wp-json -categories`, that shows only the store's requests; the picture code in plan.md's list of planned changes (I1).
- **Regression for 002** (T052, 2026-12-10): the three Node tests pass, and `tests/slow-shop.js` is unchanged.
  - An automated subset of 002's stand-in checks (quickstart step 2), with the new watcher against `slow-shop.js`: **9 of 9 passed**. With `--wait 40`: the status line counts up; nothing ends at 15 s; answered in 40.0 s (`ttfbMs` 40005); `at` = `started` + TTFB; all 258,649 bytes arrived; "nothing new … (answered in 40 s)"; no page errors. With `--wait 8 --status 524`: "the shop timed out (HTTP 524)".
  - Not re-run: 002's other runs (`--wait 160`, `--pause 200`, `--new-every`, `--sold-after` with 2 at a time, the out-of-date sequence, and step 3's normal load). They take tens of minutes each by hand. 004's watcher changes don't touch any home-page code (the diff is `proxyFetch`, the message listener, `showTab`, `setMin`, the visibility line and `@version`), but they remain a manual step for the user (quickstart step 4).
